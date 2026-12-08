package studentimports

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

type ImportUploadForm struct {
	ClassID        string      `json:"class_id"`
	DuplicateMode  string      `json:"duplicate_mode"`
	PasswordPolicy string      `json:"password_policy"`
	File           *web.Upload `json:"file"`
}

func Create(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}
	classes, _ := model.Query[models.Class]().OrderBy("code").Get(r)
	return inertia.Render("Classes/ImportStudents", inertia.Props{
		"classes": classes,
	})
}

func Template(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}
	sampleCode := "TI-2024-A"
	if first, err := model.Query[models.Class]().OrderBy("code").First(r); err == nil {
		sampleCode = first.Code
	}
	data, err := actions.BuildStudentTemplateXLSX(sampleCode)
	if err != nil {
		return web.Fail(err)
	}
	return web.Attachment("template_import_mahasiswa.xlsx", bytes.NewReader(data)).
		WithHeader("Content-Type", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")
}

func Preview(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[ImportUploadForm]()
	if err != nil {
		return web.JSON(map[string]any{"error": "Gagal membaca form unggahan: " + err.Error()}).WithStatus(http.StatusUnprocessableEntity)
	}
	if form.File == nil {
		return web.JSON(map[string]any{"error": "File Excel (.xlsx) wajib diunggah."}).WithStatus(http.StatusUnprocessableEntity)
	}
	classID, _ := strconv.ParseInt(strings.TrimSpace(form.ClassID), 10, 64)

	f, err := form.File.Open()
	if err != nil {
		return web.JSON(map[string]any{"error": "Gagal membaca file unggahan."}).WithStatus(http.StatusUnprocessableEntity)
	}
	raw, err := io.ReadAll(io.LimitReader(f, 10<<20))
	_ = f.Close()
	if err != nil {
		return web.JSON(map[string]any{"error": "Gagal membaca isi file."}).WithStatus(http.StatusUnprocessableEntity)
	}

	preview, err := actions.PreviewStudentXLSX(r, raw, classID)
	if err != nil {
		return web.JSON(map[string]any{"error": err.Error()}).WithStatus(http.StatusUnprocessableEntity)
	}
	return web.JSON(preview)
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[ImportUploadForm]()
	if err != nil {
		return web.JSON(map[string]any{"error": "Gagal membaca form unggahan: " + err.Error()}).WithStatus(http.StatusUnprocessableEntity)
	}
	if form.File == nil {
		return web.JSON(map[string]any{"error": "File Excel (.xlsx) wajib diunggah."}).WithStatus(http.StatusUnprocessableEntity)
	}
	classID, _ := strconv.ParseInt(strings.TrimSpace(form.ClassID), 10, 64)

	f, err := form.File.Open()
	if err != nil {
		return web.JSON(map[string]any{"error": "Gagal membuka file unggahan."}).WithStatus(http.StatusUnprocessableEntity)
	}
	raw, err := io.ReadAll(io.LimitReader(f, 10<<20))
	_ = f.Close()
	if err != nil {
		return web.JSON(map[string]any{"error": "Gagal membaca isi file."}).WithStatus(http.StatusUnprocessableEntity)
	}

	res, err := actions.CommitStudentXLSX(r, raw, classID, form.DuplicateMode, form.PasswordPolicy)
	if err != nil {
		return web.JSON(map[string]any{"error": err.Error()}).WithStatus(http.StatusUnprocessableEntity)
	}
	return web.JSON(res)
}
