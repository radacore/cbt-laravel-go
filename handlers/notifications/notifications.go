package notifications

import (
	"go.laravel.com/db"
	"go.laravel.com/inertia"
	"go.laravel.com/model"
	"go.laravel.com/web"

	"app/actions"
	"app/models"
)

func Index(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	items, err := actions.ListNotifications(r, user.ID, 50)
	if err != nil {
		return web.Fail(err)
	}
	if items == nil {
		items = []actions.NotificationItem{}
	}
	return inertia.Render("Notifications/Index", inertia.Props{
		"notifications": items,
	})
}

func Update(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	n, err := model.FromRoute[models.Notification](r, "notification")
	if err != nil {
		return web.Fail(err)
	}
	if n.UserID != user.ID {
		return web.Abort(403)
	}
	n.IsRead = true
	_ = model.Save(r, &n)
	if n.ActionURL != nil && *n.ActionURL != "" {
		return web.Redirect(*n.ActionURL)
	}
	return web.RedirectRoute("notifications.index")
}

func MarkAll(r *web.Request) *web.Response {
	user := models.CurrentUser(r)
	_, _ = db.Table("notifications").
		Where("user_id", "=", user.ID).
		Where("is_read", "=", false).
		Update(r, db.Values{"is_read": true})
	return web.RedirectRoute("notifications.index")
}
