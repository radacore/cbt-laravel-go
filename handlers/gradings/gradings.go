package gradings

import (
	"encoding/json"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type PendingEssayRow struct {
	AnswerID         int64    `json:"answer_id"`
	AttemptID        int64    `json:"attempt_id"`
	ExamID           int64    `json:"exam_id"`
	ExamTitle        string   `json:"exam_title"`
	StudentName      string   `json:"student_name"`
	NIM              string   `json:"nim"`
	ClassCode        string   `json:"class_code"`
	PackageLabel     string   `json:"package_label"`
	MaxPoints        float64  `json:"max_points"`
	QuestionSnapshot string   `json:"-"`
	AnswerKeyJSON    string   `json:"-"`
	AnswerJSON       *string  `json:"-"`
	StemHTML         string   `json:"stem_html"`
	Rubric           string   `json:"rubric"`
	StudentText      string   `json:"student_text"`
	EarnedPoints     *float64 `json:"earned_points"`
	GraderNote       *string  `json:"grader_note"`
}

type GradeEssayPayload struct {
	AttemptID    int64   `json:"attempt_id"`
	EarnedPoints float64 `json:"earned_points"`
	GraderNote   string  `json:"grader_note"`
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	user := models.CurrentUser(r)

	sql := `
		select
			aa.id as answer_id,
			aa.attempt_id,
			ea.exam_id,
			e.title as exam_title,
			u.nama_lengkap as student_name,
			u.username as nim,
			coalesce(c.code, '-') as class_code,
			ep.label as package_label,
			eq.points as max_points,
			eq.question_snapshot::text as question_snapshot,
			eq.answer_key_snapshot::text as answer_key_json,
			aa.answer_json::text as answer_json,
			aa.earned_points,
			aa.grader_note
		from attempt_answers aa
		join exam_attempts ea on ea.id = aa.attempt_id
		join exams e on e.id = ea.exam_id
		join courses cr on cr.id = e.course_id
		join users u on u.id = ea.student_id
		left join classes c on c.id = ea.class_id
		join exam_packages ep on ep.id = ea.package_id
		join exam_questions eq on eq.id = aa.exam_question_id
		where ea.status in ('grading_pending', 'graded')
		  and eq.question_snapshot->>'question_type' = 'essay'
		  and aa.answer_json is not null
	`
	var args []any
	if user.HasRole(r, models.RoleDosen) {
		sql += " and (cr.lecturer_id = ? or e.created_by = ?)"
		args = append(args, user.ID, user.ID)
	}
	sql += " order by (case when aa.earned_points is null then 0 else 1 end) asc, aa.updated_at desc"

	rows, err := db.Select[PendingEssayRow](r, sql, args...)
	if err != nil {
		return web.Fail(err)
	}
	for i := range rows {
		var snap actions.QuestionSnapshot
		_ = json.Unmarshal([]byte(rows[i].QuestionSnapshot), &snap)
		var key actions.QuestionAnswerKey
		_ = json.Unmarshal([]byte(rows[i].AnswerKeyJSON), &key)
		rows[i].StemHTML = snap.StemHTML
		rows[i].Rubric = key.Rubric
		if rows[i].AnswerJSON != nil {
			var p actions.StudentAnswerPayload
			if json.Unmarshal([]byte(*rows[i].AnswerJSON), &p) == nil {
				rows[i].StudentText = p.Text
			}
		}
	}
	if rows == nil {
		rows = []PendingEssayRow{}
	}

	return inertia.Render("Grading/Index", inertia.Props{
		"essays": rows,
	})
}

func Update(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	ans, err := model.FromRoute[models.AttemptAnswer](r, "answer")
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[GradeEssayPayload]()
	if err != nil {
		return web.Fail(err)
	}
	attemptID := form.AttemptID
	if attemptID == 0 {
		attemptID = ans.AttemptID
	}

	if _, err := actions.GradeEssayAnswer(r, attemptID, ans.ID, models.CurrentUser(r).ID, form.EarnedPoints, form.GraderNote); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "success", "Skor esai berhasil disimpan dan nilai akhir mahasiswa telah direkalkulasi.")
	return web.Back()
}
