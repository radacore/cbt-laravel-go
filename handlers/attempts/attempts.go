package attempts

import (
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
	"time"

	"go.laravel.com/auth"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type StartExamPayload struct {
	Token string `json:"token"`
}

type SaveAnswerPayload struct {
	ExamQuestionID int64                         `json:"exam_question_id"`
	Answer         *actions.StudentAnswerPayload `json:"answer"`
	IsFlagged      *bool                         `json:"is_flagged"`
}

type ViolationPayload struct {
	EventType string `json:"event_type"`
}

type StudentExamRow struct {
	ID               int64      `json:"id"`
	Title            string     `json:"title"`
	Description      *string    `json:"description"`
	CourseCode       string     `json:"course_code"`
	CourseName       string     `json:"course_name"`
	ExamType         string     `json:"exam_type"`
	Status           string     `json:"status"`
	StartsAt         time.Time  `json:"starts_at"`
	EndsAt           time.Time  `json:"ends_at"`
	DurationMinutes  int        `json:"duration_minutes"`
	MinSubmitMinutes int        `json:"min_submit_minutes"`
	PassingScore     float64    `json:"passing_score"`
	PackageCount     int        `json:"package_count"`
	RequireToken     bool       `json:"require_token"`
	QuestionCount    int        `json:"question_count"`
	AttemptID        *int64     `json:"attempt_id"`
	AttemptStatus    *string    `json:"attempt_status"`
	PackageLabel     *string    `json:"package_label"`
	FinalScore       *float64   `json:"final_score"`
	IsPassed         *bool      `json:"is_passed"`
	SubmittedAt      *time.Time `json:"submitted_at"`
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStudent()); err != nil {
		return web.Fail(err)
	}
	user := models.CurrentUser(r)
	var exams []StudentExamRow
	if user.ClassID != nil {
		exams, _ = db.Select[StudentExamRow](r, `
			select
				e.id, e.title, e.description, cr.code as course_code, cr.name as course_name,
				e.exam_type, e.status, e.starts_at, e.ends_at,
				e.duration_minutes, e.min_submit_minutes, e.passing_score, e.package_count, e.require_token,
				(select count(*) from exam_questions eq where eq.exam_id = e.id) as question_count,
				ea.id as attempt_id,
				ea.status as attempt_status,
				ep.label as package_label,
				ea.final_score,
				ea.is_passed,
				ea.submitted_at
			from exams e
			join courses cr on cr.id = e.course_id
			join exam_classes ec on ec.exam_id = e.id and ec.class_id = ?
			left join exam_attempts ea on ea.exam_id = e.id and ea.student_id = ?
			left join exam_packages ep on ep.id = ea.package_id
			where e.status in ('published', 'closed')
			order by e.starts_at desc
		`, *user.ClassID, user.ID)
	}
	if exams == nil {
		exams = []StudentExamRow{}
	}

	return inertia.Render("Student/Exams/Index", inertia.Props{
		"exams":     exams,
		"serverNow": date.Now(r).UTC().Format(time.RFC3339),
	})
}

func Lobby(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStudent()); err != nil {
		return web.Fail(err)
	}
	exam, err := model.FromRoute[models.Exam](r, "exam")
	if err != nil {
		return web.Fail(err)
	}
	user := models.CurrentUser(r)
	course, _ := model.Find[models.Course](r, exam.CourseID)
	qCount, _ := db.Table("exam_questions").Where("exam_id", "=", exam.ID).Count(r)

	var existing *models.ExamAttempt
	if att, err := model.Query[models.ExamAttempt]().Where("exam_id", "=", exam.ID).Where("student_id", "=", user.ID).First(r); err == nil {
		existing = &att
	}

	return inertia.Render("Student/Exams/Lobby", inertia.Props{
		"exam":          exam,
		"course":        course,
		"questionCount": qCount,
		"attempt":       existing,
		"serverNow":     date.Now(r).UTC().Format(time.RFC3339),
	})
}

func Start(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStudent()); err != nil {
		return web.Fail(err)
	}
	exam, err := model.FromRoute[models.Exam](r, "exam")
	if err != nil {
		return web.Fail(err)
	}
	form, _ := r.Bind[StartExamPayload]()
	user := models.CurrentUser(r)

	attempt, err := actions.StartOrResumeAttempt(r, &exam, user, form.Token, sessionFingerprint(r))
	if err != nil {
		if errors.Is(err, actions.ErrInvalidToken) {
			return web.Invalid("token", err.Error())
		}
		inertia.Flash(r, "error", err.Error())
		return web.RedirectRoute("student.exams.lobby", "exam", &exam)
	}
	if attempt.Status != models.AttemptInProgress {
		return web.RedirectRoute("attempts.result", "attempt", attempt)
	}
	return web.RedirectRoute("attempts.show", "attempt", attempt)
}

func Show(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStudent()); err != nil {
		return web.Fail(err)
	}
	attempt, err := model.FromRoute[models.ExamAttempt](r, "attempt")
	if err != nil {
		return web.Fail(err)
	}
	user := models.CurrentUser(r)
	if attempt.StudentID != user.ID {
		return web.Abort(http.StatusForbidden)
	}

	now := date.Now(r)
	if attempt.Status == models.AttemptInProgress && !now.Before(attempt.ExpiresAt) {
		_, _ = actions.SubmitAttempt(r, &attempt, "timeout_auto", true)
	}
	if attempt.Status != models.AttemptInProgress {
		return web.RedirectRoute("attempts.result", "attempt", &attempt)
	}

	exam, err := model.Find[models.Exam](r, attempt.ExamID)
	if err != nil {
		return web.Fail(err)
	}
	course, _ := model.Find[models.Course](r, exam.CourseID)
	pkg, _ := model.Find[models.ExamPackage](r, attempt.PackageID)
	questions, err := actions.BuildRunnerQuestions(r, &attempt)
	if err != nil {
		return web.Fail(err)
	}

	return inertia.Render("Student/Exams/Runner", inertia.Props{
		"attempt": map[string]any{
			"id":                   attempt.ID,
			"status":               attempt.Status,
			"started_at":           attempt.StartedAt.UTC().Format(time.RFC3339),
			"expires_at":           attempt.ExpiresAt.UTC().Format(time.RFC3339),
			"min_submit_at":        attempt.MinSubmitAt.UTC().Format(time.RFC3339),
			"tab_violations_count": attempt.TabViolationsCount,
		},
		"exam": map[string]any{
			"id":                 exam.ID,
			"title":              exam.Title,
			"course_name":        course.Name,
			"duration_minutes":   exam.DurationMinutes,
			"min_submit_minutes": exam.MinSubmitMinutes,
			"max_tab_violations": exam.MaxTabViolations,
		},
		"packageInfo": map[string]any{
			"code":  pkg.Code,
			"label": pkg.Label,
		},
		"questions": questions,
		"serverNow": now.UTC().Format(time.RFC3339),
	})
}

func SaveAnswer(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStudent()); err != nil {
		return web.Fail(err)
	}
	attempt, err := model.FromRoute[models.ExamAttempt](r, "attempt")
	if err != nil {
		return web.Fail(err)
	}
	if attempt.StudentID != models.CurrentUser(r).ID {
		return web.Abort(http.StatusForbidden)
	}
	form, err := r.Bind[SaveAnswerPayload]()
	if err != nil {
		return web.JSON(map[string]any{"error": "Payload jawaban tidak valid."}).WithStatus(http.StatusUnprocessableEntity)
	}

	if err := actions.SaveAttemptAnswer(r, &attempt, form.ExamQuestionID, form.Answer, form.IsFlagged); err != nil {
		return web.JSON(map[string]any{
			"error":   err.Error(),
			"expired": errors.Is(err, actions.ErrAttemptExpired) || errors.Is(err, actions.ErrAttemptNotActive),
		}).WithStatus(http.StatusUnprocessableEntity)
	}

	return web.JSON(map[string]any{
		"saved":     true,
		"serverNow": date.Now(r).UTC().Format(time.RFC3339),
	})
}

func LogViolation(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStudent()); err != nil {
		return web.Fail(err)
	}
	attempt, err := model.FromRoute[models.ExamAttempt](r, "attempt")
	if err != nil {
		return web.Fail(err)
	}
	if attempt.StudentID != models.CurrentUser(r).ID {
		return web.Abort(http.StatusForbidden)
	}
	form, _ := r.Bind[ViolationPayload]()
	ev := form.EventType
	if ev == "" {
		ev = "tab_hidden"
	}
	count, autoSubmitted, err := actions.RecordTabViolation(r, &attempt, ev)
	if err != nil {
		return web.Fail(err)
	}
	return web.JSON(map[string]any{
		"tab_violations_count": count,
		"auto_submitted":       autoSubmitted,
	})
}

func Submit(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStudent()); err != nil {
		return web.Fail(err)
	}
	attempt, err := model.FromRoute[models.ExamAttempt](r, "attempt")
	if err != nil {
		return web.Fail(err)
	}
	if attempt.StudentID != models.CurrentUser(r).ID {
		return web.Abort(http.StatusForbidden)
	}

	now := date.Now(r)
	reason := "manual"
	force := false
	if !now.Before(attempt.ExpiresAt) {
		reason = "timeout_auto"
		force = true
	}

	if _, err := actions.SubmitAttempt(r, &attempt, reason, force); err != nil {
		if lockErr, ok := errors.AsType[*actions.MinSubmitLockError](err); ok {
			return web.JSON(map[string]any{
				"error":             lockErr.Error(),
				"locked":            true,
				"remaining_seconds": int(lockErr.Remaining.Seconds()),
			}).WithStatus(http.StatusUnprocessableEntity)
		}
		return web.JSON(map[string]any{"error": err.Error()}).WithStatus(http.StatusUnprocessableEntity)
	}

	return web.JSON(map[string]any{
		"submitted":   true,
		"redirect_to": "/attempts/" + r.PathValue("attempt") + "/result",
	})
}

func Result(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStudent()); err != nil {
		return web.Fail(err)
	}
	attempt, err := model.FromRoute[models.ExamAttempt](r, "attempt")
	if err != nil {
		return web.Fail(err)
	}
	if attempt.StudentID != models.CurrentUser(r).ID {
		return web.Abort(http.StatusForbidden)
	}
	if attempt.Status == models.AttemptInProgress {
		return web.RedirectRoute("attempts.show", "attempt", &attempt)
	}

	exam, _ := model.Find[models.Exam](r, attempt.ExamID)
	course, _ := model.Find[models.Course](r, exam.CourseID)
	pkg, _ := model.Find[models.ExamPackage](r, attempt.PackageID)

	canShowScore := exam.ShowResultMode == models.ResultImmediate ||
		(exam.ShowResultMode == models.ResultAfterClose && date.Now(r).After(exam.EndsAt))

	var answers []actions.AttemptDetailAnswerRow
	if canShowScore && exam.ShowReview {
		answers, _ = actions.BuildAttemptDetailAnswers(r, &attempt)
	}

	gradeLetter := "-"
	if attempt.FinalScore != nil {
		gradeLetter = actions.ScoreGradeLetter(*attempt.FinalScore)
	}

	return inertia.Render("Student/Exams/Result", inertia.Props{
		"attempt":      attempt,
		"exam":         exam,
		"course":       course,
		"packageInfo":  pkg,
		"canShowScore": canShowScore,
		"gradeLetter":  gradeLetter,
		"answers":      answers,
	})
}

func sessionFingerprint(r *web.Request) string {
	raw := r.Header.Get("User-Agent") + "|" + r.Session().ID()
	sum := sha256.Sum256([]byte(raw))
	return hex.EncodeToString(sum[:16])
}
