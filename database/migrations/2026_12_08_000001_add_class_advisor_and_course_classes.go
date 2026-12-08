package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func addClassAdvisorAndCourseClasses(ctx context.Context) error {
	if err := schema.Alter(ctx, "classes", func(table *schema.Blueprint) {
		table.ForeignID("advisor_id").Nullable().References("users").NullOnDelete()
		table.Index("advisor_id")
	}); err != nil {
		return err
	}

	return schema.Create(ctx, "course_classes", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("course_id").References("courses").CascadeOnDelete()
		table.ForeignID("class_id").References("classes").CascadeOnDelete()
		table.ForeignID("lecturer_id").Nullable().References("users").NullOnDelete()
		table.Timestamps()

		table.Unique("course_id", "class_id")
		table.Index("class_id")
		table.Index("lecturer_id")
	})
}
