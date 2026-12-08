package sessions

import (
	"errors"
	"strings"

	"go.laravel.com/auth"
	"go.laravel.com/inertia"
	"go.laravel.com/rate"
	"go.laravel.com/validation"
	"go.laravel.com/validation/rule"
	"go.laravel.com/web"
)

type LoginForm struct {
	Username string `json:"username" transform:"lowercase"`
	Password string `json:"password"`
	Remember bool   `json:"remember"`
}

func (f *LoginForm) Rules() validation.Rules {
	return validation.For(f,
		rule.Field(&f.Username, rule.Required, rule.Max(100)),
		rule.Field(&f.Password, rule.Required),
	)
}

func Create(r *web.Request) *web.Response {
	return inertia.Render("Auth/Login")
}

func Store(r *web.Request) *web.Response {
	form, err := r.Validate[LoginForm]()
	if err != nil {
		return web.Fail(err)
	}

	limit := rate.PerMinute(20)
	key := "login:" + strings.ToLower(strings.TrimSpace(form.Username)) + "|" + r.IP()

	if _, err := rate.Check(r, key, limit); err != nil {
		if tooMany, ok := errors.AsType[*rate.TooManyAttemptsError](err); ok {
			return web.Fail(tooMany.On("username", "Terlalu banyak percobaan login. Silakan coba lagi sebentar lagi."))
		}
		return web.Fail(err)
	}

	if err := auth.Attempt(r, form.Username, form.Password, form.Remember); err != nil {
		_ = rate.Hit(r, key, limit)
		return web.Invalid("username", "NIM / Username atau password tidak sesuai.")
	}

	_ = rate.Clear(r, key)
	return auth.RedirectIntendedRoute("dashboard")
}

func Destroy(r *web.Request) *web.Response {
	if err := auth.Logout(r); err != nil {
		return web.Fail(err)
	}
	inertia.ClearHistory(r)
	return web.RedirectRoute("login")
}
