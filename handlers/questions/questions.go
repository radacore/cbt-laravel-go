package questions

import (
	"encoding/json"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type QuestionRow struct {
	ID            int64   `json:"id"`
	CourseID      int64   `json:"course_id"`
	CourseCode    string  `json:"course_code"`
	CourseName    string  `json:"course_name"`
	QuestionType  string  `json:"question_type"`
	TypeLabel     string  `json:"type_label"`
	Topic         *string `json:"topic"`
	Difficulty    string  `json:"difficulty"`
	DefaultPoints float64 `json:"default_points"`
	StemHTML      string  `json:"stem_html"`
	MediaIDs      string  `json:"media_ids"`
	ScoringMode   string  `json:"scoring_mode"`
	IsActive      bool    `json:"is_active"`
}

type QuestionFilters struct {
	CourseID     int64  `json:"course_id"`
	QuestionType string `json:"question_type"`
	Difficulty   string `json:"difficulty"`
	Q            string `json:"q"`
}

type SaveQuestionPayload struct {
	CourseID      int64                     `json:"course_id"`
	QuestionType  string                    `json:"question_type"`
	Topic         string                    `json:"topic"`
	Difficulty    string                    `json:"difficulty"`
	VariantGroup  string                    `json:"variant_group"`
	DefaultPoints float64                   `json:"default_points"`
	StemHTML      string                    `json:"stem_html"`
	MediaIDs      []string                  `json:"media_ids"`
	Options       actions.QuestionOptions   `json:"options"`
	AnswerKey     actions.QuestionAnswerKey `json:"answer_key"`
	ScoringMode   string                    `json:"scoring_mode"`
	Explanation   string                    `json:"explanation"`
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	user := models.CurrentUser(r)
	filters, _ := r.Query[QuestionFilters]()

	sql := `
		select
			q.id, q.course_id, c.code as course_code, c.name as course_name,
			q.question_type, '' as type_label, q.topic, q.difficulty, q.default_points,
			q.stem_html, q.media_ids::text as media_ids, q.scoring_mode, q.is_active
		from questions q
		join courses c on c.id = q.course_id
		where q.is_active = true
	`
	var args []any
	if user.HasRole(r, models.RoleDosen) {
		sql += " and (c.lecturer_id = ? or q.created_by = ?)"
		args = append(args, user.ID, user.ID)
	}
	if filters.CourseID > 0 {
		sql += " and q.course_id = ?"
		args = append(args, filters.CourseID)
	}
	if filters.QuestionType != "" {
		sql += " and q.question_type = ?"
		args = append(args, filters.QuestionType)
	}
	if filters.Difficulty != "" {
		sql += " and q.difficulty = ?"
		args = append(args, filters.Difficulty)
	}
	if strings.TrimSpace(filters.Q) != "" {
		like := "%" + strings.ToLower(strings.TrimSpace(filters.Q)) + "%"
		sql += " and (lower(q.stem_html) like ? or lower(coalesce(q.topic, '')) like ?)"
		args = append(args, like, like)
	}
	sql += " order by q.id desc"

	rows, err := db.Select[QuestionRow](r, sql, args...)
	if err != nil {
		return web.Fail(err)
	}
	for i := range rows {
		rows[i].TypeLabel = models.QuestionTypeLabel(rows[i].QuestionType)
	}
	if rows == nil {
		rows = []QuestionRow{}
	}

	courses := loadAllowedCourses(r, user)

	return inertia.Render("Questions/Index", inertia.Props{
		"questions": rows,
		"courses":   courses,
		"filters":   filters,
	})
}

func Create(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	courses := loadAllowedCourses(r, models.CurrentUser(r))
	return inertia.Render("Questions/Form", inertia.Props{
		"courses": courses,
	})
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[SaveQuestionPayload]()
	if err != nil {
		return web.Fail(err)
	}
	if form.CourseID <= 0 {
		return web.Invalid("course_id", "Mata kuliah wajib dipilih.")
	}
	if strings.TrimSpace(form.StemHTML) == "" {
		return web.Invalid("stem_html", "Pertanyaan soal wajib diisi.")
	}

	q := buildQuestionModel(models.Question{
		CreatedBy: models.CurrentUser(r).ID,
		IsActive:  true,
	}, form)

	if err := model.Create(r, &q); err != nil {
		return web.Fail(err)
	}
	inertia.Flash(r, "success", "Soal baru berhasil ditambahkan ke Bank Soal.")
	return web.RedirectRoute("questions.index")
}

func Edit(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	q, err := model.FromRoute[models.Question](r, "question")
	if err != nil {
		return web.Fail(err)
	}
	var mediaIDs []string
	_ = json.Unmarshal([]byte(q.MediaIDs), &mediaIDs)
	var opts actions.QuestionOptions
	_ = json.Unmarshal([]byte(q.OptionsJSON), &opts)
	var key actions.QuestionAnswerKey
	_ = json.Unmarshal([]byte(q.AnswerKeyJSON), &key)

	courses := loadAllowedCourses(r, models.CurrentUser(r))
	return inertia.Render("Questions/Form", inertia.Props{
		"courses": courses,
		"editQuestion": map[string]any{
			"id":             q.ID,
			"course_id":      q.CourseID,
			"question_type":  q.QuestionType,
			"topic":          deref(q.Topic),
			"difficulty":     q.Difficulty,
			"variant_group":  deref(q.VariantGroup),
			"default_points": q.DefaultPoints,
			"stem_html":      q.StemHTML,
			"media_ids":      mediaIDs,
			"options":        opts,
			"answer_key":     key,
			"scoring_mode":   q.ScoringMode,
			"explanation":    deref(q.Explanation),
		},
	})
}

func Update(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	q, err := model.FromRoute[models.Question](r, "question")
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[SaveQuestionPayload]()
	if err != nil {
		return web.Fail(err)
	}
	if strings.TrimSpace(form.StemHTML) == "" {
		return web.Invalid("stem_html", "Pertanyaan soal wajib diisi.")
	}

	q = buildQuestionModel(q, form)
	if err := model.Save(r, &q); err != nil {
		return web.Fail(err)
	}
	inertia.Flash(r, "success", "Soal berhasil diperbarui.")
	return web.RedirectRoute("questions.index")
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	q, err := model.FromRoute[models.Question](r, "question")
	if err != nil {
		return web.Fail(err)
	}
	q.IsActive = false
	if err := model.Save(r, &q); err != nil {
		return web.Fail(err)
	}
	inertia.Flash(r, "success", "Soal dinonaktifkan dari Bank Soal.")
	return web.RedirectRoute("questions.index")
}

func buildQuestionModel(base models.Question, form SaveQuestionPayload) models.Question {
	if form.DefaultPoints <= 0 {
		form.DefaultPoints = 2.0
	}
	if form.Difficulty == "" {
		form.Difficulty = models.DifficultyMedium
	}
	if form.ScoringMode == "" {
		if form.QuestionType == models.QuestionEssay {
			form.ScoringMode = models.ScoringManual
		} else if form.QuestionType == models.QuestionMatching || form.QuestionType == models.QuestionMultipleSelect || form.QuestionType == models.QuestionOrdering {
			form.ScoringMode = models.ScoringPartial
		} else {
			form.ScoringMode = models.ScoringExact
		}
	}
	if form.MediaIDs == nil {
		form.MediaIDs = []string{}
	}
	mb, _ := json.Marshal(form.MediaIDs)
	ob, _ := json.Marshal(form.Options)
	kb, _ := json.Marshal(form.AnswerKey)

	base.CourseID = form.CourseID
	base.QuestionType = form.QuestionType
	base.Difficulty = form.Difficulty
	base.DefaultPoints = form.DefaultPoints
	base.StemHTML = strings.TrimSpace(form.StemHTML)
	base.MediaIDs = string(mb)
	base.OptionsJSON = string(ob)
	base.AnswerKeyJSON = string(kb)
	base.ScoringMode = form.ScoringMode

	if strings.TrimSpace(form.Topic) != "" {
		t := strings.TrimSpace(form.Topic)
		base.Topic = &t
	} else {
		base.Topic = nil
	}
	if strings.TrimSpace(form.VariantGroup) != "" {
		v := strings.TrimSpace(form.VariantGroup)
		base.VariantGroup = &v
	} else {
		base.VariantGroup = nil
	}
	if strings.TrimSpace(form.Explanation) != "" {
		e := strings.TrimSpace(form.Explanation)
		base.Explanation = &e
	} else {
		base.Explanation = nil
	}
	return base
}

func loadAllowedCourses(r *web.Request, user *models.User) []models.Course {
	if user.HasRole(r, models.RoleDosen) {
		courses, _ := db.Select[models.Course](r, `
			select distinct c.*
			from courses c
			left join course_classes cc on cc.course_id = c.id
			where c.lecturer_id = ? or cc.lecturer_id = ?
			order by c.code asc
		`, user.ID, user.ID)
		if courses == nil {
			return []models.Course{}
		}
		return courses
	}
	courses, _ := model.Query[models.Course]().OrderBy("code").Get(r)
	if courses == nil {
		return []models.Course{}
	}
	return courses
}

func deref(s *string) string {
	if s == nil {
		return ""
	}
	return *s
}
