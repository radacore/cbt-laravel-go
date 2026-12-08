import { Link } from '@inertiajs/react';
import { Clock, FileQuestion, Layers, Lock, Play } from 'lucide-react';

import { PackageBadge, StatusBadge } from '../../../components/StatusBadge';
import { AppLayout } from '../../../layouts/AppLayout';
import { formatDateTimeID } from '../../../types/app';

interface StudentExamRow {
    id: number;
    title: string;
    description: string | null;
    course_code: string;
    course_name: string;
    exam_type: string;
    status: string;
    starts_at: string;
    ends_at: string;
    duration_minutes: number;
    min_submit_minutes: number;
    passing_score: number;
    package_count: number;
    require_token: boolean;
    question_count: number;
    attempt_id: number | null;
    attempt_status: string | null;
    package_label: string | null;
    final_score: number | null;
    is_passed: boolean | null;
}

export default function StudentExamsIndex({ exams }: { exams: StudentExamRow[] }) {
    return (
        <AppLayout
            heroEyebrow="Portal Ujian Mahasiswa"
            heroTitle="Daftar Ujian Aktif & Riwayat"
        >
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {exams.length === 0 ? (
                    <div className="card-surface col-span-full p-12 text-center text-sm text-slate-500">
                        Belum ada ujian yang dijadwalkan untuk kelas Anda.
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
                                    <div className="flex items-center gap-1.5">
                                        {ex.package_label && <PackageBadge label={ex.package_label} />}
                                        <StatusBadge status={ex.attempt_status ?? ex.status} />
                                    </div>
                                </div>
                                <h2 className="mt-3 text-lg font-bold text-[#112420]">{ex.title}</h2>
                                {ex.description && (
                                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-slate-600">
                                        {ex.description}
                                    </p>
                                )}

                                <div className="mt-4 flex flex-wrap gap-2 text-xs text-slate-600">
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F6F1] px-3 py-1 font-medium">
                                        <FileQuestion className="h-3.5 w-3.5 text-[#0E4D45]" />
                                        {ex.question_count} Soal
                                    </span>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F6F1] px-3 py-1 font-medium">
                                        <Clock className="h-3.5 w-3.5 text-[#0E4D45]" />
                                        {ex.duration_minutes} Menit
                                    </span>
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5F6F1] px-3 py-1 font-medium">
                                        <Layers className="h-3.5 w-3.5 text-[#0E4D45]" />
                                        {ex.package_count} Paket
                                    </span>
                                    {ex.min_submit_minutes > 0 && (
                                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF6DC] px-3 py-1 text-[11px] font-semibold text-[#4A3A08]">
                                            <Lock className="h-3 w-3" />
                                            Min. Submit {ex.min_submit_minutes} mnt
                                        </span>
                                    )}
                                </div>

                                <p className="mt-3 text-[11px] text-slate-400">
                                    Dibuka: {formatDateTimeID(ex.starts_at)} s.d. {formatDateTimeID(ex.ends_at)}
                                </p>
                            </div>

                            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                                {ex.final_score !== null ? (
                                    <div className="text-xs text-slate-600">
                                        Nilai:{' '}
                                        <strong className="text-base text-[#0E4D45] tabular-nums">
                                            {ex.final_score.toFixed(1)}
                                        </strong>
                                    </div>
                                ) : (
                                    <span className="text-xs text-slate-500">KKM: {ex.passing_score}</span>
                                )}

                                {ex.attempt_id && ex.attempt_status === 'in_progress' ? (
                                    <Link
                                        href={`/attempts/${ex.attempt_id}`}
                                        className="inline-flex items-center gap-1.5 rounded-full bg-[#F6D87A] px-5 py-2 text-xs font-bold text-[#3B2E06] hover:bg-[#eec959]"
                                    >
                                        <Play className="h-3.5 w-3.5" />
                                        Lanjutkan Ujian
                                    </Link>
                                ) : ex.attempt_id ? (
                                    <Link
                                        href={`/attempts/${ex.attempt_id}/result`}
                                        className="rounded-full border border-[#DCE4E0] px-4 py-2 text-xs font-semibold text-[#0E4D45] hover:bg-[#ECF2F0]"
                                    >
                                        Lihat Hasil
                                    </Link>
                                ) : (
                                    <Link
                                        href={`/student/exams/${ex.id}`}
                                        className="inline-flex items-center gap-1.5 rounded-full bg-[#0E4D45] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B3E38]"
                                    >
                                        <Play className="h-3.5 w-3.5" />
                                        Buka Ruang Ujian
                                    </Link>
                                )}
                            </div>
                        </div>
                    ))
                )}
            </div>
        </AppLayout>
    );
}
