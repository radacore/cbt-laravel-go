package actions

import (
	"bytes"
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"path/filepath"
	"strings"

	"github.com/google/uuid"
	"go.laravel.com/model"
	"go.laravel.com/storage"
	"go.laravel.com/web"

	"app/models"
)

const MaxQuestionImageBytes = 5 << 20 // 5 MiB

var (
	ErrImageRequired = errors.New("file gambar wajib dipilih")
	ErrImageTooLarge = errors.New("ukuran gambar maksimal 5 MB")
	ErrImageInvalid  = errors.New("format gambar harus PNG, JPG, atau WEBP yang valid")
)

func DetectAllowedImageMime(data []byte, filename string) (string, string, error) {
	if len(data) == 0 || len(data) > MaxQuestionImageBytes {
		return "", "", ErrImageTooLarge
	}

	mime := http.DetectContentType(data)
	switch mime {
	case "image/png":
		return "image/png", ".png", nil
	case "image/jpeg":
		return "image/jpeg", ".jpg", nil
	case "image/webp":
		return "image/webp", ".webp", nil
	}

	// Allow controlled SVG generated for diagrams/seeder if valid XML SVG.
	ext := strings.ToLower(filepath.Ext(filename))
	trimmed := bytes.TrimSpace(data)
	if ext == ".svg" && (bytes.HasPrefix(trimmed, []byte("<svg")) || bytes.Contains(trimmed[:min(len(trimmed), 256)], []byte("<svg"))) {
		if bytes.Contains(bytes.ToLower(data), []byte("<script")) {
			return "", "", ErrImageInvalid
		}
		return "image/svg+xml", ".svg", nil
	}

	return "", "", ErrImageInvalid
}

func StoreQuestionMediaUpload(ctx context.Context, uploaderID int64, upload *web.Upload) (*models.QuestionMedia, error) {
	if upload == nil {
		return nil, ErrImageRequired
	}
	if upload.Size <= 0 || upload.Size > MaxQuestionImageBytes {
		return nil, ErrImageTooLarge
	}
	f, err := upload.Open()
	if err != nil {
		return nil, fmt.Errorf("open uploaded image: %w", err)
	}
	defer f.Close()

	data, err := io.ReadAll(io.LimitReader(f, MaxQuestionImageBytes+1))
	if err != nil {
		return nil, fmt.Errorf("read uploaded image: %w", err)
	}
	return StoreQuestionMediaBytes(ctx, uploaderID, upload.Name, data)
}

func StoreQuestionMediaBytes(ctx context.Context, uploaderID int64, originalName string, data []byte) (*models.QuestionMedia, error) {
	mime, ext, err := DetectAllowedImageMime(data, originalName)
	if err != nil {
		return nil, err
	}

	id := uuid.NewString()
	storagePath := "questions/" + id + ext
	if err := storage.From(ctx).Put(ctx, storagePath, data); err != nil {
		return nil, fmt.Errorf("store question image: %w", err)
	}

	rec := models.QuestionMedia{
		UUID:         id,
		UploadedBy:   uploaderID,
		StoragePath:  storagePath,
		OriginalName: filepath.Base(originalName),
		MimeType:     mime,
		SizeBytes:    len(data),
	}
	if err := model.Create(ctx, &rec); err != nil {
		_ = storage.Delete(ctx, storagePath)
		return nil, fmt.Errorf("create question_media record: %w", err)
	}
	return &rec, nil
}
