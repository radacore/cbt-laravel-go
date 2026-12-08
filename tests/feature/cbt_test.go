package feature

import (
	"archive/zip"
	"bytes"
	"encoding/json"
	"net/http"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"go.laravel.com/date"
	"go.laravel.com/hash"
	"go.laravel.com/model"
	"go.laravel.com/webtest"

	"app/actions"
	"app/models"
	"app/tests"
)

func makeUser(t *testing.T, tc *testsHelper, roleName, username, nama string, classID *int64) models.User {
	t.Helper()
	role, err := model.Query[models.Role]().Where("name", "=", roleName).First(tc.ctx)
	if err != nil {
		t.Fatalf("find role %s: %v", roleName, err)
	}
	hashed, err := hash.Make(tc.ctx, "password123")
	if err != nil {
		t.Fatalf("hash password: %v", err)
	}
	u := models.User{
		RoleID:      role.ID,
		ClassID:     classID,
		Username:    username,
		Password:    hashed,
		NamaLengkap: nama,
		IsActive:    true,
	}
	if err := model.Create(tc.ctx, &u); err != nil {
		t.Fatalf("create user %s: %v", username, err)
	}
	return u
}

type testsHelper struct {
	ctx interface {
		Deadline() (time.Time, bool)
		Done() <-chan struct{}
		Err() error
		Value(any) any
	}
}

func TestStudentXLSXImportAndClassAssignment(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()

	cls := models.Class{
		Code:         "TI-TEST-A",
		Name:         "TI Test A",
		Prodi:        "Teknik Informatika",
		AcademicYear: "2026/2027",
		Semester:     "Ganjil",
	}
	if err := model.Create(ctx, &cls); err != nil {
		t.Fatalf("create class: %v", err)
	}

	xlsx, err := actions.BuildStudentTemplateXLSX("TI-TEST-A")
	if err != nil {
		t.Fatalf("build student xlsx: %v", err)
	}

	preview, err := actions.PreviewStudentXLSX(ctx, xlsx, cls.ID)
	if err != nil {
		t.Fatalf("preview student xlsx: %v", err)
	}
	if preview.ValidCount != 3 || preview.ErrorCount != 0 {
		t.Fatalf("expected 3 valid rows, got valid=%d err=%d", preview.ValidCount, preview.ErrorCount)
	}

	res, err := actions.CommitStudentXLSX(ctx, xlsx, cls.ID, "skip_duplicates", "same_as_nim")
	if err != nil {
		t.Fatalf("commit student xlsx: %v", err)
	}
	if res.CreatedCount != 3 {
		t.Fatalf("expected 3 created students, got %d", res.CreatedCount)
	}

	// Re-importing with skip_duplicates must skip all 3 cleanly.
	res2, err := actions.CommitStudentXLSX(ctx, xlsx, cls.ID, "skip_duplicates", "same_as_nim")
	if err != nil {
		t.Fatalf("second commit: %v", err)
	}
	if res2.SkippedCount != 3 || res2.CreatedCount != 0 {
		t.Fatalf("expected 3 skipped, got created=%d skipped=%d", res2.CreatedCount, res2.SkippedCount)
	}
}

func TestBulkQuestionsAutoPackagesAndTwoHourSubmitLock(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	h := &testsHelper{ctx: ctx}

	cls := models.Class{
		Code:         "TI-2026-A",
		Name:         "Teknik Informatika A",
		Prodi:        "Teknik Informatika",
		AcademicYear: "2026/2027",
		Semester:     "Ganjil",
	}
	if err := model.Create(ctx, &cls); err != nil {
		t.Fatalf("create class: %v", err)
	}

	superadmin := makeUser(t, h, models.RoleSuperadmin, "super_test", "Superadmin Test", nil)
	dosen := makeUser(t, h, models.RoleDosen, "dosen_test", "Dosen Test", nil)
	studentA := makeUser(t, h, models.RoleMahasiswa, "20260001", "Mahasiswa Satu", &cls.ID)
	studentB := makeUser(t, h, models.RoleMahasiswa, "20260002", "Mahasiswa Dua", &cls.ID)

	course := models.Course{Code: "IF901", Name: "Sistem Basis Data", LecturerID: &dosen.ID}
	if err := model.Create(ctx, &course); err != nil {
		t.Fatalf("create course: %v", err)
	}

	// 1. Bulk import all 7 question types from generated template .xlsx
	tplXLSX, err := actions.BuildQuestionTemplateXLSX()
	if err != nil {
		t.Fatalf("build question template: %v", err)
	}
	impRes, err := actions.ImportQuestionsFromUpload(ctx, course.ID, dosen.ID, "template.xlsx", tplXLSX, true)
	if err != nil {
		t.Fatalf("import questions: %v", err)
	}
	if impRes.CreatedCount != 7 || impRes.ErrorCount != 0 {
		t.Fatalf("expected 7 imported questions (all 7 types), got created=%d err=%d", impRes.CreatedCount, impRes.ErrorCount)
	}

	qs, err := model.Query[models.Question]().Where("course_id", "=", course.ID).OrderBy("id").Get(ctx)
	if err != nil || len(qs) != 7 {
		t.Fatalf("expected 7 questions in DB, got %d (%v)", len(qs), err)
	}

	// 2. Create Exam with 120-minute duration AND 120-minute minimum submit lock + Auto Paket A & Paket B
	now := date.Now(ctx)
	exam := models.Exam{
		CourseID:            course.ID,
		CreatedBy:           dosen.ID,
		Title:               "UAS 2 Jam Kunci Submit",
		ExamType:            "uas",
		StartsAt:            now.Add(-1 * time.Hour),
		EndsAt:              now.Add(10 * time.Hour),
		DurationMinutes:     120,
		MinSubmitMinutes:    120, // Cannot submit before 2 hours!
		PassingScore:        70,
		PackageCount:        2,
		PackageStrategy:     models.PackageStrategySameShuffled,
		PackageDistribution: models.DistRoundRobin,
		ShowResultMode:      models.ResultImmediate,
		ShowReview:          true,
		Status:              models.ExamStatusPublished,
	}
	if err := model.Create(ctx, &exam); err != nil {
		t.Fatalf("create exam: %v", err)
	}
	ec := models.ExamClass{ExamID: exam.ID, ClassID: cls.ID}
	if err := model.Create(ctx, &ec); err != nil {
		t.Fatalf("create exam_class: %v", err)
	}
	for idx, q := range qs {
		snap, key := actions.BuildQuestionSnapshot(q)
		qid := q.ID
		eq := models.ExamQuestion{
			ExamID:            exam.ID,
			QuestionID:        &qid,
			OrderIndex:        idx + 1,
			Points:            q.DefaultPoints,
			QuestionSnapshot:  snap,
			AnswerKeySnapshot: key,
		}
		if err := model.Create(ctx, &eq); err != nil {
			t.Fatalf("create exam_question: %v", err)
		}
	}

	// 3. Auto-generate Paket A & Paket B and verify differences!
	pkgs, err := actions.GenerateExamPackages(ctx, &exam, 424242)
	if err != nil {
		t.Fatalf("generate packages: %v", err)
	}
	if len(pkgs) != 2 || pkgs[0].Code != "A" || pkgs[1].Code != "B" {
		t.Fatalf("expected Paket A & B, got %+v", pkgs)
	}
	if pkgs[0].QuestionOrder == pkgs[1].QuestionOrder {
		t.Fatalf("expected different question_order between Paket A and Paket B")
	}

	var optA, optB map[string]actions.OptionOrderSpec
	_ = json.Unmarshal([]byte(pkgs[0].OptionOrders), &optA)
	_ = json.Unmarshal([]byte(pkgs[1].OptionOrders), &optB)
	eqs, _ := model.Query[models.ExamQuestion]().Where("exam_id", "=", exam.ID).OrderBy("order_index").Get(ctx)
	mcID := strconv.FormatInt(eqs[0].ID, 10)
	if slices.Equal(optA[mcID].Choices, optB[mcID].Choices) {
		t.Fatalf("expected MC A/B/C/D order to differ between Paket A (%v) and Paket B (%v)", optA[mcID].Choices, optB[mcID].Choices)
	}

	// 4. Verify Round-Robin Distribution: studentA gets Paket A, studentB gets Paket B!
	attA, err := actions.StartOrResumeAttempt(ctx, &exam, &studentA, "", "sess-a")
	if err != nil {
		t.Fatalf("start attempt A: %v", err)
	}
	attB, err := actions.StartOrResumeAttempt(ctx, &exam, &studentB, "", "sess-b")
	if err != nil {
		t.Fatalf("start attempt B: %v", err)
	}
	if attA.PackageID == attB.PackageID {
		t.Fatalf("expected adjacent NIM students to receive different packages (Paket A vs Paket B)")
	}

	// 5. Answer MC & Matching correctly on studentA
	if err := actions.SaveAttemptAnswer(ctx, attA, eqs[0].ID, &actions.StudentAnswerPayload{SelectedID: "A"}, nil); err != nil {
		t.Fatalf("save MC answer: %v", err)
	}
	if err := actions.SaveAttemptAnswer(ctx, attA, eqs[2].ID, &actions.StudentAnswerPayload{
		Pairs: map[string]string{"L1": "R1", "L2": "R2", "L3": "R3"},
	}, nil); err != nil {
		t.Fatalf("save Matching answer: %v", err)
	}

	// 6. Test HTTP RBAC + Runner has ZERO answer keys + 2-Hour Submit Lock Enforcement!
	studentClient := client.ActingAs(&studentA)

	// Student must be blocked from Superadmin Analytics
	studentClient.Get("/analytics").AssertForbidden()

	// Runner page must NOT leak answer_key_snapshot
	runnerResp := studentClient.Get("/attempts/" + strconv.FormatInt(attA.ID, 10)).AssertOK()
	if strings.Contains(runnerResp.Body, "answer_key_snapshot") {
		t.Fatalf("answer_key_snapshot leaked into student runner response!")
	}

	// Attempt manual submit after only 30 minutes -> MUST be rejected with HTTP 422!
	client.Travel(30 * time.Minute)
	studentClient.PostJSON("/attempts/"+strconv.FormatInt(attA.ID, 10)+"/submit", map[string]any{}).
		AssertStatus(http.StatusUnprocessableEntity)

	// Travel another 89 minutes (total 119 minutes) -> STILL rejected!
	client.Travel(89 * time.Minute)
	studentClient.PostJSON("/attempts/"+strconv.FormatInt(attA.ID, 10)+"/submit", map[string]any{}).
		AssertStatus(http.StatusUnprocessableEntity)

	// Travel 2 more minutes (total 121 minutes >= 120 mins) -> MUST SUCCEED!
	client.Travel(2 * time.Minute)
	studentClient.PostJSON("/attempts/"+strconv.FormatInt(attA.ID, 10)+"/submit", map[string]any{}).
		AssertOK()

	// 7. Superadmin Analytics & XLSX Export
	adminClient := client.ActingAs(&superadmin)
	adminClient.Get("/analytics?exam_id=" + strconv.FormatInt(exam.ID, 10)).AssertOK()
	exportResp := adminClient.Get("/analytics/export?exam_id=" + strconv.FormatInt(exam.ID, 10)).AssertOK()
	if !strings.HasPrefix(exportResp.Body, "PK") {
		t.Fatalf("expected valid .xlsx ZIP header on /analytics/export")
	}

	// 8. Verify real HTTP multipart uploads for .zip bulk questions & .xlsx students
	var zipBuf bytes.Buffer
	zw := zip.NewWriter(&zipBuf)
	w, _ := zw.Create("folder/soal.xlsx")
	_, _ = w.Write(tplXLSX)
	_ = zw.Close()

	adminClient.Upload("/questions/import/preview", url.Values{
		"course_id": {strconv.FormatInt(course.ID, 10)},
	}, webtest.File{
		Field:   "file",
		Name:    "bank_soal.zip",
		Content: zipBuf.Bytes(),
	}).AssertOK()

	studXLSX, _ := actions.BuildStudentTemplateXLSX("TI-2026-A")
	adminClient.Upload("/students/import/preview", url.Values{
		"class_id": {strconv.FormatInt(cls.ID, 10)},
	}, webtest.File{
		Field:   "file",
		Name:    "mahasiswa.xlsx",
		Content: studXLSX,
	}).AssertOK()

	// 9. Verify Users tabs (mahasiswa vs staff), class filter, and bulk delete protection
	cls2 := models.Class{
		Code:         "SI-2026-B",
		Name:         "Sistem Informasi B",
		Prodi:        "Sistem Informasi",
		AcademicYear: "2026/2027",
		Semester:     "Ganjil",
	}
	if err := model.Create(ctx, &cls2); err != nil {
		t.Fatalf("create class 2: %v", err)
	}
	studentOther := makeUser(t, h, models.RoleMahasiswa, "20269999", "Mahasiswa Kelas Lain", &cls2.ID)

	filteredMhs := adminClient.Get("/users?tab=mahasiswa&class_id=" + strconv.FormatInt(cls2.ID, 10)).AssertOK()
	if !strings.Contains(filteredMhs.Body, "20269999") || strings.Contains(filteredMhs.Body, "20260001") {
		t.Fatalf("class filter on /users?tab=mahasiswa&class_id failed to isolate class students")
	}

	staffResp := adminClient.Get("/users?tab=staff").AssertOK()
	if !strings.Contains(staffResp.Body, "dosen_test") || strings.Contains(staffResp.Body, "20269999") {
		t.Fatalf("staff tab on /users?tab=staff should contain dosen/superadmin and exclude mahasiswa")
	}

	// Bulk delete including self + studentOther -> studentOther deleted, superadmin protected
	adminClient.PostJSON("/users/bulk-delete", map[string]any{
		"ids": []int64{superadmin.ID, studentOther.ID},
	}).AssertOK()
	if _, err := model.Find[models.User](ctx, studentOther.ID); err == nil {
		t.Fatalf("expected studentOther to be deleted by bulk delete")
	}
	if _, err := model.Find[models.User](ctx, superadmin.ID); err != nil {
		t.Fatalf("expected current superadmin to be protected from bulk delete")
	}

	// Deleting a lecturer who created questions/exams must succeed by transferring ownership to superadmin
	adminClient.Delete("/users/" + strconv.FormatInt(dosen.ID, 10)).AssertOK()
	if _, err := model.Find[models.User](ctx, dosen.ID); err == nil {
		t.Fatalf("expected lecturer account to be deleted cleanly even with existing questions/exams")
	}
}

func TestClassAdvisorAndCourseClassAssignments(t *testing.T) {
	client := tests.New(t)
	ctx := client.Context()
	h := &testsHelper{ctx: ctx}

	superadmin := makeUser(t, h, models.RoleSuperadmin, "super_rel", "Superadmin Relasi", nil)
	dosenA := makeUser(t, h, models.RoleDosen, "dosen_rel_a", "Dosen Relasi A", nil)
	dosenB := makeUser(t, h, models.RoleDosen, "dosen_rel_b", "Dosen Relasi B", nil)

	adminClient := client.ActingAs(&superadmin)

	// 1. Create Class with Dosen Wali (advisor_id)
	adminClient.PostJSON("/classes", map[string]any{
		"code":          "IF-2026-A",
		"name":          "Informatika A",
		"prodi":         "Teknik Informatika",
		"academic_year": "2026/2027",
		"semester":      "Ganjil",
		"advisor_id":    dosenA.ID,
	}).AssertOK()

	clsA, err := model.Query[models.Class]().Where("code", "=", "IF-2026-A").First(ctx)
	if err != nil {
		t.Fatalf("find created class A: %v", err)
	}
	if clsA.AdvisorID == nil || *clsA.AdvisorID != dosenA.ID {
		t.Fatalf("expected advisor_id=%d on class A, got %v", dosenA.ID, clsA.AdvisorID)
	}

	clsB := models.Class{
		Code:         "IF-2026-B",
		Name:         "Informatika B",
		Prodi:        "Teknik Informatika",
		AcademicYear: "2026/2027",
		Semester:     "Ganjil",
	}
	if err := model.Create(ctx, &clsB); err != nil {
		t.Fatalf("create class B: %v", err)
	}

	// 2. Creating a course WITHOUT selecting any class must fail with HTTP 422
	adminClient.PostJSON("/courses", map[string]any{
		"code":              "MK101",
		"name":              "Basis Data Lanjut",
		"lecturer_id":       dosenA.ID,
		"class_assignments": []any{},
	}).AssertStatus(http.StatusUnprocessableEntity)

	// 3. Creating a course WITH 2 classes (clsA inherits dosenA, clsB overrides to dosenB) must succeed
	adminClient.PostJSON("/courses", map[string]any{
		"code":        "MK101",
		"name":        "Basis Data Lanjut",
		"lecturer_id": dosenA.ID,
		"class_assignments": []map[string]any{
			{"class_id": clsA.ID, "lecturer_id": nil},
			{"class_id": clsB.ID, "lecturer_id": dosenB.ID},
		},
	}).AssertOK()

	course, err := model.Query[models.Course]().Where("code", "=", "MK101").First(ctx)
	if err != nil {
		t.Fatalf("find created course: %v", err)
	}
	ccs, err := model.Query[models.CourseClass]().Where("course_id", "=", course.ID).Get(ctx)
	if err != nil || len(ccs) != 2 {
		t.Fatalf("expected 2 course_classes rows, got %d (%v)", len(ccs), err)
	}

	// 4. Class Show page must display Dosen Wali & assigned Course
	showResp := adminClient.Get("/classes/" + strconv.FormatInt(clsA.ID, 10)).AssertOK()
	if !strings.Contains(showResp.Body, "Dosen Relasi A") || !strings.Contains(showResp.Body, "MK101") {
		t.Fatalf("expected /classes/{id} to include advisor name and assigned course MK101")
	}

	// 5. Overridden per-class lecturer (dosenB) must see MK101 in Exams Create form
	dosenBClient := client.ActingAs(&dosenB)
	examCreateResp := dosenBClient.Get("/exams/create").AssertOK()
	if !strings.Contains(examCreateResp.Body, "MK101") {
		t.Fatalf("expected overridden per-class lecturer dosenB to see course MK101 on /exams/create")
	}
}
