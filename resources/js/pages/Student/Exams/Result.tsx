import { Link } from '@inertiajs/react';
import { ArrowLeft, Award, CheckCircle2, XCircle } from 'lucide-react';

import { PackageBadge, StatusBadge } from '../../../components/StatusBadge';
import { AppLayout } from '../../../layouts/AppLayout';
import { formatDateTimeID } from '../../../types/app';

interface AnswerReview {
    display_number: number;
    type_label: string;
    points: number;
    stem_html: string;
    media_ids: string[];
    answer_display: string;
    is_correct: boolean | null;
    earned_points: number | null;
    grader_note: string | null;
}

export default function ExamResult({
    attempt,
    exam,
    course,
    packageInfo,
    canShowScore,
    gradeLetter,
    answers = [],
}: {
    attempt: {
        status: string;
        started_at: string;
        submitted_at: string | null;
        auto_score: number;
        manual_score: number;
        final_score: number | null;
        is_passed: boolean | null;
    };
    exam: { title: string; passing_score: number };
    course: { code: string; name: string };
    packageInfo: { label: string };
    canShowScore: boolean;
    gradeLetter: string;
    answers?: AnswerReview[];
}) {
    return (
        <AppLayout
            heroEyebrow={`${course.code} · ${course.name}`}
            heroTitle={`Hasil Ujian: ${exam.title}`}
            heroActions={
                <Link
                    href="/student/exams"
                    className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Kembali ke Daftar Ujian
                </Link>
            }
        >
            <div className="card-surface p-7">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#ECF2F0] text-[#0E4D45]">
                            <Award className="h-8 w-8" />
                        </span>
                        <div>
                            <div className="flex items-center gap-2">
                                <PackageBadge label={packageInfo.label} />
                                <StatusBadge status={attempt.status} />
                            </div>
                            <p className="mt-1 text-xs text-slate-500">
                                Dikumpulkan: {formatDateTimeID(attempt.submitted_at)}
                            </p>
                        </div>
                    </div>

                    {canShowScore ? (
                        <div className="text-right">
                            <p className="text-xs font-semibold text-slate-500">Nilai Akhir (KKM {exam.passing_score})</p>
                            <div className="mt-1 flex items-baseline justify-end gap-2">
                                <span className="text-4xl font-bold text-[#0E4D45] tabular-nums">
                                    {attempt.final_score !== null ? attempt.final_score.toFixed(1) : '-'}
                                </span>
                                <span className="rounded-full bg-[#ECF2F0] px-3 py-0.5 text-sm font-bold text-[#0E4D45]">
                                    Grade {gradeLetter}
                                </span>
                            </div>
                            {attempt.is_passed !== null && (
                                <div className="mt-1">
                                    <StatusBadge status={attempt.is_passed ? 'lulus' : 'tidak_lulus'} />
                                </div>
                            )}
                        </div>
                    ) : (
                        <div className="rounded-2xl bg-[#ECF2F0] px-4 py-3 text-xs font-semibold text-[#0E4D45]">
                            Jawaban Anda telah direkam. Nilai akan ditampilkan setelah ujian ditutup/dirilis oleh dosen.
                        </div>
                    )}
                </div>
            </div>

            {canShowScore && answers && answers.length > 0 && (
                <div className="mt-5 space-y-3">
                    <h2 className="text-sm font-bold text-[#112420]">Ringkasan Review Jawaban</h2>
                    {answers.map((a) => (
                        <div key={a.display_number} className="card-surface p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <span className="rounded-full bg-[#0E4D45] px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
                                        No. {a.display_number}
                                    </span>
                                    <span className="text-xs font-semibold text-slate-500">{a.type_label}</span>
                                </div>
                                <div className="flex items-center gap-2 text-xs font-bold tabular-nums">
                                    {a.is_correct ? (
                                        <span className="inline-flex items-center gap-1 text-[#0E4D45]">
                                            <CheckCircle2 className="h-4 w-4" />
                                            +{a.earned_points ?? 0} / {a.points} pt
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center gap-1 text-red-600">
                                            <XCircle className="h-4 w-4" />
                                            {a.earned_points ?? 0} / {a.points} pt
                                        </span>
                                    )}
                                </div>
                            </div>
                            <p className="mt-2.5 text-sm text-[#112420]">{a.stem_html}</p>
                            <p className="mt-2 text-xs text-[#0E4D45]">
                                Kunci Acuan ({packageInfo.label}): <strong>{a.answer_display}</strong>
                            </p>
                            {a.grader_note && (
                                <p className="mt-1.5 rounded-xl bg-[#FDF6DC] px-3 py-2 text-xs text-[#4A3A08]">
                                    Catatan Dosen: {a.grader_note}
                                </p>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </AppLayout>
    );
}
