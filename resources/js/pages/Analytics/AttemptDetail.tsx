import { Link, router } from '@inertiajs/react';
import { ArrowLeft, CheckCircle2, Printer, Save, XCircle } from 'lucide-react';
import { useState } from 'react';

import { PackageBadge, StatusBadge } from '../../components/StatusBadge';
import { AppLayout } from '../../layouts/AppLayout';
import {
    formatDateTimeID,
    type QuestionOptions,
    type StudentAnswerPayload,
} from '../../types/app';

interface DetailAnswer {
    answer_id: number;
    display_number: number;
    canonical_no: number;
    question_type: string;
    type_label: string;
    topic: string;
    points: number;
    stem_html: string;
    media_ids: string[];
    options: QuestionOptions;
    student_answer: StudentAnswerPayload | null;
    answer_display: string;
    is_correct: boolean | null;
    earned_points: number | null;
    grader_note: string | null;
}

interface Props {
    attempt: {
        id: number;
        status: string;
        started_at: string;
        submitted_at: string | null;
        auto_score: number;
        manual_score: number;
        final_score: number | null;
        is_passed: boolean | null;
        tab_violations_count: number;
    };
    exam: { id: number; title: string; passing_score: number };
    course: { code: string; name: string };
    student: { username: string; nama_lengkap: string };
    classItem: { code: string; name: string } | null;
    packageInfo: { code: string; label: string };
    gradeLetter: string;
    durationMin: number;
    answers: DetailAnswer[];
    logs: { id: number; event_type: string; created_at: string }[];
}

export default function AttemptDetail({
    attempt,
    exam,
    course,
    student,
    classItem,
    packageInfo,
    gradeLetter,
    durationMin,
    answers,
    logs,
}: Props) {
    const [overridePts, setOverridePts] = useState<Record<number, string>>({});

    function formatStudentAnswer(a: DetailAnswer): string {
        const s = a.student_answer;
        if (!s) return '(Tidak dijawab)';
        if (s.selected_id) {
            const c = (a.options.choices ?? []).find((x) => x.id === s.selected_id);
            return c ? `${c.text} [id:${c.id}]` : s.selected_id;
        }
        if (s.selected_ids && s.selected_ids.length > 0) {
            return s.selected_ids.join(', ');
        }
        if (s.pairs && Object.keys(s.pairs).length > 0) {
            const leftMap = new Map((a.options.left_items ?? []).map((x) => [x.id, x.text]));
            const rightMap = new Map((a.options.right_items ?? []).map((x) => [x.id, x.text]));
            return Object.entries(s.pairs)
                .map(([l, r]) => `${leftMap.get(l) ?? l} → ${rightMap.get(r) ?? r}`)
                .join(' | ');
        }
        if (s.bool_value !== undefined && s.bool_value !== null) {
            return s.bool_value ? 'Benar' : 'Salah';
        }
        if (s.order && s.order.length > 0) {
            return s.order.join(' → ');
        }
        if (s.text) return s.text;
        return '(Tidak dijawab)';
    }

    function saveManualScore(a: DetailAnswer) {
        const val = Number(overridePts[a.answer_id] ?? a.earned_points ?? 0);
        if (Number.isNaN(val)) return;
        router.post(
            `/grading/answers/${a.answer_id}`,
            { attempt_id: attempt.id, earned_points: val, grader_note: a.grader_note ?? '' },
            { preserveScroll: true },
        );
    }

    return (
        <AppLayout
            heroEyebrow={`${course.code} · ${exam.title}`}
            heroTitle={`Detail Individu: ${student.nama_lengkap} (${student.username})`}
            heroActions={
                <>
                    <Link
                        href={`/analytics?exam_id=${exam.id}`}
                        className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/18"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Kembali ke Analitik
                    </Link>
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                    >
                        <Printer className="h-3.5 w-3.5" />
                        Cetak / Simpan PDF
                    </button>
                </>
            }
        >
            {/* Profile & Score Summary Card */}
            <div className="card-surface mb-5 grid grid-cols-1 gap-4 p-6 md:grid-cols-4">
                <div>
                    <p className="text-xs text-slate-500">Peserta &amp; Kelas</p>
                    <p className="mt-1 text-base font-bold text-[#112420]">{student.nama_lengkap}</p>
                    <p className="font-mono text-xs text-slate-600">
                        {student.username} · {classItem ? classItem.code : '-'}
                    </p>
                    <div className="mt-2 flex gap-1.5">
                        <PackageBadge label={packageInfo.label} />
                        <StatusBadge status={attempt.status} />
                    </div>
                </div>
                <div>
                    <p className="text-xs text-slate-500">Waktu &amp; Durasi</p>
                    <p className="mt-1 text-xs text-[#112420]">Mulai: {formatDateTimeID(attempt.started_at)}</p>
                    <p className="text-xs text-[#112420]">Selesai: {formatDateTimeID(attempt.submitted_at)}</p>
                    <p className="mt-1 text-xs font-semibold text-[#0E4D45] tabular-nums">
                        Durasi: {durationMin.toFixed(1)} menit · Tab Log: {attempt.tab_violations_count}x
                    </p>
                </div>
                <div>
                    <p className="text-xs text-slate-500">Rincian Poin</p>
                    <p className="mt-1 text-xs text-[#112420] tabular-nums">
                        Objektif: <strong>{attempt.auto_score.toFixed(2)}</strong>
                    </p>
                    <p className="text-xs text-[#112420] tabular-nums">
                        Esai/Manual: <strong>{attempt.manual_score.toFixed(2)}</strong>
                    </p>
                </div>
                <div className="md:text-right">
                    <p className="text-xs text-slate-500">Nilai Akhir (KKM {exam.passing_score})</p>
                    <div className="mt-1 flex items-baseline gap-2 md:justify-end">
                        <span className="text-4xl font-bold text-[#0E4D45] tabular-nums">
                            {attempt.final_score !== null ? attempt.final_score.toFixed(1) : '-'}
                        </span>
                        <span className="rounded-full bg-[#ECF2F0] px-2.5 py-0.5 text-sm font-bold text-[#0E4D45]">
                            {gradeLetter}
                        </span>
                    </div>
                    {attempt.is_passed !== null && (
                        <div className="mt-1">
                            <StatusBadge status={attempt.is_passed ? 'lulus' : 'tidak_lulus'} />
                        </div>
                    )}
                </div>
            </div>

            {/* Question-by-Question Answer Breakdown */}
            <div className="space-y-3">
                {answers.map((a) => (
                    <div key={a.display_number} className="card-surface p-5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="rounded-full bg-[#0E4D45] px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
                                    No. {a.display_number} ({packageInfo.label})
                                </span>
                                <span className="rounded-full bg-[#F5F6F1] px-2.5 py-0.5 text-[11px] text-slate-500 tabular-nums">
                                    Bank Soal #{a.canonical_no}
                                </span>
                                <span className="rounded-full bg-[#ECF2F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0E4D45]">
                                    {a.type_label}
                                </span>
                            </div>

                            <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                                {a.is_correct ? (
                                    <span className="inline-flex items-center gap-1 text-[#0E4D45]">
                                        <CheckCircle2 className="h-4 w-4" />
                                        {a.earned_points ?? 0} / {a.points} pt
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1 text-red-600">
                                        <XCircle className="h-4 w-4" />
                                        {a.earned_points ?? 0} / {a.points} pt
                                    </span>
                                )}
                            </div>
                        </div>

                        <p className="mt-2.5 text-sm font-medium text-[#112420]">{a.stem_html}</p>
                        {a.media_ids.length > 0 && (
                            <div className="mt-2 flex gap-2">
                                {a.media_ids.map((uid) => (
                                    <img
                                        key={uid}
                                        src={`/media/questions/${uid}`}
                                        alt="Gambar soal"
                                        className="max-h-36 rounded-xl border border-[#DCE4E0]"
                                    />
                                ))}
                            </div>
                        )}

                        <div className="mt-3 grid grid-cols-1 gap-2 rounded-2xl bg-[#FAFBF9] p-3.5 text-xs md:grid-cols-2">
                            <div>
                                <span className="font-bold text-slate-500">Jawaban Mahasiswa:</span>
                                <p className="mt-0.5 font-medium text-[#112420]">{formatStudentAnswer(a)}</p>
                            </div>
                            <div>
                                <span className="font-bold text-[#0E4D45]">Kunci Jawaban ({packageInfo.label}):</span>
                                <p className="mt-0.5 font-semibold text-[#0E4D45]">{a.answer_display}</p>
                            </div>
                        </div>

                        {a.question_type === 'essay' && a.answer_id > 0 && (
                            <div className="mt-3 flex flex-wrap items-center gap-2">
                                <input
                                    type="number"
                                    step="0.25"
                                    min="0"
                                    max={a.points}
                                    value={overridePts[a.answer_id] ?? String(a.earned_points ?? '')}
                                    onChange={(e) =>
                                        setOverridePts((p) => ({ ...p, [a.answer_id]: e.target.value }))
                                    }
                                    placeholder={`Skor 0..${a.points}`}
                                    className="w-28 rounded-xl border border-[#DCE4E0] px-3 py-1.5 text-xs font-bold tabular-nums"
                                />
                                <button
                                    type="button"
                                    onClick={() => saveManualScore(a)}
                                    className="inline-flex items-center gap-1 rounded-full bg-[#0E4D45] px-4 py-1.5 text-xs font-semibold text-white"
                                >
                                    <Save className="h-3 w-3" />
                                    Simpan Skor Esai
                                </button>
                            </div>
                        )}
                    </div>
                ))}
            </div>

            {logs.length > 0 && (
                <div className="card-surface mt-5 p-5">
                    <h3 className="text-sm font-bold text-[#112420]">Log Aktivitas &amp; Integritas Sesi</h3>
                    <div className="mt-3 flex flex-wrap gap-2">
                        {logs.map((l) => (
                            <span
                                key={l.id}
                                className="rounded-full bg-[#F5F6F1] px-3 py-1 text-[11px] text-slate-600 tabular-nums"
                            >
                                <strong>{l.event_type}</strong> · {formatDateTimeID(l.created_at)}
                            </span>
                        ))}
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
