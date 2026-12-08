package courses

import (
	"context"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
)

type CourseClassAssignmentRow struct {
	CourseID           int64   `json:"course_id"`
	ClassID            int64   `json:"class_id"`
	ClassCode          string  `json:"class_code"`
	ClassName          string  `json:"class_name"`
	LecturerID         *int64  `json:"lecturer_id"`
	OverrideLecturerID *int64  `json:"override_lecturer_id"`
	LecturerName       *string `json:"lecturer_name"`
}

type CourseRow struct {
	ID               int64                      `json:"id"`
	Code             string                     `json:"code"`
	Name             string                     `json:"name"`
	LecturerID       *int64                     `json:"lecturer_id"`
	LecturerName     *string                    `json:"lecturer_name"`
	QuestionCount    int64                      `json:"question_count"`
	ExamCount        int64                      `json:"exam_count"`
	ClassAssignments []CourseClassAssignmentRow `json:"class_assignments"`
}

type LecturerOption struct {
	ID          int64  `json:"id"`
	NamaLengkap string `json:"nama_lengkap"`
	Username    string `json:"username"`
}

type ClassOption struct {
	ID    int64  `json:"id"`
	Code  string `json:"code"`
	Name  string `json:"name"`
	Prodi string `json:"prodi"`
}

type ClassAssignmentInput struct {
	ClassID    int64  `json:"class_id"`
	LecturerID *int64 `json:"lecturer_id"`
}

type CourseForm struct {
	Code             string                 `json:"code"`
	Name             string                 `json:"name"`
	LecturerID       *int64                 `json:"lecturer_id"`
	ClassAssignments []ClassAssignmentInput `json:"class_assignments"`
}

func (f *CourseForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Code, rule.Required, rule.Max(30)),
		rule.Field(&f.Name, rule.Required, rule.Max(150)),
	)
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}

	rows, err := db.Select[CourseRow](r, `
		select
			c.id, c.code, c.name, c.lecturer_id,
			u.nama_lengkap as lecturer_name,
			(select count(*) from questions q where q.course_id = c.id and q.is_active = true) as question_count,
			(select count(*) from exams e where e.course_id = c.id) as exam_count
		from courses c
		left join users u on u.id = c.lecturer_id
		order by c.code asc
	`)
	if err != nil {
		return web.Fail(err)
	}
	if rows == nil {
		rows = []CourseRow{}
	}

	assignments, _ := db.Select[CourseClassAssignmentRow](r, `
		select
			cc.course_id,
			cc.class_id,
			cl.code as class_code,
			cl.name as class_name,
			coalesce(cc.lecturer_id, cr.lecturer_id) as lecturer_id,
			cc.lecturer_id as override_lecturer_id,
			u.nama_lengkap as lecturer_name
		from course_classes cc
		join courses cr on cr.id = cc.course_id
		join classes cl on cl.id = cc.class_id
		left join users u on u.id = coalesce(cc.lecturer_id, cr.lecturer_id)
		order by cl.code asc
	`)
	assignByCourse := map[int64][]CourseClassAssignmentRow{}
	for _, a := range assignments {
		assignByCourse[a.CourseID] = append(assignByCourse[a.CourseID], a)
	}
	for i := range rows {
		list := assignByCourse[rows[i].ID]
		if list == nil {
			list = []CourseClassAssignmentRow{}
		}
		rows[i].ClassAssignments = list
	}

	lecturers, _ := db.Select[LecturerOption](r, `
		select u.id, u.nama_lengkap, u.username
		from users u
		join roles rl on rl.id = u.role_id and rl.name in ('dosen', 'superadmin')
		where u.is_active = true
		order by u.nama_lengkap asc
	`)
	if lecturers == nil {
		lecturers = []LecturerOption{}
	}

	classes, _ := db.Select[ClassOption](r, `
		select id, code, name, prodi
		from classes
		order by code asc
	`)
	if classes == nil {
		classes = []ClassOption{}
	}

	return inertia.Render("Courses/Index", inertia.Props{
		"courses":   rows,
		"lecturers": lecturers,
		"classes":   classes,
	})
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[CourseForm]()
	if err != nil {
		return web.Fail(err)
	}
	if len(form.ClassAssignments) == 0 {
		inertia.Flash(r, "error", "Pilih minimal 1 kelas terlebih dahulu saat membuat mata kuliah.")
		return web.Invalid("class_assignments", "Pilih minimal 1 kelas terlebih dahulu.")
	}

	err = db.Transaction(r, func(tx context.Context) error {
		c := models.Course{
			Code:       strings.ToUpper(strings.TrimSpace(form.Code)),
			Name:       strings.TrimSpace(form.Name),
			LecturerID: form.LecturerID,
		}
		if err := model.Create(tx, &c); err != nil {
			return err
		}
		return syncCourseClasses(tx, c.ID, form.LecturerID, form.ClassAssignments)
	})
	if err != nil {
		if db.IsUniqueViolation(err) {
			return web.Invalid("code", "Kode mata kuliah sudah digunakan.")
		}
		return web.Fail(err)
	}

	inertia.Flash(r, "success", "Mata kuliah beserta kelas & dosen pengampunya berhasil ditambahkan.")
	return web.RedirectRoute("courses.index")
}

func Update(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}

	c, err := model.FromRoute[models.Course](r, "course")
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[CourseForm]()
	if err != nil {
		return web.Fail(err)
	}
	if len(form.ClassAssignments) == 0 {
		inertia.Flash(r, "error", "Mata kuliah wajib terhubung minimal ke 1 kelas.")
		return web.Invalid("class_assignments", "Pilih minimal 1 kelas.")
	}

	err = db.Transaction(r, func(tx context.Context) error {
		c.Code = strings.ToUpper(strings.TrimSpace(form.Code))
		c.Name = strings.TrimSpace(form.Name)
		c.LecturerID = form.LecturerID
		if err := model.Save(tx, &c); err != nil {
			return err
		}
		return syncCourseClasses(tx, c.ID, form.LecturerID, form.ClassAssignments)
	})
	if err != nil {
		if db.IsUniqueViolation(err) {
			return web.Invalid("code", "Kode mata kuliah sudah digunakan.")
		}
		return web.Fail(err)
	}

	inertia.Flash(r, "success", "Mata kuliah dan daftar kelas pengampunya berhasil diperbarui.")
	return web.RedirectRoute("courses.index")
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}

	c, err := model.FromRoute[models.Course](r, "course")
	if err != nil {
		return web.Fail(err)
	}
	if err := model.Delete(r, &c); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "success", "Mata kuliah berhasil dihapus.")
	return web.RedirectRoute("courses.index")
}

func syncCourseClasses(tx context.Context, courseID int64, defaultLecturerID *int64, inputs []ClassAssignmentInput) error {
	if _, err := db.Table("course_classes").Where("course_id", "=", courseID).Delete(tx); err != nil {
		return err
	}
	seen := map[int64]bool{}
	for _, in := range inputs {
		if in.ClassID <= 0 || seen[in.ClassID] {
			continue
		}
		seen[in.ClassID] = true
		cc := models.CourseClass{
			CourseID:   courseID,
			ClassID:    in.ClassID,
			LecturerID: in.LecturerID,
		}
		if err := model.Create(tx, &cc); err != nil {
			return err
		}
	}
	return nil
}
