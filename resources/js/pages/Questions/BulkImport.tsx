import { Link } from '@inertiajs/react';
import { ArrowLeft, CheckCircle2, Download, FileSpreadsheet, Image as ImageIcon, Upload } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { showToast } from '../../components/Toast';
import { AppLayout } from '../../layouts/AppLayout';
import { getCsrfToken } from '../../types/app';

interface CourseOpt {
    id: number;
    code: string;
    name: string;
}

interface PreviewRow {
    row_number: number;
    question_type: string;
    topic: string;
    difficulty: string;
    points: number;
    stem_preview: string;
    has_image: boolean;
    status: 'valid' | 'error';
    message: string;
}

interface BulkResult {
    total_rows: number;
    created_count: number;
    error_count: number;
    rows: PreviewRow[];
}

export default function BulkImportQuestions({ courses }: { courses: CourseOpt[] }) {
    const [courseID, setCourseID] = useState(courses[0] ? String(courses[0].id) : '');
    const [file, setFile] = useState<File | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [preview, setPreview] = useState<BulkResult | null>(null);
    const [committed, setCommitted] = useState<BulkResult | null>(null);

    async function runUpload(endpoint: string) {
        if (!file) {
            setError('Pilih file .xlsx atau .zip terlebih dahulu.');
            return null;
        }
        setLoading(true);
        setError(null);
        try {
            const fd = new FormData();
            fd.append('course_id', courseID);
            fd.append('file', file);
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'X-XSRF-TOKEN': getCsrfToken(), Accept: 'application/json' },
                body: fd,
            });
            const json = await res.json();
            if (!res.ok) {
                const msg = json.error ?? 'Gagal memproses file soal.';
                setError(msg);
                showToast('error', msg);
                return null;
            }
            return json as BulkResult;
        } catch {
            setError('Gagal terhubung ke server.');
            showToast('error', 'Gagal terhubung ke server.');
            return null;
        } finally {
            setLoading(false);
        }
    }

    async function handlePreview(e: FormEvent) {
        e.preventDefault();
        setCommitted(null);
        const data = await runUpload('/questions/import/preview');
        if (data) {
            setPreview(data);
            showToast('success', `Validasi selesai: ${data.created_count} soal valid siap disimpan.`);
        }
    }

    async function handleCommit() {
        const data = await runUpload('/questions/import');
        if (data) {
            setCommitted(data);
            setPreview(null);
            showToast('success', `Berhasil mengimpor ${data.created_count} soal ke Bank Soal!`);
        }
    }

    return (
        <AppLayout
            heroEyebrow="Bank Soal · Upload Massal Sekaligus"
            heroTitle="Import Banyak Soal (.xlsx atau .zip + Gambar)"
            heroActions={
                <>
                    <Link
                        href="/questions"
                        className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/18"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Kembali
                    </Link>
                    <a
                        href="/questions/import/template"
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Unduh Template Soal .xlsx
                    </a>
                </>
            }
        >
            <div className="card-surface p-6">
                <div className="rounded-2xl bg-[#ECF2F0] px-4 py-3 text-xs leading-relaxed text-[#0E4D45]">
                    <strong>Mendukung 7 Tipe Soal sekaligus dalam 1 File:</strong> <code>multiple_choice</code>,{' '}
                    <code>multiple_select</code>, <code>matching</code> (format <code>Kiri =&gt; Kanan</code>),{' '}
                    <code>true_false</code>, <code>short_answer</code>, <code>ordering</code>, dan <code>essay</code>.
                    Jika soal mengandung gambar, kemas file <code>soal.xlsx</code> bersama folder <code>images/</code>{' '}
                    ke dalam 1 file <strong>.zip</strong>. Dosen cukup upload 1 kali — sistem akan otomatis memecahnya
                    menjadi Paket A, Paket B, dst. saat membuat Ujian!
                </div>

                <form onSubmit={handlePreview} className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div>
                        <label className="block text-xs font-semibold text-slate-700">Mata Kuliah Tujuan *</label>
                        <select
                            value={courseID}
                            onChange={(e) => setCourseID(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                        >
                            {courses.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.code} — {c.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700">
                            File Soal (.xlsx atau .zip berisi soal.xlsx + images/)
                        </label>
                        <input
                            type="file"
                            accept=".xlsx,.zip"
                            onChange={(e) => {
                                setFile(e.target.files?.[0] ?? null);
                                setPreview(null);
                            }}
                            className="mt-1.5 block w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[#0E4D45] file:px-4 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0B3E38]"
                        />
                    </div>

                    {error && (
                        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 md:col-span-2">
                            {error}
                        </div>
                    )}

                    <div className="flex justify-end md:col-span-2">
                        <button
                            type="submit"
                            disabled={loading || !file}
                            className="inline-flex items-center gap-2 rounded-full bg-[#0E4D45] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B3E38] disabled:opacity-50"
                        >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                            {loading ? 'Memvalidasi...' : '1. Validasi & Pratinjau Soal'}
                        </button>
                    </div>
                </form>
            </div>

            {preview && (
                <div className="card-surface animate-card mt-5 overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF2EF] px-6 py-4">
                        <div className="flex gap-2 text-xs font-semibold">
                            <span className="rounded-full bg-[#ECF2F0] px-3 py-1 text-[#0E4D45]">
                                Total Baris: {preview.total_rows}
                            </span>
                            <span className="rounded-full bg-[#0E4D45] px-3 py-1 text-white">
                                Valid: {preview.created_count}
                            </span>
                            <span className="rounded-full bg-red-100 px-3 py-1 text-red-700">
                                Error: {preview.error_count}
                            </span>
                        </div>
                        <button
                            type="button"
                            disabled={loading || preview.created_count === 0}
                            onClick={handleCommit}
                            className="inline-flex items-center gap-2 rounded-full bg-[#0E4D45] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B3E38] disabled:opacity-50"
                        >
                            <Upload className="h-3.5 w-3.5" />
                            2. Simpan {preview.created_count} Soal ke Bank Soal
                        </button>
                    </div>
                    <div className="max-h-96 overflow-auto">
                        <table className="min-w-full divide-y divide-[#EEF2EF] text-xs">
                            <thead className="bg-[#FAFBF9] text-left font-semibold text-slate-500">
                                <tr>
                                    <th className="px-4 py-3">Baris</th>
                                    <th className="px-4 py-3">Tipe</th>
                                    <th className="px-4 py-3">Cuplikan Pertanyaan</th>
                                    <th className="px-4 py-3">Bobot</th>
                                    <th className="px-4 py-3">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F0F4F2]">
                                {preview.rows.map((r) => (
                                    <tr key={r.row_number}>
                                        <td className="px-4 py-2.5 tabular-nums">{r.row_number}</td>
                                        <td className="px-4 py-2.5 font-mono text-[11px]">{r.question_type}</td>
                                        <td className="px-4 py-2.5">
                                            {r.stem_preview}
                                            {r.has_image && (
                                                <span className="ml-2 inline-flex items-center gap-0.5 rounded-full bg-[#ECF2F0] px-2 py-0.5 text-[10px] font-semibold text-[#0E4D45]">
                                                    <ImageIcon className="h-2.5 w-2.5" /> Gambar
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 tabular-nums">{r.points}</td>
                                        <td className="px-4 py-2.5">
                                            <span
                                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                                    r.status === 'valid'
                                                        ? 'bg-[#0E4D45] text-white'
                                                        : 'bg-red-100 text-red-700'
                                                }`}
                                            >
                                                {r.message}
                                            </span>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {committed && (
                <div className="card-surface animate-card mt-5 flex flex-wrap items-center justify-between gap-4 border-emerald-200 bg-[#ECF2F0]/60 p-6">
                    <div className="flex items-center gap-3 text-sm font-bold text-[#0E4D45]">
                        <CheckCircle2 className="h-6 w-6" />
                        Berhasil mengimpor {committed.created_count} soal ke Bank Soal ({committed.error_count} baris dilewati karena error).
                    </div>
                    <Link
                        href="/questions"
                        className="rounded-full bg-[#0E4D45] px-5 py-2 text-xs font-semibold text-white"
                    >
                        Buka Bank Soal
                    </Link>
                </div>
            )}
        </AppLayout>
    );
}
