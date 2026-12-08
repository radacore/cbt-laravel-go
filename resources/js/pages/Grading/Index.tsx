import { router } from '@inertiajs/react';
import { CheckCircle2, PenTool, Save } from 'lucide-react';
import { useState } from 'react';

import { PackageBadge } from '../../components/StatusBadge';
import { AppLayout } from '../../layouts/AppLayout';

interface EssayRow {
    answer_id: number;
    attempt_id: number;
    exam_title: string;
    student_name: string;
    nim: string;
    class_code: string;
    package_label: string;
    max_points: number;
    stem_html: string;
    rubric: string;
    student_text: string;
    earned_points: number | null;
    grader_note: string | null;
}

export default function GradingIndex({ essays }: { essays: EssayRow[] }) {
    const [scores, setScores] = useState<Record<number, string>>(() => {
        const init: Record<number, string> = {};
        for (const e of essays) {
            init[e.answer_id] = e.earned_points !== null ? String(e.earned_points) : '';
        }
        return init;
    });
    const [notes, setNotes] = useState<Record<number, string>>(() => {
        const init: Record<number, string> = {};
        for (const e of essays) {
            init[e.answer_id] = e.grader_note ?? '';
        }
        return init;
    });

    function saveGrade(e: EssayRow) {
        const pts = Number(scores[e.answer_id]);
        if (Number.isNaN(pts)) return;
        router.post(
            `/grading/answers/${e.answer_id}`,
            {
                attempt_id: e.attempt_id,
                earned_points: pts,
                grader_note: notes[e.answer_id] ?? '',
            },
            { preserveScroll: true },
        );
    }

    const pendingCount = essays.filter((e) => e.earned_points === null).length;

    return (
        <AppLayout
            heroEyebrow="Penilaian Manual Soal Uraian"
            heroTitle="Antrean Koreksi Esai"
            heroActions={
                <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-semibold text-white tabular-nums">
                    <PenTool className="h-3.5 w-3.5" />
                    {pendingCount} Belum Dinilai · {essays.length} Total Esai
                </span>
            }
        >
            <div className="space-y-4">
                {essays.length === 0 ? (
                    <div className="card-surface p-12 text-center text-sm text-slate-500">
                        Belum ada jawaban esai yang masuk.
                    </div>
                ) : (
                    essays.map((e) => (
                        <div key={e.answer_id} className="card-surface p-6">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                                <div>
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-sm font-bold text-[#112420]">{e.student_name}</span>
                                        <span className="font-mono text-xs text-slate-500">({e.nim})</span>
                                        <span className="rounded-full bg-[#ECF2F0] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0E4D45]">
                                            {e.class_code}
                                        </span>
                                        <PackageBadge label={e.package_label} />
                                    </div>
                                    <p className="mt-0.5 text-xs text-slate-500">{e.exam_title}</p>
                                </div>
                                {e.earned_points !== null ? (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#0E4D45] px-3 py-1 text-xs font-bold text-white tabular-nums">
                                        <CheckCircle2 className="h-3.5 w-3.5" />
                                        Dinilai: {e.earned_points} / {e.max_points} pt
                                    </span>
                                ) : (
                                    <span className="rounded-full bg-[#F6D87A] px-3 py-1 text-xs font-bold text-[#3B2E06]">
                                        Menunggu Koreksi
                                    </span>
                                )}
                            </div>

                            <p className="mt-3 text-xs font-semibold text-slate-500">Pertanyaan:</p>
                            <p className="mt-1 text-sm font-medium text-[#112420]">{e.stem_html}</p>

                            {e.rubric && (
                                <div className="mt-3 rounded-xl bg-[#ECF2F0] px-3.5 py-2 text-xs text-[#0E4D45]">
                                    <strong>Rubrik Acuan:</strong> {e.rubric}
                                </div>
                            )}

                            <div className="mt-3 rounded-2xl border border-[#DCE4E0] bg-[#FAFBF9] p-4">
                                <p className="text-[11px] font-bold text-slate-500">Jawaban Mahasiswa:</p>
                                <p className="mt-1 text-sm leading-relaxed whitespace-pre-wrap text-[#112420]">
                                    {e.student_text}
                                </p>
                            </div>

                            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
                                <div className="sm:col-span-3">
                                    <label className="block text-xs font-semibold text-slate-700">
                                        Skor (Maks. {e.max_points})
                                    </label>
                                    <input
                                        type="number"
                                        step="0.25"
                                        min="0"
                                        max={e.max_points}
                                        value={scores[e.answer_id] ?? ''}
                                        onChange={(ev) =>
                                            setScores((prev) => ({ ...prev, [e.answer_id]: ev.target.value }))
                                        }
                                        className="mt-1 w-full rounded-xl border border-[#DCE4E0] bg-white px-3 py-2 text-sm font-bold tabular-nums focus:border-[#0E4D45] focus:outline-none"
                                    />
                                </div>
                                <div className="sm:col-span-6">
                                    <label className="block text-xs font-semibold text-slate-700">
                                        Catatan Penilaian (Opsional)
                                    </label>
                                    <input
                                        type="text"
                                        value={notes[e.answer_id] ?? ''}
                                        onChange={(ev) =>
                                            setNotes((prev) => ({ ...prev, [e.answer_id]: ev.target.value }))
                                        }
                                        placeholder="Umpan balik singkat untuk mahasiswa..."
                                        className="mt-1 w-full rounded-xl border border-[#DCE4E0] bg-white px-3 py-2 text-sm focus:border-[#0E4D45] focus:outline-none"
                                    />
                                </div>
                                <div className="flex items-end sm:col-span-3">
                                    <button
                                        type="button"
                                        onClick={() => saveGrade(e)}
                                        className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#0E4D45] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#0B3E38]"
                                    >
                                        <Save className="h-3.5 w-3.5" />
                                        Simpan Skor
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>
        </AppLayout>
    );
}
