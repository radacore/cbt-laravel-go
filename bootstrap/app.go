package bootstrap

import (
	laravel "go.laravel.com"
	"go.laravel.com/auth"
	"go.laravel.com/config"
	"go.laravel.com/db"
	"go.laravel.com/db/postgres"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/commands"
	"app/database/migrations"
	"app/database/schema"
	"app/database/seeders"
	"app/jobs"
	"app/listeners"
	"app/models"
	"app/resources"
	"app/routes"
	"app/services"
)

func Options() laravel.Options {
	return laravel.Options{
		Routes: laravel.Routes{
			Web:      routes.Web,
			API:      routes.API,
			Channels: routes.Channels,
			Health:   "/up",
		},
		Middleware: func(m *laravel.Middleware, cfg *config.Config) {
			m.Proxies = []string{"127.0.0.1/8", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"}
			m.Web.Append(auth.Session[models.User]{Username: "username"})

			m.Web.Append(inertia.Middleware{
				Share:          share,
				ErrorPage:      "Error",
				EncryptHistory: true,
			})
		},
		Views: resources.Views,

		Drivers:    []db.Driver{postgres.Driver},
		Migrations: migrations.All,
		Schema:     schema.Dumps,
		Seeders:    seeders.All,

		Commands:  commands.All,
		Schedule:  commands.Schedule,
		Listeners: listeners.All,
		Jobs:      jobs.All,

		Services: laravel.BuildServices(services.New),
	}
}

func share(r *web.Request) (inertia.Props, error) {
	var authUser map[string]any
	var unreadCount int
	var recentNotifs []actions.NotificationItem

	if user := models.CurrentUser(r); user != nil {
		roleName := user.RoleName(r)
		classCode := ""
		className := ""
		if user.ClassID != nil {
			if cls, err := model.Find[models.Class](r, *user.ClassID); err == nil {
				classCode = cls.Code
				className = cls.Name
			}
		}
		authUser = map[string]any{
			"id":           user.ID,
			"username":     user.Username,
			"nama_lengkap": user.NamaLengkap,
			"email":        user.Email,
			"role":         roleName,
			"role_label":   models.RoleLabel(roleName),
			"class_id":     user.ClassID,
			"class_code":   classCode,
			"class_name":   className,
		}
		unreadCount, _ = actions.UnreadNotificationCount(r, user.ID)
		recentNotifs, _ = actions.ListNotifications(r, user.ID, 6)
	}
	if recentNotifs == nil {
		recentNotifs = []actions.NotificationItem{}
	}

	return inertia.Props{
		"name":   config.From(r).App.Name,
		"status": r.Session().Get("status"),
		"auth": map[string]any{
			"user": authUser,
		},
		"headerNotifications": map[string]any{
			"unread_count": unreadCount,
			"recent":       recentNotifs,
		},
	}, nil
}
