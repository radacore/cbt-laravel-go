import { Link, useForm } from '@inertiajs/react';
import { ArrowLeft, Clock, FileQuestion, Layers, Lock, Play, ShieldCheck } from 'lucide-react';
import type { FormEvent } from 'react';

import { AppLayout } from '../../../layouts/AppLayout';
import { formatDateTimeID } from '../../../types/app';

interface ExamInfo {
    id: number;
    title: string;
    description: string | null;
    starts_at: string;
    ends_at: string;
    duration_minutes: number;
    min_submit_minutes: number;
    passing_score: number;
    package_count: number;
    require_token: boolean;
    max_tab_violations: number;
}

export default function ExamLobby({
    exam,
    course,
    questionCount,
    attempt,
}: {
    exam: ExamInfo;
    course: { code: string; name: string };
    questionCount: number;
    attempt: { id: number; status: string } | null;
}) {
    const form = useForm({ token: '' });

    function handleStart(e: FormEvent) {
        e.preventDefault();
        form.post(`/student/exams/${exam.id}/start`);
    }

    return (
        <AppLayout
            heroEyebrow={`${course.code} · ${course.name}`}
            heroTitle={exam.title}
            heroActions={
                <Link
                    href="/student/exams"
                    className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/18"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Kembali
                </Link>
            }
        >
            <div className="card-surface mx-auto max-w-2xl p-7">
                <div className="flex items-center gap-3">
                    <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ECF2F0] text-[#0E4D45]">
                        <ShieldCheck className="h-6 w-6" />
                    </span>
                    <div>
                        <h2 className="text-base font-bold text-[#112420]">Tata Tertib &amp; Konfirmasi Ujian</h2>
                        <p className="text-xs text-slate-500">
                            Baca seluruh ketentuan sebelum menekan tombol mulai.
                        </p>
                    </div>
                </div>

                {exam.description && (
                    <p className="mt-4 rounded-2xl bg-[#F5F6F1] p-4 text-xs leading-relaxed text-slate-700">
                        {exam.description}
                    </p>
                )}

                <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <div className="rounded-2xl border border-[#E7ECE9] bg-[#FAFBF9] p-3.5">
                        <FileQuestion className="h-4 w-4 text-[#0E4D45]" />
                        <p className="mt-2 text-lg font-bold text-[#112420] tabular-nums">{questionCount}</p>
                        <p className="text-[11px] text-slate-500">Jumlah Soal</p>
                    </div>
                    <div className="rounded-2xl border border-[#E7ECE9] bg-[#FAFBF9] p-3.5">
                        <Clock className="h-4 w-4 text-[#0E4D45]" />
                        <p className="mt-2 text-lg font-bold text-[#112420] tabular-nums">
                            {exam.duration_minutes} mnt
                        </p>
                        <p className="text-[11px] text-slate-500">Durasi Ujian</p>
                    </div>
                    <div className="rounded-2xl border border-[#E7ECE9] bg-[#FAFBF9] p-3.5">
                        <Lock className="h-4 w-4 text-[#0E4D45]" />
                        <p className="mt-2 text-lg font-bold text-[#112420] tabular-nums">
                            {exam.min_submit_minutes > 0 ? `${exam.min_submit_minutes} mnt` : 'Bebas'}
                        </p>
                        <p className="text-[11px] text-slate-500">Min. Submit</p>
                    </div>
                    <div className="rounded-2xl border border-[#E7ECE9] bg-[#FAFBF9] p-3.5">
                        <Layers className="h-4 w-4 text-[#0E4D45]" />
                        <p className="mt-2 text-lg font-bold text-[#112420] tabular-nums">
                            {exam.package_count} Paket
                        </p>
                        <p className="text-[11px] text-slate-500">Otomatis A/B</p>
                    </div>
                </div>

                {exam.min_submit_minutes > 0 && (
                    <div className="mt-4 rounded-2xl border border-[#E7C663] bg-[#FDF6DC] px-4 py-3 text-xs leading-relaxed text-[#4A3A08]">
                        <strong>Perhatian Aturan Waktu Minimal Submit:</strong> Anda baru dapat menekan tombol{' '}
                        <strong>Kumpulkan Ujian</strong> setelah menjalani pengerjaan minimal{' '}
                        <strong>{exam.min_submit_minutes} menit</strong>. Gunakan panel navigasi nomor soal di sebelah
                        kanan untuk mengerjakan soal yang mudah terlebih dahulu, dan jawaban Anda otomatis tersimpan
                        setiap saat.
                    </div>
                )}

                <ul className="mt-4 list-disc space-y-1.5 pl-5 text-xs text-slate-600">
                    <li>
                        Jendela ujian berlaku hingga <strong>{formatDateTimeID(exam.ends_at)}</strong>.
                    </li>
                    <li>
                        Paket soal (Paket A / B / dst.) ditentukan otomatis oleh server begitu Anda memulai sesi.
                    </li>
                    <li>
                        Semua jawaban tersimpan otomatis (<em>auto-save</em>) ke server PostgreSQL.
                    </li>
                    {exam.max_tab_violations > 0 && (
                        <li>
                            Sistem mencatat perpindahan tab/jendela (batas maksimal {exam.max_tab_violations}x sebelum
                            dikumpulkan otomatis).
                        </li>
                    )}
                </ul>

                <form onSubmit={handleStart} className="mt-6 space-y-4 border-t border-slate-100 pt-5">
                    {exam.require_token && !attempt && (
                        <div>
                            <label className="block text-xs font-semibold text-slate-700">
                                Token Ujian (Minta kepada Pengawas) *
                            </label>
                            <input
                                type="text"
                                required
                                value={form.data.token}
                                onChange={(e) => form.setData('token', e.target.value.toUpperCase())}
                                placeholder="Masukkan token ujian..."
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-4 py-2.5 font-mono text-sm uppercase focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                            />
                            {form.errors.token && (
                                <p className="mt-1 text-xs font-medium text-red-600">{form.errors.token}</p>
                            )}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={form.processing}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0E4D45] px-6 py-3 text-sm font-semibold text-white shadow-sm hover:bg-[#0B3E38] disabled:opacity-60"
                    >
                        <Play className="h-4 w-4" />
                        {form.processing
                            ? 'Menyiapkan Paket Soal...'
                            : attempt?.status === 'in_progress'
                              ? 'Lanjutkan Mengerjakan Ujian'
                              : 'Mulai Ujian Sekarang'}
                    </button>
                </form>
            </div>
        </AppLayout>
    );
}
