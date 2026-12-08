package exampackages

import (
	"fmt"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type StatusPayload struct {
	Status string `json:"status"`
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	exam, err := model.FromRoute[models.Exam](r, "exam")
	if err != nil {
		return web.Fail(err)
	}
	course, _ := model.Find[models.Course](r, exam.CourseID)
	eqs, _ := model.Query[models.ExamQuestion]().Where("exam_id", "=", exam.ID).OrderBy("order_index").Get(r)
	pkgs, _ := model.Query[models.ExamPackage]().Where("exam_id", "=", exam.ID).OrderBy("code").Get(r)
	hasAttempts, _ := db.Table("exam_attempts").Where("exam_id", "=", exam.ID).Exists(r)

	type pkgPreview struct {
		ID        int64                        `json:"id"`
		Code      string                       `json:"code"`
		Label     string                       `json:"label"`
		Seed      int64                        `json:"seed"`
		Questions []actions.PackagePreviewItem `json:"questions"`
	}
	previews := make([]pkgPreview, 0, len(pkgs))
	for _, p := range pkgs {
		previews = append(previews, pkgPreview{
			ID:        p.ID,
			Code:      p.Code,
			Label:     p.Label,
			Seed:      p.Seed,
			Questions: actions.BuildPackagePreview(eqs, p),
		})
	}

	type classRow struct {
		ID                  int64   `json:"id"`
		Code                string  `json:"code"`
		Name                string  `json:"name"`
		AssignedPackageCode *string `json:"assigned_package_code"`
	}
	classes, _ := db.Select[classRow](r, `
		select c.id, c.code, c.name, ec.assigned_package_code
		from exam_classes ec
		join classes c on c.id = ec.class_id
		where ec.exam_id = ?
		order by c.code asc
	`, exam.ID)

	return inertia.Render("Exams/Packages", inertia.Props{
		"exam":        exam,
		"course":      course,
		"classes":     classes,
		"packages":    previews,
		"hasAttempts": hasAttempts,
	})
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	exam, err := model.FromRoute[models.Exam](r, "exam")
	if err != nil {
		return web.Fail(err)
	}
	pkgs, err := actions.GenerateExamPackages(r, &exam, 0)
	if err != nil {
		inertia.Flash(r, "error", err.Error())
		return web.RedirectRoute("exams.packages", "exam", &exam)
	}
	inertia.Flash(r, "success", fmt.Sprintf("%d paket ujian berhasil di-generate ulang dengan urutan soal dan opsi baru.", len(pkgs)))
	return web.RedirectRoute("exams.packages", "exam", &exam)
}

func UpdateStatus(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	exam, err := model.FromRoute[models.Exam](r, "exam")
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[StatusPayload]()
	if err != nil {
		return web.Fail(err)
	}
	switch form.Status {
	case models.ExamStatusDraft, models.ExamStatusPublished, models.ExamStatusClosed, models.ExamStatusArchived:
		exam.Status = form.Status
		if err := model.Save(r, &exam); err != nil {
			return web.Fail(err)
		}
		inertia.Flash(r, "success", "Status ujian diperbarui menjadi "+form.Status+".")
	default:
		inertia.Flash(r, "error", "Status ujian tidak valid.")
	}
	return web.RedirectRoute("exams.packages", "exam", &exam)
}
