package actions

import (
	"context"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type NotificationItem struct {
	ID        int64     `json:"id"`
	Title     string    `json:"title"`
	Message   string    `json:"message"`
	ActionURL *string   `json:"action_url"`
	IsRead    bool      `json:"is_read"`
	CreatedAt time.Time `json:"created_at"`
}

func NotifyUser(ctx context.Context, userID int64, title, message, actionURL string) error {
	var urlPtr *string
	if actionURL != "" {
		urlPtr = &actionURL
	}
	n := models.Notification{
		UserID:    userID,
		Title:     title,
		Message:   message,
		ActionURL: urlPtr,
	}
	return model.Create(ctx, &n)
}

func NotifyUsersByClass(ctx context.Context, classIDs []int64, title, message, actionURL string) error {
	if len(classIDs) == 0 {
		return nil
	}
	users, err := model.Query[models.User]().
		WhereIn("class_id", classIDs).
		Where("is_active", "=", true).
		Get(ctx)
	if err != nil {
		return err
	}
	for _, u := range users {
		_ = NotifyUser(ctx, u.ID, title, message, actionURL)
	}
	return nil
}

func UnreadNotificationCount(ctx context.Context, userID int64) (int, error) {
	c, err := db.Table("notifications").
		Where("user_id", "=", userID).
		Where("is_read", "=", false).
		Count(ctx)
	return int(c), err
}

func ListNotifications(ctx context.Context, userID int64, limit int) ([]NotificationItem, error) {
	sql := `
		select id, title, message, action_url, is_read, created_at
		from notifications
		where user_id = ?
		order by created_at desc, id desc
	`
	if limit > 0 {
		sql += " limit ?"
		return db.Select[NotificationItem](ctx, sql, userID, limit)
	}
	return db.Select[NotificationItem](ctx, sql, userID)
}
