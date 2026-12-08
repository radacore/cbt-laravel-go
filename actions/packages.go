package actions

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"slices"
	"sort"
	"strconv"

	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type OptionOrderSpec struct {
	Choices      []string `json:"choices,omitempty"`
	Left         []string `json:"left,omitempty"`
	Right        []string `json:"right,omitempty"`
	Statements   []string `json:"statements,omitempty"`
	InitialOrder []string `json:"initial_order,omitempty"`
}

var PackageCodes = []string{"A", "B", "C", "D", "E"}

// GenerateExamPackages automatically creates Paket A, Paket B, ... from the exam's canonical questions.
func GenerateExamPackages(ctx context.Context, exam *models.Exam, baseSeed int64) ([]models.ExamPackage, error) {
	examQuestions, err := model.Query[models.ExamQuestion]().
		Where("exam_id", "=", exam.ID).
		OrderBy("order_index").
		Get(ctx)
	if err != nil {
		return nil, fmt.Errorf("load exam questions: %w", err)
	}
	if len(examQuestions) == 0 {
		return nil, fmt.Errorf("ujian belum memiliki soal untuk dipaketkan")
	}

	pkgCount := exam.PackageCount
	if pkgCount < 1 {
		pkgCount = 1
	}
	if pkgCount > len(PackageCodes) {
		pkgCount = len(PackageCodes)
	}
	if baseSeed == 0 {
		baseSeed = date.Now(ctx).UnixNano() + exam.ID*1009
	}

	var created []models.ExamPackage
	err = db.Transaction(ctx, func(tx context.Context) error {
		hasAttempts, err := db.Table("exam_attempts").Where("exam_id", "=", exam.ID).Exists(tx)
		if err != nil {
			return err
		}
		if hasAttempts {
			return fmt.Errorf("paket ujian tidak dapat di-generate ulang karena sudah ada mahasiswa yang mulai mengerjakan")
		}

		if _, err := db.Table("exam_packages").Where("exam_id", "=", exam.ID).Delete(tx); err != nil {
			return err
		}

		// Group questions by difficulty for optional stratified_pool_split.
		perPackagePools := buildPackagePools(examQuestions, pkgCount, exam.PackageStrategy, baseSeed)
		prevOrders := make(map[string]bool)

		for pIdx := 0; pIdx < pkgCount; pIdx++ {
			code := PackageCodes[pIdx]
			pkgSeed := baseSeed + int64(pIdx+1)*7919
			rng := rand.New(rand.NewPCG(uint64(pkgSeed), uint64(exam.ID*997+int64(pIdx+17))))

			pool := append([]models.ExamQuestion(nil), perPackagePools[pIdx]...)
			if pkgCount > 1 || len(pool) > 1 {
				for attempt := 0; attempt < 8; attempt++ {
					shuffleSlice(rng, pool)
					sig := questionOrderSignature(pool)
					if !prevOrders[sig] || len(pool) <= 1 {
						prevOrders[sig] = true
						break
					}
				}
			}

			qOrder := make([]int64, len(pool))
			optOrders := make(map[string]OptionOrderSpec, len(pool))

			for i, eq := range pool {
				qOrder[i] = eq.ID
				optOrders[strconv.FormatInt(eq.ID, 10)] = buildOptionOrderForQuestion(rng, eq, pIdx)
			}

			qOrderBytes, _ := json.Marshal(qOrder)
			optOrderBytes, _ := json.Marshal(optOrders)

			pkg := models.ExamPackage{
				ExamID:        exam.ID,
				Code:          code,
				Label:         "Paket " + code,
				Seed:          pkgSeed,
				QuestionOrder: string(qOrderBytes),
				OptionOrders:  string(optOrderBytes),
			}
			if err := model.Create(tx, &pkg); err != nil {
				return err
			}
			created = append(created, pkg)
		}
		return nil
	})
	if err != nil {
		return nil, err
	}
	return created, nil
}

func buildPackagePools(all []models.ExamQuestion, pkgCount int, strategy string, seed int64) [][]models.ExamQuestion {
	pools := make([][]models.ExamQuestion, pkgCount)
	if strategy != models.PackageStrategyStratifiedPool || pkgCount <= 1 || len(all) < pkgCount*2 {
		for i := 0; i < pkgCount; i++ {
			pools[i] = append([]models.ExamQuestion(nil), all...)
		}
		return pools
	}

	// Stratified split by difficulty so each package gets balanced easy/medium/hard items.
	buckets := map[string][]models.ExamQuestion{}
	for _, eq := range all {
		var snap QuestionSnapshot
		_ = json.Unmarshal([]byte(eq.QuestionSnapshot), &snap)
		diff := snap.Difficulty
		if diff == "" {
			diff = models.DifficultyMedium
		}
		buckets[diff] = append(buckets[diff], eq)
	}
	rng := rand.New(rand.NewPCG(uint64(seed), 1337))
	keys := []string{models.DifficultyEasy, models.DifficultyMedium, models.DifficultyHard}
	cursor := 0
	for _, k := range keys {
		list := buckets[k]
		shuffleSlice(rng, list)
		for _, eq := range list {
			pools[cursor%pkgCount] = append(pools[cursor%pkgCount], eq)
			cursor++
		}
	}
	return pools
}

func buildOptionOrderForQuestion(rng *rand.Rand, eq models.ExamQuestion, pkgIdx int) OptionOrderSpec {
	var snap QuestionSnapshot
	_ = json.Unmarshal([]byte(eq.QuestionSnapshot), &snap)
	var key QuestionAnswerKey
	_ = json.Unmarshal([]byte(eq.AnswerKeySnapshot), &key)

	spec := OptionOrderSpec{}
	switch snap.QuestionType {
	case models.QuestionMultipleChoice, models.QuestionMultipleSelect:
		var movable, pinned []string
		for _, c := range snap.Options.Choices {
			if c.PinLast {
				pinned = append(pinned, c.ID)
			} else {
				movable = append(movable, c.ID)
			}
		}
		if len(movable) > 1 {
			// Ensure different package index produces distinct permutation where possible.
			orig := append([]string(nil), movable...)
			shuffleSlice(rng, movable)
			if pkgIdx > 0 && slices.Equal(movable, orig) {
				movable = append(movable[1:], movable[0])
			}
		}
		spec.Choices = append(movable, pinned...)

	case models.QuestionMatching:
		left := make([]string, len(snap.Options.LeftItems))
		for i, item := range snap.Options.LeftItems {
			left[i] = item.ID
		}
		right := make([]string, len(snap.Options.RightItems))
		for i, item := range snap.Options.RightItems {
			right[i] = item.ID
		}
		if len(left) > 1 {
			origL := append([]string(nil), left...)
			shuffleSlice(rng, left)
			if pkgIdx > 0 && slices.Equal(left, origL) {
				left = append(left[1:], left[0])
			}
		}
		if len(right) > 1 {
			origR := append([]string(nil), right...)
			shuffleSlice(rng, right)
			if pkgIdx > 0 && slices.Equal(right, origR) {
				right = append(right[1:], right[0])
			}
		}
		spec.Left = left
		spec.Right = right

	case models.QuestionTrueFalse:
		if len(snap.Options.Statements) > 1 {
			st := make([]string, len(snap.Options.Statements))
			for i, s := range snap.Options.Statements {
				st[i] = s.ID
			}
			shuffleSlice(rng, st)
			spec.Statements = st
		}

	case models.QuestionOrdering:
		ids := make([]string, len(snap.Options.Items))
		for i, item := range snap.Options.Items {
			ids[i] = item.ID
		}
		if len(ids) > 1 {
			for tries := 0; tries < 10; tries++ {
				shuffleSlice(rng, ids)
				if !slices.Equal(ids, key.CorrectOrder) {
					break
				}
			}
			if slices.Equal(ids, key.CorrectOrder) {
				ids[0], ids[1] = ids[1], ids[0]
			}
		}
		spec.InitialOrder = ids
	}

	return spec
}

// AssignPackageForStudent deterministically selects Paket A/B/C for a student according to exam.PackageDistribution.
func AssignPackageForStudent(ctx context.Context, exam *models.Exam, student *models.User) (*models.ExamPackage, error) {
	packages, err := model.Query[models.ExamPackage]().
		Where("exam_id", "=", exam.ID).
		OrderBy("code").
		Get(ctx)
	if err != nil {
		return nil, err
	}
	if len(packages) == 0 {
		packages, err = GenerateExamPackages(ctx, exam, 0)
		if err != nil {
			return nil, err
		}
	}
	if len(packages) == 1 {
		return &packages[0], nil
	}

	switch exam.PackageDistribution {
	case models.DistByClass:
		if student.ClassID != nil {
			ec, err := model.Query[models.ExamClass]().
				Where("exam_id", "=", exam.ID).
				Where("class_id", "=", *student.ClassID).
				First(ctx)
			if err == nil && ec.AssignedPackageCode != nil && *ec.AssignedPackageCode != "" {
				for i := range packages {
					if packages[i].Code == *ec.AssignedPackageCode {
						return &packages[i], nil
					}
				}
			}
			// Fallback: rotate package by class_id.
			idx := int(*student.ClassID) % len(packages)
			return &packages[idx], nil
		}

	case models.DistRandomBalanced:
		// Pick the package currently holding the fewest attempts in this exam.
		type pkgCount struct {
			PackageID int64
			Total     int64
		}
		counts, _ := db.Select[pkgCount](ctx, `
			select package_id, count(*) as total
			from exam_attempts
			where exam_id = ?
			group by package_id
		`, exam.ID)
		cMap := map[int64]int64{}
		for _, c := range counts {
			cMap[c.PackageID] = c.Total
		}
		bestIdx := 0
		bestCount := cMap[packages[0].ID]
		for i := 1; i < len(packages); i++ {
			if cMap[packages[i].ID] < bestCount {
				bestCount = cMap[packages[i].ID]
				bestIdx = i
			}
		}
		return &packages[bestIdx], nil
	}

	// Default: balanced_round_robin ordered by username (NIM) inside the student's class
	// so adjacent students in attendance/seating automatically receive different packages (A, B, A, B...).
	if student.ClassID != nil {
		type studentRank struct {
			ID       int64
			Username string
		}
		classmates, err := db.Select[studentRank](ctx, `
			select id, username
			from users
			where class_id = ? and is_active = true
			order by username asc, id asc
		`, *student.ClassID)
		if err == nil && len(classmates) > 0 {
			for rank, m := range classmates {
				if m.ID == student.ID {
					return &packages[rank%len(packages)], nil
				}
			}
		}
	}

	// Deterministic fallback by student ID.
	return &packages[int(student.ID)%len(packages)], nil
}

func shuffleSlice[T any](rng *rand.Rand, s []T) {
	for i := len(s) - 1; i > 0; i-- {
		j := rng.IntN(i + 1)
		s[i], s[j] = s[j], s[i]
	}
}

func questionOrderSignature(pool []models.ExamQuestion) string {
	var out string
	for i, eq := range pool {
		if i > 0 {
			out += ","
		}
		out += strconv.FormatInt(eq.ID, 10)
	}
	return out
}

// ReorderOptionsForDisplay transforms a QuestionSnapshot's options into the package-specific display order.
func ReorderOptionsForDisplay(snap QuestionSnapshot, spec OptionOrderSpec) QuestionOptions {
	out := snap.Options

	if len(spec.Choices) > 0 && len(snap.Options.Choices) > 0 {
		byID := make(map[string]ChoiceItem, len(snap.Options.Choices))
		for _, c := range snap.Options.Choices {
			byID[c.ID] = c
		}
		ordered := make([]ChoiceItem, 0, len(snap.Options.Choices))
		seen := map[string]bool{}
		for _, id := range spec.Choices {
			if item, ok := byID[id]; ok && !seen[id] {
				ordered = append(ordered, item)
				seen[id] = true
			}
		}
		for _, c := range snap.Options.Choices {
			if !seen[c.ID] {
				ordered = append(ordered, c)
			}
		}
		out.Choices = ordered
	}

	if len(spec.Left) > 0 && len(snap.Options.LeftItems) > 0 {
		byID := make(map[string]MatchingItem, len(snap.Options.LeftItems))
		for _, item := range snap.Options.LeftItems {
			byID[item.ID] = item
		}
		ordered := make([]MatchingItem, 0, len(snap.Options.LeftItems))
		seen := map[string]bool{}
		for _, id := range spec.Left {
			if item, ok := byID[id]; ok && !seen[id] {
				ordered = append(ordered, item)
				seen[id] = true
			}
		}
		for _, item := range snap.Options.LeftItems {
			if !seen[item.ID] {
				ordered = append(ordered, item)
			}
		}
		out.LeftItems = ordered
	}

	if len(spec.Right) > 0 && len(snap.Options.RightItems) > 0 {
		byID := make(map[string]MatchingItem, len(snap.Options.RightItems))
		for _, item := range snap.Options.RightItems {
			byID[item.ID] = item
		}
		ordered := make([]MatchingItem, 0, len(snap.Options.RightItems))
		seen := map[string]bool{}
		for _, id := range spec.Right {
			if item, ok := byID[id]; ok && !seen[id] {
				ordered = append(ordered, item)
				seen[id] = true
			}
		}
		for _, item := range snap.Options.RightItems {
			if !seen[item.ID] {
				ordered = append(ordered, item)
			}
		}
		out.RightItems = ordered
	}

	if len(spec.Statements) > 0 && len(snap.Options.Statements) > 0 {
		byID := make(map[string]TrueFalseStatement, len(snap.Options.Statements))
		for _, item := range snap.Options.Statements {
			byID[item.ID] = item
		}
		ordered := make([]TrueFalseStatement, 0, len(snap.Options.Statements))
		for _, id := range spec.Statements {
			if item, ok := byID[id]; ok {
				ordered = append(ordered, item)
			}
		}
		if len(ordered) == len(snap.Options.Statements) {
			out.Statements = ordered
		}
	}

	if len(spec.InitialOrder) > 0 && len(snap.Options.Items) > 0 {
		byID := make(map[string]OrderingItem, len(snap.Options.Items))
		for _, item := range snap.Options.Items {
			byID[item.ID] = item
		}
		ordered := make([]OrderingItem, 0, len(snap.Options.Items))
		for _, id := range spec.InitialOrder {
			if item, ok := byID[id]; ok {
				ordered = append(ordered, item)
			}
		}
		if len(ordered) == len(snap.Options.Items) {
			out.Items = ordered
		}
	}

	return out
}

// PackagePreviewItem is used on Exams/Packages.tsx so lecturers can compare Paket A vs Paket B.
type PackagePreviewItem struct {
	DisplayNumber int             `json:"display_number"`
	CanonicalNo   int             `json:"canonical_no"`
	ExamQuestionID int64          `json:"exam_question_id"`
	QuestionType  string          `json:"question_type"`
	TypeLabel     string          `json:"type_label"`
	Difficulty    string          `json:"difficulty"`
	Points        float64         `json:"points"`
	StemHTML      string          `json:"stem_html"`
	MediaIDs      []string        `json:"media_ids"`
	Options       QuestionOptions `json:"options"`
	AnswerDisplay string          `json:"answer_display"`
}

func BuildPackagePreview(eqs []models.ExamQuestion, pkg models.ExamPackage) []PackagePreviewItem {
	byID := make(map[int64]models.ExamQuestion, len(eqs))
	for _, eq := range eqs {
		byID[eq.ID] = eq
	}
	var order []int64
	_ = json.Unmarshal([]byte(pkg.QuestionOrder), &order)
	optOrders := map[string]OptionOrderSpec{}
	_ = json.Unmarshal([]byte(pkg.OptionOrders), &optOrders)

	items := make([]PackagePreviewItem, 0, len(order))
	for idx, eqID := range order {
		eq, ok := byID[eqID]
		if !ok {
			continue
		}
		var snap QuestionSnapshot
		_ = json.Unmarshal([]byte(eq.QuestionSnapshot), &snap)
		var key QuestionAnswerKey
		_ = json.Unmarshal([]byte(eq.AnswerKeySnapshot), &key)
		spec := optOrders[strconv.FormatInt(eqID, 10)]
		reordered := ReorderOptionsForDisplay(snap, spec)

		items = append(items, PackagePreviewItem{
			DisplayNumber:  idx + 1,
			CanonicalNo:    eq.OrderIndex,
			ExamQuestionID: eq.ID,
			QuestionType:   snap.QuestionType,
			TypeLabel:      models.QuestionTypeLabel(snap.QuestionType),
			Difficulty:     snap.Difficulty,
			Points:         eq.Points,
			StemHTML:       snap.StemHTML,
			MediaIDs:       defaultSlice(snap.MediaIDs),
			Options:        reordered,
			AnswerDisplay:  formatAnswerDisplay(snap.QuestionType, reordered, key),
		})
	}
	return items
}

func formatAnswerDisplay(qType string, disp QuestionOptions, key QuestionAnswerKey) string {
	letters := []string{"A", "B", "C", "D", "E", "F"}
	switch qType {
	case models.QuestionMultipleChoice:
		for i, c := range disp.Choices {
			if c.ID == key.CorrectID && i < len(letters) {
				return fmt.Sprintf("Opsi %s (%s)", letters[i], truncateText(c.Text, 40))
			}
		}
		return key.CorrectID
	case models.QuestionMultipleSelect:
		var matched []string
		for i, c := range disp.Choices {
			if slices.Contains(key.CorrectIDs, c.ID) && i < len(letters) {
				matched = append(matched, letters[i])
			}
		}
		sort.Strings(matched)
		return "Opsi " + joinStrings(matched, ", ")
	case models.QuestionMatching:
		rightIdx := map[string]int{}
		for i, r := range disp.RightItems {
			rightIdx[r.ID] = i + 1
		}
		var pairs []string
		for i, l := range disp.LeftItems {
			if targetR, ok := key.Pairs[l.ID]; ok {
				pairs = append(pairs, fmt.Sprintf("%d→%d", i+1, rightIdx[targetR]))
			}
		}
		return joinStrings(pairs, " · ")
	case models.QuestionTrueFalse:
		if key.BoolValue != nil {
			if *key.BoolValue {
				return "Benar"
			}
			return "Salah"
		}
		return "Multi-pernyataan"
	case models.QuestionShortAnswer:
		return joinStrings(key.AcceptedTexts, " / ")
	case models.QuestionOrdering:
		return joinStrings(key.CorrectOrder, " → ")
	case models.QuestionEssay:
		return "Koreksi Manual"
	default:
		return "-"
	}
}

func joinStrings(s []string, sep string) string {
	out := ""
	for i, item := range s {
		if i > 0 {
			out += sep
		}
		out += item
	}
	return out
}
