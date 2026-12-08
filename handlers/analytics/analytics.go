package analytics

import (
	"bytes"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	user := models.CurrentUser(r)
	lecturerScope := int64(0)
	if user.HasRole(r, models.RoleDosen) {
		lecturerScope = user.ID
	}

	filter, _ := r.Query[actions.AnalyticsFilter]()

	type examOpt struct {
		ID           int64  `json:"id"`
		Title        string `json:"title"`
		CourseCode   string `json:"course_code"`
		PackageCount int    `json:"package_count"`
	}
	examSQL := `
		select e.id, e.title, c.code as course_code, e.package_count
		from exams e
		join courses c on c.id = e.course_id
		where 1=1
	`
	var eArgs []any
	if lecturerScope > 0 {
		examSQL += " and (c.lecturer_id = ? or e.created_by = ?)"
		eArgs = append(eArgs, lecturerScope, lecturerScope)
	}
	examSQL += " order by e.created_at desc"
	exams, _ := db.Select[examOpt](r, examSQL, eArgs...)
	if exams == nil {
		exams = []examOpt{}
	}

	// Default to first exam for rich item analysis if no exam filter specified and exams exist.
	if filter.ExamID == 0 && len(exams) > 0 {
		filter.ExamID = exams[0].ID
	}

	data, err := actions.ComputeScoreAnalytics(r, filter, lecturerScope)
	if err != nil {
		return web.Fail(err)
	}
	classes, _ := model.Query[models.Class]().OrderBy("code").Get(r)

	return inertia.Render("Analytics/Index", inertia.Props{
		"analytics": data,
		"exams":     exams,
		"classes":   classes,
		"filters":   filter,
	})
}

func Show(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	attempt, err := model.FromRoute[models.ExamAttempt](r, "attempt")
	if err != nil {
		return web.Fail(err)
	}
	exam, _ := model.Find[models.Exam](r, attempt.ExamID)
	course, _ := model.Find[models.Course](r, exam.CourseID)
	student, _ := model.Find[models.User](r, attempt.StudentID)
	var cls *models.Class
	if attempt.ClassID != nil {
		if c, cerr := model.Find[models.Class](r, *attempt.ClassID); cerr == nil {
			cls = &c
		}
	}
	pkg, _ := model.Find[models.ExamPackage](r, attempt.PackageID)
	answers, err := actions.BuildAttemptDetailAnswers(r, &attempt)
	if err != nil {
		return web.Fail(err)
	}
	logs, _ := model.Query[models.AttemptLog]().Where("attempt_id", "=", attempt.ID).OrderBy("created_at").Get(r)

	gradeLetter := "-"
	if attempt.FinalScore != nil {
		gradeLetter = actions.ScoreGradeLetter(*attempt.FinalScore)
	}
	durMins := 0.0
	if attempt.SubmittedAt != nil {
		durMins = attempt.SubmittedAt.Sub(attempt.StartedAt).Minutes()
	}

	return inertia.Render("Analytics/AttemptDetail", inertia.Props{
		"attempt":     attempt,
		"exam":        exam,
		"course":      course,
		"student":     student,
		"classItem":   cls,
		"packageInfo": pkg,
		"gradeLetter": gradeLetter,
		"durationMin": durMins,
		"answers":     answers,
		"logs":        logs,
	})
}

func Export(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	user := models.CurrentUser(r)
	lecturerScope := int64(0)
	if user.HasRole(r, models.RoleDosen) {
		lecturerScope = user.ID
	}
	filter, _ := r.Query[actions.AnalyticsFilter]()
	data, err := actions.ComputeScoreAnalytics(r, filter, lecturerScope)
	if err != nil {
		return web.Fail(err)
	}
	xlsx, err := actions.ExportAnalyticsXLSX(data)
	if err != nil {
		return web.Fail(err)
	}
	filename := "rekap_nilai_cbt_" + time.Now().Format("20060102_1504") + ".xlsx"
	return web.Attachment(filename, bytes.NewReader(xlsx)).
		WithHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
}
