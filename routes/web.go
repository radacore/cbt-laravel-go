package routes

import (
	"net/http"

	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/routing"
	"go.laravel.com/web"

	"app/handlers/analytics"
	"app/handlers/attempts"
	"app/handlers/classes"
	"app/handlers/courses"
	"app/handlers/dashboard"
	"app/handlers/exammonitors"
	"app/handlers/exampackages"
	"app/handlers/exams"
	"app/handlers/gradings"
	"app/handlers/notifications"
	"app/handlers/questionimports"
	"app/handlers/questionmedia"
	"app/handlers/questions"
	"app/handlers/sessions"
	"app/handlers/studentimports"
	"app/handlers/users"
)

func Web(route *routing.Router, cfg *config.Config) {
	route.Get("/", func(r *web.Request) *web.Response {
		if auth.Check(r) {
			return web.RedirectRoute("dashboard")
		}
		return web.RedirectRoute("login")
	})

	route.Middleware(auth.RedirectIfAuthenticated{}).Group(func(route *routing.Router) {
		route.Get("/login", sessions.Create).Name("login")
		route.Post("/login", sessions.Store)
	})

	route.Middleware(auth.Authenticate{}).Group(func(route *routing.Router) {
		route.Post("/logout", sessions.Destroy).Name("logout")
		route.Get("/dashboard", dashboard.Show).Name("dashboard")

		// Master Classes & Student XLSX Import
		route.Get("/classes", classes.Index).Name("classes.index")
		route.Post("/classes", classes.Store).Name("classes.store")
		route.Get("/classes/{class}", classes.Show).Name("classes.show")
		route.Put("/classes/{class}", classes.Update).Name("classes.update")
		route.Delete("/classes/{class}", classes.Destroy).Name("classes.destroy")

		route.Get("/students/import", studentimports.Create).Name("students.import")
		route.Get("/students/import/template", studentimports.Template).Name("students.import.template")
		route.Post("/students/import/preview", studentimports.Preview).Name("students.import.preview")
		route.Post("/students/import", studentimports.Store).Name("students.import.store")

		// Courses & Users
		route.Get("/courses", courses.Index).Name("courses.index")
		route.Post("/courses", courses.Store).Name("courses.store")
		route.Put("/courses/{course}", courses.Update).Name("courses.update")
		route.Delete("/courses/{course}", courses.Destroy).Name("courses.destroy")

		route.Get("/users", users.Index).Name("users.index")
		route.Get("/users/create", users.Create).Name("users.create")
		route.Post("/users", users.Store).Name("users.store")
		route.Post("/users/bulk-delete", users.BulkDestroy).Name("users.bulkDestroy")
		route.Get("/users/{user}/edit", users.Edit).Name("users.edit")
		route.Put("/users/{user}", users.Update).Name("users.update")
		route.Delete("/users/{user}", users.Destroy).Name("users.destroy")

		// Question Bank (Single + Bulk XLSX/ZIP + Private Image Media)
		route.Get("/questions", questions.Index).Name("questions.index")
		route.Get("/questions/create", questions.Create).Name("questions.create")
		route.Post("/questions", questions.Store).Name("questions.store")
		route.Get("/questions/{question}/edit", questions.Edit).Name("questions.edit")
		route.Put("/questions/{question}", questions.Update).Name("questions.update")
		route.Delete("/questions/{question}", questions.Destroy).Name("questions.destroy")

		route.Get("/questions/import", questionimports.Create).Name("questions.import")
		route.Get("/questions/import/template", questionimports.Template).Name("questions.import.template")
		route.Post("/questions/import/preview", questionimports.Preview).Name("questions.import.preview")
		route.Post("/questions/import", questionimports.Store).Name("questions.import.store")

		route.Post("/media/questions", questionmedia.Store).Name("questions.media.store")
		route.Get("/media/questions/{uuid}", questionmedia.Show).Name("questions.media.show")

		// Exams, Auto-Packages (Paket A/B/C...), & Live Monitor
		route.Get("/exams", exams.Index).Name("exams.index")
		route.Get("/exams/create", exams.Create).Name("exams.create")
		route.Post("/exams", exams.Store).Name("exams.store")
		route.Get("/exams/{exam}/edit", exams.Edit).Name("exams.edit")
		route.Put("/exams/{exam}", exams.Update).Name("exams.update")
		route.Delete("/exams/{exam}", exams.Destroy).Name("exams.destroy")

		route.Get("/exams/{exam}/packages", exampackages.Index).Name("exams.packages")
		route.Post("/exams/{exam}/packages/regenerate", exampackages.Store).Name("exams.packages.regenerate")
		route.Post("/exams/{exam}/status", exampackages.UpdateStatus).Name("exams.status")

		route.Get("/exams/{exam}/monitor", exammonitors.Show).Name("exams.monitor")
		route.Post("/monitor/attempts/{attempt}", exammonitors.Update).Name("exams.monitor.action")

		// Student Portal & Exam Runner
		route.Get("/student/exams", attempts.Index).Name("student.exams.index")
		route.Get("/student/exams/{exam}", attempts.Lobby).Name("student.exams.lobby")
		route.Post("/student/exams/{exam}/start", attempts.Start).Name("student.exams.start")
		route.Get("/attempts/{attempt}", attempts.Show).Name("attempts.show")
		route.Put("/attempts/{attempt}/answer", attempts.SaveAnswer).Name("attempts.answer")
		route.Post("/attempts/{attempt}/violation", attempts.LogViolation).Name("attempts.violation")
		route.Post("/attempts/{attempt}/submit", attempts.Submit).Name("attempts.submit")
		route.Get("/attempts/{attempt}/result", attempts.Result).Name("attempts.result")

		// Essay Grading & Superadmin/Dosen Score Analytics
		route.Get("/grading", gradings.Index).Name("grading.index")
		route.Post("/grading/answers/{answer}", gradings.Update).Name("grading.update")

		route.Get("/analytics", analytics.Index).Name("analytics.index")
		route.Get("/analytics/export", analytics.Export).Name("analytics.export")
		route.Get("/analytics/attempts/{attempt}", analytics.Show).Name("analytics.attempt")

		// Internal Notifications
		route.Get("/notifications", notifications.Index).Name("notifications.index")
		route.Post("/notifications/read-all", notifications.MarkAll).Name("notifications.markAll")
		route.Post("/notifications/{notification}/read", notifications.Update).Name("notifications.read")
	})

	route.Fallback(func(*web.Request) *web.Response {
		return web.Abort(http.StatusNotFound)
	})
}
