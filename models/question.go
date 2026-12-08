package models

import "time"

const (
	QuestionMultipleChoice = "multiple_choice"
	QuestionMultipleSelect = "multiple_select"
	QuestionMatching       = "matching"
	QuestionTrueFalse      = "true_false"
	QuestionShortAnswer    = "short_answer"
	QuestionOrdering       = "ordering"
	QuestionEssay          = "essay"
)

const (
	DifficultyEasy   = "mudah"
	DifficultyMedium = "sedang"
	DifficultyHard   = "sulit"
)

const (
	ScoringExact   = "exact"
	ScoringPartial = "partial"
	ScoringManual  = "manual"
)

var AllQuestionTypes = []string{
	QuestionMultipleChoice,
	QuestionMultipleSelect,
	QuestionMatching,
	QuestionTrueFalse,
	QuestionShortAnswer,
	QuestionOrdering,
	QuestionEssay,
}

func QuestionTypeLabel(t string) string {
	switch t {
	case QuestionMultipleChoice:
		return "Pilihan Ganda"
	case QuestionMultipleSelect:
		return "PG Kompleks"
	case QuestionMatching:
		return "Pencocokan"
	case QuestionTrueFalse:
		return "Benar / Salah"
	case QuestionShortAnswer:
		return "Isian Singkat"
	case QuestionOrdering:
		return "Pengurutan"
	case QuestionEssay:
		return "Esai"
	default:
		return t
	}
}

type QuestionMedia struct {
	ID           int64     `json:"id"`
	UUID         string    `json:"uuid" db:"uuid"`
	UploadedBy   int64     `json:"uploaded_by"`
	StoragePath  string    `json:"storage_path"`
	OriginalName string    `json:"original_name"`
	MimeType     string    `json:"mime_type"`
	SizeBytes    int       `json:"size_bytes"`
	CreatedAt    time.Time `json:"created_at"`
}

func (QuestionMedia) TableName() string { return "question_media" }

type Question struct {
	ID            int64     `json:"id"`
	CourseID      int64     `json:"course_id"`
	CreatedBy     int64     `json:"created_by"`
	QuestionType  string    `json:"question_type"`
	Topic         *string   `json:"topic"`
	Difficulty    string    `json:"difficulty" db:",default"`
	VariantGroup  *string   `json:"variant_group"`
	DefaultPoints float64   `json:"default_points" db:",default"`
	StemHTML      string    `json:"stem_html"`
	MediaIDs      string    `json:"media_ids" db:"media_ids,default"`
	OptionsJSON   string    `json:"options_json" db:",default"`
	AnswerKeyJSON string    `json:"answer_key_json" db:",default"`
	ScoringMode   string    `json:"scoring_mode" db:",default"`
	Explanation   *string   `json:"explanation"`
	IsActive      bool      `json:"is_active" db:",default"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}
