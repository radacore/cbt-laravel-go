package exams

import (
	"context"
	"fmt"
	"strings"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type ExamListRow struct {
	ID                  int64     `json:"id"`
	Title               string    `json:"title"`
	CourseCode          string    `json:"course_code"`
	CourseName          string    `json:"course_name"`
	ExamType            string    `json:"exam_type"`
	Status              string    `json:"status"`
	StartsAt            time.Time `json:"starts_at"`
	EndsAt              time.Time `json:"ends_at"`
	DurationMinutes     int       `json:"duration_minutes"`
	MinSubmitMinutes    int       `json:"min_submit_minutes"`
	PackageCount        int       `json:"package_count"`
	PackageStrategy     string    `json:"package_strategy"`
	PackageDistribution string    `json:"package_distribution"`
	QuestionCount       int       `json:"question_count"`
	ClassCount          int       `json:"class_count"`
	AttemptCount        int       `json:"attempt_count"`
}

type SaveExamPayload struct {
	CourseID            int64   `json:"course_id"`
	Title               string  `json:"title"`
	Description         string  `json:"description"`
	ExamType            string  `json:"exam_type"`
	StartsAt            string  `json:"starts_at"`
	EndsAt              string  `json:"ends_at"`
	DurationMinutes     int     `json:"duration_minutes"`
	MinSubmitMinutes    int     `json:"min_submit_minutes"`
	PassingScore        float64 `json:"passing_score"`
	PackageCount        int     `json:"package_count"`
	PackageStrategy     string  `json:"package_strategy"`
	PackageDistribution string  `json:"package_distribution"`
	RequireToken        bool    `json:"require_token"`
	AccessToken         string  `json:"access_token"`
	MaxTabViolations    int     `json:"max_tab_violations"`
	ShowResultMode      string  `json:"show_result_mode"`
	ShowReview          bool    `json:"show_review"`
	Status              string  `json:"status"`
	ClassIDs            []int64 `json:"class_ids"`
	QuestionIDs         []int64 `json:"question_ids"`
	SelectAllCourseQs   bool    `json:"select_all_course_qs"`
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	user := models.CurrentUser(r)

	sql := `
		select
			e.id, e.title, c.code as course_code, c.name as course_name,
			e.exam_type, e.status, e.starts_at, e.ends_at,
			e.duration_minutes, e.min_submit_minutes, e.package_count,
			e.package_strategy, e.package_distribution,
			(select count(*) from exam_questions eq where eq.exam_id = e.id) as question_count,
			(select count(*) from exam_classes ec where ec.exam_id = e.id) as class_count,
			(select count(*) from exam_attempts ea where ea.exam_id = e.id) as attempt_count
		from exams e
		join courses c on c.id = e.course_id
		where 1=1
	`
	var args []any
	if user.HasRole(r, models.RoleDosen) {
		sql += " and (c.lecturer_id = ? or e.created_by = ? or exists (select 1 from course_classes cc where cc.course_id = c.id and cc.lecturer_id = ?))"
		args = append(args, user.ID, user.ID, user.ID)
	}
	sql += " order by e.created_at desc, e.id desc"

	rows, err := db.Select[ExamListRow](r, sql, args...)
	if err != nil {
		return web.Fail(err)
	}
	if rows == nil {
		rows = []ExamListRow{}
	}

	return inertia.Render("Exams/Index", inertia.Props{
		"exams": rows,
	})
}

func Create(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	return renderExamForm(r, nil)
}

func Edit(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	exam, err := model.FromRoute[models.Exam](r, "exam")
	if err != nil {
		return web.Fail(err)
	}
	return renderExamForm(r, &exam)
}

func renderExamForm(r *web.Request, exam *models.Exam) *web.Response {
	user := models.CurrentUser(r)
	var courses []models.Course
	if user.HasRole(r, models.RoleDosen) {
		courses, _ = db.Select[models.Course](r, `
			select distinct c.*
			from courses c
			left join course_classes cc on cc.course_id = c.id
			where c.lecturer_id = ? or cc.lecturer_id = ?
			order by c.code asc
		`, user.ID, user.ID)
	} else {
		courses, _ = model.Query[models.Course]().OrderBy("code").Get(r)
	}
	classes, _ := model.Query[models.Class]().OrderBy("code").Get(r)

	type ccPair struct {
		CourseID int64 `json:"course_id"`
		ClassID  int64 `json:"class_id"`
	}
	ccPairs, _ := db.Select[ccPair](r, "select course_id, class_id from course_classes order by course_id, class_id")
	courseClassMap := map[int64][]int64{}
	for _, p := range ccPairs {
		courseClassMap[p.CourseID] = append(courseClassMap[p.CourseID], p.ClassID)
	}

	type qOpt struct {
		ID            int64   `json:"id"`
		CourseID      int64   `json:"course_id"`
		QuestionType  string  `json:"question_type"`
		TypeLabel     string  `json:"type_label"`
		Topic         *string `json:"topic"`
		Difficulty    string  `json:"difficulty"`
		DefaultPoints float64 `json:"default_points"`
		StemHTML      string  `json:"stem_html"`
	}
	questions, _ := db.Select[qOpt](r, `
		select id, course_id, question_type, '' as type_label, topic, difficulty, default_points, stem_html
		from questions
		where is_active = true
		order by id asc
	`)
	for i := range questions {
		questions[i].TypeLabel = models.QuestionTypeLabel(questions[i].QuestionType)
	}

	props := inertia.Props{
		"courses":        courses,
		"classes":        classes,
		"questions":      questions,
		"courseClassMap": courseClassMap,
	}

	if exam != nil {
		ecs, _ := model.Query[models.ExamClass]().Where("exam_id", "=", exam.ID).Get(r)
		classIDs := make([]int64, 0, len(ecs))
		for _, ec := range ecs {
			classIDs = append(classIDs, ec.ClassID)
		}
		eqs, _ := model.Query[models.ExamQuestion]().Where("exam_id", "=", exam.ID).OrderBy("order_index").Get(r)
		qIDs := make([]int64, 0, len(eqs))
		for _, eq := range eqs {
			if eq.QuestionID != nil {
				qIDs = append(qIDs, *eq.QuestionID)
			}
		}
		hasAttempts, _ := db.Table("exam_attempts").Where("exam_id", "=", exam.ID).Exists(r)
		props["editExam"] = exam
		props["selectedClassIDs"] = classIDs
		props["selectedQuestionIDs"] = qIDs
		props["hasAttempts"] = hasAttempts
	}

	return inertia.Render("Exams/Form", props)
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[SaveExamPayload]()
	if err != nil {
		return web.Fail(err)
	}

	startsAt, endsAt, verr := validateExamPayload(form)
	if verr != nil {
		return verr
	}

	var created models.Exam
	err = db.Transaction(r, func(tx context.Context) error {
		created = buildExamModel(models.Exam{CreatedBy: models.CurrentUser(r).ID}, form, startsAt, endsAt)
		if err := model.Create(tx, &created); err != nil {
			return err
		}
		if err := syncExamClassesAndQuestions(tx, &created, form); err != nil {
			return err
		}
		return nil
	})
	if err != nil {
		return web.Invalid("question_ids", err.Error())
	}

	if _, err := actions.GenerateExamPackages(r, &created, 0); err != nil {
		return web.Fail(err)
	}

	if created.Status == models.ExamStatusPublished && len(form.ClassIDs) > 0 {
		_ = actions.NotifyUsersByClass(r, form.ClassIDs,
			"Ujian Baru Dipublikasikan",
			fmt.Sprintf("%s (%d menit · %d Paket Otomatis) telah dijadwalkan.", created.Title, created.DurationMinutes, created.PackageCount),
			"/student/exams",
		)
	}

	inertia.Flash(r, "success", fmt.Sprintf("Ujian berhasil dibuat dan %d paket otomatis (Paket A–%s) telah digenerate!", created.PackageCount, actions.PackageCodes[created.PackageCount-1]))
	return web.RedirectRoute("exams.packages", "exam", &created)
}

func Update(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	exam, err := model.FromRoute[models.Exam](r, "exam")
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[SaveExamPayload]()
	if err != nil {
		return web.Fail(err)
	}

	startsAt, endsAt, verr := validateExamPayload(form)
	if verr != nil {
		return verr
	}

	hasAttempts, _ := db.Table("exam_attempts").Where("exam_id", "=", exam.ID).Exists(r)

	err = db.Transaction(r, func(tx context.Context) error {
		exam = buildExamModel(exam, form, startsAt, endsAt)
		if err := model.Save(tx, &exam); err != nil {
			return err
		}
		if !hasAttempts {
			if err := syncExamClassesAndQuestions(tx, &exam, form); err != nil {
				return err
			}
		} else {
			// Still allow adding/updating class targets even after attempts exist.
			_, _ = db.Table("exam_classes").Where("exam_id", "=", exam.ID).Delete(tx)
			for _, cid := range form.ClassIDs {
				ec := models.ExamClass{ExamID: exam.ID, ClassID: cid}
				_ = model.Create(tx, &ec)
			}
		}
		return nil
	})
	if err != nil {
		return web.Invalid("question_ids", err.Error())
	}

	if !hasAttempts {
		if _, err := actions.GenerateExamPackages(r, &exam, 0); err != nil {
			return web.Fail(err)
		}
	}

	inertia.Flash(r, "success", "Pengaturan ujian dan paket soal berhasil diperbarui.")
	return web.RedirectRoute("exams.packages", "exam", &exam)
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	exam, err := model.FromRoute[models.Exam](r, "exam")
	if err != nil {
		return web.Fail(err)
	}
	if err := model.Delete(r, &exam); err != nil {
		return web.Fail(err)
	}
	inertia.Flash(r, "success", "Ujian berhasil dihapus.")
	return web.RedirectRoute("exams.index")
}

func validateExamPayload(form SaveExamPayload) (time.Time, time.Time, *web.Response) {
	if form.CourseID <= 0 {
		return time.Time{}, time.Time{}, web.Invalid("course_id", "Mata kuliah wajib dipilih.")
	}
	if strings.TrimSpace(form.Title) == "" {
		return time.Time{}, time.Time{}, web.Invalid("title", "Judul ujian wajib diisi.")
	}
	startsAt, err := parseDateTimeInput(form.StartsAt)
	if err != nil {
		return time.Time{}, time.Time{}, web.Invalid("starts_at", "Format tanggal & jam mulai tidak valid.")
	}
	endsAt, err := parseDateTimeInput(form.EndsAt)
	if err != nil || !endsAt.After(startsAt) {
		return time.Time{}, time.Time{}, web.Invalid("ends_at", "Waktu selesai harus setelah waktu mulai.")
	}
	if form.DurationMinutes <= 0 {
		return time.Time{}, time.Time{}, web.Invalid("duration_minutes", "Durasi pengerjaan harus lebih dari 0 menit.")
	}
	if form.MinSubmitMinutes < 0 || form.MinSubmitMinutes > form.DurationMinutes {
		return time.Time{}, time.Time{}, web.Invalid("min_submit_minutes", "Batas minimal submit harus antara 0 hingga durasi ujian.")
	}
	if len(form.ClassIDs) == 0 {
		return time.Time{}, time.Time{}, web.Invalid("class_ids", "Pilih minimal 1 kelas peserta ujian.")
	}
	if !form.SelectAllCourseQs && len(form.QuestionIDs) == 0 {
		return time.Time{}, time.Time{}, web.Invalid("question_ids", "Pilih minimal 1 soal dari Bank Soal (atau centang ambil semua soal mata kuliah).")
	}
	return startsAt, endsAt, nil
}

func buildExamModel(base models.Exam, form SaveExamPayload, startsAt, endsAt time.Time) models.Exam {
	if form.ExamType == "" {
		form.ExamType = "uts"
	}
	if form.PassingScore <= 0 {
		form.PassingScore = 70
	}
	if form.PackageCount < 1 {
		form.PackageCount = 1
	}
	if form.PackageCount > 5 {
		form.PackageCount = 5
	}
	if form.PackageStrategy == "" {
		form.PackageStrategy = models.PackageStrategySameShuffled
	}
	if form.PackageDistribution == "" {
		form.PackageDistribution = models.DistRoundRobin
	}
	if form.ShowResultMode == "" {
		form.ShowResultMode = models.ResultImmediate
	}
	if form.Status == "" {
		form.Status = models.ExamStatusPublished
	}
	base.CourseID = form.CourseID
	base.Title = strings.TrimSpace(form.Title)
	if strings.TrimSpace(form.Description) != "" {
		d := strings.TrimSpace(form.Description)
		base.Description = &d
	} else {
		base.Description = nil
	}
	base.ExamType = form.ExamType
	base.StartsAt = startsAt
	base.EndsAt = endsAt
	base.DurationMinutes = form.DurationMinutes
	base.MinSubmitMinutes = form.MinSubmitMinutes
	base.PassingScore = form.PassingScore
	base.PackageCount = form.PackageCount
	base.PackageStrategy = form.PackageStrategy
	base.PackageDistribution = form.PackageDistribution
	base.RequireToken = form.RequireToken
	if form.RequireToken && strings.TrimSpace(form.AccessToken) != "" {
		t := strings.ToUpper(strings.TrimSpace(form.AccessToken))
		base.AccessToken = &t
	} else {
		base.AccessToken = nil
	}
	base.MaxTabViolations = form.MaxTabViolations
	base.ShowResultMode = form.ShowResultMode
	base.ShowReview = form.ShowReview
	base.Status = form.Status
	return base
}

func syncExamClassesAndQuestions(tx context.Context, exam *models.Exam, form SaveExamPayload) error {
	if _, err := db.Table("exam_classes").Where("exam_id", "=", exam.ID).Delete(tx); err != nil {
		return err
	}
	for idx, cid := range form.ClassIDs {
		var pkgCode *string
		if exam.PackageDistribution == models.DistByClass && exam.PackageCount > 0 {
			c := actions.PackageCodes[idx%exam.PackageCount]
			pkgCode = &c
		}
		ec := models.ExamClass{ExamID: exam.ID, ClassID: cid, AssignedPackageCode: pkgCode}
		if err := model.Create(tx, &ec); err != nil {
			return err
		}
	}

	if _, err := db.Table("exam_questions").Where("exam_id", "=", exam.ID).Delete(tx); err != nil {
		return err
	}

	var qs []models.Question
	var err error
	if form.SelectAllCourseQs {
		qs, err = model.Query[models.Question]().
			Where("course_id", "=", exam.CourseID).
			Where("is_active", "=", true).
			OrderBy("id").
			Get(tx)
	} else {
		qs, err = model.Query[models.Question]().
			WhereIn("id", form.QuestionIDs).
			Where("is_active", "=", true).
			OrderBy("id").
			Get(tx)
	}
	if err != nil {
		return err
	}
	if len(qs) == 0 {
		return fmt.Errorf("tidak ditemukan soal aktif pada mata kuliah yang dipilih")
	}

	for idx, q := range qs {
		snap, key := actions.BuildQuestionSnapshot(q)
		qid := q.ID
		eq := models.ExamQuestion{
			ExamID:            exam.ID,
			QuestionID:        &qid,
			OrderIndex:        idx + 1,
			Points:            q.DefaultPoints,
			QuestionSnapshot:  snap,
			AnswerKeySnapshot: key,
		}
		if err := model.Create(tx, &eq); err != nil {
			return err
		}
	}
	return nil
}

func parseDateTimeInput(raw string) (time.Time, error) {
	raw = strings.TrimSpace(raw)
	for _, layout := range []string{
		time.RFC3339,
		"2006-01-02T15:04:05",
		"2006-01-02T15:04",
		"2006-01-02 15:04:05",
		"2006-01-02 15:04",
	} {
		if t, err := time.ParseInLocation(layout, raw, time.Local); err == nil {
			return t.UTC(), nil
		}
	}
	return time.Time{}, fmt.Errorf("invalid datetime: %s", raw)
}
