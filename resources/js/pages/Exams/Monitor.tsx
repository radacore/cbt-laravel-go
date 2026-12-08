import { Link, router } from '@inertiajs/react';
import { ArrowLeft, Clock, RefreshCw, ShieldAlert, Unlock, Zap } from 'lucide-react';
import { useState } from 'react';

import { ConfirmModal } from '../../components/Modal';
import { PackageBadge, StatusBadge } from '../../components/StatusBadge';
import { AppLayout } from '../../layouts/AppLayout';
import { formatDateTimeID } from '../../types/app';

interface MonitorRow {
    attempt_id: number;
    nim: string;
    nama_lengkap: string;
    class_code: string;
    package_label: string;
    status: string;
    started_at: string;
    expires_at: string;
    answered_count: number;
    total_questions: number;
    tab_violations_count: number;
    final_score: number | null;
}

export default function ExamMonitor({
    exam,
    attempts,
}: {
    exam: { id: number; title: string; duration_minutes: number; min_submit_minutes: number };
    attempts: MonitorRow[];
}) {
    const [forceTarget, setForceTarget] = useState<MonitorRow | null>(null);
    const [forcing, setForcing] = useState(false);

    function sendAction(attemptID: number, action: string, extendMinutes = 15) {
        router.post(`/monitor/attempts/${attemptID}`, { action, extend_minutes: extendMinutes }, { preserveScroll: true });
    }

    function confirmForceSubmit() {
        if (!forceTarget) return;
        setForcing(true);
        router.post(
            `/monitor/attempts/${forceTarget.attempt_id}`,
            { action: 'force_submit', extend_minutes: 0 },
            {
                preserveScroll: true,
                onFinish: () => {
                    setForcing(false);
                    setForceTarget(null);
                },
            },
        );
    }

    return (
        <AppLayout
            heroEyebrow="Pengawasan Ujian Real-Time"
            heroTitle={`Monitor Live: ${exam.title}`}
            heroActions={
                <>
                    <Link
                        href={`/exams/${exam.id}/packages`}
                        className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/18"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Detail Paket
                    </Link>
                    <button
                        type="button"
                        onClick={() => router.reload()}
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                    >
                        <RefreshCw className="h-3.5 w-3.5" />
                        Refresh Status
                    </button>
                </>
            }
        >
            <div className="card-surface overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-[#EEF2EF] text-sm">
                        <thead className="bg-[#FAFBF9] text-left text-xs font-semibold text-slate-500">
                            <tr>
                                <th className="px-5 py-3.5">Mahasiswa</th>
                                <th className="px-4 py-3.5">Kelas &amp; Paket</th>
                                <th className="px-4 py-3.5">Status</th>
                                <th className="px-4 py-3.5">Progres</th>
                                <th className="px-4 py-3.5">Batas Waktu</th>
                                <th className="px-4 py-3.5">Tab Log</th>
                                <th className="px-5 py-3.5 text-right">Kontrol Pengawas</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0F4F2]">
                            {attempts.length === 0 ? (
                                <tr>
                                    <td colSpan={7} className="px-5 py-10 text-center text-sm text-slate-500">
                                        Belum ada mahasiswa yang memulai sesi ujian ini.
                                    </td>
                                </tr>
                            ) : (
                                attempts.map((a) => (
                                    <tr key={a.attempt_id} className="hover:bg-[#F5F6F1]/70">
                                        <td className="px-5 py-3.5">
                                            <div className="font-semibold text-[#112420]">{a.nama_lengkap}</div>
                                            <div className="font-mono text-xs text-slate-500">{a.nim}</div>
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <div className="flex items-center gap-1.5">
                                                <span className="font-mono text-xs text-slate-600">{a.class_code}</span>
                                                <PackageBadge label={a.package_label} />
                                            </div>
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <StatusBadge status={a.status} />
                                        </td>
                                        <td className="px-4 py-3.5 text-xs font-semibold text-[#0E4D45] tabular-nums">
                                            {a.answered_count} / {a.total_questions} soal
                                            {a.final_score !== null && (
                                                <span className="ml-2 text-slate-500">
                                                    (Nilai: {a.final_score.toFixed(1)})
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums">
                                            {formatDateTimeID(a.expires_at)}
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <span
                                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                                                    a.tab_violations_count > 0
                                                        ? 'bg-[#F6D87A] text-[#3B2E06]'
                                                        : 'bg-[#ECF2F0] text-[#0E4D45]'
                                                }`}
                                            >
                                                <ShieldAlert className="h-3 w-3" />
                                                {a.tab_violations_count}x
                                            </span>
                                        </td>
                                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                            {a.status === 'in_progress' ? (
                                                <div className="inline-flex flex-wrap justify-end gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => sendAction(a.attempt_id, 'extend_time', 15)}
                                                        className="inline-flex items-center gap-1 rounded-full border border-[#DCE4E0] px-2.5 py-1 text-[11px] font-semibold text-[#0E4D45] hover:bg-[#ECF2F0]"
                                                    >
                                                        <Clock className="h-3 w-3" />
                                                        +15m
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => sendAction(a.attempt_id, 'unlock_submit')}
                                                        className="inline-flex items-center gap-1 rounded-full border border-[#DCE4E0] px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-[#ECF2F0]"
                                                    >
                                                        <Unlock className="h-3 w-3" />
                                                        Buka Kunci
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => sendAction(a.attempt_id, 'reset_session')}
                                                        className="rounded-full border border-[#DCE4E0] px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-[#ECF2F0]"
                                                    >
                                                        Reset Sesi
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setForceTarget(a)}
                                                        className="inline-flex items-center gap-1 rounded-full border border-red-200 px-2.5 py-1 text-[11px] font-semibold text-red-700 hover:bg-red-50"
                                                    >
                                                        <Zap className="h-3 w-3" />
                                                        Paksa Submit
                                                    </button>
                                                </div>
                                            ) : (
                                                <Link
                                                    href={`/analytics/attempts/${a.attempt_id}`}
                                                    className="rounded-full border border-[#DCE4E0] px-3 py-1 text-xs font-semibold text-[#0E4D45] hover:bg-[#ECF2F0]"
                                                >
                                                    Lihat Jawaban
                                                </Link>
                                            )}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <ConfirmModal
                open={Boolean(forceTarget)}
                onClose={() => setForceTarget(null)}
                onConfirm={confirmForceSubmit}
                processing={forcing}
                variant="warning"
                title="Paksa Kumpulkan Ujian?"
                message={`Sesi ujian milik "${forceTarget?.nama_lengkap ?? ''}" (${forceTarget?.nim ?? ''}) akan langsung dikumpulkan dan dinilai sekarang.`}
                confirmLabel="Ya, Paksa Submit"
            />
        </AppLayout>
    );
}
