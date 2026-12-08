import { Link, router } from '@inertiajs/react';
import { ArrowLeft, Layers, Lock, Save } from 'lucide-react';
import { type FormEvent, useMemo, useState } from 'react';

import { AppLayout } from '../../layouts/AppLayout';

interface CourseOpt {
    id: number;
    code: string;
    name: string;
}
interface ClassOpt {
    id: number;
    code: string;
    name: string;
}
interface QuestionOpt {
    id: number;
    course_id: number;
    question_type: string;
    type_label: string;
    topic: string | null;
    difficulty: string;
    default_points: number;
    stem_html: string;
}

interface EditExam {
    id: number;
    course_id: number;
    title: string;
    description: string | null;
    exam_type: string;
    starts_at: string;
    ends_at: string;
    duration_minutes: number;
    min_submit_minutes: number;
    passing_score: number;
    package_count: number;
    package_strategy: string;
    package_distribution: string;
    require_token: boolean;
    access_token: string | null;
    max_tab_violations: number;
    show_result_mode: string;
    show_review: boolean;
    status: string;
}

function toLocalDatetimeInput(iso?: string, offsetHours = 0): string {
    const d = iso ? new Date(iso) : new Date(Date.now() + offsetHours * 3600 * 1000);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function ExamForm({
    courses,
    classes,
    questions,
    courseClassMap = {},
    editExam,
    selectedClassIDs = [],
    selectedQuestionIDs = [],
    hasAttempts = false,
}: {
    courses: CourseOpt[];
    classes: ClassOpt[];
    questions: QuestionOpt[];
    courseClassMap?: Record<string, number[]>;
    editExam?: EditExam;
    selectedClassIDs?: number[];
    selectedQuestionIDs?: number[];
    hasAttempts?: boolean;
}) {
    const isEdit = Boolean(editExam);

    const initialCourseID = String(editExam?.course_id ?? courses[0]?.id ?? '');
    const [courseID, setCourseID] = useState(initialCourseID);
    const [title, setTitle] = useState(editExam?.title ?? '');
    const [description, setDescription] = useState(editExam?.description ?? '');
    const [examType, setExamType] = useState(editExam?.exam_type ?? 'uas');
    const [startsAt, setStartsAt] = useState(toLocalDatetimeInput(editExam?.starts_at, 0));
    const [endsAt, setEndsAt] = useState(toLocalDatetimeInput(editExam?.ends_at, 48));
    const [durationMinutes, setDurationMinutes] = useState(editExam?.duration_minutes ?? 120);
    const [minSubmitMinutes, setMinSubmitMinutes] = useState(editExam?.min_submit_minutes ?? 120);
    const [passingScore, setPassingScore] = useState(editExam?.passing_score ?? 70);
    const [packageCount, setPackageCount] = useState(editExam?.package_count ?? 2);
    const [packageStrategy, setPackageStrategy] = useState(
        editExam?.package_strategy ?? 'same_questions_shuffled',
    );
    const [packageDistribution, setPackageDistribution] = useState(
        editExam?.package_distribution ?? 'balanced_round_robin',
    );
    const [requireToken, setRequireToken] = useState(editExam?.require_token ?? false);
    const [accessToken, setAccessToken] = useState(editExam?.access_token ?? '');
    const [maxTabViolations, setMaxTabViolations] = useState(editExam?.max_tab_violations ?? 5);
    const [showResultMode, setShowResultMode] = useState(editExam?.show_result_mode ?? 'immediate');
    const [showReview, setShowReview] = useState(editExam?.show_review ?? true);
    const [status, setStatus] = useState(editExam?.status ?? 'published');

    const linkedClassIDs = useMemo(
        () => courseClassMap[courseID] ?? [],
        [courseClassMap, courseID],
    );

    const [classIDs, setClassIDs] = useState<number[]>(() => {
        if (selectedClassIDs.length) return selectedClassIDs;
        const mapped = courseClassMap[initialCourseID] ?? [];
        return mapped.length ? mapped : classes.map((c) => c.id);
    });
    const [selectAllCourseQs, setSelectAllCourseQs] = useState(!isEdit);
    const [questionIDs, setQuestionIDs] = useState<number[]>(selectedQuestionIDs);
    const [saving, setSaving] = useState(false);

    function handleCourseChange(nextCourseID: string) {
        setCourseID(nextCourseID);
        if (!isEdit) {
            const mapped = courseClassMap[nextCourseID] ?? [];
            if (mapped.length > 0) {
                setClassIDs(mapped);
            }
        }
    }

    const courseQuestions = useMemo(
        () => questions.filter((q) => String(q.course_id) === courseID),
        [questions, courseID],
    );

    function toggleClass(id: number) {
        setClassIDs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    }

    function toggleQuestion(id: number) {
        setQuestionIDs((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    }

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSaving(true);
        const payload = {
            course_id: Number(courseID),
            title,
            description,
            exam_type: examType,
            starts_at: startsAt,
            ends_at: endsAt,
            duration_minutes: Number(durationMinutes),
            min_submit_minutes: Math.min(Number(minSubmitMinutes), Number(durationMinutes)),
            passing_score: Number(passingScore),
            package_count: Number(packageCount),
            package_strategy: packageStrategy,
            package_distribution: packageDistribution,
            require_token: requireToken,
            access_token: accessToken,
            max_tab_violations: Number(maxTabViolations),
            show_result_mode: showResultMode,
            show_review: showReview,
            status,
            class_ids: classIDs,
            question_ids: questionIDs,
            select_all_course_qs: selectAllCourseQs,
        };
        if (isEdit && editExam) {
            router.put(`/exams/${editExam.id}`, payload, { onFinish: () => setSaving(false) });
        } else {
            router.post('/exams', payload, { onFinish: () => setSaving(false) });
        }
    }

    return (
        <AppLayout
            heroEyebrow="Konfigurasi Ujian Fleksibel & Auto-Generate Paket"
            heroTitle={isEdit ? `Edit Ujian: ${editExam?.title}` : 'Buat Ujian & Generate Paket A/B Otomatis'}
            heroActions={
                <Link
                    href="/exams"
                    className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/18"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Kembali
                </Link>
            }
        >
            <form onSubmit={handleSubmit} className="space-y-5">
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                    {/* Left: Basic + Timing + Lock Submit */}
                    <div className="card-surface space-y-4 p-6 lg:col-span-7">
                        <h2 className="text-base font-bold text-[#112420]">1. Informasi &amp; Waktu Ujian Fleksibel</h2>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700">Mata Kuliah *</label>
                                <select
                                    value={courseID}
                                    disabled={hasAttempts}
                                    onChange={(e) => handleCourseChange(e.target.value)}
                                    className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm"
                                >
                                    {courses.map((c) => (
                                        <option key={c.id} value={c.id}>
                                            {c.code} — {c.name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700">Jenis Ujian</label>
                                <select
                                    value={examType}
                                    onChange={(e) => setExamType(e.target.value)}
                                    className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm"
                                >
                                    <option value="kuis">Kuis</option>
                                    <option value="uts">UTS</option>
                                    <option value="uas">UAS</option>
                                    <option value="latihan">Try Out / Latihan</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Judul Ujian *</label>
                            <input
                                type="text"
                                required
                                value={title}
                                onChange={(e) => setTitle(e.target.value)}
                                placeholder="Contoh: UAS Basis Data 2026 (50 Soal)"
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Petunjuk / Deskripsi</label>
                            <textarea
                                rows={2}
                                value={description}
                                onChange={(e) => setDescription(e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2 text-sm"
                            />
                        </div>

                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700">Mulai Dibuka *</label>
                                <input
                                    type="datetime-local"
                                    required
                                    value={startsAt}
                                    onChange={(e) => setStartsAt(e.target.value)}
                                    className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700">Batas Ditutup *</label>
                                <input
                                    type="datetime-local"
                                    required
                                    value={endsAt}
                                    onChange={(e) => setEndsAt(e.target.value)}
                                    className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm"
                                />
                            </div>
                        </div>

                        {/* Flexible Duration + Minimum Submit Lock */}
                        <div className="rounded-2xl border border-[#E7C663] bg-[#FDF6DC]/70 p-4">
                            <div className="flex items-center gap-2 text-xs font-bold text-[#4A3A08]">
                                <Lock className="h-4 w-4" />
                                Pengaturan Durasi &amp; Kunci Waktu Minimal Submit
                            </div>
                            <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700">
                                        Durasi Ujian (Menit)
                                    </label>
                                    <input
                                        type="number"
                                        min="5"
                                        value={durationMinutes}
                                        onChange={(e) => setDurationMinutes(Number(e.target.value))}
                                        className="mt-1 w-full rounded-xl border border-[#DCE4E0] bg-white px-3 py-2 text-sm font-bold tabular-nums"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-slate-700">
                                        Min. Submit (Menit)
                                    </label>
                                    <input
                                        type="number"
                                        min="0"
                                        max={durationMinutes}
                                        value={minSubmitMinutes}
                                        onChange={(e) => setMinSubmitMinutes(Number(e.target.value))}
                                        className="mt-1 w-full rounded-xl border border-[#DCE4E0] bg-white px-3 py-2 text-sm font-bold tabular-nums"
                                    />
                                </div>
                                <div className="flex flex-col justify-end gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => setMinSubmitMinutes(durationMinutes)}
                                        className="rounded-full bg-[#0E4D45] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#0B3E38]"
                                    >
                                        Kunci Penuh ({durationMinutes} mnt)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setMinSubmitMinutes(0)}
                                        className="rounded-full border border-[#DCE4E0] bg-white px-3 py-1 text-[11px] font-semibold text-slate-600"
                                    >
                                        Bebas Submit (0 mnt)
                                    </button>
                                </div>
                            </div>
                            <p className="mt-2 text-[11px] text-[#4A3A08]">
                                {minSubmitMinutes === 0
                                    ? 'Mahasiswa bebas mengumpulkan jawaban kapan saja setelah mulai.'
                                    : minSubmitMinutes >= durationMinutes
                                      ? `Mahasiswa TIDAK BISA menekan Submit sebelum ${durationMinutes} menit penuh tercapai (validasi ketat di server + auto-submit saat waktu habis).`
                                      : `Tombol Submit terkunci selama ${minSubmitMinutes} menit pertama dan baru terbuka setelahnya.`}
                            </p>
                        </div>
                    </div>

                    {/* Right: Auto-Package Generator + Classes + Security */}
                    <div className="card-surface space-y-4 p-6 lg:col-span-5">
                        <div className="flex items-center gap-2">
                            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#ECF2F0] text-[#0E4D45]">
                                <Layers className="h-4 w-4" />
                            </span>
                            <h2 className="text-base font-bold text-[#112420]">
                                2. Sistem Paket Otomatis (Paket A, B, ...)
                            </h2>
                        </div>

                        <div className="rounded-2xl bg-[#ECF2F0] p-3.5 text-xs text-[#0E4D45]">
                            Dari <strong>1 Bank Soal</strong>, sistem otomatis mengacak nomor soal, urutan A/B/C/D,
                            kolom kiri &amp; kanan Pencocokan, dan urutan awal Pengurutan secara berbeda untuk setiap paket!
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700">Jumlah Paket</label>
                                <select
                                    value={packageCount}
                                    disabled={hasAttempts}
                                    onChange={(e) => setPackageCount(Number(e.target.value))}
                                    className="mt-1 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm font-bold text-[#0E4D45]"
                                >
                                    <option value={1}>1 Paket (Paket A)</option>
                                    <option value={2}>2 Paket (Paket A &amp; B)</option>
                                    <option value={3}>3 Paket (Paket A, B, C)</option>
                                    <option value={4}>4 Paket (Paket A–D)</option>
                                    <option value={5}>5 Paket (Paket A–E)</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700">KKM / Batas Lulus</label>
                                <input
                                    type="number"
                                    value={passingScore}
                                    onChange={(e) => setPassingScore(Number(e.target.value))}
                                    className="mt-1 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm tabular-nums"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Strategi Pemaketan</label>
                            <select
                                value={packageStrategy}
                                disabled={hasAttempts}
                                onChange={(e) => setPackageStrategy(e.target.value)}
                                className="mt-1 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-xs"
                            >
                                <option value="same_questions_shuffled">
                                    Soal Sama · Urutan Soal &amp; Opsi A/B/C/D Acak Berbeda per Paket (Direkomendasikan)
                                </option>
                                <option value="stratified_pool_split">
                                    Bagi Subset Soal Setara Kesulitan Antar Paket (Untuk Bank Soal Besar)
                                </option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-700">
                                Pembagian Paket ke Mahasiswa
                            </label>
                            <select
                                value={packageDistribution}
                                onChange={(e) => setPackageDistribution(e.target.value)}
                                className="mt-1 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-xs"
                            >
                                <option value="balanced_round_robin">
                                    Selang-seling Urutan NIM (Kursi bersebelahan otomatis beda paket A/B)
                                </option>
                                <option value="random_balanced">Acak Seimbang (50:50 per Kelas)</option>
                                <option value="by_class">Per Kelas (Kelas 1 → Paket A, Kelas 2 → Paket B)</option>
                            </select>
                        </div>

                        <div>
                            <div className="flex items-center justify-between gap-2">
                                <label className="block text-xs font-semibold text-slate-700">Kelas Peserta *</label>
                                {linkedClassIDs.length > 0 && (
                                    <span className="text-[11px] font-medium text-[#0E4D45]">
                                        Otomatis mengikuti kelas mata kuliah ({linkedClassIDs.length})
                                    </span>
                                )}
                            </div>
                            <div className="mt-2 flex flex-wrap gap-2">
                                {classes.map((c) => {
                                    const active = classIDs.includes(c.id);
                                    const isLinked = linkedClassIDs.includes(c.id);
                                    return (
                                        <button
                                            key={c.id}
                                            type="button"
                                            onClick={() => toggleClass(c.id)}
                                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                                                active
                                                    ? 'bg-[#0E4D45] text-white'
                                                    : 'border border-[#DCE4E0] bg-[#FAFBF9] text-slate-600'
                                            }`}
                                        >
                                            <span>{c.code}</span>
                                            {isLinked && (
                                                <span
                                                    className={`h-1.5 w-1.5 rounded-full ${
                                                        active ? 'bg-[#F6D87A]' : 'bg-[#0E4D45]'
                                                    }`}
                                                    title="Kelas terdaftar pada mata kuliah ini"
                                                />
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-3">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700">Status Ujian</label>
                                <select
                                    value={status}
                                    onChange={(e) => setStatus(e.target.value)}
                                    className="mt-1 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-xs"
                                >
                                    <option value="published">Published (Buka Sesuai Jadwal)</option>
                                    <option value="draft">Draft (Pratinjau Paket Dulu)</option>
                                    <option value="closed">Ditutup</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700">Tampil Nilai</label>
                                <select
                                    value={showResultMode}
                                    onChange={(e) => setShowResultMode(e.target.value)}
                                    className="mt-1 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-xs"
                                >
                                    <option value="immediate">Langsung Setelah Submit</option>
                                    <option value="after_close">Setelah Ujian Ditutup</option>
                                    <option value="manual_release">Rilis Manual Superadmin</option>
                                </select>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3">
                            <label className="flex items-center gap-2 text-xs text-slate-700">
                                <input
                                    type="checkbox"
                                    checked={requireToken}
                                    onChange={(e) => setRequireToken(e.target.checked)}
                                />
                                Wajib Token Ujian
                            </label>
                            <label className="flex items-center gap-2 text-xs text-slate-700">
                                <input
                                    type="checkbox"
                                    checked={showReview}
                                    onChange={(e) => setShowReview(e.target.checked)}
                                />
                                Tampilkan Review Jawaban
                            </label>
                        </div>

                        {requireToken && (
                            <input
                                type="text"
                                value={accessToken}
                                onChange={(e) => setAccessToken(e.target.value.toUpperCase())}
                                placeholder="Token 6 karakter, misal: UAS2026"
                                className="w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 font-mono text-sm uppercase"
                            />
                        )}

                        <div>
                            <label className="block text-xs font-semibold text-slate-700">
                                Batas Maksimal Pindah Tab (0 = hanya catat log, tanpa auto-submit)
                            </label>
                            <input
                                type="number"
                                min="0"
                                value={maxTabViolations}
                                onChange={(e) => setMaxTabViolations(Number(e.target.value))}
                                className="mt-1 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm tabular-nums"
                            />
                        </div>
                    </div>
                </div>

                {/* Question Picker */}
                {!hasAttempts && (
                    <div className="card-surface p-6">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                                <h2 className="text-base font-bold text-[#112420]">
                                    3. Sumber Soal dari Bank Soal ({courseQuestions.length} soal tersedia)
                                </h2>
                                <p className="text-xs text-slate-500">
                                    Pilih seluruh soal mata kuliah atau centang soal tertentu secara manual.
                                </p>
                            </div>
                            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-[#ECF2F0] px-4 py-2 text-xs font-bold text-[#0E4D45]">
                                <input
                                    type="checkbox"
                                    checked={selectAllCourseQs}
                                    onChange={(e) => setSelectAllCourseQs(e.target.checked)}
                                />
                                Ambil Semua {courseQuestions.length} Soal Mata Kuliah Ini
                            </label>
                        </div>

                        {!selectAllCourseQs && (
                            <div className="mt-4 max-h-72 divide-y divide-[#EEF2EF] overflow-y-auto rounded-2xl border border-[#E7ECE9]">
                                {courseQuestions.map((q) => {
                                    const checked = questionIDs.includes(q.id);
                                    return (
                                        <label
                                            key={q.id}
                                            className={`flex cursor-pointer items-start gap-3 px-4 py-3 text-xs ${
                                                checked ? 'bg-[#ECF2F0]/60' : 'hover:bg-[#F5F6F1]'
                                            }`}
                                        >
                                            <input
                                                type="checkbox"
                                                checked={checked}
                                                onChange={() => toggleQuestion(q.id)}
                                                className="mt-0.5 h-4 w-4 text-[#0E4D45]"
                                            />
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2">
                                                    <span className="rounded-full bg-[#ECF2F0] px-2 py-0.5 text-[10px] font-bold text-[#0E4D45]">
                                                        {q.type_label}
                                                    </span>
                                                    <span className="text-slate-500">{q.difficulty}</span>
                                                    <span className="font-semibold text-[#0E4D45]">{q.default_points} pt</span>
                                                </div>
                                                <p className="mt-1 line-clamp-1 font-medium text-[#112420]">{q.stem_html}</p>
                                            </div>
                                        </label>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                <div className="flex justify-end gap-3">
                    <Link
                        href="/exams"
                        className="rounded-full border border-[#DCE4E0] bg-white px-5 py-2.5 text-xs font-semibold text-slate-600"
                    >
                        Batal
                    </Link>
                    <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-2 rounded-full bg-[#0E4D45] px-6 py-2.5 text-xs font-semibold text-white shadow-sm hover:bg-[#0B3E38]"
                    >
                        <Save className="h-3.5 w-3.5" />
                        {saving ? 'Memaketkan...' : `Simpan & Generate ${packageCount} Paket Otomatis`}
                    </button>
                </div>
            </form>
        </AppLayout>
    );
}
