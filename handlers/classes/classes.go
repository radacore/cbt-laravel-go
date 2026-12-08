package classes

import (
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

type ClassRow struct {
	ID           int64   `json:"id"`
	Code         string  `json:"code"`
	Name         string  `json:"name"`
	Prodi        string  `json:"prodi"`
	AcademicYear string  `json:"academic_year"`
	Semester     string  `json:"semester"`
	AdvisorID    *int64  `json:"advisor_id"`
	AdvisorName  *string `json:"advisor_name"`
	StudentCount int64   `json:"student_count"`
	CourseCount  int64   `json:"course_count"`
}

type LecturerOption struct {
	ID          int64  `json:"id"`
	NamaLengkap string `json:"nama_lengkap"`
	Username    string `json:"username"`
}

type ClassCourseRow struct {
	CourseID     int64   `json:"course_id"`
	CourseCode   string  `json:"course_code"`
	CourseName   string  `json:"course_name"`
	LecturerID   *int64  `json:"lecturer_id"`
	LecturerName *string `json:"lecturer_name"`
}

type ClassStudentRow struct {
	ID          int64   `json:"id"`
	Username    string  `json:"username"`
	NamaLengkap string  `json:"nama_lengkap"`
	Email       *string `json:"email"`
	IsActive    bool    `json:"is_active"`
}

type ClassForm struct {
	Code         string `json:"code"`
	Name         string `json:"name"`
	Prodi        string `json:"prodi"`
	AcademicYear string `json:"academic_year"`
	Semester     string `json:"semester"`
	AdvisorID    *int64 `json:"advisor_id"`
}

func (f *ClassForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Code, rule.Required, rule.Max(30)),
		rule.Field(&f.Name, rule.Required, rule.Max(120)),
		rule.Field(&f.Prodi, rule.Required, rule.Max(120)),
		rule.Field(&f.AcademicYear, rule.Required, rule.Max(20)),
		rule.Field(&f.Semester, rule.Required, rule.Max(20)),
	)
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}

	rows, err := db.Select[ClassRow](r, `
		select
			c.id, c.code, c.name, c.prodi, c.academic_year, c.semester,
			c.advisor_id, adv.nama_lengkap as advisor_name,
			(select count(*) from users u join roles rl on rl.id = u.role_id and rl.name = 'mahasiswa' where u.class_id = c.id) as student_count,
			(select count(*) from course_classes cc where cc.class_id = c.id) as course_count
		from classes c
		left join users adv on adv.id = c.advisor_id
		order by c.academic_year desc, c.code asc
	`)
	if err != nil {
		return web.Fail(err)
	}
	if rows == nil {
		rows = []ClassRow{}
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

	return inertia.Render("Classes/Index", inertia.Props{
		"classes":   rows,
		"lecturers": lecturers,
	})
}

func Show(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}

	cls, err := model.FromRoute[models.Class](r, "class")
	if err != nil {
		return web.Fail(err)
	}

	var advisorName *string
	if cls.AdvisorID != nil {
		if adv, err := model.Find[models.User](r, *cls.AdvisorID); err == nil {
			n := adv.NamaLengkap
			advisorName = &n
		}
	}

	courses, _ := db.Select[ClassCourseRow](r, `
		select
			cr.id as course_id,
			cr.code as course_code,
			cr.name as course_name,
			coalesce(cc.lecturer_id, cr.lecturer_id) as lecturer_id,
			u.nama_lengkap as lecturer_name
		from course_classes cc
		join courses cr on cr.id = cc.course_id
		left join users u on u.id = coalesce(cc.lecturer_id, cr.lecturer_id)
		where cc.class_id = ?
		order by cr.code asc
	`, cls.ID)
	if courses == nil {
		courses = []ClassCourseRow{}
	}

	students, err := db.Select[ClassStudentRow](r, `
		select u.id, u.username, u.nama_lengkap, u.email, u.is_active
		from users u
		join roles rl on rl.id = u.role_id and rl.name = 'mahasiswa'
		where u.class_id = ?
		order by u.username asc
	`, cls.ID)
	if err != nil {
		return web.Fail(err)
	}
	if students == nil {
		students = []ClassStudentRow{}
	}

	return inertia.Render("Classes/Show", inertia.Props{
		"classItem": map[string]any{
			"id":            cls.ID,
			"code":          cls.Code,
			"name":          cls.Name,
			"prodi":         cls.Prodi,
			"academic_year": cls.AcademicYear,
			"semester":      cls.Semester,
			"advisor_id":    cls.AdvisorID,
			"advisor_name":  advisorName,
		},
		"courses":  courses,
		"students": students,
	})
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}

	form, err := r.Validate[ClassForm]()
	if err != nil {
		return web.Fail(err)
	}

	cls := models.Class{
		Code:         strings.ToUpper(strings.TrimSpace(form.Code)),
		Name:         strings.TrimSpace(form.Name),
		Prodi:        strings.TrimSpace(form.Prodi),
		AcademicYear: strings.TrimSpace(form.AcademicYear),
		Semester:     strings.TrimSpace(form.Semester),
		AdvisorID:    form.AdvisorID,
	}
	if err := model.Create(r, &cls); err != nil {
		if db.IsUniqueViolation(err) {
			return web.Invalid("code", "Kode kelas sudah digunakan.")
		}
		return web.Fail(err)
	}

	inertia.Flash(r, "success", "Kelas baru berhasil ditambahkan.")
	return web.RedirectRoute("classes.index")
}

func Update(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}

	cls, err := model.FromRoute[models.Class](r, "class")
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[ClassForm]()
	if err != nil {
		return web.Fail(err)
	}

	cls.Code = strings.ToUpper(strings.TrimSpace(form.Code))
	cls.Name = strings.TrimSpace(form.Name)
	cls.Prodi = strings.TrimSpace(form.Prodi)
	cls.AcademicYear = strings.TrimSpace(form.AcademicYear)
	cls.Semester = strings.TrimSpace(form.Semester)
	cls.AdvisorID = form.AdvisorID
	if err := model.Save(r, &cls); err != nil {
		if db.IsUniqueViolation(err) {
			return web.Invalid("code", "Kode kelas sudah digunakan.")
		}
		return web.Fail(err)
	}

	inertia.Flash(r, "success", "Data kelas berhasil diperbarui.")
	return web.RedirectRoute("classes.index")
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}

	cls, err := model.FromRoute[models.Class](r, "class")
	if err != nil {
		return web.Fail(err)
	}
	if err := model.Delete(r, &cls); err != nil {
		return web.Fail(err)
	}

	inertia.Flash(r, "success", "Kelas berhasil dihapus.")
	return web.RedirectRoute("classes.index")
}
