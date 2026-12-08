package questionimports

import (
	"bytes"
	"io"
	"net/http"
	"strconv"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type BulkQuestionForm struct {
	CourseID string      `json:"course_id"`
	File     *web.Upload `json:"file"`
}

func Create(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	user := models.CurrentUser(r)
	q := model.Query[models.Course]().OrderBy("code")
	if user.HasRole(r, models.RoleDosen) {
		q = q.Where("lecturer_id", "=", user.ID)
	}
	courses, _ := q.Get(r)
	return inertia.Render("Questions/BulkImport", inertia.Props{
		"courses": courses,
	})
}

func Template(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	data, err := actions.BuildQuestionTemplateXLSX()
	if err != nil {
		return web.Fail(err)
	}
	return web.Attachment("template_bank_soal_examsync.xlsx", bytes.NewReader(data)).
		WithHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
}

func Preview(r *web.Request) *web.Response {
	return handleImport(r, false)
}

func Store(r *web.Request) *web.Response {
	return handleImport(r, true)
}

func handleImport(r *web.Request, commit bool) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[BulkQuestionForm]()
	if err != nil {
		return web.JSON(map[string]any{"error": "Gagal membaca form unggahan: " + err.Error()}).WithStatus(http.StatusUnprocessableEntity)
	}
	if form.File == nil {
		return web.JSON(map[string]any{"error": "File .xlsx atau .zip wajib diunggah."}).WithStatus(http.StatusUnprocessableEntity)
	}
	courseID, _ := strconv.ParseInt(strings.TrimSpace(form.CourseID), 10, 64)
	if courseID <= 0 {
		return web.JSON(map[string]any{"error": "Mata kuliah tujuan wajib dipilih."}).WithStatus(http.StatusUnprocessableEntity)
	}

	f, err := form.File.Open()
	if err != nil {
		return web.JSON(map[string]any{"error": "Gagal membuka file."}).WithStatus(http.StatusUnprocessableEntity)
	}
	raw, err := io.ReadAll(io.LimitReader(f, 60<<20))
	_ = f.Close()
	if err != nil {
		return web.JSON(map[string]any{"error": "Gagal membaca file."}).WithStatus(http.StatusUnprocessableEntity)
	}

	res, err := actions.ImportQuestionsFromUpload(r, courseID, models.CurrentUser(r).ID, form.File.Name, raw, commit)
	if err != nil {
		return web.JSON(map[string]any{"error": err.Error()}).WithStatus(http.StatusUnprocessableEntity)
	}
	return web.JSON(res)
}
