import { Link } from '@inertiajs/react';
import { ArrowLeft, CheckCircle2, Download, FileSpreadsheet, Upload } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { showToast } from '../../components/Toast';
import { AppLayout } from '../../layouts/AppLayout';
import { getCsrfToken } from '../../types/app';

interface ClassOption {
    id: number;
    code: string;
    name: string;
}

interface PreviewRow {
    row_number: number;
    nim: string;
    nama_lengkap: string;
    email: string;
    kode_kelas: string;
    status: 'valid' | 'duplicate' | 'error';
    message: string;
}

interface PreviewResponse {
    total_rows: number;
    valid_count: number;
    duplicate_count: number;
    error_count: number;
    rows: PreviewRow[];
}

interface CommitResponse {
    created_count: number;
    updated_count: number;
    skipped_count: number;
    error_count: number;
    credentials: {
        nim: string;
        nama_lengkap: string;
        kode_kelas: string;
        password: string;
        action: string;
    }[];
}

export default function ImportStudents({ classes }: { classes: ClassOption[] }) {
    const [classID, setClassID] = useState(classes[0] ? String(classes[0].id) : '');
    const [duplicateMode, setDuplicateMode] = useState('skip_duplicates');
    const [passwordPolicy, setPasswordPolicy] = useState('same_as_nim');
    const [file, setFile] = useState<File | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [preview, setPreview] = useState<PreviewResponse | null>(null);
    const [result, setResult] = useState<CommitResponse | null>(null);

    async function sendImport(endpoint: string) {
        if (!file) {
            setError('Pilih file Excel (.xlsx) terlebih dahulu.');
            return null;
        }
        setLoading(true);
        setError(null);
        try {
            const fd = new FormData();
            fd.append('class_id', classID || '0');
            fd.append('duplicate_mode', duplicateMode);
            fd.append('password_policy', passwordPolicy);
            fd.append('file', file);

            const res = await fetch(endpoint, {
                method: 'POST',
                headers: { 'X-XSRF-TOKEN': getCsrfToken(), Accept: 'application/json' },
                body: fd,
            });
            const json = await res.json();
            if (!res.ok) {
                const msg = json.error ?? 'Gagal memproses file Excel.';
                setError(msg);
                showToast('error', msg);
                return null;
            }
            return json;
        } catch {
            setError('Koneksi terputus saat mengunggah file.');
            showToast('error', 'Koneksi terputus saat mengunggah file.');
            return null;
        } finally {
            setLoading(false);
        }
    }

    async function handlePreview(e: FormEvent) {
        e.preventDefault();
        setResult(null);
        const data = await sendImport('/students/import/preview');
        if (data) {
            setPreview(data as PreviewResponse);
            showToast('success', `Validasi selesai: ${(data as PreviewResponse).valid_count} baris siap diimpor.`);
        }
    }

    async function handleCommit() {
        const data = await sendImport('/students/import');
        if (data) {
            const committed = data as CommitResponse;
            setResult(committed);
            setPreview(null);
            showToast(
                'success',
                `Import selesai: ${committed.created_count} akun dibuat, ${committed.updated_count} diperbarui.`,
            );
        }
    }

    return (
        <AppLayout
            heroEyebrow="Superadmin · Onboarding Peserta Massal"
            heroTitle="Import Akun Mahasiswa per Kelas (.xlsx)"
            heroActions={
                <>
                    <Link
                        href="/classes"
                        className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/18"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Kembali ke Kelas
                    </Link>
                    <a
                        href="/students/import/template"
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Unduh Template .xlsx
                    </a>
                </>
            }
        >
            <div className="card-surface p-6">
                <div className="rounded-2xl bg-[#ECF2F0] px-4 py-3 text-xs leading-relaxed text-[#0E4D45]">
                    <strong>Panduan Format:</strong> Kolom Excel yang dikenali:{' '}
                    <code>nim</code>, <code>nama_lengkap</code>, <code>email</code> (opsional),{' '}
                    <code>kode_kelas</code> (opsional jika memilih Kelas Target di bawah), dan{' '}
                    <code>password</code> (opsional).
                </div>

                <form onSubmit={handlePreview} className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div>
                        <label className="block text-xs font-semibold text-slate-700">
                            Kelas Target (Default)
                        </label>
                        <select
                            value={classID}
                            onChange={(e) => setClassID(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                        >
                            <option value="0">Ikuti kolom kode_kelas di Excel</option>
                            {classes.map((c) => (
                                <option key={c.id} value={c.id}>
                                    {c.code} — {c.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700">
                            Jika NIM Sudah Terdaftar
                        </label>
                        <select
                            value={duplicateMode}
                            onChange={(e) => setDuplicateMode(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                        >
                            <option value="skip_duplicates">Lewati NIM duplikat (Aman)</option>
                            <option value="update_class_and_profile">Perbarui Kelas &amp; Nama Mahasiswa</option>
                        </select>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700">
                            Kebijakan Password Awal
                        </label>
                        <select
                            value={passwordPolicy}
                            onChange={(e) => setPasswordPolicy(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                        >
                            <option value="same_as_nim">Gunakan NIM jika kolom password kosong</option>
                            <option value="random_8">Generate acak 8 karakter jika kosong</option>
                        </select>
                    </div>

                    <div className="md:col-span-3">
                        <label className="block text-xs font-semibold text-slate-700">
                            File Excel Daftar Mahasiswa (.xlsx)
                        </label>
                        <input
                            type="file"
                            accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                            onChange={(e) => {
                                setFile(e.target.files?.[0] ?? null);
                                setPreview(null);
                            }}
                            className="mt-1.5 block w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm file:mr-3 file:rounded-full file:border-0 file:bg-[#0E4D45] file:px-4 file:py-1.5 file:text-xs file:font-semibold file:text-white hover:file:bg-[#0B3E38]"
                        />
                    </div>

                    {error && (
                        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700 md:col-span-3">
                            {error}
                        </div>
                    )}

                    <div className="flex justify-end gap-2.5 md:col-span-3">
                        <button
                            type="submit"
                            disabled={loading || !file}
                            className="inline-flex items-center gap-2 rounded-full bg-[#0E4D45] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B3E38] disabled:opacity-50"
                        >
                            <FileSpreadsheet className="h-3.5 w-3.5" />
                            {loading ? 'Memvalidasi...' : '1. Validasi & Pratinjau (Dry-Run)'}
                        </button>
                    </div>
                </form>
            </div>

            {preview && (
                <div className="card-surface animate-card mt-5 overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF2EF] px-6 py-4">
                        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
                            <span className="rounded-full bg-[#ECF2F0] px-3 py-1 text-[#0E4D45] tabular-nums">
                                Total: {preview.total_rows}
                            </span>
                            <span className="rounded-full bg-[#0E4D45] px-3 py-1 text-white tabular-nums">
                                Valid Baru: {preview.valid_count}
                            </span>
                            <span className="rounded-full bg-[#F6D87A] px-3 py-1 text-[#3B2E06] tabular-nums">
                                Duplikat: {preview.duplicate_count}
                            </span>
                            <span className="rounded-full bg-red-100 px-3 py-1 text-red-700 tabular-nums">
                                Error: {preview.error_count}
                            </span>
                        </div>
                        <button
                            type="button"
                            disabled={loading || preview.valid_count + preview.duplicate_count === 0}
                            onClick={handleCommit}
                            className="inline-flex items-center gap-2 rounded-full bg-[#0E4D45] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B3E38] disabled:opacity-50"
                        >
                            <Upload className="h-3.5 w-3.5" />
                            {loading ? 'Menyimpan...' : '2. Jalankan Import ke PostgreSQL'}
                        </button>
                    </div>
                    <div className="max-h-96 overflow-auto">
                        <table className="min-w-full divide-y divide-[#EEF2EF] text-xs">
                            <thead className="bg-[#FAFBF9] text-left font-semibold text-slate-500">
                                <tr>
                                    <th className="px-4 py-3">Baris</th>
                                    <th className="px-4 py-3">NIM</th>
                                    <th className="px-4 py-3">Nama Lengkap</th>
                                    <th className="px-4 py-3">Kelas</th>
                                    <th className="px-4 py-3">Status</th>
                                    <th className="px-4 py-3">Keterangan</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F0F4F2]">
                                {preview.rows.map((r) => (
                                    <tr key={r.row_number}>
                                        <td className="px-4 py-2.5 tabular-nums">{r.row_number}</td>
                                        <td className="px-4 py-2.5 font-mono font-semibold">{r.nim || '-'}</td>
                                        <td className="px-4 py-2.5">{r.nama_lengkap || '-'}</td>
                                        <td className="px-4 py-2.5 font-mono">{r.kode_kelas || '-'}</td>
                                        <td className="px-4 py-2.5">
                                            <span
                                                className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                                                    r.status === 'valid'
                                                        ? 'bg-[#0E4D45] text-white'
                                                        : r.status === 'duplicate'
                                                          ? 'bg-[#F6D87A] text-[#3B2E06]'
                                                          : 'bg-red-100 text-red-700'
                                                }`}
                                            >
                                                {r.status}
                                            </span>
                                        </td>
                                        <td className="px-4 py-2.5 text-slate-600">{r.message}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {result && (
                <div className="card-surface animate-card mt-5 overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EEF2EF] bg-[#ECF2F0]/60 px-6 py-4">
                        <div className="flex items-center gap-2 text-sm font-bold text-[#0E4D45]">
                            <CheckCircle2 className="h-5 w-5" />
                            Import Selesai: {result.created_count} dibuat · {result.updated_count} diperbarui ·{' '}
                            {result.skipped_count} dilewati · {result.error_count} error
                        </div>
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="rounded-full bg-[#0E4D45] px-4 py-1.5 text-xs font-semibold text-white"
                        >
                            Cetak Daftar Kredensial
                        </button>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-[#EEF2EF] text-xs">
                            <thead className="bg-[#FAFBF9] text-left font-semibold text-slate-500">
                                <tr>
                                    <th className="px-5 py-3">NIM (Username)</th>
                                    <th className="px-4 py-3">Nama Lengkap</th>
                                    <th className="px-4 py-3">Kelas</th>
                                    <th className="px-4 py-3">Password Awal</th>
                                    <th className="px-4 py-3">Status</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F0F4F2]">
                                {result.credentials.map((c) => (
                                    <tr key={c.nim}>
                                        <td className="px-5 py-2.5 font-mono font-bold text-[#0E4D45]">{c.nim}</td>
                                        <td className="px-4 py-2.5 font-semibold">{c.nama_lengkap}</td>
                                        <td className="px-4 py-2.5 font-mono">{c.kode_kelas}</td>
                                        <td className="px-4 py-2.5 font-mono text-slate-700">{c.password}</td>
                                        <td className="px-4 py-2.5">{c.action}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
