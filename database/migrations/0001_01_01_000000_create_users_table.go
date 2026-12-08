package migrations

import (
	"context"

	"go.laravel.com/schema"
	"go.laravel.com/session"
)

func createUsersTable(ctx context.Context) error {
	if err := schema.Create(ctx, "roles", func(table *schema.Blueprint) {
		table.ID()
		table.String("name").Length(30).Unique()
		table.String("label").Length(60)
	}); err != nil {
		return err
	}

	if err := schema.Create(ctx, "classes", func(table *schema.Blueprint) {
		table.ID()
		table.String("code").Length(30).Unique()
		table.String("name").Length(120)
		table.String("prodi").Length(120)
		table.String("academic_year").Length(20)
		table.String("semester").Length(20)
		table.Timestamps()

		table.Index("academic_year", "prodi")
	}); err != nil {
		return err
	}

	if err := schema.Create(ctx, "users", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("role_id").References("roles").RestrictOnDelete()
		table.ForeignID("class_id").Nullable().References("classes").NullOnDelete()
		table.String("username").Length(60).Unique()
		table.String("password")
		table.String("nama_lengkap").Length(150)
		table.String("email").Length(150).Nullable()
		table.Boolean("is_active").Default(true)
		table.RememberToken()
		table.Timestamps()

		table.Index("role_id", "class_id")
	}); err != nil {
		return err
	}

	return session.CreateTable(ctx)
}
