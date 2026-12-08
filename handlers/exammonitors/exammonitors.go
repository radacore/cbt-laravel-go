package exammonitors

import (
	"fmt"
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

type MonitorRow struct {
	AttemptID          int64      `json:"attempt_id"`
	StudentID          int64      `json:"student_id"`
	NIM                string     `json:"nim"`
	NamaLengkap        string     `json:"nama_lengkap"`
	ClassCode          string     `json:"class_code"`
	PackageCode        string     `json:"package_code"`
	PackageLabel       string     `json:"package_label"`
	Status             string     `json:"status"`
	StartedAt          time.Time  `json:"started_at"`
	ExpiresAt          time.Time  `json:"expires_at"`
	MinSubmitAt        time.Time  `json:"min_submit_at"`
	SubmittedAt        *time.Time `json:"submitted_at"`
	AnsweredCount      int        `json:"answered_count"`
	TotalQuestions     int        `json:"total_questions"`
	TabViolationsCount int        `json:"tab_violations_count"`
	FinalScore         *float64   `json:"final_score"`
}

type MonitorActionPayload struct {
	Action        string `json:"action"` // extend_time, reset_session, force_submit, unlock_submit
	ExtendMinutes int    `json:"extend_minutes"`
}

func Show(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	exam, err := model.FromRoute[models.Exam](r, "exam")
	if err != nil {
		return web.Fail(err)
	}
	_, _ = actions.AutoSubmitExpiredAttempts(r)

	rows, err := db.Select[MonitorRow](r, `
		select
			ea.id as attempt_id,
			ea.student_id,
			u.username as nim,
			u.nama_lengkap,
			coalesce(c.code, '-') as class_code,
			ep.code as package_code,
			ep.label as package_label,
			ea.status,
			ea.started_at,
			ea.expires_at,
			ea.min_submit_at,
			ea.submitted_at,
			(select count(*) from attempt_answers aa where aa.attempt_id = ea.id and aa.answer_json is not null) as answered_count,
			(select count(*) from exam_questions eq where eq.exam_id = ea.exam_id) as total_questions,
			ea.tab_violations_count,
			ea.final_score
		from exam_attempts ea
		join users u on u.id = ea.student_id
		left join classes c on c.id = ea.class_id
		join exam_packages ep on ep.id = ea.package_id
		where ea.exam_id = ?
		order by ea.status asc, ea.started_at desc
	`, exam.ID)
	if err != nil {
		return web.Fail(err)
	}
	if rows == nil {
		rows = []MonitorRow{}
	}

	return inertia.Render("Exams/Monitor", inertia.Props{
		"exam":      exam,
		"attempts":  rows,
		"serverNow": date.Now(r).UTC().Format(time.RFC3339),
	})
}

func Update(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	attempt, err := model.FromRoute[models.ExamAttempt](r, "attempt")
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[MonitorActionPayload]()
	if err != nil {
		return web.Fail(err)
	}

	switch form.Action {
	case "extend_time":
		mins := form.ExtendMinutes
		if mins <= 0 {
			mins = 15
		}
		attempt.ExpiresAt = attempt.ExpiresAt.Add(time.Duration(mins) * time.Minute)
		if err := model.Save(r, &attempt); err != nil {
			return web.Fail(err)
		}
		_ = actions.RecordAttemptLog(r, attempt.ID, "time_extended", map[string]any{"minutes": mins})
		inertia.Flash(r, "success", fmt.Sprintf("Waktu pengerjaan diperpanjang +%d menit.", mins))

	case "unlock_submit":
		attempt.MinSubmitAt = date.Now(r)
		if err := model.Save(r, &attempt); err != nil {
			return web.Fail(err)
		}
		_ = actions.RecordAttemptLog(r, attempt.ID, "submit_unlocked", nil)
		inertia.Flash(r, "success", "Kunci waktu minimal submit untuk peserta ini telah dibuka.")

	case "reset_session":
		attempt.ActiveSessionHash = nil
		if err := model.Save(r, &attempt); err != nil {
			return web.Fail(err)
		}
		_ = actions.RecordAttemptLog(r, attempt.ID, "session_reset", nil)
		inertia.Flash(r, "success", "Kunci sesi perangkat direset; mahasiswa dapat melanjutkan dari perangkat baru.")

	case "force_submit":
		if _, err := actions.SubmitAttempt(r, &attempt, "force_admin", true); err != nil {
			return web.Fail(err)
		}
		inertia.Flash(r, "success", "Sesi mahasiswa telah dikumpulkan paksa dan dinilai.")
	}

	exam, _ := model.Find[models.Exam](r, attempt.ExamID)
	return web.RedirectRoute("exams.monitor", "exam", &exam)
}
