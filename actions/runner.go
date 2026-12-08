package actions

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"slices"
	"strconv"
	"strings"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type MinSubmitLockError struct {
	MinSubmitMinutes int
	Remaining        time.Duration
}

func (e *MinSubmitLockError) Error() string {
	mins := int(math.Ceil(e.Remaining.Minutes()))
	if mins < 1 {
		mins = 1
	}
	return fmt.Sprintf("Ujian belum dapat dikumpulkan sebelum %d menit pengerjaan. Sisa waktu tunggu sekitar %d menit lagi.", e.MinSubmitMinutes, mins)
}

var (
	ErrExamNotOpen       = errors.New("ujian belum dibuka atau sudah ditutup")
	ErrNotEnrolled       = errors.New("kelas Anda tidak terdaftar sebagai peserta ujian ini")
	ErrInvalidToken      = errors.New("token ujian tidak sesuai")
	ErrAttemptNotActive  = errors.New("sesi ujian sudah selesai dikumpulkan")
	ErrAttemptExpired    = errors.New("waktu pengerjaan ujian telah habis")
	ErrSessionMismatch   = errors.New("sesi ujian sedang aktif di perangkat lain; hubungi pengawas untuk reset sesi")
)

type StudentAnswerPayload struct {
	SelectedID  string            `json:"selected_id,omitempty"`  // multiple_choice
	SelectedIDs []string          `json:"selected_ids,omitempty"` // multiple_select
	Pairs       map[string]string `json:"pairs,omitempty"`        // matching
	BoolValue   *bool             `json:"bool_value,omitempty"`   // true_false
	BoolMap     map[string]bool   `json:"bool_map,omitempty"`     // true_false multi
	Text        string            `json:"text,omitempty"`         // short_answer & essay
	Order       []string          `json:"order,omitempty"`        // ordering
}

// RunnerQuestionDTO is sent to student's Exam Runner — strictly ZERO answer keys or explanations!
type RunnerQuestionDTO struct {
	DisplayNumber  int                   `json:"display_number"`
	ExamQuestionID int64                 `json:"exam_question_id"`
	QuestionType   string                `json:"question_type"`
	TypeLabel      string                `json:"type_label"`
	Topic          string                `json:"topic,omitempty"`
	Difficulty     string                `json:"difficulty"`
	Points         float64               `json:"points"`
	StemHTML       string                `json:"stem_html"`
	MediaIDs       []string              `json:"media_ids"`
	Options        QuestionOptions       `json:"options"`
	SavedAnswer    *StudentAnswerPayload `json:"saved_answer"`
	IsFlagged      bool                  `json:"is_flagged"`
}

func StartOrResumeAttempt(ctx context.Context, exam *models.Exam, student *models.User, token, sessionHash string) (*models.ExamAttempt, error) {
	now := date.Now(ctx)

	existing, err := model.Query[models.ExamAttempt]().
		Where("exam_id", "=", exam.ID).
		Where("student_id", "=", student.ID).
		First(ctx)
	if err == nil {
		if existing.Status == models.AttemptInProgress {
			if !now.Before(existing.ExpiresAt) {
				if _, serr := SubmitAttempt(ctx, &existing, "timeout_auto", true); serr != nil {
					return nil, serr
				}
				return &existing, nil
			}
			if existing.ActiveSessionHash != nil && *existing.ActiveSessionHash != "" && sessionHash != "" && *existing.ActiveSessionHash != sessionHash {
				return nil, ErrSessionMismatch
			}
			if (existing.ActiveSessionHash == nil || *existing.ActiveSessionHash == "") && sessionHash != "" {
				h := sessionHash
				existing.ActiveSessionHash = &h
				_ = model.Save(ctx, &existing)
			}
		}
		return &existing, nil
	}

	if exam.Status != models.ExamStatusPublished || now.Before(exam.StartsAt) || now.After(exam.EndsAt) {
		return nil, ErrExamNotOpen
	}

	if student.ClassID == nil {
		return nil, ErrNotEnrolled
	}
	enrolled, err := db.Table("exam_classes").
		Where("exam_id", "=", exam.ID).
		Where("class_id", "=", *student.ClassID).
		Exists(ctx)
	if err != nil {
		return nil, err
	}
	if !enrolled {
		return nil, ErrNotEnrolled
	}

	if exam.RequireToken && exam.AccessToken != nil && strings.TrimSpace(*exam.AccessToken) != "" {
		if !strings.EqualFold(strings.TrimSpace(token), strings.TrimSpace(*exam.AccessToken)) {
			return nil, ErrInvalidToken
		}
	}

	pkg, err := AssignPackageForStudent(ctx, exam, student)
	if err != nil {
		return nil, err
	}

	expiresAt := now.Add(time.Duration(exam.DurationMinutes) * time.Minute)
	if expiresAt.After(exam.EndsAt) {
		expiresAt = exam.EndsAt
	}
	minSubmitAt := now.Add(time.Duration(exam.MinSubmitMinutes) * time.Minute)
	if minSubmitAt.After(expiresAt) {
		minSubmitAt = expiresAt
	}

	var hashPtr *string
	if sessionHash != "" {
		h := sessionHash
		hashPtr = &h
	}

	attempt := models.ExamAttempt{
		ExamID:            exam.ID,
		PackageID:         pkg.ID,
		StudentID:         student.ID,
		ClassID:           student.ClassID,
		Status:            models.AttemptInProgress,
		StartedAt:         now,
		ExpiresAt:         expiresAt,
		MinSubmitAt:       minSubmitAt,
		ActiveSessionHash: hashPtr,
		QuestionOrder:     pkg.QuestionOrder,
		OptionOrders:      pkg.OptionOrders,
	}
	if err := model.Create(ctx, &attempt); err != nil {
		return nil, err
	}

	_ = RecordAttemptLog(ctx, attempt.ID, "started", map[string]any{"package_code": pkg.Code})
	return &attempt, nil
}

func SaveAttemptAnswer(ctx context.Context, attempt *models.ExamAttempt, examQuestionID int64, payload *StudentAnswerPayload, isFlagged *bool) error {
	now := date.Now(ctx)
	if attempt.Status != models.AttemptInProgress {
		return ErrAttemptNotActive
	}
	if !now.Before(attempt.ExpiresAt) {
		_, _ = SubmitAttempt(ctx, attempt, "timeout_auto", true)
		return ErrAttemptExpired
	}

	var ansJSON *string
	var answeredAt *time.Time
	if payload != nil && !isAnswerEmpty(payload) {
		b, _ := json.Marshal(payload)
		s := string(b)
		ansJSON = &s
		t := now
		answeredAt = &t
	}

	existing, err := model.Query[models.AttemptAnswer]().
		Where("attempt_id", "=", attempt.ID).
		Where("exam_question_id", "=", examQuestionID).
		First(ctx)
	if err == nil {
		if payload != nil {
			existing.AnswerJSON = ansJSON
			existing.AnsweredAt = answeredAt
		}
		if isFlagged != nil {
			existing.IsFlagged = *isFlagged
		}
		existing.UpdatedAt = now
		return model.Save(ctx, &existing)
	}

	flagged := false
	if isFlagged != nil {
		flagged = *isFlagged
	}
	rec := models.AttemptAnswer{
		AttemptID:      attempt.ID,
		ExamQuestionID: examQuestionID,
		AnswerJSON:     ansJSON,
		IsFlagged:      flagged,
		AnsweredAt:     answeredAt,
		UpdatedAt:      now,
	}
	return model.Create(ctx, &rec)
}

func RecordAttemptLog(ctx context.Context, attemptID int64, eventType string, meta map[string]any) error {
	metaBytes := []byte("{}")
	if meta != nil {
		metaBytes, _ = json.Marshal(meta)
	}
	logRec := models.AttemptLog{
		AttemptID: attemptID,
		EventType: eventType,
		MetaJSON:  string(metaBytes),
	}
	return model.Create(ctx, &logRec)
}

func RecordTabViolation(ctx context.Context, attempt *models.ExamAttempt, eventType string) (int, bool, error) {
	if attempt.Status != models.AttemptInProgress {
		return attempt.TabViolationsCount, false, nil
	}
	attempt.TabViolationsCount++
	if err := model.Save(ctx, attempt); err != nil {
		return attempt.TabViolationsCount, false, err
	}
	_ = RecordAttemptLog(ctx, attempt.ID, eventType, map[string]any{"count": attempt.TabViolationsCount})

	exam, err := model.Find[models.Exam](ctx, attempt.ExamID)
	if err == nil && exam.MaxTabViolations > 0 && attempt.TabViolationsCount >= exam.MaxTabViolations {
		_, _ = SubmitAttempt(ctx, attempt, "violation_auto", true)
		return attempt.TabViolationsCount, true, nil
	}
	return attempt.TabViolationsCount, false, nil
}

// SubmitAttempt strictly enforces min_submit_at on server side unless force=true or deadline reached.
func SubmitAttempt(ctx context.Context, attempt *models.ExamAttempt, reason string, force bool) (*models.ExamAttempt, error) {
	now := date.Now(ctx)
	if attempt.Status != models.AttemptInProgress {
		return attempt, nil
	}

	exam, err := model.Find[models.Exam](ctx, attempt.ExamID)
	if err != nil {
		return nil, err
	}

	// Enforce server-authoritative minimum submit lock (e.g., 120 minutes / 2 hours).
	if !force && reason == "manual" && now.Before(attempt.MinSubmitAt) && now.Before(attempt.ExpiresAt) {
		return nil, &MinSubmitLockError{
			MinSubmitMinutes: exam.MinSubmitMinutes,
			Remaining:        attempt.MinSubmitAt.Sub(now),
		}
	}

	err = db.Transaction(ctx, func(tx context.Context) error {
		submittedAt := now
		r := reason
		attempt.SubmittedAt = &submittedAt
		attempt.SubmitReason = &r
		attempt.Status = models.AttemptSubmitted
		if err := model.Save(tx, attempt); err != nil {
			return err
		}
		_ = RecordAttemptLog(tx, attempt.ID, "submitted", map[string]any{"reason": reason})
		return GradeAttemptTx(tx, &exam, attempt)
	})
	if err != nil {
		return nil, err
	}
	return attempt, nil
}

func AutoSubmitExpiredAttempts(ctx context.Context) (int, error) {
	now := date.Now(ctx)
	expired, err := model.Query[models.ExamAttempt]().
		Where("status", "=", models.AttemptInProgress).
		Where("expires_at", "<=", now).
		Get(ctx)
	if err != nil {
		return 0, err
	}
	count := 0
	for i := range expired {
		if _, err := SubmitAttempt(ctx, &expired[i], "timeout_auto", true); err == nil {
			count++
		}
	}
	return count, nil
}

func GradeAttemptTx(tx context.Context, exam *models.Exam, attempt *models.ExamAttempt) error {
	var order []int64
	_ = json.Unmarshal([]byte(attempt.QuestionOrder), &order)

	eqs, err := model.Query[models.ExamQuestion]().
		Where("exam_id", "=", exam.ID).
		Get(tx)
	if err != nil {
		return err
	}
	eqMap := make(map[int64]models.ExamQuestion, len(eqs))
	for _, eq := range eqs {
		eqMap[eq.ID] = eq
	}

	answers, err := model.Query[models.AttemptAnswer]().
		Where("attempt_id", "=", attempt.ID).
		Get(tx)
	if err != nil {
		return err
	}
	ansMap := make(map[int64]models.AttemptAnswer, len(answers))
	for _, a := range answers {
		ansMap[a.ExamQuestionID] = a
	}

	var totalMaxPoints float64
	var autoPoints float64
	var manualPoints float64
	hasPendingEssay := false

	for _, eqID := range order {
		eq, ok := eqMap[eqID]
		if !ok {
			continue
		}
		totalMaxPoints += eq.Points

		var snap QuestionSnapshot
		_ = json.Unmarshal([]byte(eq.QuestionSnapshot), &snap)
		var key QuestionAnswerKey
		_ = json.Unmarshal([]byte(eq.AnswerKeySnapshot), &key)

		ans, hasAns := ansMap[eqID]
		if snap.QuestionType == models.QuestionEssay {
			if hasAns && ans.EarnedPoints != nil {
				manualPoints += *ans.EarnedPoints
			} else if hasAns && ans.AnswerJSON != nil && *ans.AnswerJSON != "" {
				hasPendingEssay = true
			} else {
				// Empty essay counts as 0 points, no manual grading needed unless grader opens it.
				zero := 0.0
				f := false
				if hasAns {
					ans.EarnedPoints = &zero
					ans.IsCorrect = &f
					_ = model.Save(tx, &ans)
				}
			}
			continue
		}

		var payload StudentAnswerPayload
		if hasAns && ans.AnswerJSON != nil && *ans.AnswerJSON != "" {
			_ = json.Unmarshal([]byte(*ans.AnswerJSON), &payload)
		}

		earned, correct := ScoreObjectiveAnswer(snap.QuestionType, snap.ScoringMode, eq.Points, key, payload)
		autoPoints += earned

		if hasAns {
			e := earned
			c := correct
			ans.EarnedPoints = &e
			ans.IsCorrect = &c
			if err := model.Save(tx, &ans); err != nil {
				return err
			}
		} else {
			e := 0.0
			c := false
			rec := models.AttemptAnswer{
				AttemptID:      attempt.ID,
				ExamQuestionID: eqID,
				EarnedPoints:   &e,
				IsCorrect:      &c,
				UpdatedAt:      date.Now(tx),
			}
			if err := model.Create(tx, &rec); err != nil {
				return err
			}
		}
	}

	attempt.AutoScore = round2(autoPoints)
	attempt.ManualScore = round2(manualPoints)
	if totalMaxPoints > 0 {
		final := round2(((autoPoints + manualPoints) / totalMaxPoints) * 100.0)
		attempt.FinalScore = &final
		passed := final >= exam.PassingScore
		attempt.IsPassed = &passed
	} else {
		zero := 0.0
		f := false
		attempt.FinalScore = &zero
		attempt.IsPassed = &f
	}

	if hasPendingEssay {
		attempt.Status = models.AttemptGradingPending
	} else {
		attempt.Status = models.AttemptGraded
	}
	return model.Save(tx, attempt)
}

func GradeEssayAnswer(ctx context.Context, attemptID, answerID, graderID int64, earned float64, note string) (*models.ExamAttempt, error) {
	var updated models.ExamAttempt
	err := db.Transaction(ctx, func(tx context.Context) error {
		attempt, err := model.Find[models.ExamAttempt](tx, attemptID)
		if err != nil {
			return err
		}
		ans, err := model.Find[models.AttemptAnswer](tx, answerID)
		if err != nil {
			return err
		}
		if ans.AttemptID != attempt.ID {
			return fmt.Errorf("jawaban tidak cocok dengan sesi ujian")
		}
		eq, err := model.Find[models.ExamQuestion](tx, ans.ExamQuestionID)
		if err != nil {
			return err
		}
		if earned < 0 {
			earned = 0
		}
		if earned > eq.Points {
			earned = eq.Points
		}
		e := round2(earned)
		ok := e >= (eq.Points * 0.6)
		gid := graderID
		var notePtr *string
		if strings.TrimSpace(note) != "" {
			n := strings.TrimSpace(note)
			notePtr = &n
		}
		ans.EarnedPoints = &e
		ans.IsCorrect = &ok
		ans.GraderID = &gid
		ans.GraderNote = notePtr
		ans.UpdatedAt = date.Now(tx)
		if err := model.Save(tx, &ans); err != nil {
			return err
		}

		exam, err := model.Find[models.Exam](tx, attempt.ExamID)
		if err != nil {
			return err
		}
		if err := GradeAttemptTx(tx, &exam, &attempt); err != nil {
			return err
		}
		updated = attempt
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &updated, nil
}

// ScoreObjectiveAnswer evaluates canonical-ID answers deterministically across all exam packages.
func ScoreObjectiveAnswer(qType, scoringMode string, maxPoints float64, key QuestionAnswerKey, ans StudentAnswerPayload) (float64, bool) {
	switch qType {
	case models.QuestionMultipleChoice:
		if strings.EqualFold(strings.TrimSpace(ans.SelectedID), strings.TrimSpace(key.CorrectID)) && key.CorrectID != "" {
			return round2(maxPoints), true
		}
		return 0, false

	case models.QuestionMultipleSelect:
		if len(key.CorrectIDs) == 0 || len(ans.SelectedIDs) == 0 {
			return 0, false
		}
		correctSet := map[string]bool{}
		for _, id := range key.CorrectIDs {
			correctSet[id] = true
		}
		hits := 0
		wrongs := 0
		seen := map[string]bool{}
		for _, id := range ans.SelectedIDs {
			if seen[id] {
				continue
			}
			seen[id] = true
			if correctSet[id] {
				hits++
			} else {
				wrongs++
			}
		}
		if hits == len(correctSet) && wrongs == 0 {
			return round2(maxPoints), true
		}
		if scoringMode == models.ScoringPartial {
			ratio := float64(hits-wrongs) / float64(len(correctSet))
			if ratio < 0 {
				ratio = 0
			}
			return round2(ratio * maxPoints), false
		}
		return 0, false

	case models.QuestionMatching:
		if len(key.Pairs) == 0 || len(ans.Pairs) == 0 {
			return 0, false
		}
		hits := 0
		for lID, expectedR := range key.Pairs {
			if ans.Pairs[lID] == expectedR {
				hits++
			}
		}
		if hits == len(key.Pairs) {
			return round2(maxPoints), true
		}
		if scoringMode == models.ScoringPartial {
			ratio := float64(hits) / float64(len(key.Pairs))
			return round2(ratio * maxPoints), false
		}
		return 0, false

	case models.QuestionTrueFalse:
		if len(key.BoolMap) > 0 {
			hits := 0
			for stID, expected := range key.BoolMap {
				if val, ok := ans.BoolMap[stID]; ok && val == expected {
					hits++
				}
			}
			if hits == len(key.BoolMap) {
				return round2(maxPoints), true
			}
			if scoringMode == models.ScoringPartial {
				return round2((float64(hits) / float64(len(key.BoolMap))) * maxPoints), false
			}
			return 0, false
		}
		if key.BoolValue != nil && ans.BoolValue != nil && *key.BoolValue == *ans.BoolValue {
			return round2(maxPoints), true
		}
		return 0, false

	case models.QuestionShortAnswer:
		got := strings.TrimSpace(ans.Text)
		if got == "" {
			return 0, false
		}
		for _, accepted := range key.AcceptedTexts {
			target := strings.TrimSpace(accepted)
			if key.CaseSensitive {
				if got == target {
					return round2(maxPoints), true
				}
			} else if strings.EqualFold(got, target) {
				return round2(maxPoints), true
			}
		}
		return 0, false

	case models.QuestionOrdering:
		if len(key.CorrectOrder) == 0 || len(ans.Order) == 0 {
			return 0, false
		}
		if slices.Equal(ans.Order, key.CorrectOrder) {
			return round2(maxPoints), true
		}
		if scoringMode == models.ScoringPartial {
			hits := 0
			n := min(len(ans.Order), len(key.CorrectOrder))
			for i := 0; i < n; i++ {
				if ans.Order[i] == key.CorrectOrder[i] {
					hits++
				}
			}
			return round2((float64(hits) / float64(len(key.CorrectOrder))) * maxPoints), false
		}
		return 0, false
	}

	return 0, false
}

// BuildRunnerQuestions prepares student-safe questions ordered by the student's assigned package (Paket A/B/C...).
func BuildRunnerQuestions(ctx context.Context, attempt *models.ExamAttempt) ([]RunnerQuestionDTO, error) {
	eqs, err := model.Query[models.ExamQuestion]().
		Where("exam_id", "=", attempt.ExamID).
		Get(ctx)
	if err != nil {
		return nil, err
	}
	eqMap := make(map[int64]models.ExamQuestion, len(eqs))
	for _, eq := range eqs {
		eqMap[eq.ID] = eq
	}

	answers, err := model.Query[models.AttemptAnswer]().
		Where("attempt_id", "=", attempt.ID).
		Get(ctx)
	if err != nil {
		return nil, err
	}
	ansMap := make(map[int64]models.AttemptAnswer, len(answers))
	for _, a := range answers {
		ansMap[a.ExamQuestionID] = a
	}

	var order []int64
	_ = json.Unmarshal([]byte(attempt.QuestionOrder), &order)
	optOrders := map[string]OptionOrderSpec{}
	_ = json.Unmarshal([]byte(attempt.OptionOrders), &optOrders)

	out := make([]RunnerQuestionDTO, 0, len(order))
	for idx, eqID := range order {
		eq, ok := eqMap[eqID]
		if !ok {
			continue
		}
		var snap QuestionSnapshot
		_ = json.Unmarshal([]byte(eq.QuestionSnapshot), &snap)
		spec := optOrders[strconv.FormatInt(eqID, 10)]
		dispOpts := ReorderOptionsForDisplay(snap, spec)

		var saved *StudentAnswerPayload
		flagged := false
		if a, ok := ansMap[eqID]; ok {
			flagged = a.IsFlagged
			if a.AnswerJSON != nil && *a.AnswerJSON != "" {
				var p StudentAnswerPayload
				if json.Unmarshal([]byte(*a.AnswerJSON), &p) == nil {
					saved = &p
				}
			}
		}

		out = append(out, RunnerQuestionDTO{
			DisplayNumber:  idx + 1,
			ExamQuestionID: eq.ID,
			QuestionType:   snap.QuestionType,
			TypeLabel:      models.QuestionTypeLabel(snap.QuestionType),
			Topic:          snap.Topic,
			Difficulty:     snap.Difficulty,
			Points:         eq.Points,
			StemHTML:       snap.StemHTML,
			MediaIDs:       defaultSlice(snap.MediaIDs),
			Options:        dispOpts,
			SavedAnswer:    saved,
			IsFlagged:      flagged,
		})
	}
	return out, nil
}

func isAnswerEmpty(p *StudentAnswerPayload) bool {
	if p == nil {
		return true
	}
	return strings.TrimSpace(p.SelectedID) == "" &&
		len(p.SelectedIDs) == 0 &&
		len(p.Pairs) == 0 &&
		p.BoolValue == nil &&
		len(p.BoolMap) == 0 &&
		strings.TrimSpace(p.Text) == "" &&
		len(p.Order) == 0
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

func ScoreGradeLetter(score float64) string {
	switch {
	case score >= 85:
		return "A"
	case score >= 70:
		return "B"
	case score >= 55:
		return "C"
	case score >= 40:
		return "D"
	default:
		return "E"
	}
}
