package users

import (
	"context"
	"fmt"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"

	"app/models"
)

type UserRow struct {
	ID          int64   `json:"id"`
	RoleID      int64   `json:"role_id"`
	RoleName    string  `json:"role_name"`
	RoleLabel   string  `json:"role_label"`
	ClassID     *int64  `json:"class_id"`
	ClassCode   *string `json:"class_code"`
	ClassName   *string `json:"class_name"`
	Username    string  `json:"username"`
	NamaLengkap string  `json:"nama_lengkap"`
	Email       *string `json:"email"`
	IsActive    bool    `json:"is_active"`
}

type RoleSummary struct {
	ID        int64  `json:"id"`
	Name      string `json:"name"`
	Label     string `json:"label"`
	UserCount int64  `json:"user_count"`
}

type UserFilters struct {
	Tab     string `json:"tab"`
	Q       string `json:"q"`
	RoleID  int64  `json:"role_id"`
	ClassID int64  `json:"class_id"`
}

type BulkDeletePayload struct {
	IDs []int64 `json:"ids"`
}

type StoreUser struct {
	RoleID      int64   `json:"role_id"`
	ClassID     *int64  `json:"class_id"`
	Username    string  `json:"username" transform:"lowercase"`
	NamaLengkap string  `json:"nama_lengkap"`
	Email       *string `json:"email"`
	Password    string  `json:"password"`
}

func (f *StoreUser) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.RoleID, rule.Required, model.Exists[models.Role]("id")),
		rule.Field(&f.Username, rule.Required, rule.Min(3), rule.Max(60), model.Unique[models.User]()),
		rule.Field(&f.NamaLengkap, rule.Required, rule.Max(150)),
		rule.Field(&f.Email, rule.Email, rule.Max(150)),
		rule.Field(&f.Password, rule.Required, rule.Min(6)),
	)
}

type UpdateUser struct {
	RoleID      int64   `json:"role_id"`
	ClassID     *int64  `json:"class_id"`
	Username    string  `json:"username" transform:"lowercase"`
	NamaLengkap string  `json:"nama_lengkap"`
	Email       *string `json:"email"`
	Password    *string `json:"password"`
	IsActive    bool    `json:"is_active"`
}

func (f *UpdateUser) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.RoleID, rule.Required, model.Exists[models.Role]("id")),
		rule.Field(&f.Username, rule.Required, rule.Min(3), rule.Max(60)),
		rule.Field(&f.NamaLengkap, rule.Required, rule.Max(150)),
		rule.Field(&f.Email, rule.Email, rule.Max(150)),
		rule.Field(&f.Password, rule.Min(6)),
	)
}

func Index(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}

	filters, _ := r.Query[UserFilters]()
	tab := strings.ToLower(strings.TrimSpace(filters.Tab))
	if tab != "staff" {
		tab = "mahasiswa"
	}
	filters.Tab = tab
	q := strings.TrimSpace(filters.Q)

	sql := `
		select
			u.id, u.role_id, rl.name as role_name, rl.label as role_label,
			u.class_id, c.code as class_code, c.name as class_name,
			u.username, u.nama_lengkap, u.email, u.is_active
		from users u
		join roles rl on rl.id = u.role_id
		left join classes c on c.id = u.class_id
		where 1=1
	`
	var args []any

	if tab == "staff" {
		sql += " and rl.name in ('dosen', 'superadmin')"
		if filters.RoleID > 0 {
			sql += " and u.role_id = ?"
			args = append(args, filters.RoleID)
		}
	} else {
		sql += " and rl.name = 'mahasiswa'"
		if filters.ClassID > 0 {
			sql += " and u.class_id = ?"
			args = append(args, filters.ClassID)
		}
	}

	if q != "" {
		like := "%" + strings.ToLower(q) + "%"
		sql += " and (lower(u.username) like ? or lower(u.nama_lengkap) like ? or lower(coalesce(u.email, '')) like ? or lower(coalesce(c.code, '')) like ?)"
		args = append(args, like, like, like, like)
	}
	sql += " order by rl.id asc, c.code asc nulls last, u.username asc"

	rows, err := db.Select[UserRow](r, sql, args...)
	if err != nil {
		return web.Fail(err)
	}
	if rows == nil {
		rows = []UserRow{}
	}

	roles, _ := db.Select[RoleSummary](r, `
		select rl.id, rl.name, rl.label, count(u.id) as user_count
		from roles rl
		left join users u on u.role_id = rl.id
		group by rl.id, rl.name, rl.label
		order by rl.id asc
	`)
	classes, _ := model.Query[models.Class]().OrderBy("code").Get(r)

	var mhsCount, staffCount int64
	for _, rl := range roles {
		if rl.Name == models.RoleMahasiswa {
			mhsCount = rl.UserCount
		} else {
			staffCount += rl.UserCount
		}
	}

	return inertia.Render("Users/Index", inertia.Props{
		"users":   rows,
		"roles":   roles,
		"classes": classes,
		"filters": filters,
		"tabCounts": map[string]int64{
			"mahasiswa": mhsCount,
			"staff":     staffCount,
		},
	})
}

func Create(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}
	roles, _ := model.Query[models.Role]().OrderBy("id").Get(r)
	classes, _ := model.Query[models.Class]().OrderBy("code").Get(r)
	return inertia.Render("Users/Form", inertia.Props{
		"roles":   roles,
		"classes": classes,
	})
}

func Store(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[StoreUser]()
	if err != nil {
		return web.Fail(err)
	}
	hashed, err := hash.Make(r, form.Password)
	if err != nil {
		return web.Fail(err)
	}
	u := models.User{
		RoleID:      form.RoleID,
		ClassID:     form.ClassID,
		Username:    strings.TrimSpace(form.Username),
		Password:    hashed,
		NamaLengkap: strings.TrimSpace(form.NamaLengkap),
		Email:       form.Email,
		IsActive:    true,
	}
	if err := model.Create(r, &u); err != nil {
		if db.IsUniqueViolation(err) {
			return web.Invalid("username", "NIM / Username sudah digunakan.")
		}
		return web.Fail(err)
	}
	inertia.Flash(r, "success", "Akun pengguna berhasil ditambahkan.")
	return web.Back()
}

func Edit(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}
	target, err := model.FromRoute[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	roles, _ := model.Query[models.Role]().OrderBy("id").Get(r)
	classes, _ := model.Query[models.Class]().OrderBy("code").Get(r)
	return inertia.Render("Users/Form", inertia.Props{
		"editUser": target,
		"roles":    roles,
		"classes":  classes,
	})
}

func Update(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}
	target, err := model.FromRoute[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	form, err := r.Validate[UpdateUser]()
	if err != nil {
		return web.Fail(err)
	}

	dup, _ := db.Table("users").
		Where("username", "=", strings.TrimSpace(form.Username)).
		Where("id", "!=", target.ID).
		Exists(r)
	if dup {
		return web.Invalid("username", "NIM / Username sudah digunakan oleh akun lain.")
	}

	if target.HasRole(r, models.RoleSuperadmin) {
		newRole, err := model.Find[models.Role](r, form.RoleID)
		if err == nil && newRole.Name != models.RoleSuperadmin {
			cnt, _ := db.Table("users").Where("role_id", "=", target.RoleID).Count(r)
			if cnt <= 1 {
				return web.Invalid("role_id", "Tidak dapat menurunkan peran Superadmin terakhir.")
			}
		}
	}

	target.RoleID = form.RoleID
	target.ClassID = form.ClassID
	target.Username = strings.TrimSpace(form.Username)
	target.NamaLengkap = strings.TrimSpace(form.NamaLengkap)
	target.Email = form.Email
	target.IsActive = form.IsActive

	if form.Password != nil && strings.TrimSpace(*form.Password) != "" {
		hashed, err := hash.Make(r, *form.Password)
		if err != nil {
			return web.Fail(err)
		}
		target.Password = hashed
	}

	if err := model.Save(r, &target); err != nil {
		return web.Fail(err)
	}
	inertia.Flash(r, "success", "Data pengguna berhasil diperbarui.")
	return web.Back()
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}
	target, err := model.FromRoute[models.User](r, "user")
	if err != nil {
		return web.Fail(err)
	}
	currentID := models.CurrentUser(r).ID
	if target.ID == currentID {
		inertia.Flash(r, "error", "Tidak dapat menghapus akun sendiri yang sedang aktif.")
		return web.Back()
	}
	if target.HasRole(r, models.RoleSuperadmin) {
		cnt, _ := db.Table("users").Where("role_id", "=", target.RoleID).Count(r)
		if cnt <= 1 {
			inertia.Flash(r, "error", "Tidak dapat menghapus Superadmin terakhir.")
			return web.Back()
		}
	}
	if err := deleteUserSafely(r, currentID, &target); err != nil {
		inertia.Flash(r, "error", "Gagal menghapus akun: "+err.Error())
		return web.Back()
	}
	inertia.Flash(r, "success", "Akun pengguna berhasil dihapus.")
	return web.Back()
}

func deleteUserSafely(ctx context.Context, fallbackOwnerID int64, target *models.User) error {
	return db.Transaction(ctx, func(tx context.Context) error {
		if _, err := db.Table("question_media").Where("uploaded_by", "=", target.ID).Update(tx, db.Values{"uploaded_by": fallbackOwnerID}); err != nil {
			return err
		}
		if _, err := db.Table("questions").Where("created_by", "=", target.ID).Update(tx, db.Values{"created_by": fallbackOwnerID}); err != nil {
			return err
		}
		if _, err := db.Table("exams").Where("created_by", "=", target.ID).Update(tx, db.Values{"created_by": fallbackOwnerID}); err != nil {
			return err
		}
		return model.Delete(tx, target)
	})
}

func BulkDestroy(r *web.Request) *web.Response {
	if err := auth.Authorize(r, models.IsSuperadmin()); err != nil {
		return web.Fail(err)
	}
	form, err := r.Bind[BulkDeletePayload]()
	if err != nil || len(form.IDs) == 0 {
		inertia.Flash(r, "error", "Pilih minimal satu akun yang akan dihapus.")
		return web.Back()
	}

	currentID := models.CurrentUser(r).ID
	deleted := 0
	skipped := 0

	for _, id := range form.IDs {
		if id == currentID {
			skipped++
			continue
		}
		target, err := model.Find[models.User](r, id)
		if err != nil {
			skipped++
			continue
		}
		if target.HasRole(r, models.RoleSuperadmin) {
			cnt, _ := db.Table("users").Where("role_id", "=", target.RoleID).Count(r)
			if cnt <= 1 {
				skipped++
				continue
			}
		}
		if err := deleteUserSafely(r, currentID, &target); err != nil {
			skipped++
			continue
		}
		deleted++
	}

	if deleted == 0 {
		inertia.Flash(r, "error", "Tidak ada akun yang berhasil dihapus (akun sedang aktif, Superadmin terakhir, atau masih memiliki soal/ujian terkait).")
	} else if skipped > 0 {
		inertia.Flash(r, "success", fmt.Sprintf("%d akun berhasil dihapus (%d akun dilewati karena proteksi sistem/relasi data).", deleted, skipped))
	} else {
		inertia.Flash(r, "success", fmt.Sprintf("%d akun pengguna berhasil dihapus secara massal.", deleted))
	}
	return web.Back()
}
