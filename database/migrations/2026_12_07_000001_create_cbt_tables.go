package migrations

import (
	"context"

	"go.laravel.com/schema"
)

func createCBTTables(ctx context.Context) error {
	if err := schema.Create(ctx, "courses", func(table *schema.Blueprint) {
		table.ID()
		table.String("code").Length(30).Unique()
		table.String("name").Length(150)
		table.ForeignID("lecturer_id").Nullable().References("users").NullOnDelete()
		table.Timestamps()

		table.Index("lecturer_id")
	}); err != nil {
		return err
	}

	if err := schema.Create(ctx, "question_media", func(table *schema.Blueprint) {
		table.ID()
		table.String("uuid").Length(64).Unique()
		table.ForeignID("uploaded_by").References("users").RestrictOnDelete()
		table.String("storage_path")
		table.String("original_name")
		table.String("mime_type").Length(60)
		table.Integer("size_bytes")
		table.Timestamp("created_at").UseCurrent()

		table.Check("question_media_mime_check", "mime_type IN ('image/png', 'image/jpeg', 'image/webp', 'image/svg+xml')")
	}); err != nil {
		return err
	}

	if err := schema.Create(ctx, "questions", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("course_id").References("courses").CascadeOnDelete()
		table.ForeignID("created_by").References("users").RestrictOnDelete()
		table.String("question_type").Length(30)
		table.String("topic").Length(120).Nullable()
		table.String("difficulty").Length(20).Default("sedang")
		table.String("variant_group").Length(60).Nullable()
		table.Double("default_points").Default(2.0)
		table.Text("stem_html")
		table.JSONB("media_ids").Default("[]")
		table.JSONB("options_json").Default("{}")
		table.JSONB("answer_key_json").Default("{}")
		table.String("scoring_mode").Length(20).Default("exact")
		table.Text("explanation").Nullable()
		table.Boolean("is_active").Default(true)
		table.Timestamps()

		table.Check("questions_type_check", "question_type IN ('multiple_choice','multiple_select','matching','true_false','short_answer','ordering','essay')")
		table.Check("questions_diff_check", "difficulty IN ('mudah','sedang','sulit')")
		table.Check("questions_scoring_check", "scoring_mode IN ('exact','partial','manual')")
		table.Index("course_id", "question_type", "difficulty")
	}); err != nil {
		return err
	}

	if err := schema.Create(ctx, "exams", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("course_id").References("courses").CascadeOnDelete()
		table.ForeignID("created_by").References("users").RestrictOnDelete()
		table.String("title").Length(200)
		table.Text("description").Nullable()
		table.String("exam_type").Length(30).Default("uts")
		table.Timestamp("starts_at")
		table.Timestamp("ends_at")
		table.Integer("duration_minutes").Default(120)
		table.Integer("min_submit_minutes").Default(0)
		table.Double("passing_score").Default(70.0)
		table.Integer("package_count").Default(2)
		table.String("package_strategy").Length(30).Default("same_questions_shuffled")
		table.String("package_distribution").Length(30).Default("balanced_round_robin")
		table.Boolean("require_token").Default(false)
		table.String("access_token").Length(12).Nullable()
		table.Integer("max_tab_violations").Default(0)
		table.String("show_result_mode").Length(30).Default("immediate")
		table.Boolean("show_review").Default(true)
		table.String("status").Length(20).Default("draft")
		table.Timestamps()

		table.Check("exams_window_check", "ends_at > starts_at")
		table.Check("exams_duration_check", "duration_minutes > 0")
		table.Check("exams_min_submit_check", "min_submit_minutes >= 0 AND min_submit_minutes <= duration_minutes")
		table.Check("exams_pkg_count_check", "package_count >= 1 AND package_count <= 5")
		table.Check("exams_pkg_strategy_check", "package_strategy IN ('same_questions_shuffled','stratified_pool_split')")
		table.Check("exams_pkg_dist_check", "package_distribution IN ('balanced_round_robin','random_balanced','by_class')")
		table.Check("exams_status_check", "status IN ('draft','published','closed','archived')")
		table.Check("exams_result_mode_check", "show_result_mode IN ('immediate','after_close','manual_release')")
		table.Index("course_id", "status")
	}); err != nil {
		return err
	}

	if err := schema.Create(ctx, "exam_classes", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("exam_id").References("exams").CascadeOnDelete()
		table.ForeignID("class_id").References("classes").CascadeOnDelete()
		table.String("assigned_package_code").Length(5).Nullable()

		table.Unique("exam_id", "class_id")
		table.Index("class_id")
	}); err != nil {
		return err
	}

	if err := schema.Create(ctx, "exam_questions", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("exam_id").References("exams").CascadeOnDelete()
		table.ForeignID("question_id").Nullable().References("questions").NullOnDelete()
		table.Integer("order_index")
		table.Double("points").Default(2.0)
		table.JSONB("question_snapshot").Default("{}")
		table.JSONB("answer_key_snapshot").Default("{}")

		table.Unique("exam_id", "order_index")
		table.Index("exam_id")
	}); err != nil {
		return err
	}

	if err := schema.Create(ctx, "exam_packages", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("exam_id").References("exams").CascadeOnDelete()
		table.String("code").Length(5)
		table.String("label").Length(40)
		table.BigInteger("seed")
		table.JSONB("question_order").Default("[]")
		table.JSONB("option_orders").Default("{}")
		table.Timestamps()

		table.Unique("exam_id", "code")
		table.Index("exam_id")
	}); err != nil {
		return err
	}

	if err := schema.Create(ctx, "exam_attempts", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("exam_id").References("exams").CascadeOnDelete()
		table.ForeignID("package_id").References("exam_packages").RestrictOnDelete()
		table.ForeignID("student_id").References("users").CascadeOnDelete()
		table.ForeignID("class_id").Nullable().References("classes").NullOnDelete()
		table.String("status").Length(20).Default("in_progress")
		table.Timestamp("started_at").UseCurrent()
		table.Timestamp("expires_at")
		table.Timestamp("min_submit_at")
		table.Timestamp("submitted_at").Nullable()
		table.String("submit_reason").Length(30).Nullable()
		table.String("active_session_hash").Length(64).Nullable()
		table.JSONB("question_order").Default("[]")
		table.JSONB("option_orders").Default("{}")
		table.Double("auto_score").Default(0)
		table.Double("manual_score").Default(0)
		table.Double("final_score").Nullable()
		table.Boolean("is_passed").Nullable()
		table.Integer("tab_violations_count").Default(0)
		table.Timestamps()

		table.Unique("exam_id", "student_id")
		table.Check("exam_attempts_status_check", "status IN ('in_progress','submitted','grading_pending','graded')")
		table.Index("exam_id", "status")
		table.Index("exam_id", "package_id")
		table.Index("exam_id", "class_id")
		table.Index("status", "expires_at")
	}); err != nil {
		return err
	}

	if err := schema.Create(ctx, "attempt_answers", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("attempt_id").References("exam_attempts").CascadeOnDelete()
		table.ForeignID("exam_question_id").References("exam_questions").CascadeOnDelete()
		table.JSONB("answer_json").Nullable()
		table.Boolean("is_flagged").Default(false)
		table.Boolean("is_correct").Nullable()
		table.Double("earned_points").Nullable()
		table.ForeignID("grader_id").Nullable().References("users").NullOnDelete()
		table.Text("grader_note").Nullable()
		table.Timestamp("answered_at").Nullable()
		table.Timestamp("updated_at").UseCurrent()

		table.Unique("attempt_id", "exam_question_id")
		table.Index("attempt_id", "is_flagged")
	}); err != nil {
		return err
	}

	if err := schema.Create(ctx, "attempt_logs", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("attempt_id").References("exam_attempts").CascadeOnDelete()
		table.String("event_type").Length(40)
		table.JSONB("meta_json").Default("{}")
		table.Timestamp("created_at").UseCurrent()

		table.Index("attempt_id", "created_at")
	}); err != nil {
		return err
	}

	return schema.Create(ctx, "notifications", func(table *schema.Blueprint) {
		table.ID()
		table.ForeignID("user_id").References("users").CascadeOnDelete()
		table.String("title").Length(160)
		table.Text("message")
		table.String("action_url").Nullable()
		table.Boolean("is_read").Default(false)
		table.Timestamp("created_at").UseCurrent()

		table.Index("user_id", "is_read", "created_at")
	})
}
