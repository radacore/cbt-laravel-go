package models

import "time"

const (
	ExamStatusDraft     = "draft"
	ExamStatusPublished = "published"
	ExamStatusClosed    = "closed"
	ExamStatusArchived  = "archived"

	PackageStrategySameShuffled   = "same_questions_shuffled"
	PackageStrategyStratifiedPool = "stratified_pool_split"

	DistRoundRobin     = "balanced_round_robin"
	DistRandomBalanced = "random_balanced"
	DistByClass        = "by_class"

	ResultImmediate     = "immediate"
	ResultAfterClose    = "after_close"
	ResultManualRelease = "manual_release"

	AttemptInProgress     = "in_progress"
	AttemptSubmitted      = "submitted"
	AttemptGradingPending = "grading_pending"
	AttemptGraded         = "graded"
)

type Exam struct {
	ID                  int64     `json:"id"`
	CourseID            int64     `json:"course_id"`
	CreatedBy           int64     `json:"created_by"`
	Title               string    `json:"title"`
	Description         *string   `json:"description"`
	ExamType            string    `json:"exam_type" db:",default"`
	StartsAt            time.Time `json:"starts_at"`
	EndsAt              time.Time `json:"ends_at"`
	DurationMinutes     int       `json:"duration_minutes" db:",default"`
	MinSubmitMinutes    int       `json:"min_submit_minutes" db:",default"`
	PassingScore        float64   `json:"passing_score" db:",default"`
	PackageCount        int       `json:"package_count" db:",default"`
	PackageStrategy     string    `json:"package_strategy" db:",default"`
	PackageDistribution string    `json:"package_distribution" db:",default"`
	RequireToken        bool      `json:"require_token" db:",default"`
	AccessToken         *string   `json:"access_token"`
	MaxTabViolations    int       `json:"max_tab_violations" db:",default"`
	ShowResultMode      string    `json:"show_result_mode" db:",default"`
	ShowReview          bool      `json:"show_review" db:",default"`
	Status              string    `json:"status" db:",default"`
	CreatedAt           time.Time `json:"created_at"`
	UpdatedAt           time.Time `json:"updated_at"`
}

type ExamClass struct {
	ID                  int64   `json:"id"`
	ExamID              int64   `json:"exam_id"`
	ClassID             int64   `json:"class_id"`
	AssignedPackageCode *string `json:"assigned_package_code"`
}

func (ExamClass) TableName() string { return "exam_classes" }

type ExamQuestion struct {
	ID                int64   `json:"id"`
	ExamID            int64   `json:"exam_id"`
	QuestionID        *int64  `json:"question_id"`
	OrderIndex        int     `json:"order_index"`
	Points            float64 `json:"points"`
	QuestionSnapshot  string  `json:"question_snapshot"`
	AnswerKeySnapshot string  `json:"answer_key_snapshot"`
}

func (ExamQuestion) TableName() string { return "exam_questions" }

type ExamPackage struct {
	ID            int64     `json:"id"`
	ExamID        int64     `json:"exam_id"`
	Code          string    `json:"code"`
	Label         string    `json:"label"`
	Seed          int64     `json:"seed"`
	QuestionOrder string    `json:"question_order"`
	OptionOrders  string    `json:"option_orders"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

func (ExamPackage) TableName() string { return "exam_packages" }

type ExamAttempt struct {
	ID                 int64      `json:"id"`
	ExamID             int64      `json:"exam_id"`
	PackageID          int64      `json:"package_id"`
	StudentID          int64      `json:"student_id"`
	ClassID            *int64     `json:"class_id"`
	Status             string     `json:"status" db:",default"`
	StartedAt          time.Time  `json:"started_at"`
	ExpiresAt          time.Time  `json:"expires_at"`
	MinSubmitAt        time.Time  `json:"min_submit_at"`
	SubmittedAt        *time.Time `json:"submitted_at"`
	SubmitReason       *string    `json:"submit_reason"`
	ActiveSessionHash  *string    `json:"active_session_hash"`
	QuestionOrder      string     `json:"question_order"`
	OptionOrders       string     `json:"option_orders"`
	AutoScore          float64    `json:"auto_score" db:",default"`
	ManualScore        float64    `json:"manual_score" db:",default"`
	FinalScore         *float64   `json:"final_score"`
	IsPassed           *bool      `json:"is_passed"`
	TabViolationsCount int        `json:"tab_violations_count" db:",default"`
	CreatedAt          time.Time  `json:"created_at"`
	UpdatedAt          time.Time  `json:"updated_at"`
}

func (ExamAttempt) TableName() string { return "exam_attempts" }

type AttemptAnswer struct {
	ID             int64      `json:"id"`
	AttemptID      int64      `json:"attempt_id"`
	ExamQuestionID int64      `json:"exam_question_id"`
	AnswerJSON     *string    `json:"answer_json"`
	IsFlagged      bool       `json:"is_flagged" db:",default"`
	IsCorrect      *bool      `json:"is_correct"`
	EarnedPoints   *float64   `json:"earned_points"`
	GraderID       *int64     `json:"grader_id"`
	GraderNote     *string    `json:"grader_note"`
	AnsweredAt     *time.Time `json:"answered_at"`
	UpdatedAt      time.Time  `json:"updated_at"`
}

func (AttemptAnswer) TableName() string { return "attempt_answers" }

type AttemptLog struct {
	ID        int64     `json:"id"`
	AttemptID int64     `json:"attempt_id"`
	EventType string    `json:"event_type"`
	MetaJSON  string    `json:"meta_json" db:",default"`
	CreatedAt time.Time `json:"created_at"`
}

func (AttemptLog) TableName() string { return "attempt_logs" }
