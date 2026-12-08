package actions

import (
	"context"
	"crypto/rand"
	"fmt"
	"math/big"
	"strings"

	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"

	"app/models"
)

type StudentImportRowPreview struct {
	RowNumber   int    `json:"row_number"`
	NIM         string `json:"nim"`
	NamaLengkap string `json:"nama_lengkap"`
	Email       string `json:"email"`
	KodeKelas   string `json:"kode_kelas"`
	Password    string `json:"password"`
	Status      string `json:"status"` // valid, duplicate, error
	Message     string `json:"message"`
}

type StudentImportPreview struct {
	TotalRows     int                       `json:"total_rows"`
	ValidCount    int                       `json:"valid_count"`
	DuplicateCount int                      `json:"duplicate_count"`
	ErrorCount    int                       `json:"error_count"`
	Rows          []StudentImportRowPreview `json:"rows"`
}

type StudentImportResult struct {
	CreatedCount int                       `json:"created_count"`
	UpdatedCount int                       `json:"updated_count"`
	SkippedCount int                       `json:"skipped_count"`
	ErrorCount   int                       `json:"error_count"`
	Credentials  []StudentCredentialOutput `json:"credentials"`
}

type StudentCredentialOutput struct {
	NIM         string `json:"nim"`
	NamaLengkap string `json:"nama_lengkap"`
	KodeKelas   string `json:"kode_kelas"`
	Password    string `json:"password"`
	Action      string `json:"action"`
}

func BuildStudentTemplateXLSX(sampleClassCode string) ([]byte, error) {
	if sampleClassCode == "" {
		sampleClassCode = "TI-2024-A"
	}
	rows := [][]string{
		{"nim", "nama_lengkap", "email", "kode_kelas", "password"},
		{"2024010101", "Andi Nurul Aini", "andi.aini@kampus.ac.id", sampleClassCode, ""},
		{"2024010102", "Muhammad Fajar Pratama", "fajar.pratama@kampus.ac.id", sampleClassCode, "Mhs#2024"},
		{"2024010103", "Siti Rahmawati", "siti.rahma@kampus.ac.id", sampleClassCode, ""},
	}
	return BuildXLSX([]XLSXSheet{{Name: "Mahasiswa", Rows: rows}})
}

func PreviewStudentXLSX(ctx context.Context, data []byte, targetClassID int64) (*StudentImportPreview, error) {
	sheets, err := ReadXLSXSheets(data)
	if err != nil {
		return nil, err
	}
	rows := sheets[0].Rows
	if len(rows) < 2 {
		return nil, fmt.Errorf("file Excel tidak memiliki baris data mahasiswa (minimal 1 baris header dan 1 baris data)")
	}

	classes, err := model.Query[models.Class]().Get(ctx)
	if err != nil {
		return nil, err
	}
	classByCode := make(map[string]models.Class, len(classes))
	classByID := make(map[int64]models.Class, len(classes))
	for _, c := range classes {
		classByCode[strings.ToUpper(strings.TrimSpace(c.Code))] = c
		classByID[c.ID] = c
	}

	existingUsers, err := db.Select[struct {
		Username string
	}](ctx, "select lower(username) as username from users")
	if err != nil {
		return nil, err
	}
	existingMap := make(map[string]bool, len(existingUsers))
	for _, u := range existingUsers {
		existingMap[u.Username] = true
	}

	headers := mapHeaders(rows[0])
	preview := &StudentImportPreview{}
	seenNIM := map[string]bool{}

	for i := 1; i < len(rows); i++ {
		r := rows[i]
		if isRowEmpty(r) {
			continue
		}
		preview.TotalRows++

		nim := strings.TrimSpace(cellByHeader(r, headers, "nim", "username", "stambuk"))
		nama := strings.TrimSpace(cellByHeader(r, headers, "nama_lengkap", "nama", "name"))
		email := strings.TrimSpace(cellByHeader(r, headers, "email"))
		kodeKelas := strings.ToUpper(strings.TrimSpace(cellByHeader(r, headers, "kode_kelas", "kelas", "class_code")))
		pass := strings.TrimSpace(cellByHeader(r, headers, "password", "password_awal"))

		if kodeKelas == "" && targetClassID > 0 {
			if cls, ok := classByID[targetClassID]; ok {
				kodeKelas = cls.Code
			}
		}

		item := StudentImportRowPreview{
			RowNumber:   i + 1,
			NIM:         nim,
			NamaLengkap: nama,
			Email:       email,
			KodeKelas:   kodeKelas,
			Password:    pass,
			Status:      "valid",
			Message:     "Siap diimpor",
		}

		switch {
		case nim == "" || len(nim) < 3:
			item.Status = "error"
			item.Message = "NIM wajib diisi (minimal 3 karakter)"
			preview.ErrorCount++
		case nama == "" || len(nama) < 2:
			item.Status = "error"
			item.Message = "Nama lengkap wajib diisi"
			preview.ErrorCount++
		case email != "" && (!strings.Contains(email, "@") || !strings.Contains(email, ".")):
			item.Status = "error"
			item.Message = "Format email tidak valid"
			preview.ErrorCount++
		case kodeKelas == "":
			item.Status = "error"
			item.Message = "Kode kelas kosong dan kelas target belum dipilih"
			preview.ErrorCount++
		case func() bool { _, ok := classByCode[kodeKelas]; return !ok }():
			item.Status = "error"
			item.Message = fmt.Sprintf("Kode kelas %q belum terdaftar di Master Kelas", kodeKelas)
			preview.ErrorCount++
		case seenNIM[strings.ToLower(nim)]:
			item.Status = "error"
			item.Message = "NIM duplikat di dalam file Excel ini"
			preview.ErrorCount++
		case existingMap[strings.ToLower(nim)]:
			item.Status = "duplicate"
			item.Message = "NIM sudah terdaftar (akan dilewati atau diperbarui sesuai mode)"
			preview.DuplicateCount++
		default:
			preview.ValidCount++
		}

		if nim != "" {
			seenNIM[strings.ToLower(nim)] = true
		}
		preview.Rows = append(preview.Rows, item)
	}

	return preview, nil
}

func CommitStudentXLSX(ctx context.Context, data []byte, targetClassID int64, duplicateMode, passwordPolicy string) (*StudentImportResult, error) {
	preview, err := PreviewStudentXLSX(ctx, data, targetClassID)
	if err != nil {
		return nil, err
	}

	role, err := model.Query[models.Role]().Where("name", "=", models.RoleMahasiswa).First(ctx)
	if err != nil {
		return nil, fmt.Errorf("find mahasiswa role: %w", err)
	}

	classes, err := model.Query[models.Class]().Get(ctx)
	if err != nil {
		return nil, err
	}
	classByCode := make(map[string]models.Class, len(classes))
	for _, c := range classes {
		classByCode[strings.ToUpper(strings.TrimSpace(c.Code))] = c
	}

	res := &StudentImportResult{}
	err = db.Transaction(ctx, func(tx context.Context) error {
		for _, row := range preview.Rows {
			if row.Status == "error" {
				res.ErrorCount++
				continue
			}

			cls := classByCode[strings.ToUpper(row.KodeKelas)]
			username := strings.ToLower(strings.TrimSpace(row.NIM))

			if row.Status == "duplicate" {
				if duplicateMode != "update_class_and_profile" {
					res.SkippedCount++
					continue
				}
				existing, ferr := model.Query[models.User]().Where("username", "=", username).First(tx)
				if ferr != nil {
					res.SkippedCount++
					continue
				}
				classID := cls.ID
				existing.ClassID = &classID
				existing.NamaLengkap = row.NamaLengkap
				if row.Email != "" {
					em := row.Email
					existing.Email = &em
				}
				if err := model.Save(tx, &existing); err != nil {
					return err
				}
				res.UpdatedCount++
				res.Credentials = append(res.Credentials, StudentCredentialOutput{
					NIM:         row.NIM,
					NamaLengkap: row.NamaLengkap,
					KodeKelas:   cls.Code,
					Password:    "(tidak diubah)",
					Action:      "Diperbarui",
				})
				continue
			}

			plainPass := resolveImportPassword(row.NIM, row.Password, passwordPolicy)
			hashed, herr := hash.Make(tx, plainPass)
			if herr != nil {
				return herr
			}
			classID := cls.ID
			var emailPtr *string
			if row.Email != "" {
				em := row.Email
				emailPtr = &em
			}
			user := models.User{
				RoleID:      role.ID,
				ClassID:     &classID,
				Username:    username,
				Password:    hashed,
				NamaLengkap: row.NamaLengkap,
				Email:       emailPtr,
				IsActive:    true,
			}
			if err := model.Create(tx, &user); err != nil {
				return err
			}
			res.CreatedCount++
			res.Credentials = append(res.Credentials, StudentCredentialOutput{
				NIM:         row.NIM,
				NamaLengkap: row.NamaLengkap,
				KodeKelas:   cls.Code,
				Password:    plainPass,
				Action:      "Dibuat",
			})
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return res, nil
}

func resolveImportPassword(nim, excelPass, policy string) string {
	switch policy {
	case "random_8":
		if excelPass != "" {
			return excelPass
		}
		return randomPassword(8)
	case "same_as_nim":
		return nim
	default:
		if excelPass != "" {
			return excelPass
		}
		return nim
	}
}

func randomPassword(length int) string {
	const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789"
	out := make([]byte, length)
	for i := range out {
		n, _ := rand.Int(rand.Reader, big.NewInt(int64(len(chars))))
		out[i] = chars[n.Int64()]
	}
	return string(out)
}

func mapHeaders(row []string) map[string]int {
	m := make(map[string]int, len(row))
	for i, h := range row {
		key := strings.ToLower(strings.TrimSpace(strings.ReplaceAll(h, " ", "_")))
		if key != "" {
			m[key] = i
		}
	}
	return m
}

func cellByHeader(row []string, headers map[string]int, aliases ...string) string {
	for _, a := range aliases {
		if idx, ok := headers[a]; ok && idx < len(row) {
			return row[idx]
		}
	}
	return ""
}

func isRowEmpty(row []string) bool {
	for _, c := range row {
		if strings.TrimSpace(c) != "" {
			return false
		}
	}
	return true
}
