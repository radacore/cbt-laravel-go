package actions

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"sort"
	"strconv"
	"strings"
	"time"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type AnalyticsFilter struct {
	ExamID      int64  `json:"exam_id"`
	ClassID     int64  `json:"class_id"`
	PackageCode string `json:"package_code"`
	Status      string `json:"status"`
	Q           string `json:"q"`
}

type AnalyticsKPI struct {
	TotalEnrolled    int     `json:"total_enrolled"`
	TotalSubmitted   int     `json:"total_submitted"`
	TotalGraded      int     `json:"total_graded"`
	PendingEssay     int     `json:"pending_essay"`
	InProgress       int     `json:"in_progress"`
	AverageScore     float64 `json:"average_score"`
	MedianScore      float64 `json:"median_score"`
	HighestScore     float64 `json:"highest_score"`
	LowestScore      float64 `json:"lowest_score"`
	PassRate         float64 `json:"pass_rate"`
	PassedCount      int     `json:"passed_count"`
	FailedCount      int     `json:"failed_count"`
	AvgDurationMins  float64 `json:"avg_duration_mins"`
}

type HistogramBucket struct {
	Label string `json:"label"`
	Grade string `json:"grade"`
	Count int    `json:"count"`
}

type GroupComparison struct {
	Key          string  `json:"key"`
	Label        string  `json:"label"`
	Participants int     `json:"participants"`
	AvgScore     float64 `json:"avg_score"`
	MedianScore  float64 `json:"median_score"`
	MaxScore     float64 `json:"max_score"`
	PassRate     float64 `json:"pass_rate"`
}

type ItemAnalysisRow struct {
	CanonicalNo  int     `json:"canonical_no"`
	ExamQuestionID int64 `json:"exam_question_id"`
	QuestionType string  `json:"question_type"`
	TypeLabel    string  `json:"type_label"`
	Topic        string  `json:"topic"`
	StemPreview  string  `json:"stem_preview"`
	Answered     int     `json:"answered"`
	CorrectCount int     `json:"correct_count"`
	CorrectRate  float64 `json:"correct_rate"`
	Category     string  `json:"category"` // Terlalu Mudah, Ideal, Sangat Sulit
}

type ExamTrendPoint struct {
	ExamID       int64   `json:"exam_id"`
	Title        string  `json:"title"`
	ExamType     string  `json:"exam_type"`
	AvgScore     float64 `json:"avg_score"`
	PassRate     float64 `json:"pass_rate"`
	Participants int     `json:"participants"`
}

type IndividualScoreRow struct {
	AttemptID          int64      `json:"attempt_id"`
	ExamID             int64      `json:"exam_id"`
	ExamTitle          string     `json:"exam_title"`
	StudentID          int64      `json:"student_id"`
	NIM                string     `json:"nim"`
	NamaLengkap        string     `json:"nama_lengkap"`
	ClassCode          string     `json:"class_code"`
	ClassName          string     `json:"class_name"`
	PackageCode        string     `json:"package_code"`
	PackageLabel       string     `json:"package_label"`
	Status             string     `json:"status"`
	StartedAt          time.Time  `json:"started_at"`
	SubmittedAt        *time.Time `json:"submitted_at"`
	DurationMins       float64    `json:"duration_mins"`
	AutoScore          float64    `json:"auto_score"`
	ManualScore        float64    `json:"manual_score"`
	FinalScore         *float64   `json:"final_score"`
	GradeLetter        string     `json:"grade_letter"`
	IsPassed           *bool      `json:"is_passed"`
	TabViolationsCount int        `json:"tab_violations_count"`
}

type AnalyticsDashboardData struct {
	KPI               AnalyticsKPI         `json:"kpi"`
	Histogram         []HistogramBucket    `json:"histogram"`
	ClassComparisons  []GroupComparison    `json:"class_comparisons"`
	PackageComparisons []GroupComparison   `json:"package_comparisons"`
	ItemAnalysis      []ItemAnalysisRow    `json:"item_analysis"`
	ExamTrends        []ExamTrendPoint     `json:"exam_trends"`
	Individuals       []IndividualScoreRow `json:"individuals"`
}

type AttemptDetailAnswerRow struct {
	AnswerID       int64                 `json:"answer_id"`
	DisplayNumber  int                   `json:"display_number"`
	CanonicalNo    int                   `json:"canonical_no"`
	ExamQuestionID int64                 `json:"exam_question_id"`
	QuestionType   string                `json:"question_type"`
	TypeLabel      string                `json:"type_label"`
	Topic          string                `json:"topic"`
	Points         float64               `json:"points"`
	StemHTML       string                `json:"stem_html"`
	MediaIDs       []string              `json:"media_ids"`
	Options        QuestionOptions       `json:"options"`
	StudentAnswer  *StudentAnswerPayload `json:"student_answer"`
	AnswerKey      QuestionAnswerKey     `json:"answer_key"`
	AnswerDisplay  string                `json:"answer_display"`
	IsCorrect      *bool                 `json:"is_correct"`
	EarnedPoints   *float64              `json:"earned_points"`
	GraderNote     *string               `json:"grader_note"`
}

func ComputeScoreAnalytics(ctx context.Context, filter AnalyticsFilter, allowedLecturerID int64) (*AnalyticsDashboardData, error) {
	sql := `
		select
			ea.id as attempt_id,
			ea.exam_id,
			e.title as exam_title,
			ea.student_id,
			u.username as nim,
			u.nama_lengkap,
			coalesce(c.code, '-') as class_code,
			coalesce(c.name, '-') as class_name,
			ep.code as package_code,
			ep.label as package_label,
			ea.status,
			ea.started_at,
			ea.submitted_at,
			ea.auto_score,
			ea.manual_score,
			ea.final_score,
			ea.is_passed,
			ea.tab_violations_count
		from exam_attempts ea
		join exams e on e.id = ea.exam_id
		join courses cr on cr.id = e.course_id
		join users u on u.id = ea.student_id
		left join classes c on c.id = ea.class_id
		join exam_packages ep on ep.id = ea.package_id
		where 1=1
	`
	var args []any
	if allowedLecturerID > 0 {
		sql += " and (cr.lecturer_id = ? or e.created_by = ?)"
		args = append(args, allowedLecturerID, allowedLecturerID)
	}
	if filter.ExamID > 0 {
		sql += " and ea.exam_id = ?"
		args = append(args, filter.ExamID)
	}
	if filter.ClassID > 0 {
		sql += " and ea.class_id = ?"
		args = append(args, filter.ClassID)
	}
	if strings.TrimSpace(filter.PackageCode) != "" {
		sql += " and ep.code = ?"
		args = append(args, strings.ToUpper(strings.TrimSpace(filter.PackageCode)))
	}
	if strings.TrimSpace(filter.Q) != "" {
		like := "%" + strings.ToLower(strings.TrimSpace(filter.Q)) + "%"
		sql += " and (lower(u.username) like ? or lower(u.nama_lengkap) like ?)"
		args = append(args, like, like)
	}
	sql += " order by coalesce(ea.final_score, -1) desc, u.username asc"

	rows, err := db.Select[IndividualScoreRow](ctx, sql, args...)
	if err != nil {
		return nil, err
	}

	filtered := make([]IndividualScoreRow, 0, len(rows))
	for i := range rows {
		r := rows[i]
		if r.SubmittedAt != nil {
			r.DurationMins = round2(r.SubmittedAt.Sub(r.StartedAt).Minutes())
		}
		if r.FinalScore != nil {
			r.GradeLetter = ScoreGradeLetter(*r.FinalScore)
		} else {
			r.GradeLetter = "-"
		}
		if filter.Status == "passed" && (r.IsPassed == nil || !*r.IsPassed) {
			continue
		}
		if filter.Status == "failed" && (r.IsPassed == nil || *r.IsPassed) {
			continue
		}
		if filter.Status == "grading_pending" && r.Status != models.AttemptGradingPending {
			continue
		}
		if filter.Status == "in_progress" && r.Status != models.AttemptInProgress {
			continue
		}
		filtered = append(filtered, r)
	}

	data := &AnalyticsDashboardData{
		Histogram: []HistogramBucket{
			{Label: "0 – 39", Grade: "E"},
			{Label: "40 – 54", Grade: "D"},
			{Label: "55 – 69", Grade: "C"},
			{Label: "70 – 84", Grade: "B"},
			{Label: "85 – 100", Grade: "A"},
		},
		ClassComparisons:   []GroupComparison{},
		PackageComparisons: []GroupComparison{},
		ItemAnalysis:       []ItemAnalysisRow{},
		ExamTrends:         []ExamTrendPoint{},
		Individuals:        filtered,
	}

	// Count enrolled students if an exam is selected.
	if filter.ExamID > 0 {
		type cnt struct{ Total int }
		cRow, _ := db.Select[cnt](ctx, `
			select count(distinct u.id) as total
			from users u
			join roles r on r.id = u.role_id and r.name = 'mahasiswa'
			join exam_classes ec on ec.class_id = u.class_id
			where ec.exam_id = ? and u.is_active = true
		`, filter.ExamID)
		if len(cRow) > 0 {
			data.KPI.TotalEnrolled = cRow[0].Total
		}
	} else {
		data.KPI.TotalEnrolled = len(filtered)
	}

	var scores []float64
	var totalDur float64
	durCount := 0
	byClass := map[string][]IndividualScoreRow{}
	byPkg := map[string][]IndividualScoreRow{}

	for _, r := range filtered {
		switch r.Status {
		case models.AttemptInProgress:
			data.KPI.InProgress++
		case models.AttemptGradingPending:
			data.KPI.TotalSubmitted++
			data.KPI.PendingEssay++
		default:
			data.KPI.TotalSubmitted++
			data.KPI.TotalGraded++
		}
		if r.SubmittedAt != nil && r.DurationMins >= 0 {
			totalDur += r.DurationMins
			durCount++
		}
		if r.FinalScore != nil {
			s := *r.FinalScore
			scores = append(scores, s)
			if r.IsPassed != nil && *r.IsPassed {
				data.KPI.PassedCount++
			} else {
				data.KPI.FailedCount++
			}
			switch {
			case s >= 85:
				data.Histogram[4].Count++
			case s >= 70:
				data.Histogram[3].Count++
			case s >= 55:
				data.Histogram[2].Count++
			case s >= 40:
				data.Histogram[1].Count++
			default:
				data.Histogram[0].Count++
			}
		}
		byClass[r.ClassCode] = append(byClass[r.ClassCode], r)
		byPkg[r.PackageCode] = append(byPkg[r.PackageCode], r)
	}

	if len(scores) > 0 {
		sort.Float64s(scores)
		sum := 0.0
		for _, s := range scores {
			sum += s
		}
		data.KPI.AverageScore = round2(sum / float64(len(scores)))
		data.KPI.MedianScore = round2(calcMedian(scores))
		data.KPI.LowestScore = round2(scores[0])
		data.KPI.HighestScore = round2(scores[len(scores)-1])
		data.KPI.PassRate = round2((float64(data.KPI.PassedCount) / float64(len(scores))) * 100.0)
	}
	if durCount > 0 {
		data.KPI.AvgDurationMins = round2(totalDur / float64(durCount))
	}

	data.ClassComparisons = buildGroupComparisons(byClass, func(k string, items []IndividualScoreRow) string {
		if len(items) > 0 && items[0].ClassName != "-" {
			return items[0].ClassCode + " · " + items[0].ClassName
		}
		return k
	})
	data.PackageComparisons = buildGroupComparisons(byPkg, func(k string, items []IndividualScoreRow) string {
		return "Paket " + k
	})

	// Item analysis (cross-package canonical aggregation) when exam_id is selected.
	if filter.ExamID > 0 {
		data.ItemAnalysis, _ = computeCanonicalItemAnalysis(ctx, filter.ExamID, filter.ClassID, filter.PackageCode)
	}

	// Exam trend across exams.
	trendSQL := `
		select
			e.id as exam_id,
			e.title,
			e.exam_type,
			coalesce(avg(ea.final_score), 0) as avg_score,
			coalesce(avg(case when ea.is_passed then 100.0 else 0.0 end), 0) as pass_rate,
			count(ea.id) as participants
		from exams e
		join courses cr on cr.id = e.course_id
		left join exam_attempts ea on ea.exam_id = e.id and ea.final_score is not null
		where 1=1
	`
	var tArgs []any
	if allowedLecturerID > 0 {
		trendSQL += " and (cr.lecturer_id = ? or e.created_by = ?)"
		tArgs = append(tArgs, allowedLecturerID, allowedLecturerID)
	}
	trendSQL += " group by e.id, e.title, e.exam_type, e.starts_at order by e.starts_at asc, e.id asc limit 12"
	trends, err := db.Select[ExamTrendPoint](ctx, trendSQL, tArgs...)
	if err == nil {
		for i := range trends {
			trends[i].AvgScore = round2(trends[i].AvgScore)
			trends[i].PassRate = round2(trends[i].PassRate)
		}
		data.ExamTrends = trends
	}

	return data, nil
}

func buildGroupComparisons(grouped map[string][]IndividualScoreRow, labelFn func(string, []IndividualScoreRow) string) []GroupComparison {
	keys := make([]string, 0, len(grouped))
	for k := range grouped {
		keys = append(keys, k)
	}
	sort.Strings(keys)

	out := make([]GroupComparison, 0, len(keys))
	for _, k := range keys {
		items := grouped[k]
		var scores []float64
		passed := 0
		for _, it := range items {
			if it.FinalScore != nil {
				scores = append(scores, *it.FinalScore)
				if it.IsPassed != nil && *it.IsPassed {
					passed++
				}
			}
		}
		gc := GroupComparison{
			Key:          k,
			Label:        labelFn(k, items),
			Participants: len(items),
		}
		if len(scores) > 0 {
			sort.Float64s(scores)
			sum := 0.0
			for _, s := range scores {
				sum += s
			}
			gc.AvgScore = round2(sum / float64(len(scores)))
			gc.MedianScore = round2(calcMedian(scores))
			gc.MaxScore = round2(scores[len(scores)-1])
			gc.PassRate = round2((float64(passed) / float64(len(scores))) * 100.0)
		}
		out = append(out, gc)
	}
	return out
}

func computeCanonicalItemAnalysis(ctx context.Context, examID, classID int64, pkgCode string) ([]ItemAnalysisRow, error) {
	eqs, err := model.Query[models.ExamQuestion]().
		Where("exam_id", "=", examID).
		OrderBy("order_index").
		Get(ctx)
	if err != nil {
		return nil, err
	}

	sql := `
		select
			aa.exam_question_id,
			count(aa.id) as answered,
			sum(case when aa.is_correct = true then 1 else 0 end) as correct_count
		from attempt_answers aa
		join exam_attempts ea on ea.id = aa.attempt_id
		join exam_packages ep on ep.id = ea.package_id
		where ea.exam_id = ? and ea.status in ('submitted','grading_pending','graded')
	`
	args := []any{examID}
	if classID > 0 {
		sql += " and ea.class_id = ?"
		args = append(args, classID)
	}
	if strings.TrimSpace(pkgCode) != "" {
		sql += " and ep.code = ?"
		args = append(args, strings.ToUpper(strings.TrimSpace(pkgCode)))
	}
	sql += " group by aa.exam_question_id"

	type stat struct {
		ExamQuestionID int64
		Answered       int
		CorrectCount   int
	}
	stats, err := db.Select[stat](ctx, sql, args...)
	if err != nil {
		return nil, err
	}
	statMap := make(map[int64]stat, len(stats))
	for _, s := range stats {
		statMap[s.ExamQuestionID] = s
	}

	out := make([]ItemAnalysisRow, 0, len(eqs))
	for _, eq := range eqs {
		var snap QuestionSnapshot
		_ = json.Unmarshal([]byte(eq.QuestionSnapshot), &snap)
		st := statMap[eq.ID]
		rate := 0.0
		if st.Answered > 0 {
			rate = round2((float64(st.CorrectCount) / float64(st.Answered)) * 100.0)
		}
		cat := "Ideal"
		switch {
		case st.Answered == 0:
			cat = "Belum Ada Data"
		case rate > 85:
			cat = "Terlalu Mudah"
		case rate < 30:
			cat = "Sangat Sulit"
		}
		out = append(out, ItemAnalysisRow{
			CanonicalNo:    eq.OrderIndex,
			ExamQuestionID: eq.ID,
			QuestionType:   snap.QuestionType,
			TypeLabel:      models.QuestionTypeLabel(snap.QuestionType),
			Topic:          snap.Topic,
			StemPreview:    truncateText(snap.StemHTML, 85),
			Answered:       st.Answered,
			CorrectCount:   st.CorrectCount,
			CorrectRate:    rate,
			Category:       cat,
		})
	}
	return out, nil
}

func BuildAttemptDetailAnswers(ctx context.Context, attempt *models.ExamAttempt) ([]AttemptDetailAnswerRow, error) {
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

	out := make([]AttemptDetailAnswerRow, 0, len(order))
	for idx, eqID := range order {
		eq, ok := eqMap[eqID]
		if !ok {
			continue
		}
		var snap QuestionSnapshot
		_ = json.Unmarshal([]byte(eq.QuestionSnapshot), &snap)
		var key QuestionAnswerKey
		_ = json.Unmarshal([]byte(eq.AnswerKeySnapshot), &key)
		spec := optOrders[strconv.FormatInt(eqID, 10)]
		dispOpts := ReorderOptionsForDisplay(snap, spec)

		row := AttemptDetailAnswerRow{
			DisplayNumber:  idx + 1,
			CanonicalNo:    eq.OrderIndex,
			ExamQuestionID: eq.ID,
			QuestionType:   snap.QuestionType,
			TypeLabel:      models.QuestionTypeLabel(snap.QuestionType),
			Topic:          snap.Topic,
			Points:         eq.Points,
			StemHTML:       snap.StemHTML,
			MediaIDs:       defaultSlice(snap.MediaIDs),
			Options:        dispOpts,
			AnswerKey:      key,
			AnswerDisplay:  formatAnswerDisplay(snap.QuestionType, dispOpts, key),
		}
		if a, ok := ansMap[eqID]; ok {
			row.AnswerID = a.ID
			row.IsCorrect = a.IsCorrect
			row.EarnedPoints = a.EarnedPoints
			row.GraderNote = a.GraderNote
			if a.AnswerJSON != nil && *a.AnswerJSON != "" {
				var p StudentAnswerPayload
				if json.Unmarshal([]byte(*a.AnswerJSON), &p) == nil {
					row.StudentAnswer = &p
				}
			}
		}
		out = append(out, row)
	}
	return out, nil
}

func ExportAnalyticsXLSX(data *AnalyticsDashboardData) ([]byte, error) {
	sheet1 := [][]string{
		{"Peringkat", "NIM", "Nama Mahasiswa", "Kelas", "Ujian", "Paket", "Status", "Durasi (Menit)", "Skor Objektif", "Skor Esai", "Nilai Akhir", "Predikat", "Kelulusan", "Pelanggaran Tab"},
	}
	for i, r := range data.Individuals {
		scoreStr := "-"
		if r.FinalScore != nil {
			scoreStr = fmt.Sprintf("%.2f", *r.FinalScore)
		}
		passStr := "-"
		if r.IsPassed != nil {
			if *r.IsPassed {
				passStr = "Lulus"
			} else {
				passStr = "Tidak Lulus"
			}
		}
		sheet1 = append(sheet1, []string{
			strconv.Itoa(i + 1),
			r.NIM,
			r.NamaLengkap,
			r.ClassCode,
			r.ExamTitle,
			r.PackageLabel,
			r.Status,
			fmt.Sprintf("%.1f", r.DurationMins),
			fmt.Sprintf("%.2f", r.AutoScore),
			fmt.Sprintf("%.2f", r.ManualScore),
			scoreStr,
			r.GradeLetter,
			passStr,
			strconv.Itoa(r.TabViolationsCount),
		})
	}

	sheet2 := [][]string{
		{"Kategori", "Nama Grup", "Jumlah Peserta", "Rata-rata", "Median", "Tertinggi", "Kelulusan (%)"},
	}
	for _, c := range data.ClassComparisons {
		sheet2 = append(sheet2, []string{"Kelas", c.Label, strconv.Itoa(c.Participants), fmt.Sprintf("%.2f", c.AvgScore), fmt.Sprintf("%.2f", c.MedianScore), fmt.Sprintf("%.2f", c.MaxScore), fmt.Sprintf("%.1f%%", c.PassRate)})
	}
	for _, p := range data.PackageComparisons {
		sheet2 = append(sheet2, []string{"Paket", p.Label, strconv.Itoa(p.Participants), fmt.Sprintf("%.2f", p.AvgScore), fmt.Sprintf("%.2f", p.MedianScore), fmt.Sprintf("%.2f", p.MaxScore), fmt.Sprintf("%.1f%%", p.PassRate)})
	}

	sheet3 := [][]string{
		{"No Soal Kanonis", "Tipe Soal", "Topik", "Cuplikan Soal", "Dijawab", "Benar", "Persentase Benar (%)", "Kategori"},
	}
	for _, it := range data.ItemAnalysis {
		sheet3 = append(sheet3, []string{
			strconv.Itoa(it.CanonicalNo),
			it.TypeLabel,
			it.Topic,
			it.StemPreview,
			strconv.Itoa(it.Answered),
			strconv.Itoa(it.CorrectCount),
			fmt.Sprintf("%.1f%%", it.CorrectRate),
			it.Category,
		})
	}

	return BuildXLSX([]XLSXSheet{
		{Name: "Nilai_Individu", Rows: sheet1},
		{Name: "Ringkasan_Kelas_Paket", Rows: sheet2},
		{Name: "Analisis_Butir_Soal", Rows: sheet3},
	})
}

func calcMedian(sorted []float64) float64 {
	n := len(sorted)
	if n == 0 {
		return 0
	}
	if n%2 == 1 {
		return sorted[n/2]
	}
	return (sorted[n/2-1] + sorted[n/2]) / 2.0
}

func SafeFloat(v *float64) float64 {
	if v == nil || math.IsNaN(*v) {
		return 0
	}
	return *v
}
