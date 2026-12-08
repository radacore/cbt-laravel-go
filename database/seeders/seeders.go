package seeders

import (
	"context"
	"encoding/json"
	"fmt"
	"math/rand/v2"
	"time"

	laravel "go.laravel.com"
	"go.laravel.com/date"
	"go.laravel.com/db"
	"go.laravel.com/hash"
	"go.laravel.com/model"

	"app/actions"
	"app/models"
)

var All = []laravel.Seeder{
	{Name: "roles", Run: seedRoles},
	{Name: "demo", Run: seedDemoData},
}

func seedRoles(ctx context.Context) error {
	rows := make([]db.Values, 0, len(models.AllRoles))
	for _, r := range models.AllRoles {
		rows = append(rows, db.Values{"name": r.Name, "label": r.Label})
	}
	_, err := db.Table("roles").InsertOrIgnore(ctx, rows...)
	return err
}

func seedDemoData(ctx context.Context) error {
	if err := seedRoles(ctx); err != nil {
		return err
	}

	roles, err := model.Query[models.Role]().Get(ctx)
	if err != nil {
		return err
	}
	roleMap := make(map[string]int64, len(roles))
	for _, r := range roles {
		roleMap[r.Name] = r.ID
	}

	hashed, err := hash.Make(ctx, "password123")
	if err != nil {
		return err
	}

	// 1. Classes
	classSeeds := []models.Class{
		{Code: "TI-2024-A", Name: "Teknik Informatika A", Prodi: "Teknik Informatika", AcademicYear: "2026/2027", Semester: "Ganjil"},
		{Code: "TI-2024-B", Name: "Teknik Informatika B", Prodi: "Teknik Informatika", AcademicYear: "2026/2027", Semester: "Ganjil"},
		{Code: "SI-2024-A", Name: "Sistem Informasi A", Prodi: "Sistem Informasi", AcademicYear: "2026/2027", Semester: "Ganjil"},
	}
	classMap := map[string]int64{}
	for _, c := range classSeeds {
		existing, ferr := model.Query[models.Class]().Where("code", "=", c.Code).First(ctx)
		if ferr == nil {
			classMap[c.Code] = existing.ID
			continue
		}
		rec := c
		if err := model.Create(ctx, &rec); err != nil {
			return err
		}
		classMap[c.Code] = rec.ID
	}

	// 2. Staff & Students
	upsertUser := func(username, nama, email, roleName, classCode string) (models.User, error) {
		existing, ferr := model.Query[models.User]().Where("username", "=", username).First(ctx)
		if ferr == nil {
			return existing, nil
		}
		var cid *int64
		if classCode != "" {
			id := classMap[classCode]
			cid = &id
		}
		em := email
		u := models.User{
			RoleID:      roleMap[roleName],
			ClassID:     cid,
			Username:    username,
			Password:    hashed,
			NamaLengkap: nama,
			Email:       &em,
			IsActive:    true,
		}
		if err := model.Create(ctx, &u); err != nil {
			return u, err
		}
		return u, nil
	}

	superadmin, err := upsertUser("superadmin", "Dr. Hendra Wijaya (Superadmin CBT)", "superadmin@examsync.ac.id", models.RoleSuperadmin, "")
	if err != nil {
		return err
	}
	dosen1, err := upsertUser("dosen1", "Dr. Andi Rahman, S.Kom., M.T.", "andi.rahman@examsync.ac.id", models.RoleDosen, "")
	if err != nil {
		return err
	}
	dosen2, err := upsertUser("dosen2", "Nurul Hidayah, S.T., M.Cs.", "nurul.hidayah@examsync.ac.id", models.RoleDosen, "")
	if err != nil {
		return err
	}

	// Assign Dosen Wali to seeded classes if not yet set
	advisorAssignments := map[string]int64{
		"TI-2024-A": dosen1.ID,
		"TI-2024-B": dosen2.ID,
		"SI-2024-A": dosen1.ID,
	}
	for code, advID := range advisorAssignments {
		if cid, ok := classMap[code]; ok {
			if cls, ferr := model.Find[models.Class](ctx, cid); ferr == nil && cls.AdvisorID == nil {
				id := advID
				cls.AdvisorID = &id
				_ = model.Save(ctx, &cls)
			}
		}
	}

	studentSeeds := []struct {
		NIM   string
		Nama  string
		Kelas string
	}{
		{"2024010001", "Andi Nurul Aini", "TI-2024-A"},
		{"2024010002", "Muhammad Fajar Pratama", "TI-2024-A"},
		{"2024010003", "Siti Rahmawati", "TI-2024-A"},
		{"2024010004", "Reza Mahendra Putra", "TI-2024-A"},
		{"2024010005", "Putri Amelia Sari", "TI-2024-A"},
		{"2024010006", "Dimas Aditya Nugroho", "TI-2024-A"},
		{"2024010007", "Aulia Khairunnisa", "TI-2024-B"},
		{"2024010008", "Rizky Ramadhan", "TI-2024-B"},
		{"2024010009", "Nabila Azzahra", "TI-2024-B"},
		{"2024010010", "Fikri Alamsyah", "TI-2024-B"},
		{"2024010011", "Salsabila Putri", "TI-2024-B"},
		{"2024010012", "Bagas Tri Wibowo", "TI-2024-B"},
		{"2024020001", "Citra Lestari", "SI-2024-A"},
		{"2024020002", "Ilham Saputra", "SI-2024-A"},
		{"2024020003", "Dewi Kartika", "SI-2024-A"},
		{"2024020004", "Arif Kurniawan", "SI-2024-A"},
	}
	students := make([]models.User, 0, len(studentSeeds))
	for _, s := range studentSeeds {
		u, uerr := upsertUser(s.NIM, s.Nama, s.NIM+"@student.examsync.ac.id", models.RoleMahasiswa, s.Kelas)
		if uerr != nil {
			return uerr
		}
		students = append(students, u)
	}

	// 3. Courses
	upsertCourse := func(code, name string, lecturerID int64) (models.Course, error) {
		existing, ferr := model.Query[models.Course]().Where("code", "=", code).First(ctx)
		if ferr == nil {
			return existing, nil
		}
		lid := lecturerID
		c := models.Course{Code: code, Name: name, LecturerID: &lid}
		if err := model.Create(ctx, &c); err != nil {
			return c, err
		}
		return c, nil
	}

	courseWeb, err := upsertCourse("IF301", "Pemrograman Web & Basis Data", dosen1.ID)
	if err != nil {
		return err
	}
	courseAlgo, err := upsertCourse("IF204", "Algoritma & Struktur Data", dosen2.ID)
	if err != nil {
		return err
	}

	// Link courses to classes (with optional per-class lecturer override)
	linkCourseClass := func(courseID, classID int64, overrideLecturerID *int64) {
		exists, _ := db.Table("course_classes").
			Where("course_id", "=", courseID).
			Where("class_id", "=", classID).
			Exists(ctx)
		if exists {
			return
		}
		cc := models.CourseClass{
			CourseID:   courseID,
			ClassID:    classID,
			LecturerID: overrideLecturerID,
		}
		_ = model.Create(ctx, &cc)
	}
	dosen2ID := dosen2.ID
	linkCourseClass(courseWeb.ID, classMap["TI-2024-A"], nil)
	linkCourseClass(courseWeb.ID, classMap["TI-2024-B"], &dosen2ID)
	linkCourseClass(courseWeb.ID, classMap["SI-2024-A"], nil)
	linkCourseClass(courseAlgo.ID, classMap["TI-2024-A"], nil)
	linkCourseClass(courseAlgo.ID, classMap["TI-2024-B"], nil)

	// Skip creating duplicate questions/exams if already seeded.
	qCount, err := db.Table("questions").Where("course_id", "=", courseWeb.ID).Count(ctx)
	if err != nil || qCount >= 50 {
		return err
	}

	// Create 2 clean diagram SVG images stored in private storage for visual questions!
	erdSVG := `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="220" viewBox="0 0 680 220">
  <rect width="680" height="220" rx="16" fill="#F5F6F1"/>
  <rect x="24" y="34" width="175" height="150" rx="12" fill="#FFFFFF" stroke="#0E4D45" stroke-width="2"/>
  <rect x="24" y="34" width="175" height="36" rx="12" fill="#0E4D45"/>
  <text x="111" y="57" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#FFFFFF">CLASSES</text>
  <text x="40" y="96" font-family="monospace" font-size="12" fill="#112420">PK id (BIGSERIAL)</text>
  <text x="40" y="122" font-family="monospace" font-size="12" fill="#112420">UK code (VARCHAR)</text>
  <text x="40" y="148" font-family="monospace" font-size="12" fill="#475569">   name, prodi</text>
  <line x1="199" y1="108" x2="255" y2="108" stroke="#0E4D45" stroke-width="2.5"/>
  <text x="227" y="98" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="bold" fill="#0E4D45">1 : N</text>
  <rect x="255" y="34" width="180" height="150" rx="12" fill="#FFFFFF" stroke="#0E4D45" stroke-width="2"/>
  <rect x="255" y="34" width="180" height="36" rx="12" fill="#0E4D45"/>
  <text x="345" y="57" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#FFFFFF">USERS</text>
  <text x="271" y="96" font-family="monospace" font-size="12" fill="#112420">PK id (BIGSERIAL)</text>
  <text x="271" y="122" font-family="monospace" font-size="12" fill="#0E4D45">FK class_id</text>
  <text x="271" y="148" font-family="monospace" font-size="12" fill="#475569">UK username (NIM)</text>
  <line x1="435" y1="108" x2="485" y2="108" stroke="#0E4D45" stroke-width="2.5"/>
  <text x="460" y="98" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="bold" fill="#0E4D45">1 : N</text>
  <rect x="485" y="34" width="171" height="150" rx="12" fill="#FFFFFF" stroke="#0E4D45" stroke-width="2"/>
  <rect x="485" y="34" width="171" height="36" rx="12" fill="#155F56"/>
  <text x="570" y="57" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#FFFFFF">EXAM_ATTEMPTS</text>
  <text x="501" y="96" font-family="monospace" font-size="12" fill="#112420">PK id</text>
  <text x="501" y="122" font-family="monospace" font-size="12" fill="#0E4D45">FK student_id</text>
  <text x="501" y="148" font-family="monospace" font-size="12" fill="#0E4D45">FK package_id</text>
</svg>`

	httpFlowSVG := `<svg xmlns="http://www.w3.org/2000/svg" width="680" height="200" viewBox="0 0 680 200">
  <rect width="680" height="200" rx="16" fill="#F5F6F1"/>
  <rect x="30" y="58" width="145" height="84" rx="14" fill="#0E4D45"/>
  <text x="102" y="96" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#FFFFFF">Browser (React)</text>
  <text x="102" y="116" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#B5DFD7">Inertia v3 SPA</text>
  <line x1="175" y1="100" x2="255" y2="100" stroke="#0E4D45" stroke-width="2.5"/>
  <text x="215" y="88" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#0E4D45">HTTP/JSON</text>
  <rect x="255" y="58" width="175" height="84" rx="14" fill="#FFFFFF" stroke="#0E4D45" stroke-width="2"/>
  <text x="342" y="96" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#0E4D45">Laravel for Go</text>
  <text x="342" y="116" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#475569">net/http + goroutines</text>
  <line x1="430" y1="100" x2="505" y2="100" stroke="#0E4D45" stroke-width="2.5"/>
  <text x="468" y="88" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#0E4D45">pgx/v5</text>
  <rect x="505" y="58" width="145" height="84" rx="14" fill="#ECF2F0" stroke="#0E4D45" stroke-width="2"/>
  <text x="577" y="96" text-anchor="middle" font-family="sans-serif" font-size="13" font-weight="bold" fill="#0E4D45">PostgreSQL 16</text>
  <text x="577" y="116" text-anchor="middle" font-family="sans-serif" font-size="11" fill="#475569">ACID + JSONB</text>
</svg>`

	erdMedia, err := actions.StoreQuestionMediaBytes(ctx, dosen1.ID, "diagram_erd_cbt.svg", []byte(erdSVG))
	if err != nil {
		return err
	}
	httpMedia, err := actions.StoreQuestionMediaBytes(ctx, dosen1.ID, "arsitektur_laravel_go.svg", []byte(httpFlowSVG))
	if err != nil {
		return err
	}

	// 4. Create 50 rich questions covering ALL 7 types + images!
	var createdQuestions []models.Question
	createQ := func(qType, topic, diff, scoring string, pts float64, stem string, mediaUUIDs []string, opts actions.QuestionOptions, key actions.QuestionAnswerKey, exp string) error {
		mb, _ := json.Marshal(mediaUUIDs)
		ob, _ := json.Marshal(opts)
		kb, _ := json.Marshal(key)
		t := topic
		e := exp
		q := models.Question{
			CourseID:      courseWeb.ID,
			CreatedBy:     dosen1.ID,
			QuestionType:  qType,
			Topic:         &t,
			Difficulty:    diff,
			DefaultPoints: pts,
			StemHTML:      stem,
			MediaIDs:      string(mb),
			OptionsJSON:   string(ob),
			AnswerKeyJSON: string(kb),
			ScoringMode:   scoring,
			Explanation:   &e,
			IsActive:      true,
		}
		if err := model.Create(ctx, &q); err != nil {
			return err
		}
		createdQuestions = append(createdQuestions, q)
		return nil
	}

	// Q1: Image + Multiple Choice (ERD diagram)
	if err := createQ(models.QuestionMultipleChoice, "Basis Data", models.DifficultyEasy, models.ScoringExact, 2,
		"Perhatikan diagram ERD di atas. Relasi antara tabel CLASSES dan tabel USERS menunjukkan kardinalitas apa?",
		[]string{erdMedia.UUID},
		actions.QuestionOptions{Choices: []actions.ChoiceItem{
			{ID: "A", Text: "One-to-Many (Satu kelas memiliki banyak mahasiswa)"},
			{ID: "B", Text: "One-to-One (Satu kelas hanya untuk satu mahasiswa)"},
			{ID: "C", Text: "Many-to-Many tanpa tabel penghubung"},
			{ID: "D", Text: "Self-referencing recursive relation"},
		}},
		actions.QuestionAnswerKey{CorrectID: "A"},
		"Garis relasi 1:N dengan FK class_id pada tabel USERS menandakan relasi One-to-Many.",
	); err != nil {
		return err
	}

	// Q2: Matching (Pencocokan dengan distractor)
	if err := createQ(models.QuestionMatching, "Basis Data", models.DifficultyMedium, models.ScoringPartial, 2,
		"Pasangkan konsep utama PostgreSQL di sebelah kiri dengan fungsi yang paling tepat di sebelah kanan:",
		[]string{},
		actions.QuestionOptions{
			LeftItems: []actions.MatchingItem{
				{ID: "L1", Text: "PRIMARY KEY"},
				{ID: "L2", Text: "FOREIGN KEY"},
				{ID: "L3", Text: "JSONB"},
				{ID: "L4", Text: "UNIQUE CONSTRAINT"},
			},
			RightItems: []actions.MatchingItem{
				{ID: "R1", Text: "Identitas unik non-null untuk setiap baris tabel"},
				{ID: "R2", Text: "Menjaga integritas referensial antar tabel berelasi"},
				{ID: "R3", Text: "Penyimpanan dokumen JSON biner terindeks di PostgreSQL"},
				{ID: "R4", Text: "Mencegah duplikasi nilai pada kolom seperti NIM/username"},
				{ID: "R5", Text: "Kompresi gambar otomatis pada browser (pengecoh)"},
			},
		},
		actions.QuestionAnswerKey{Pairs: map[string]string{"L1": "R1", "L2": "R2", "L3": "R3", "L4": "R4"}},
		"Setiap pasangan mencerminkan fitur inti relasional dan JSONB pada PostgreSQL.",
	); err != nil {
		return err
	}

	// Q3: Image + Multiple Select (PG Kompleks)
	if err := createQ(models.QuestionMultipleSelect, "Arsitektur Web", models.DifficultyMedium, models.ScoringPartial, 2,
		"Berdasarkan diagram arsitektur di atas, pilih SEMUA pernyataan yang tepat mengenai stack ExamSync CBT:",
		[]string{httpMedia.UUID},
		actions.QuestionOptions{Choices: []actions.ChoiceItem{
			{ID: "A", Text: "Backend dibangun di atas net/http dan goroutines Go"},
			{ID: "B", Text: "Inertia v3 menghubungkan React SPA langsung dengan handler Laravel Go"},
			{ID: "C", Text: "PostgreSQL mendukung transaksi ACID dan tipe JSONB"},
			{ID: "D", Text: "Aplikasi mewajibkan XAMPP dan PHP-FPM untuk berjalan"},
		}},
		actions.QuestionAnswerKey{CorrectIDs: []string{"A", "B", "C"}},
		"Stack berbasis Laravel for Go, Inertia React, dan PostgreSQL tanpa XAMPP/PHP.",
	); err != nil {
		return err
	}

	// Q4: Ordering (Pengurutan)
	if err := createQ(models.QuestionOrdering, "HTTP & Autentikasi", models.DifficultyMedium, models.ScoringPartial, 2,
		"Urutkan alur siklus hidup permintaan ujian CBT yang aman dari awal hingga akhir:",
		[]string{},
		actions.QuestionOptions{Items: []actions.OrderingItem{
			{ID: "A", Text: "Autentikasi sesi mahasiswa & validasi kelas peserta"},
			{ID: "B", Text: "Penetapan Paket A/B dan deadline otoritatif di server"},
			{ID: "C", Text: "Auto-save jawaban per soal secara atomik ke PostgreSQL"},
			{ID: "D", Text: "Validasi waktu minimal submit dan penilaian otomatis"},
		}},
		actions.QuestionAnswerKey{CorrectOrder: []string{"A", "B", "C", "D"}},
		"Urutan keamanan: Autentikasi → Alokasi Paket & Deadline → Autosave → Validasi Submit & Penilaian.",
	); err != nil {
		return err
	}

	// Q5: True/False
	boolTrue := true
	if err := createQ(models.QuestionTrueFalse, "Keamanan Web", models.DifficultyEasy, models.ScoringExact, 2,
		"Menyimpan gambar soal pada direktori privat di luar folder public/ dan menyajikannya lewat endpoint terotorisasi mencegah kebocoran soal lewat tebakan URL.",
		[]string{},
		actions.QuestionOptions{},
		actions.QuestionAnswerKey{BoolValue: &boolTrue},
		"Private storage + authorization check memastikan hanya peserta ujian aktif atau pengajar yang dapat melihat gambar soal.",
	); err != nil {
		return err
	}

	// Q6: Short Answer
	if err := createQ(models.QuestionShortAnswer, "SQL", models.DifficultyEasy, models.ScoringExact, 2,
		"Tuliskan perintah klausa SQL standar untuk menyaring hasil agregasi GROUP BY (1 kata):",
		[]string{},
		actions.QuestionOptions{Placeholder: "Contoh: WHERE / HAVING / ..."},
		actions.QuestionAnswerKey{AcceptedTexts: []string{"HAVING"}},
		"HAVING digunakan untuk memfilter grup hasil agregasi setelah GROUP BY.",
	); err != nil {
		return err
	}

	// Q7: Matching #2 (HTTP Status Codes)
	if err := createQ(models.QuestionMatching, "HTTP & REST", models.DifficultyEasy, models.ScoringPartial, 2,
		"Cocokkan kode status HTTP di kolom kiri dengan maknanya di kolom kanan:",
		[]string{},
		actions.QuestionOptions{
			LeftItems: []actions.MatchingItem{
				{ID: "L1", Text: "HTTP 200 OK"},
				{ID: "L2", Text: "HTTP 403 Forbidden"},
				{ID: "L3", Text: "HTTP 422 Unprocessable Entity"},
			},
			RightItems: []actions.MatchingItem{
				{ID: "R1", Text: "Permintaan berhasil diproses"},
				{ID: "R2", Text: "Pengguna terautentikasi tetapi tidak memiliki izin akses"},
				{ID: "R3", Text: "Validasi gagal (misal submit sebelum batas waktu minimal)"},
				{ID: "R4", Text: "Server basis data tidak terpasang (pengecoh)"},
			},
		},
		actions.QuestionAnswerKey{Pairs: map[string]string{"L1": "R1", "L2": "R2", "L3": "R3"}},
		"422 tepat dipakai untuk pelanggaran aturan bisnis/validasi seperti kunci submit minimal.",
	); err != nil {
		return err
	}

	// Q8..Q49: 42 curated varied CS/Web/DB questions (MC, Multiple Select, True/False, Short Answer, Matching, Ordering)
	mcBank := []struct {
		Topic string
		Diff  string
		Stem  string
		Opts  [4]string
		Key   string
		Exp   string
	}{
		{"PostgreSQL", "mudah", "Perintah SQL untuk mencegah duplikasi baris pada hasil SELECT adalah...", [4]string{"SELECT DISTINCT", "SELECT UNIQUE", "SELECT SINGLE", "SELECT ONLY"}, "A", "SELECT DISTINCT menghilangkan baris duplikat."},
		{"PostgreSQL", "sedang", "Jenis indeks default yang dibuat PostgreSQL saat menjalankan CREATE INDEX tanpa opsi USING adalah...", [4]string{"Hash", "B-Tree", "GIN", "BRIN"}, "B", "B-Tree adalah indeks default PostgreSQL untuk perbandingan kesetaraan dan rentang."},
		{"PostgreSQL", "sulit", "Indeks yang paling optimal untuk pencarian kunci di dalam kolom JSONB PostgreSQL adalah...", [4]string{"B-Tree", "GIN", "Sequence", "Trigger"}, "B", "GIN (Generalized Inverted Index) dirancang khusus untuk JSONB dan array."},
		{"PostgreSQL", "sedang", "Klausa PostgreSQL untuk melakukan upsert (insert atau update bila konflik kunci unik) adalah...", [4]string{"ON DUPLICATE KEY", "ON CONFLICT DO UPDATE", "MERGE OR REPLACE", "UPSERT INTO"}, "B", "PostgreSQL menggunakan INSERT ... ON CONFLICT (...) DO UPDATE."},
		{"PostgreSQL", "mudah", "Sifat transaksi basis data yang menjamin seluruh operasi dalam satu blok berhasil semua atau dibatalkan semua disebut...", [4]string{"Atomicity", "Concurrency", "Sharding", "Replication"}, "A", "Atomicity (A pada ACID) menjamin transaksi bersifat all-or-nothing."},
		{"Go & Concurrency", "mudah", "Unit eksekusi konkuren ringan yang dikelola runtime Go disebut...", [4]string{"Thread OS", "Goroutine", "Fiber PHP", "Daemon"}, "B", "Goroutine ringan (stack awal ~2KB) dan dijadwalkan oleh Go runtime."},
		{"Go & Concurrency", "sedang", "Konstruksi Go untuk komunikasi sinkron/asinkron yang aman antar goroutine adalah...", [4]string{"Channel", "Pointer", "Interface", "Slice"}, "A", "Channel menerapkan prinsip 'Do not communicate by sharing memory; share memory by communicating'."},
		{"Go & Concurrency", "sedang", "Package standar Go yang menjadi pondasi HTTP server di Laravel for Go adalah...", [4]string{"net/http", "os/exec", "encoding/csv", "crypto/md5"}, "A", "Laravel for Go dibangun langsung di atas net/http."},
		{"Go & Concurrency", "sulit", "Untuk meneruskan pembatalan request (cancellation) dan deadline lintas lapisan aplikasi Go digunakan...", [4]string{"context.Context", "sync.Once", "fmt.Stringer", "io.Closer"}, "A", "context.Context membawa sinyal cancel, deadline, serta request-scoped values."},
		{"Keamanan Web", "mudah", "Serangan menyisipkan skrip berbahaya ke halaman web yang dieksekusi di browser korban disebut...", [4]string{"SQL Injection", "Cross-Site Scripting (XSS)", "DDoS", "ARP Spoofing"}, "B", "XSS mengeksekusi JavaScript berbahaya pada konteks origin korban."},
		{"Keamanan Web", "sedang", "Cara paling efektif mencegah SQL Injection saat menulis query PostgreSQL adalah...", [4]string{"Prepared statements / parameter binding", "Menghapus tanda spasi", "Validasi hanya di frontend React", "Mengenkripsi nama tabel"}, "A", "Parameter binding memisahkan struktur SQL dari data input pengguna."},
		{"Keamanan Web", "sedang", "Fungsi token CSRF pada formulir web berbasis sesi cookie adalah...", [4]string{"Mempercepat rendering CSS", "Mencegah aksi tidak sah dari situs pihak ketiga atas nama sesi aktif", "Mengompres payload JSON", "Menghilangkan kebutuhan HTTPS"}, "B", "CSRF token memverifikasi bahwa permintaan state-changing berasal dari aplikasi yang sah."},
		{"Keamanan Web", "sulit", "Mengapa validasi batas waktu minimal submit (misal 2 jam) wajib dilakukan di backend server dan tidak cukup di React?", [4]string{"Browser dapat memanipulasi jam lokal dan melewati atribut disabled tombol", "React tidak mendukung timer", "PostgreSQL tidak menyimpan timestamp", "CSS menyembunyikan tombol"}, "A", "Client selalu untrusted; server UTC clock menjadi satu-satunya sumber kebenaran."},
		{"Keamanan Web", "sedang", "Risiko keamanan utama saat mengekstrak file .zip yang diunggah pengguna tanpa sanitasi path adalah...", [4]string{"Zip-Slip (Path Traversal)", "Buffer Overflow CSS", "DNS Hijacking", "CORS Preflight"}, "A", "Entri ZIP yang mengandung '../' dapat menimpa file di luar direktori tujuan."},
		{"React & TypeScript", "mudah", "Hook React untuk menyimpan state lokal komponen fungsional adalah...", [4]string{"useState", "useSql", "useRoute", "useHttp"}, "A", "useState menyimpan dan memperbarui state reaktif dalam komponen React."},
		{"React & TypeScript", "sedang", "Keuntungan utama Inertia.js pada aplikasi full-stack Laravel Go + React adalah...", [4]string{"Membangun SPA modern dengan routing & controller server-side tanpa membuat REST API terpisah", "Menghapus kebutuhan HTML", "Menjalankan Go langsung di browser", "Menggantikan PostgreSQL"}, "A", "Inertia merender komponen React menggunakan props langsung dari handler server."},
		{"React & TypeScript", "mudah", "Utility class Tailwind CSS yang menjaga lebar angka sejajar rapi pada timer dan skor tabel adalah...", [4]string{"tabular-nums", "italic", "uppercase", "line-clamp-1"}, "A", "tabular-nums menggunakan angka monospaced sehingga countdown timer tidak bergetar."},
		{"React & TypeScript", "sedang", "Fungsi atribut key yang unik pada saat merender daftar elemen dengan .map() di React adalah...", [4]string{"Membantu rekonsiliasi DOM secara akurat dan efisien", "Menentukan urutan warna CSS", "Menyimpan data ke localStorage", "Mengenkripsi props"}, "A", "Key membantu React mengenali elemen mana yang berubah, ditambah, atau dihapus."},
		{"Jaringan & HTTP", "mudah", "Method HTTP yang secara semantik bersifat idempotent untuk memperbarui/menyimpan satu jawaban soal adalah...", [4]string{"PUT", "POST", "CONNECT", "TRACE"}, "A", "PUT bersifat idempotent sehingga retry saat koneksi goyah tidak menggandakan record."},
		{"Jaringan & HTTP", "sedang", "Header HTTP yang mencegah browser menebak tipe MIME secara sembarangan (MIME sniffing) adalah...", [4]string{"X-Content-Type-Options: nosniff", "Accept-Language", "User-Agent", "Referer"}, "A", "X-Content-Type-Options: nosniff memaksa browser mematuhi Content-Type dari server."},
		{"Jaringan & HTTP", "mudah", "Port default standar untuk layanan PostgreSQL adalah...", [4]string{"3306", "5432", "6379", "8080"}, "B", "PostgreSQL menggunakan port default 5432."},
		{"Normalisasi DB", "sedang", "Bentuk normal pertama (1NF) mensyaratkan setiap kolom dalam tabel bernilai...", [4]string{"Atomik (tidak menyimpan daftar nilai berulang dalam satu sel)", "Terindeks penuh", "Berupa angka bulat saja", "Boleh NULL semua"}, "A", "1NF mewajibkan nilai atomik dan tidak ada repeating groups."},
		{"Normalisasi DB", "sulit", "Ketergantungan transitif antar kolom non-kunci dihilangkan pada tahap normalisasi...", [4]string{"1NF", "2NF", "3NF", "UNF"}, "C", "Third Normal Form (3NF) menghilangkan transitive dependency."},
		{"Algoritma", "mudah", "Struktur data yang bekerja dengan prinsip LIFO (Last In, First Out) adalah...", [4]string{"Queue", "Stack", "Linked List", "Heap"}, "B", "Stack mengeluarkan elemen terakhir yang dimasukkan terlebih dahulu."},
		{"Algoritma", "mudah", "Struktur data yang tepat untuk antrean pemrosesan job latar belakang (FIFO) adalah...", [4]string{"Queue", "Stack", "Binary Tree", "Graph"}, "A", "Queue bekerja dengan prinsip First In, First Out (FIFO)."},
		{"Algoritma", "sedang", "Algoritma pengacakan in-place yang menghasilkan permutasi seragam O(n) untuk paket ujian adalah...", [4]string{"Fisher-Yates Shuffle", "Bubble Sort", "Dijkstra", "Bellman-Ford"}, "A", "Fisher-Yates menghasilkan setiap permutasi dengan probabilitas setara dalam waktu O(n)."},
		{"Algoritma", "sedang", "Kompleksitas waktu pencarian rata-rata pada Hash Table yang dirancang baik adalah...", [4]string{"O(1)", "O(n^2)", "O(n log n)", "O(2^n)"}, "A", "Hash Table memberikan lookup rata-rata konstan O(1)."},
		{"Sistem Operasi & Deploy", "mudah", "Manajer layanan standar pada VPS Linux modern untuk menjaga binary aplikasi Go tetap berjalan adalah...", [4]string{"systemd", "BIOS", "GRUB", "fstab"}, "A", "systemd mengelola start otomatis, restart saat crash, dan log journald."},
		{"Sistem Operasi & Deploy", "sedang", "Flag build Go `CGO_ENABLED=0` saat cross-compile ke Linux bertujuan menghasilkan...", [4]string{"Static binary yang mandiri tanpa ketergantungan glibc host", "File JavaScript", "Skema tabel SQL", "Sertifikat TLS"}, "A", "CGO_ENABLED=0 menghasilkan binary statis yang sangat mudah di-deploy ke VPS Linux."},
		{"Sistem Operasi & Deploy", "sedang", "Fungsi Reverse Proxy (Nginx/Caddy) di depan aplikasi Laravel Go pada server produksi adalah...", [4]string{"Terminasi HTTPS/TLS, kompresi, dan forwarding request secara aman", "Menggantikan database PostgreSQL", "Menjalankan migrasi Go", "Mengedit kode React"}, "A", "Reverse proxy menangani TLS otomatis, HTTP/2-3, dan isolasi port lokal."},
		{"Basis Data", "mudah", "Perintah SQL untuk menghitung jumlah baris peserta yang lulus dalam satu ujian adalah...", [4]string{"COUNT()", "SUM()", "AVG()", "MAX()"}, "A", "COUNT() menghitung jumlah baris yang memenuhi kondisi."},
		{"Basis Data", "sedang", "Perbedaan utama INNER JOIN dan LEFT JOIN pada query analitik adalah...", [4]string{"LEFT JOIN tetap mempertahankan seluruh baris tabel kiri meski tidak ada kecocokan di tabel kanan", "INNER JOIN lebih lambat selalu", "LEFT JOIN hanya untuk 1 tabel", "Tidak ada perbedaan"}, "A", "LEFT JOIN berguna misalnya untuk menampilkan semua kelas termasuk yang belum memiliki peserta."},
		{"Basis Data", "sulit", "Mengapa `exam_questions` menyimpan salinan `question_snapshot` (JSONB) saat ujian dibuat?", [4]string{"Agar perubahan bank soal di masa depan tidak merusak integritas riwayat ujian terdahulu", "Agar database lebih besar", "Karena PostgreSQL tidak mendukung JOIN", "Agar gambar tidak perlu disimpan"}, "A", "Immutable snapshot melindungi integritas audit dan hasil nilai historis."},
		{"CBT & Evaluasi", "mudah", "Manfaat utama menampilkan panel navigasi nomor soal di sisi kanan pada ujian 50 soal adalah...", [4]string{"Mahasiswa dapat memantau progres dan melompat ke soal mudah terlebih dahulu", "Mengurangi jumlah soal menjadi 10", "Menonaktifkan timer", "Menampilkan kunci jawaban"}, "A", "Navigasi non-linear mengurangi kecemasan waktu dan memaksimalkan strategi pengerjaan."},
		{"CBT & Evaluasi", "sedang", "Keunggulan penilaian berbasis ID kanonis pada sistem Paket A dan Paket B adalah...", [4]string{"Kunci jawaban dan analisis butir soal otomatis akurat meski posisi A/B/C/D berbeda antar paket", "Mahasiswa bebas mengubah paket sendiri", "Soal tidak perlu memiliki bobot", "Semua jawaban selalu dianggap benar"}, "A", "Canonical ID memisahkan logika evaluasi dari huruf tampilan A/B/C/D."},
		{"CBT & Evaluasi", "sedang", "Dalam analisis butir soal, soal yang dijawab benar oleh kurang dari 30% peserta dikategorikan sebagai...", [4]string{"Sangat Sulit", "Terlalu Mudah", "Tidak Valid Pasti", "Bonus"}, "A", "Persentase benar < 30% menandai butir soal sangat sulit dan perlu ditinjau kesesuaian materinya."},
		{"CBT & Evaluasi", "mudah", "Fitur penanda 'Ragu-ragu' (amber badge) pada Exam Runner berfungsi untuk...", [4]string{"Menandai soal yang ingin diperiksa ulang sebelum waktu submit terbuka", "Menghapus jawaban otomatis", "Mengirim pesan ke dosen", "Mengulang timer dari awal"}, "A", "Flag ragu-ragu membantu mahasiswa meninjau ulang soal prioritas secara cepat."},
		{"Web Frontend", "mudah", "Media query CSS yang menghormati preferensi pengguna untuk menonaktifkan animasi berlebih adalah...", [4]string{"prefers-reduced-motion: reduce", "min-width: 1200px", "print", "hover: none"}, "A", "prefers-reduced-motion menjaga kenyamanan aksesibilitas pengguna."},
		{"Web Frontend", "sedang", "Cara menyimpan jawaban sementara di browser agar tetap tahan jika koneksi terputus singkat adalah...", [4]string{"Menahan perubahan pada retry queue lokal lalu menyinkronkan ulang saat online", "Menutup tab browser", "Menghapus cookie sesi", "Reload halaman terus-menerus"}, "A", "Offline retry queue menjaga ketahanan auto-save saat jaringan kampus fluktuatif."},
		{"PostgreSQL", "sedang", "Fungsi agregat PostgreSQL untuk menghitung nilai rata-rata kelas secara langsung di database adalah...", [4]string{"AVG()", "MEDIAN_ALL()", "CONCAT()", "COALESCE()"}, "A", "AVG() menghitung rata-rata aritmetika kolom numerik."},
		{"PostgreSQL", "mudah", "Klausa `ON DELETE CASCADE` pada foreign key `attempt_answers.attempt_id` berarti...", [4]string{"Jika baris exam_attempts dihapus, seluruh attempt_answers terkait ikut terhapus otomatis", "Menghapus attempt dilarang", "Kolom attempt_id menjadi NULL", "Tabel attempt_answers digandakan"}, "A", "CASCADE menjaga kebersihan relasi parent-child."},
		{"Arsitektur", "sedang", "Mengapa strategi distribusi paket `balanced_round_robin` berdasarkan urutan NIM efektif mencegah contekan di lab?", [4]string{"Mahasiswa yang duduk bersebelahan sesuai urutan absen otomatis menerima paket berbeda (A, B, A, B)", "Semua mahasiswa mendapat soal kosong", "Timer tiap mahasiswa dibuat 5 menit", "NIM diacak di database"}, "A", "Pola selang-seling A-B berdasarkan urutan NIM memisahkan paket pada kursi bersebelahan."},
	}

	for _, item := range mcBank {
		if err := createQ(models.QuestionMultipleChoice, item.Topic, item.Diff, models.ScoringExact, 2,
			item.Stem, []string{},
			actions.QuestionOptions{Choices: []actions.ChoiceItem{
				{ID: "A", Text: item.Opts[0]},
				{ID: "B", Text: item.Opts[1]},
				{ID: "C", Text: item.Opts[2]},
				{ID: "D", Text: item.Opts[3]},
			}},
			actions.QuestionAnswerKey{CorrectID: item.Key},
			item.Exp,
		); err != nil {
			return err
		}
	}

	// Q50: Essay (so manual essay grading queue also works immediately!)
	if err := createQ(models.QuestionEssay, "Arsitektur & Keamanan", models.DifficultyHard, models.ScoringManual, 2,
		"Jelaskan mengapa sistem CBT perlu menggabungkan paket soal otomatis (Paket A/B) dengan validasi waktu minimal submit di sisi server!",
		[]string{},
		actions.QuestionOptions{Placeholder: "Tuliskan analisis Anda secara ringkas dan terstruktur..."},
		actions.QuestionAnswerKey{Rubric: "Rubrik (2 poin): 1 poin menjelaskan pencegahan contekan lintas kursi via pengacakan paket A/B; 1 poin menjelaskan pencegahan bypass jam/submit lebih awal melalui server-authoritative validation."},
		"Kombinasi paket otomatis dan validasi waktu di server menjaga keadilan dan integritas pelaksanaan ujian.",
	); err != nil {
		return err
	}

	// 5. Create 2 Published Exams
	now := date.Now(ctx)
	descUAS := "Ujian Akhir Semester dengan 50 soal campuran (Pilihan Ganda, PG Kompleks, Pencocokan, Benar/Salah, Isian Singkat, Pengurutan, Esai, dan soal bergambar). Otomatis terbagi menjadi Paket A dan Paket B. Durasi 2 jam (120 menit) dengan kunci submit minimal 120 menit."
	uasExam := models.Exam{
		CourseID:            courseWeb.ID,
		CreatedBy:           dosen1.ID,
		Title:               "UAS Pemrograman Web & Basis Data 2026",
		Description:         &descUAS,
		ExamType:            "uas",
		StartsAt:            now.Add(-24 * time.Hour),
		EndsAt:              now.Add(7 * 24 * time.Hour),
		DurationMinutes:     120,
		MinSubmitMinutes:    120, // 2 jam penuh — tidak bisa submit sebelum 2 jam!
		PassingScore:        70.0,
		PackageCount:        2,
		PackageStrategy:     models.PackageStrategySameShuffled,
		PackageDistribution: models.DistRoundRobin,
		RequireToken:        false,
		MaxTabViolations:    5,
		ShowResultMode:      models.ResultImmediate,
		ShowReview:          true,
		Status:              models.ExamStatusPublished,
	}
	if err := model.Create(ctx, &uasExam); err != nil {
		return err
	}

	descQuiz := "Kuis cepat 10 soal (termasuk Pencocokan, PG Kompleks, Gambar, dan Pengurutan) dengan Paket A & Paket B otomatis. Tanpa kunci submit agar bisa langsung dikumpulkan kapan saja."
	quizExam := models.Exam{
		CourseID:            courseWeb.ID,
		CreatedBy:           dosen1.ID,
		Title:               "Kuis Praktikum Basis Data & Arsitektur Web",
		Description:         &descQuiz,
		ExamType:            "kuis",
		StartsAt:            now.Add(-48 * time.Hour),
		EndsAt:              now.Add(7 * 24 * time.Hour),
		DurationMinutes:     30,
		MinSubmitMinutes:    0,
		PassingScore:        70.0,
		PackageCount:        2,
		PackageStrategy:     models.PackageStrategySameShuffled,
		PackageDistribution: models.DistRoundRobin,
		RequireToken:        false,
		MaxTabViolations:    0,
		ShowResultMode:      models.ResultImmediate,
		ShowReview:          true,
		Status:              models.ExamStatusPublished,
	}
	if err := model.Create(ctx, &quizExam); err != nil {
		return err
	}

	// Attach all 3 classes to both exams
	for _, clsID := range []int64{classMap["TI-2024-A"], classMap["TI-2024-B"], classMap["SI-2024-A"]} {
		ec1 := models.ExamClass{ExamID: uasExam.ID, ClassID: clsID}
		if err := model.Create(ctx, &ec1); err != nil {
			return err
		}
		ec2 := models.ExamClass{ExamID: quizExam.ID, ClassID: clsID}
		if err := model.Create(ctx, &ec2); err != nil {
			return err
		}
	}

	// Snapshot 50 questions into UAS Exam and first 10 questions into Quiz Exam
	for idx, q := range createdQuestions {
		snap, key := actions.BuildQuestionSnapshot(q)
		eq := models.ExamQuestion{
			ExamID:            uasExam.ID,
			QuestionID:        &q.ID,
			OrderIndex:        idx + 1,
			Points:            q.DefaultPoints,
			QuestionSnapshot:  snap,
			AnswerKeySnapshot: key,
		}
		if err := model.Create(ctx, &eq); err != nil {
			return err
		}
		if idx < 10 {
			eq2 := models.ExamQuestion{
				ExamID:            quizExam.ID,
				QuestionID:        &q.ID,
				OrderIndex:        idx + 1,
				Points:            10.0,
				QuestionSnapshot:  snap,
				AnswerKeySnapshot: key,
			}
			if err := model.Create(ctx, &eq2); err != nil {
				return err
			}
		}
	}

	// Auto-generate Paket A & Paket B for both exams!
	if _, err := actions.GenerateExamPackages(ctx, &uasExam, 20261207); err != nil {
		return err
	}
	if _, err := actions.GenerateExamPackages(ctx, &quizExam, 20261208); err != nil {
		return err
	}

	// 6. Seed realistic completed attempts for students[2..15] (leaving students[0] & students[1] fresh to demo Exam Runner Paket A & B!)
	uasEQs, _ := model.Query[models.ExamQuestion]().Where("exam_id", "=", uasExam.ID).OrderBy("order_index").Get(ctx)
	quizEQs, _ := model.Query[models.ExamQuestion]().Where("exam_id", "=", quizExam.ID).OrderBy("order_index").Get(ctx)

	seedAttempt := func(exam *models.Exam, eqs []models.ExamQuestion, student *models.User, targetAccuracy float64, leaveEssayPending bool, seedVal uint64) error {
		rng := rand.New(rand.NewPCG(seedVal, uint64(student.ID*31+exam.ID)))
		pkg, err := actions.AssignPackageForStudent(ctx, exam, student)
		if err != nil {
			return err
		}
		started := now.Add(-time.Duration(160+rng.IntN(300)) * time.Minute)
		dur := time.Duration(exam.DurationMinutes) * time.Minute
		if exam.MinSubmitMinutes == 0 {
			dur = time.Duration(14+rng.IntN(14)) * time.Minute
		}
		submitted := started.Add(dur)
		reason := "manual"
		att := models.ExamAttempt{
			ExamID:             exam.ID,
			PackageID:          pkg.ID,
			StudentID:          student.ID,
			ClassID:            student.ClassID,
			Status:             models.AttemptInProgress,
			StartedAt:          started,
			ExpiresAt:          started.Add(time.Duration(exam.DurationMinutes) * time.Minute),
			MinSubmitAt:        started.Add(time.Duration(exam.MinSubmitMinutes) * time.Minute),
			SubmittedAt:        &submitted,
			SubmitReason:       &reason,
			QuestionOrder:      pkg.QuestionOrder,
			OptionOrders:       pkg.OptionOrders,
			TabViolationsCount: rng.IntN(3),
		}
		if err := model.Create(ctx, &att); err != nil {
			return err
		}

		for _, eq := range eqs {
			var snap actions.QuestionSnapshot
			_ = json.Unmarshal([]byte(eq.QuestionSnapshot), &snap)
			var key actions.QuestionAnswerKey
			_ = json.Unmarshal([]byte(eq.AnswerKeySnapshot), &key)

			makeRight := rng.Float64() < targetAccuracy
			var p actions.StudentAnswerPayload
			switch snap.QuestionType {
			case models.QuestionMultipleChoice:
				if makeRight {
					p.SelectedID = key.CorrectID
				} else if len(snap.Options.Choices) > 0 {
					for _, c := range snap.Options.Choices {
						if c.ID != key.CorrectID {
							p.SelectedID = c.ID
							break
						}
					}
				}
			case models.QuestionMultipleSelect:
				if makeRight {
					p.SelectedIDs = key.CorrectIDs
				} else if len(key.CorrectIDs) > 0 {
					p.SelectedIDs = []string{key.CorrectIDs[0]}
				}
			case models.QuestionMatching:
				p.Pairs = map[string]string{}
				for lID, rID := range key.Pairs {
					if makeRight || rng.Float64() < 0.65 {
						p.Pairs[lID] = rID
					} else if len(snap.Options.RightItems) > 0 {
						p.Pairs[lID] = snap.Options.RightItems[len(snap.Options.RightItems)-1].ID
					}
				}
			case models.QuestionTrueFalse:
				if key.BoolValue != nil {
					v := *key.BoolValue
					if !makeRight {
						v = !v
					}
					p.BoolValue = &v
				}
			case models.QuestionShortAnswer:
				if makeRight && len(key.AcceptedTexts) > 0 {
					p.Text = key.AcceptedTexts[0]
				} else {
					p.Text = "GROUP BY"
				}
			case models.QuestionOrdering:
				if makeRight {
					p.Order = key.CorrectOrder
				} else if len(key.CorrectOrder) >= 2 {
					cp := append([]string(nil), key.CorrectOrder...)
					cp[0], cp[1] = cp[1], cp[0]
					p.Order = cp
				}
			case models.QuestionEssay:
				p.Text = "Pengacakan Paket A dan B membuat mahasiswa yang duduk bersebelahan mendapat urutan soal dan pilihan berbeda sehingga mencegah contekan, sedangkan kunci submit minimal di server memastikan mahasiswa tidak bisa menyiasati waktu pengerjaan lewat browser."
			}

			ansBytes, _ := json.Marshal(p)
			ansStr := string(ansBytes)
			t := started.Add(10 * time.Minute)
			aa := models.AttemptAnswer{
				AttemptID:      att.ID,
				ExamQuestionID: eq.ID,
				AnswerJSON:     &ansStr,
				AnsweredAt:     &t,
				UpdatedAt:      submitted,
			}
			if snap.QuestionType == models.QuestionEssay && !leaveEssayPending {
				pts := eq.Points
				if !makeRight {
					pts = eq.Points * 0.5
				}
				ok := pts >= eq.Points*0.6
				gid := dosen1.ID
				note := "Penjelasan jelas dan mencakup integritas server serta paket ujian."
				aa.EarnedPoints = &pts
				aa.IsCorrect = &ok
				aa.GraderID = &gid
				aa.GraderNote = &note
			}
			if err := model.Create(ctx, &aa); err != nil {
				return err
			}
		}

		return actions.GradeAttemptTx(ctx, exam, &att)
	}

	accuracies := []float64{0.92, 0.84, 0.76, 0.62, 0.88, 0.94, 0.72, 0.54, 0.81, 0.68, 0.90, 0.78, 0.48, 0.86}
	for i := 2; i < len(students); i++ {
		acc := accuracies[(i-2)%len(accuracies)]
		leavePending := i == 2 // Leave 1 essay pending so Dosen/Superadmin can test Grading queue!
		if err := seedAttempt(&uasExam, uasEQs, &students[i], acc, leavePending, uint64(9000+i)); err != nil {
			return err
		}
		if i < 12 {
			if err := seedAttempt(&quizExam, quizEQs, &students[i], min(0.98, acc+0.05), false, uint64(7000+i)); err != nil {
				return err
			}
		}
	}

	// Welcome internal notifications
	_ = actions.NotifyUser(ctx, superadmin.ID, "Data Demo CBT Siap Digunakan",
		"50 soal bank soal (7 tipe + gambar), 2 ujian dengan Paket A & B otomatis, serta rekap nilai 14 mahasiswa telah dimuat.", "/analytics")
	_ = actions.NotifyUser(ctx, dosen1.ID, "1 Jawaban Esai Menunggu Koreksi",
		fmt.Sprintf("Siti Rahmawati telah menyelesaikan %s dan menunggu koreksi soal Esai.", uasExam.Title), "/grading")
	for _, st := range students[:2] {
		_ = actions.NotifyUser(ctx, st.ID, "Ujian Aktif Tersedia",
			"UAS Pemrograman Web & Basis Data (50 Soal · 120 Menit · Paket Otomatis) sudah dibuka.", "/student/exams")
	}

	return nil
}
