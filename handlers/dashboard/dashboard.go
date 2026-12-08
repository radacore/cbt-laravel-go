package dashboard

import (
	"time"

	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type ExamCardItem struct {
	ID               int64     `json:"id"`
	Title            string    `json:"title"`
	CourseName       string    `json:"course_name"`
	ExamType         string    `json:"exam_type"`
	Status           string    `json:"status"`
	StartsAt         time.Time `json:"starts_at"`
	EndsAt           time.Time `json:"ends_at"`
	DurationMinutes  int       `json:"duration_minutes"`
	MinSubmitMinutes int       `json:"min_submit_minutes"`
	PackageCount     int       `json:"package_count"`
	QuestionCount    int       `json:"question_count"`
	AttemptCount     int       `json:"attempt_count"`
	AttemptStatus    *string   `json:"attempt_status"`
	AttemptID        *int64    `json:"attempt_id"`
	FinalScore       *float64  `json:"final_score"`
	PackageLabel     *string   `json:"package_label"`
}

func Show(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	role := user.RoleName(r)

	if role == models.RoleMahasiswa {
		return renderStudentDashboard(r, user)
	}

	lecturerScope := int64(0)
	if role == models.RoleDosen {
		lecturerScope = user.ID
	}

	totalStudents, _ := db.Table("users").
		Join("roles", "roles.id", "=", "users.role_id").
		Where("roles.name", "=", models.RoleMahasiswa).
		Count(r)
	totalClasses, _ := db.Table("classes").Count(r)
	totalQuestions, _ := db.Table("questions").Where("is_active", "=", true).Count(r)
	totalExams, _ := db.Table("exams").Count(r)
	pendingEssays, _ := db.Table("exam_attempts").Where("status", "=", models.AttemptGradingPending).Count(r)

	examSQL := `
		select
			e.id, e.title, cr.name as course_name, e.exam_type, e.status,
			e.starts_at, e.ends_at, e.duration_minutes, e.min_submit_minutes, e.package_count,
			(select count(*) from exam_questions eq where eq.exam_id = e.id) as question_count,
			(select count(*) from exam_attempts ea where ea.exam_id = e.id) as attempt_count
		from exams e
		join courses cr on cr.id = e.course_id
		where 1=1
	`
	var args []any
	if lecturerScope > 0 {
		examSQL += " and (cr.lecturer_id = ? or e.created_by = ?)"
		args = append(args, lecturerScope, lecturerScope)
	}
	examSQL += " order by e.created_at desc limit 8"
	recentExams, _ := db.Select[ExamCardItem](r, examSQL, args...)
	if recentExams == nil {
		recentExams = []ExamCardItem{}
	}

	analytics, _ := actions.ComputeScoreAnalytics(r, actions.AnalyticsFilter{}, lecturerScope)
	if analytics == nil {
		analytics = &actions.AnalyticsDashboardData{}
	}

	recentAttempts := analytics.Individuals
	if len(recentAttempts) > 6 {
		recentAttempts = recentAttempts[:6]
	}

	return inertia.Render("Dashboard", inertia.Props{
		"stats": map[string]any{
			"total_students":  totalStudents,
			"total_classes":   totalClasses,
			"total_questions": totalQuestions,
			"total_exams":     totalExams,
			"pending_essays":  pendingEssays,
			"average_score":   analytics.KPI.AverageScore,
			"pass_rate":       analytics.KPI.PassRate,
			"total_submitted": analytics.KPI.TotalSubmitted,
			"passed_count":    analytics.KPI.PassedCount,
			"failed_count":    analytics.KPI.FailedCount,
			"in_progress":     analytics.KPI.InProgress,
		},
		"recentExams":        recentExams,
		"recentAttempts":     recentAttempts,
		"classComparisons":   analytics.ClassComparisons,
		"packageComparisons": analytics.PackageComparisons,
		"histogram":          analytics.Histogram,
	})
}

func renderStudentDashboard(r *web.Request, user *models.User) *web.Response {
	var exams []ExamCardItem
	if user.ClassID != nil {
		exams, _ = db.Select[ExamCardItem](r, `
			select
				e.id, e.title, cr.name as course_name, e.exam_type, e.status,
				e.starts_at, e.ends_at, e.duration_minutes, e.min_submit_minutes, e.package_count,
				(select count(*) from exam_questions eq where eq.exam_id = e.id) as question_count,
				0 as attempt_count,
				ea.status as attempt_status,
				ea.id as attempt_id,
				ea.final_score,
				ep.label as package_label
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
		exams = []ExamCardItem{}
	}

	completed := 0
	inProgress := 0
	pending := 0
	sumScore := 0.0
	scoreCount := 0
	for _, ex := range exams {
		if ex.AttemptStatus == nil {
			pending++
		} else if *ex.AttemptStatus == models.AttemptInProgress {
			inProgress++
		} else {
			completed++
			if ex.FinalScore != nil {
				sumScore += *ex.FinalScore
				scoreCount++
			}
		}
	}
	avg := 0.0
	if scoreCount > 0 {
		avg = sumScore / float64(scoreCount)
	}

	return inertia.Render("Dashboard", inertia.Props{
		"stats": map[string]any{
			"total_exams":    len(exams),
			"pending_exams":  pending,
			"in_progress":    inProgress,
			"completed":      completed,
			"average_score":  avg,
		},
		"studentExams": exams,
	})
}
