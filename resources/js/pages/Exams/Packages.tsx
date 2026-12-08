import { Link, router } from '@inertiajs/react';
import { ArrowLeft, CheckCircle2, Lock, Radio, RefreshCw } from 'lucide-react';
import { useState } from 'react';

import { PackageBadge, StatusBadge } from '../../components/StatusBadge';
import { AppLayout } from '../../layouts/AppLayout';
import type { QuestionOptions } from '../../types/app';

interface PreviewItem {
    display_number: number;
    canonical_no: number;
    exam_question_id: number;
    question_type: string;
    type_label: string;
    difficulty: string;
    points: number;
    stem_html: string;
    media_ids: string[];
    options: QuestionOptions;
    answer_display: string;
}

interface PackagePreview {
    id: number;
    code: string;
    label: string;
    seed: number;
    questions: PreviewItem[];
}

interface ExamInfo {
    id: number;
    title: string;
    status: string;
    duration_minutes: number;
    min_submit_minutes: number;
    package_count: number;
    package_strategy: string;
    package_distribution: string;
}

export default function ExamPackages({
    exam,
    course,
    packages,
    hasAttempts,
}: {
    exam: ExamInfo;
    course: { code: string; name: string };
    packages: PackagePreview[];
    hasAttempts: boolean;
}) {
    const [activeCode, setActiveCode] = useState(packages[0]?.code ?? 'A');
    const activePkg = packages.find((p) => p.code === activeCode) ?? packages[0];

    const letters = ['A', 'B', 'C', 'D', 'E', 'F'];

    return (
        <AppLayout
            heroEyebrow={`${course.code} · ${course.name} · Auto-Generated Packages`}
            heroTitle={exam.title}
            heroActions={
                <>
                    <Link
                        href="/exams"
                        className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/18"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Daftar Ujian
                    </Link>
                    {!hasAttempts && (
                        <button
                            type="button"
                            onClick={() => router.post(`/exams/${exam.id}/packages/regenerate`)}
                            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/12 px-4 py-2 text-xs font-semibold text-white hover:bg-white/20"
                        >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Generate Ulang Acakan Paket
                        </button>
                    )}
                    <Link
                        href={`/exams/${exam.id}/monitor`}
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                    >
                        <Radio className="h-3.5 w-3.5" />
                        Monitor Live
                    </Link>
                </>
            }
        >
            {/* Package Switcher Bar */}
            <div className="card-surface mb-5 flex flex-wrap items-center justify-between gap-4 p-5">
                <div className="flex flex-wrap items-center gap-2">
                    {packages.map((p) => (
                        <button
                            key={p.code}
                            type="button"
                            onClick={() => setActiveCode(p.code)}
                            className={`rounded-full px-5 py-2 text-xs font-bold transition-all ${
                                activeCode === p.code
                                    ? 'bg-[#0E4D45] text-white shadow-sm'
                                    : 'border border-[#DCE4E0] bg-[#FAFBF9] text-slate-700 hover:bg-[#ECF2F0]'
                            }`}
                        >
                            {p.label} ({p.questions.length} Soal)
                        </button>
                    ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={exam.status} />
                    {exam.min_submit_minutes > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF6DC] px-3 py-1 text-[11px] font-semibold text-[#4A3A08]">
                            <Lock className="h-3 w-3" />
                            Lock Submit: {exam.min_submit_minutes} / {exam.duration_minutes} mnt
                        </span>
                    )}
                    {exam.status !== 'published' ? (
                        <button
                            type="button"
                            onClick={() => router.post(`/exams/${exam.id}/status`, { status: 'published' })}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#0E4D45] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3E38]"
                        >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            Publikasikan Ujian
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={() => router.post(`/exams/${exam.id}/status`, { status: 'closed' })}
                            className="rounded-full border border-[#DCE4E0] px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-[#F5F6F1]"
                        >
                            Tutup Ujian
                        </button>
                    )}
                </div>
            </div>

            {activePkg && (
                <div className="space-y-4">
                    <div className="rounded-2xl bg-[#ECF2F0] px-5 py-3 text-xs text-[#0E4D45]">
                        Menampilkan pratinjau <strong>{activePkg.label}</strong>. Perhatikan bahwa{' '}
                        <strong>Nomor Tampil</strong> dan urutan <strong>Opsi A/B/C/D serta Pencocokan</strong> otomatis
                        berbeda dibandingkan paket lainnya, namun kunci jawaban kanonis tetap 100% akurat.
                    </div>

                    {activePkg.questions.map((q) => (
                        <div key={q.exam_question_id} className="card-surface p-5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                    <PackageBadge label={activePkg.label} />
                                    <span className="rounded-full bg-[#0E4D45] px-3 py-0.5 text-xs font-bold text-white tabular-nums">
                                        No. {q.display_number}
                                    </span>
                                    <span className="rounded-full bg-[#F5F6F1] px-2.5 py-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
                                        Bank Soal #{q.canonical_no}
                                    </span>
                                    <span className="rounded-full bg-[#ECF2F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0E4D45]">
                                        {q.type_label}
                                    </span>
                                </div>
                                <span className="rounded-full bg-[#FDF6DC] px-3 py-1 text-[11px] font-bold text-[#4A3A08]">
                                    Kunci di {activePkg.label}: {q.answer_display}
                                </span>
                            </div>

                            <p className="mt-3 text-sm font-medium text-[#112420]">{q.stem_html}</p>

                            {q.media_ids.length > 0 && (
                                <div className="mt-3 flex flex-wrap gap-3">
                                    {q.media_ids.map((uid) => (
                                        <img
                                            key={uid}
                                            src={`/media/questions/${uid}`}
                                            alt="Gambar soal"
                                            className="max-h-44 rounded-xl border border-[#E7ECE9] bg-[#FAFBF9] p-1"
                                        />
                                    ))}
                                </div>
                            )}

                            {(q.question_type === 'multiple_choice' || q.question_type === 'multiple_select') &&
                                q.options.choices && (
                                    <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                        {q.options.choices.map((c, idx) => (
                                            <div
                                                key={c.id}
                                                className="flex items-start gap-2 rounded-xl border border-[#E7ECE9] bg-[#FAFBF9] px-3 py-2 text-xs"
                                            >
                                                <span className="font-bold text-[#0E4D45]">{letters[idx]}.</span>
                                                <span className="text-slate-700">{c.text}</span>
                                                <span className="ml-auto font-mono text-[10px] text-slate-400">
                                                    [id:{c.id}]
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                )}

                            {q.question_type === 'matching' && q.options.left_items && q.options.right_items && (
                                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                    <div className="space-y-1.5">
                                        <p className="text-[11px] font-bold text-slate-500">Urutan Kolom Kiri ({activePkg.label})</p>
                                        {q.options.left_items.map((l, idx) => (
                                            <div key={l.id} className="rounded-xl bg-[#FAFBF9] px-3 py-1.5 text-xs">
                                                <strong className="text-[#0E4D45]">{idx + 1}.</strong> {l.text}
                                            </div>
                                        ))}
                                    </div>
                                    <div className="space-y-1.5">
                                        <p className="text-[11px] font-bold text-slate-500">Urutan Kolom Kanan ({activePkg.label})</p>
                                        {q.options.right_items.map((r, idx) => (
                                            <div key={r.id} className="rounded-xl bg-[#ECF2F0]/60 px-3 py-1.5 text-xs">
                                                <strong className="text-[#0E4D45]">{idx + 1}.</strong> {r.text}
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {q.question_type === 'ordering' && q.options.items && (
                                <div className="mt-3 space-y-1">
                                    <p className="text-[11px] font-bold text-slate-500">
                                        Urutan Awal Acak Ditampilkan di {activePkg.label}:
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                        {q.options.items.map((it, idx) => (
                                            <span
                                                key={it.id}
                                                className="rounded-full border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-1 text-xs"
                                            >
                                                {idx + 1}. {it.text}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            )}
        </AppLayout>
    );
}
