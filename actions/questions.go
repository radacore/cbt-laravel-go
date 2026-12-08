package actions

import (
	"archive/zip"
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"path/filepath"
	"strconv"
	"strings"

	"go.laravel.com/db"
	"go.laravel.com/model"

	"app/models"
)

type ChoiceItem struct {
	ID        string  `json:"id"`
	Text      string  `json:"text"`
	MediaUUID *string `json:"media_uuid,omitempty"`
	PinLast   bool    `json:"pin_last,omitempty"`
}

type MatchingItem struct {
	ID        string  `json:"id"`
	Text      string  `json:"text"`
	MediaUUID *string `json:"media_uuid,omitempty"`
}

type TrueFalseStatement struct {
	ID   string `json:"id"`
	Text string `json:"text"`
}

type OrderingItem struct {
	ID   string `json:"id"`
	Text string `json:"text"`
}

type QuestionOptions struct {
	Choices    []ChoiceItem         `json:"choices,omitempty"`
	LeftItems  []MatchingItem       `json:"left_items,omitempty"`
	RightItems []MatchingItem       `json:"right_items,omitempty"`
	Statements []TrueFalseStatement `json:"statements,omitempty"`
	Items      []OrderingItem       `json:"items,omitempty"`
	Placeholder string              `json:"placeholder,omitempty"`
}

type QuestionAnswerKey struct {
	CorrectID      string            `json:"correct_id,omitempty"`      // multiple_choice
	CorrectIDs     []string          `json:"correct_ids,omitempty"`     // multiple_select
	Pairs          map[string]string `json:"pairs,omitempty"`           // matching: left_id -> right_id
	BoolValue      *bool             `json:"bool_value,omitempty"`      // true_false (single)
	BoolMap        map[string]bool   `json:"bool_map,omitempty"`        // true_false (multi-statement)
	AcceptedTexts  []string          `json:"accepted_texts,omitempty"`  // short_answer
	CaseSensitive  bool              `json:"case_sensitive,omitempty"`
	CorrectOrder   []string          `json:"correct_order,omitempty"`   // ordering
	Rubric         string            `json:"rubric,omitempty"`          // essay
}

type QuestionSnapshot struct {
	QuestionID   int64           `json:"question_id"`
	QuestionType string          `json:"question_type"`
	Topic        string          `json:"topic,omitempty"`
	Difficulty   string          `json:"difficulty"`
	VariantGroup string          `json:"variant_group,omitempty"`
	ScoringMode  string          `json:"scoring_mode"`
	StemHTML     string          `json:"stem_html"`
	MediaIDs     []string        `json:"media_ids"`
	Options      QuestionOptions `json:"options"`
	Explanation  string          `json:"explanation,omitempty"`
}

type BulkQuestionPreviewRow struct {
	RowNumber    int     `json:"row_number"`
	QuestionType string  `json:"question_type"`
	Topic        string  `json:"topic"`
	Difficulty   string  `json:"difficulty"`
	Points       float64 `json:"points"`
	StemPreview  string  `json:"stem_preview"`
	HasImage     bool    `json:"has_image"`
	Status       string  `json:"status"` // valid, error
	Message      string  `json:"message"`
}

type BulkQuestionImportResult struct {
	TotalRows    int                      `json:"total_rows"`
	CreatedCount int                      `json:"created_count"`
	ErrorCount   int                      `json:"error_count"`
	Rows         []BulkQuestionPreviewRow `json:"rows"`
}

func BuildQuestionTemplateXLSX() ([]byte, error) {
	rows := [][]string{
		{
			"tipe_soal", "topik", "kesulitan", "bobot", "pertanyaan", "gambar_soal",
			"opsi_a", "gambar_a", "opsi_b", "gambar_b", "opsi_c", "gambar_c", "opsi_d", "gambar_d", "opsi_e", "gambar_e",
			"kunci_jawaban", "mode_penilaian", "pembahasan",
		},
		{
			"multiple_choice", "Basis Data", "mudah", "2",
			"Perintah SQL untuk mengambil data unik tanpa duplikat adalah...", "",
			"SELECT DISTINCT", "", "SELECT UNIQUE", "", "SELECT ONLY", "", "SELECT SINGLE", "", "", "",
			"A", "exact", "DISTINCT digunakan untuk menyaring baris duplikat pada hasil query.",
		},
		{
			"multiple_select", "PostgreSQL", "sedang", "2",
			"Pilih pernyataan yang benar mengenai PostgreSQL (jawaban lebih dari satu):", "",
			"Mendukung tipe data JSONB", "", "Mendukung transaksi ACID", "", "Hanya berjalan di Windows", "", "Mendukung indeks GIN", "", "", "",
			"A,B,D", "partial", "PostgreSQL lintas platform, ACID-compliant, serta mendukung JSONB dan GIN.",
		},
		{
			"matching", "Normalisasi", "sedang", "3",
			"Pasangkan konsep kunci basis data dengan fungsinya:", "",
			"Primary Key => Pengenal unik setiap baris tabel", "",
			"Foreign Key => Penghubung integritas referensial antar tabel", "",
			"Composite Index => Mempercepat query filter multi-kolom", "",
			"=> Menyimpan file video biner (pengecoh)", "", "", "",
			"AUTO", "partial", "Pada tipe matching, gunakan format 'Kiri => Kanan' dan '=> Pengecoh' untuk opsi distractor.",
		},
		{
			"true_false", "Jaringan", "mudah", "2",
			"Protokol HTTPS mengenkripsi komunikasi antara browser dan server menggunakan TLS.", "",
			"", "", "", "", "", "", "", "", "", "",
			"TRUE", "exact", "HTTPS berjalan di atas TLS untuk menjamin kerahasiaan dan integritas data.",
		},
		{
			"short_answer", "Algoritma", "sedang", "2",
			"Kompleksitas waktu rata-rata algoritma Binary Search pada array terurut adalah...", "",
			"", "", "", "", "", "", "", "", "", "",
			"O(log n)|log n", "exact", "Gunakan pemisah '|' untuk beberapa variasi jawaban benar.",
		},
		{
			"ordering", "SDLC", "sedang", "2",
			"Urutkan tahapan siklus pengembangan perangkat lunak secara kronologis:", "",
			"Analisis Kebutuhan", "", "Perancangan Sistem", "", "Implementasi Kode", "", "Pengujian & Deployment", "", "", "",
			"A,B,C,D", "partial", "Isi opsi A..E sesuai urutan yang benar dari awal ke akhir.",
		},
		{
			"essay", "Arsitektur", "sulit", "5",
			"Jelaskan perbedaan antara indeks B-Tree dan GIN pada PostgreSQL beserta contoh kasus penggunaannya.", "",
			"", "", "", "", "", "", "", "", "", "",
			"Rubrik: sebutkan struktur, kasus query range/equality vs JSONB/full-text, dan trade-off write.", "manual", "",
		},
	}
	return BuildXLSX([]XLSXSheet{{Name: "BankSoal", Rows: rows}})
}

func ImportQuestionsFromUpload(ctx context.Context, courseID, authorID int64, filename string, data []byte, commit bool) (*BulkQuestionImportResult, error) {
	lower := strings.ToLower(filename)
	var xlsxData []byte
	imageFiles := map[string][]byte{}

	if strings.HasSuffix(lower, ".zip") {
		const maxZipTotal = 60 << 20
		if len(data) > maxZipTotal {
			return nil, fmt.Errorf("ukuran file ZIP maksimal 60 MB")
		}
		zr, err := zip.NewReader(bytes.NewReader(data), int64(len(data)))
		if err != nil {
			return nil, fmt.Errorf("file ZIP tidak valid atau rusak")
		}
		var totalExtracted int64
		for _, f := range zr.File {
			if f.FileInfo().IsDir() {
				continue
			}
			cleanName := filepath.Clean(strings.ReplaceAll(f.Name, "\\", "/"))
			if strings.HasPrefix(cleanName, "..") || filepath.IsAbs(cleanName) || strings.Contains(cleanName, "__MACOSX") {
				continue
			}
			rc, err := f.Open()
			if err != nil {
				continue
			}
			content, err := io.ReadAll(io.LimitReader(rc, MaxQuestionImageBytes+1))
			_ = rc.Close()
			if err != nil {
				continue
			}
			totalExtracted += int64(len(content))
			if totalExtracted > maxZipTotal {
				return nil, fmt.Errorf("total ukuran isi ZIP melebihi batas keamanan 60 MB")
			}
			base := strings.ToLower(filepath.Base(cleanName))
			if strings.HasPrefix(base, "._") || strings.HasPrefix(base, "~$") {
				continue
			}
			if strings.HasSuffix(base, ".xlsx") && xlsxData == nil {
				xlsxData = content
			} else if strings.HasSuffix(base, ".png") || strings.HasSuffix(base, ".jpg") || strings.HasSuffix(base, ".jpeg") || strings.HasSuffix(base, ".webp") || strings.HasSuffix(base, ".svg") {
				imageFiles[base] = content
				imageFiles[strings.ToLower(cleanName)] = content
			}
		}
		if len(xlsxData) == 0 {
			return nil, fmt.Errorf("tidak ditemukan file .xlsx di dalam arsip ZIP")
		}
	} else {
		xlsxData = data
	}

	sheets, err := ReadXLSXSheets(xlsxData)
	if err != nil {
		return nil, err
	}
	rows := sheets[0].Rows
	if len(rows) < 2 {
		return nil, fmt.Errorf("file Excel soal belum memiliki baris data")
	}

	headers := mapHeaders(rows[0])
	res := &BulkQuestionImportResult{}
	type preparedQuestion struct {
		RowNumber int
		Question  models.Question
		HasImage  bool
	}
	var prepared []preparedQuestion
	mediaCache := map[string]string{}

	resolveImage := func(tx context.Context, name string) (string, error) {
		name = strings.TrimSpace(name)
		if name == "" {
			return "", nil
		}
		key := strings.ToLower(filepath.Base(name))
		if cached, ok := mediaCache[key]; ok {
			return cached, nil
		}
		raw, ok := imageFiles[key]
		if !ok {
			raw, ok = imageFiles[strings.ToLower(name)]
		}
		if !ok {
			return "", fmt.Errorf("gambar %q tidak ditemukan dalam arsip ZIP", name)
		}
		if !commit {
			if _, _, err := DetectAllowedImageMime(raw, name); err != nil {
				return "", err
			}
			return "preview-" + key, nil
		}
		m, err := StoreQuestionMediaBytes(tx, authorID, name, raw)
		if err != nil {
			return "", err
		}
		mediaCache[key] = m.UUID
		return m.UUID, nil
	}

	parseAll := func(tx context.Context) error {
		for i := 1; i < len(rows); i++ {
			r := rows[i]
			if isRowEmpty(r) {
				continue
			}
			res.TotalRows++

			qType := normalizeQuestionType(cellByHeader(r, headers, "tipe_soal", "question_type", "tipe"))
			topic := strings.TrimSpace(cellByHeader(r, headers, "topik", "topic"))
			diff := normalizeDifficulty(cellByHeader(r, headers, "kesulitan", "difficulty"))
			points := parseFloatOrDefault(cellByHeader(r, headers, "bobot", "poin", "points"), 2.0)
			stem := strings.TrimSpace(cellByHeader(r, headers, "pertanyaan", "soal", "stem", "stem_html"))
			stemImg := strings.TrimSpace(cellByHeader(r, headers, "gambar_soal", "gambar", "image"))
			keyRaw := strings.TrimSpace(cellByHeader(r, headers, "kunci_jawaban", "kunci", "answer_key"))
			scoring := strings.ToLower(strings.TrimSpace(cellByHeader(r, headers, "mode_penilaian", "scoring_mode")))
			explanation := strings.TrimSpace(cellByHeader(r, headers, "pembahasan", "explanation"))

			previewRow := BulkQuestionPreviewRow{
				RowNumber:    i + 1,
				QuestionType: qType,
				Topic:        topic,
				Difficulty:   diff,
				Points:       points,
				StemPreview:  truncateText(stem, 90),
				Status:       "valid",
				Message:      "Valid",
			}

			if stem == "" {
				previewRow.Status = "error"
				previewRow.Message = "Teks pertanyaan wajib diisi"
				res.ErrorCount++
				res.Rows = append(res.Rows, previewRow)
				continue
			}
			if qType == "" {
				previewRow.Status = "error"
				previewRow.Message = "Tipe soal tidak dikenali"
				res.ErrorCount++
				res.Rows = append(res.Rows, previewRow)
				continue
			}

			var mediaIDs []string
			if stemImg != "" {
				uid, imgErr := resolveImage(tx, stemImg)
				if imgErr != nil {
					previewRow.Status = "error"
					previewRow.Message = imgErr.Error()
					res.ErrorCount++
					res.Rows = append(res.Rows, previewRow)
					continue
				}
				mediaIDs = append(mediaIDs, uid)
				previewRow.HasImage = true
			}

			optLetters := []string{"a", "b", "c", "d", "e"}
			optTexts := make([]string, 5)
			optImgs := make([]string, 5)
			for idx, l := range optLetters {
				optTexts[idx] = strings.TrimSpace(cellByHeader(r, headers, "opsi_"+l, "pilihan_"+l, l))
				optImgs[idx] = strings.TrimSpace(cellByHeader(r, headers, "gambar_"+l, "img_"+l))
			}

			opts := QuestionOptions{}
			key := QuestionAnswerKey{}
			var parseErr error

			switch qType {
			case models.QuestionMultipleChoice, models.QuestionMultipleSelect:
				for idx, txt := range optTexts {
					if txt == "" && optImgs[idx] == "" {
						continue
					}
					var imgPtr *string
					if optImgs[idx] != "" {
						uid, imgErr := resolveImage(tx, optImgs[idx])
						if imgErr != nil {
							parseErr = imgErr
							break
						}
						imgPtr = &uid
						previewRow.HasImage = true
					}
					id := strings.ToUpper(optLetters[idx])
					pinLast := strings.Contains(strings.ToLower(txt), "semua jawaban") || strings.Contains(strings.ToLower(txt), "tidak ada yang benar")
					opts.Choices = append(opts.Choices, ChoiceItem{
						ID:        id,
						Text:      txt,
						MediaUUID: imgPtr,
						PinLast:   pinLast,
					})
				}
				if parseErr == nil && len(opts.Choices) < 2 {
					parseErr = fmt.Errorf("minimal 2 opsi jawaban untuk %s", qType)
				}
				if parseErr == nil {
					if qType == models.QuestionMultipleChoice {
						k := strings.ToUpper(strings.TrimSpace(keyRaw))
						if k == "" {
							parseErr = fmt.Errorf("kunci jawaban (A–E) wajib diisi")
						}
						key.CorrectID = k
						if scoring == "" {
							scoring = models.ScoringExact
						}
					} else {
						parts := splitNonEmpty(strings.ToUpper(keyRaw), ",")
						if len(parts) == 0 {
							parseErr = fmt.Errorf("kunci jawaban PG Kompleks wajib diisi (misal A,C)")
						}
						key.CorrectIDs = parts
						if scoring == "" {
							scoring = models.ScoringPartial
						}
					}
				}

			case models.QuestionMatching:
				key.Pairs = map[string]string{}
				leftIdx := 0
				rightIdx := 0
				for idx, txt := range optTexts {
					if txt == "" {
						continue
					}
					var imgPtr *string
					if optImgs[idx] != "" {
						uid, imgErr := resolveImage(tx, optImgs[idx])
						if imgErr != nil {
							parseErr = imgErr
							break
						}
						imgPtr = &uid
						previewRow.HasImage = true
					}
					if strings.Contains(txt, "=>") {
						parts := strings.SplitN(txt, "=>", 2)
						leftTxt := strings.TrimSpace(parts[0])
						rightTxt := strings.TrimSpace(parts[1])
						if rightTxt == "" {
							parseErr = fmt.Errorf("format pencocokan harus 'Kiri => Kanan'")
							break
						}
						rightIdx++
						rID := fmt.Sprintf("R%d", rightIdx)
						opts.RightItems = append(opts.RightItems, MatchingItem{ID: rID, Text: rightTxt})
						if leftTxt != "" {
							leftIdx++
							lID := fmt.Sprintf("L%d", leftIdx)
							opts.LeftItems = append(opts.LeftItems, MatchingItem{ID: lID, Text: leftTxt, MediaUUID: imgPtr})
							key.Pairs[lID] = rID
						}
					} else {
						parseErr = fmt.Errorf("opsi pencocokan wajib menggunakan pemisah '=>'")
						break
					}
				}
				if parseErr == nil && len(opts.LeftItems) < 2 {
					parseErr = fmt.Errorf("soal pencocokan minimal memiliki 2 pasangan")
				}
				if scoring == "" {
					scoring = models.ScoringPartial
				}

			case models.QuestionTrueFalse:
				upper := strings.ToUpper(strings.TrimSpace(keyRaw))
				val := upper == "TRUE" || upper == "BENAR" || upper == "B" || upper == "1"
				if upper != "TRUE" && upper != "FALSE" && upper != "BENAR" && upper != "SALAH" && upper != "B" && upper != "S" {
					parseErr = fmt.Errorf("kunci Benar/Salah harus TRUE/FALSE atau BENAR/SALAH")
				}
				key.BoolValue = &val
				if scoring == "" {
					scoring = models.ScoringExact
				}

			case models.QuestionShortAnswer:
				accepted := splitNonEmpty(keyRaw, "|")
				if len(accepted) == 0 {
					parseErr = fmt.Errorf("kunci jawaban isian singkat wajib diisi")
				}
				key.AcceptedTexts = accepted
				if scoring == "" {
					scoring = models.ScoringExact
				}

			case models.QuestionOrdering:
				for idx, txt := range optTexts {
					if txt == "" {
						continue
					}
					id := strings.ToUpper(optLetters[idx])
					opts.Items = append(opts.Items, OrderingItem{ID: id, Text: txt})
					key.CorrectOrder = append(key.CorrectOrder, id)
				}
				if len(opts.Items) < 2 {
					parseErr = fmt.Errorf("soal pengurutan minimal 2 item")
				}
				if keyRaw != "" && strings.ToUpper(keyRaw) != "AUTO" {
					parts := splitNonEmpty(strings.ToUpper(keyRaw), ",")
					if len(parts) == len(opts.Items) {
						key.CorrectOrder = parts
					}
				}
				if scoring == "" {
					scoring = models.ScoringPartial
				}

			case models.QuestionEssay:
				key.Rubric = keyRaw
				scoring = models.ScoringManual
			}

			if parseErr != nil {
				previewRow.Status = "error"
				previewRow.Message = parseErr.Error()
				res.ErrorCount++
				res.Rows = append(res.Rows, previewRow)
				continue
			}

			if scoring != models.ScoringExact && scoring != models.ScoringPartial && scoring != models.ScoringManual {
				scoring = models.ScoringExact
			}

			mediaBytes, _ := json.Marshal(defaultSlice(mediaIDs))
			optBytes, _ := json.Marshal(opts)
			keyBytes, _ := json.Marshal(key)
			var topicPtr, expPtr *string
			if topic != "" {
				t := topic
				topicPtr = &t
			}
			if explanation != "" {
				e := explanation
				expPtr = &e
			}

			q := models.Question{
				CourseID:      courseID,
				CreatedBy:     authorID,
				QuestionType:  qType,
				Topic:         topicPtr,
				Difficulty:    diff,
				DefaultPoints: points,
				StemHTML:      stem,
				MediaIDs:      string(mediaBytes),
				OptionsJSON:   string(optBytes),
				AnswerKeyJSON: string(keyBytes),
				ScoringMode:   scoring,
				Explanation:   expPtr,
				IsActive:      true,
			}
			prepared = append(prepared, preparedQuestion{RowNumber: i + 1, Question: q, HasImage: previewRow.HasImage})
			res.Rows = append(res.Rows, previewRow)
		}

		if commit {
			for idx := range prepared {
				if err := model.Create(tx, &prepared[idx].Question); err != nil {
					return err
				}
				res.CreatedCount++
			}
		} else {
			res.CreatedCount = len(prepared)
		}
		return nil
	}

	if commit {
		if err := db.Transaction(ctx, parseAll); err != nil {
			return nil, err
		}
	} else {
		if err := parseAll(ctx); err != nil {
			return nil, err
		}
	}

	return res, nil
}

func BuildQuestionSnapshot(q models.Question) (string, string) {
	var media []string
	_ = json.Unmarshal([]byte(q.MediaIDs), &media)
	if media == nil {
		media = []string{}
	}
	var opts QuestionOptions
	_ = json.Unmarshal([]byte(q.OptionsJSON), &opts)
	topic := ""
	if q.Topic != nil {
		topic = *q.Topic
	}
	vg := ""
	if q.VariantGroup != nil {
		vg = *q.VariantGroup
	}
	exp := ""
	if q.Explanation != nil {
		exp = *q.Explanation
	}
	snap := QuestionSnapshot{
		QuestionID:   q.ID,
		QuestionType: q.QuestionType,
		Topic:        topic,
		Difficulty:   q.Difficulty,
		VariantGroup: vg,
		ScoringMode:  q.ScoringMode,
		StemHTML:     q.StemHTML,
		MediaIDs:     media,
		Options:      opts,
		Explanation:  exp,
	}
	snapBytes, _ := json.Marshal(snap)
	keyStr := q.AnswerKeyJSON
	if keyStr == "" {
		keyStr = "{}"
	}
	return string(snapBytes), keyStr
}

func normalizeQuestionType(raw string) string {
	s := strings.ToLower(strings.TrimSpace(raw))
	s = strings.ReplaceAll(s, " ", "_")
	switch s {
	case "multiple_choice", "pg", "pilihan_ganda":
		return models.QuestionMultipleChoice
	case "multiple_select", "pg_kompleks", "pilihan_ganda_kompleks":
		return models.QuestionMultipleSelect
	case "matching", "pencocokan", "menjodohkan":
		return models.QuestionMatching
	case "true_false", "benar_salah", "bs":
		return models.QuestionTrueFalse
	case "short_answer", "isian_singkat", "isian":
		return models.QuestionShortAnswer
	case "ordering", "pengurutan", "urutkan":
		return models.QuestionOrdering
	case "essay", "esai", "uraian":
		return models.QuestionEssay
	default:
		return ""
	}
}

func normalizeDifficulty(raw string) string {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "mudah", "easy":
		return models.DifficultyEasy
	case "sulit", "hard":
		return models.DifficultyHard
	default:
		return models.DifficultyMedium
	}
}

func parseFloatOrDefault(raw string, def float64) float64 {
	raw = strings.ReplaceAll(strings.TrimSpace(raw), ",", ".")
	if v, err := strconv.ParseFloat(raw, 64); err == nil && v > 0 {
		return v
	}
	return def
}

func splitNonEmpty(raw, sep string) []string {
	parts := strings.Split(raw, sep)
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if s := strings.TrimSpace(p); s != "" {
			out = append(out, s)
		}
	}
	return out
}

func defaultSlice(in []string) []string {
	if in == nil {
		return []string{}
	}
	return in
}

func truncateText(s string, maxLen int) string {
	r := []rune(s)
	if len(r) <= maxLen {
		return s
	}
	return string(r[:maxLen]) + "..."
}
