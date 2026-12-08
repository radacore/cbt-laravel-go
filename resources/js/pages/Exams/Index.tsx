import { Link, router } from '@inertiajs/react';
import { BarChart3, Clock, Eye, Layers, Lock, Pencil, Plus, Radio, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { ConfirmModal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import { AppLayout } from '../../layouts/AppLayout';
import { formatDateTimeID } from '../../types/app';

interface ExamRow {
    id: number;
    title: string;
    course_code: string;
    course_name: string;
    exam_type: string;
    status: string;
    starts_at: string;
    ends_at: string;
    duration_minutes: number;
    min_submit_minutes: number;
    package_count: number;
    package_strategy: string;
    package_distribution: string;
    question_count: number;
    class_count: number;
    attempt_count: number;
}

export default function ExamsIndex({ exams }: { exams: ExamRow[] }) {
    const [deleteTarget, setDeleteTarget] = useState<ExamRow | null>(null);
    const [deleting, setDeleting] = useState(false);

    function confirmDelete() {
        if (!deleteTarget) return;
        setDeleting(true);
        router.delete(`/exams/${deleteTarget.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteTarget(null);
            },
        });
    }

    return (
        <AppLayout
            heroEyebrow="Pengaturan Ujian Fleksibel & Paket Otomatis"
            heroTitle="Manajemen Ujian & Paket A/B"
            heroActions={
                <Link
                    href="/exams/create"
                    className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                >
                    <Plus className="h-3.5 w-3.5" />
                    Buat Ujian Baru
                </Link>
            }
        >
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {exams.length === 0 ? (
                    <div className="card-surface col-span-full p-10 text-center text-sm text-slate-500">
                        Belum ada ujian yang dibuat. Klik "Buat Ujian Baru" untuk mulai memaketkan Bank Soal otomatis.
                    </div>
                ) : (
                    exams.map((ex, idx) => (
                        <div
                            key={ex.id}
                            className={`card-surface animate-card stagger-${(idx % 6) + 1} flex flex-col justify-between p-6`}
                        >
                            <div>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <span className="rounded-full bg-[#ECF2F0] px-3 py-1 text-[11px] font-semibold text-[#0E4D45]">
                                        {ex.course_code} · {ex.course_name}
                                    </span>
                                    <StatusBadge status={ex.status} />
                                </div>
                                <h2 className="mt-3 text-lg font-bold text-[#112420]">{ex.title}</h2>

                                <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-600">
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F6F1] px-3 py-1 font-medium">
                                        <Layers className="h-3.5 w-3.5 text-[#0E4D45]" />
                                        {ex.package_count} Paket (A–{String.fromCharCode(64 + ex.package_count)})
                                    </span>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F6F1] px-3 py-1 font-medium tabular-nums">
                                        {ex.question_count} Soal · {ex.class_count} Kelas
                                    </span>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F6F1] px-3 py-1 font-medium tabular-nums">
                                        <Clock className="h-3.5 w-3.5 text-[#0E4D45]" />
                                        {ex.duration_minutes} Menit
                                    </span>
                                    {ex.min_submit_minutes > 0 && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF6DC] px-3 py-1 text-[11px] font-semibold text-[#4A3A08]">
                                            <Lock className="h-3 w-3" />
                                            Kunci Submit: {ex.min_submit_minutes} mnt
                                        </span>
                                    )}
                                </div>

                                <p className="mt-3 text-[11px] text-slate-500">
                                    Jendela: {formatDateTimeID(ex.starts_at)} s.d. {formatDateTimeID(ex.ends_at)} ·{' '}
                                    <strong className="text-[#112420]">{ex.attempt_count} peserta</strong> telah mulai/selesai.
                                </p>
                            </div>

                            <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
                                <div className="flex flex-wrap gap-1.5">
                                    <Link
                                        href={`/exams/${ex.id}/packages`}
                                        className="inline-flex items-center gap-1 rounded-full bg-[#0E4D45] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3E38]"
                                    >
                                        <Eye className="h-3.5 w-3.5" />
                                        Lihat Paket A/B
                                    </Link>
                                    <Link
                                        href={`/exams/${ex.id}/monitor`}
                                        className="inline-flex items-center gap-1 rounded-full border border-[#DCE4E0] px-3.5 py-1.5 text-xs font-semibold text-[#0E4D45] hover:bg-[#ECF2F0]"
                                    >
                                        <Radio className="h-3.5 w-3.5" />
                                        Monitor Live
                                    </Link>
                                    <Link
                                        href={`/analytics?exam_id=${ex.id}`}
                                        className="inline-flex items-center gap-1 rounded-full border border-[#DCE4E0] px-3.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-[#ECF2F0]"
                                    >
                                        <BarChart3 className="h-3.5 w-3.5" />
                                        Analitik
                                    </Link>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <Link
                                        href={`/exams/${ex.id}/edit`}
                                        aria-label="Edit ujian"
                                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE4E0] text-slate-600 hover:bg-[#ECF2F0] hover:text-[#0E4D45]"
                                    >
                                        <Pencil className="h-3.5 w-3.5" />
                                    </Link>
                                    <button
                                        type="button"
                                        aria-label="Hapus ujian"
                                        onClick={() => setDeleteTarget(ex)}
                                        className="flex h-8 w-8 items-center justify-center rounded-full border border-red-200 text-red-600 hover:bg-red-50"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>

            <ConfirmModal
                open={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={confirmDelete}
                processing={deleting}
                title="Hapus Ujian?"
                message={`Anda yakin ingin menghapus ujian "${deleteTarget?.title ?? ''}" beserta paket soal dan seluruh riwayat nilainya?`}
                confirmLabel="Ya, Hapus Ujian"
            />
        </AppLayout>
    );
}
