package questionmedia

import (
	"net/http"

	"go.laravel.com/auth"
	"go.laravel.com/model"
	"go.laravel.com/storage"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

type MediaUploadForm struct {
	Image *web.Upload `json:"image"`
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsStaff()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[MediaUploadForm]()
	if err != nil {
		return web.JSON(map[string]any{"error": "Gagal membaca unggahan gambar: " + err.Error()}).WithStatus(http.StatusUnprocessableEntity)
	}
	if form.Image == nil {
		return web.JSON(map[string]any{"error": "File gambar wajib dipilih."}).WithStatus(http.StatusUnprocessableEntity)
	}
	media, err := actions.StoreQuestionMediaUpload(r, models.CurrentUser(r).ID, form.Image)
	if err != nil {
		return web.JSON(map[string]any{"error": err.Error()}).WithStatus(http.StatusUnprocessableEntity)
	}
	return web.JSON(map[string]any{
		"uuid":          media.UUID,
		"original_name": media.OriginalName,
		"mime_type":     media.MimeType,
		"url":           "/media/questions/" + media.UUID,
	})
}

func Show(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	if user == nil {
		return web.Abort(http.StatusUnauthorized)
	}
	uid := r.PathValue("uuid")
	media, err := model.Query[models.QuestionMedia]().Where("uuid", "=", uid).First(r)
	if err != nil {
		return web.Abort(http.StatusNotFound)
	}

	return web.DiskFile(storage.From(r), media.StoragePath).
		WithHeader("Content-Type", media.MimeType).
		WithHeader("Cache-Control", "private, max-age=3600").
		WithHeader("X-Content-Type-Options", "nosniff")
}
