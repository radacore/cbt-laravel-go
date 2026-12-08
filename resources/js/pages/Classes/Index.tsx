import { Link, router, useForm, usePage } from '@inertiajs/react';
import { BookOpen, GraduationCap, Pencil, Plus, Save, Trash2, Upload, UserCheck, Users } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { ConfirmModal, Modal } from '../../components/Modal';
import { AppLayout } from '../../layouts/AppLayout';
import type { SharedPageProps } from '../../types/app';

interface ClassRow {
    id: number;
    code: string;
    name: string;
    prodi: string;
    academic_year: string;
    semester: string;
    advisor_id: number | null;
    advisor_name: string | null;
    student_count: number;
    course_count: number;
}

interface LecturerOption {
    id: number;
    nama_lengkap: string;
    username: string;
}

export default function ClassesIndex({
    classes,
    lecturers,
}: {
    classes: ClassRow[];
    lecturers: LecturerOption[];
}) {
    const isSuperadmin = usePage<SharedPageProps>().props.auth.user?.role === 'superadmin';
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<ClassRow | null>(null);
    const [deleteTarget, setDeleteTarget] = useState<ClassRow | null>(null);
    const [deleting, setDeleting] = useState(false);

    const form = useForm<{
        code: string;
        name: string;
        prodi: string;
        academic_year: string;
        semester: string;
        advisor_id: number | null;
    }>({
        code: '',
        name: '',
        prodi: 'Teknik Informatika',
        academic_year: '2026/2027',
        semester: 'Ganjil',
        advisor_id: null,
    });

    function openCreateModal() {
        setEditing(null);
        form.setData({
            code: '',
            name: '',
            prodi: 'Teknik Informatika',
            academic_year: '2026/2027',
            semester: 'Ganjil',
            advisor_id: null,
        });
        form.clearErrors();
        setFormOpen(true);
    }

    function openEditModal(c: ClassRow) {
        setEditing(c);
        form.setData({
            code: c.code,
            name: c.name,
            prodi: c.prodi,
            academic_year: c.academic_year,
            semester: c.semester,
            advisor_id: c.advisor_id ?? null,
        });
        form.clearErrors();
        setFormOpen(true);
    }

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (editing) {
            form.put(`/classes/${editing.id}`, {
                onSuccess: () => {
                    setFormOpen(false);
                    setEditing(null);
                },
            });
        } else {
            form.post('/classes', {
                onSuccess: () => {
                    form.reset();
                    setFormOpen(false);
                },
            });
        }
    }

    function confirmDelete() {
        if (!deleteTarget) return;
        setDeleting(true);
        router.delete(`/classes/${deleteTarget.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteTarget(null);
            },
        });
    }

    return (
        <AppLayout
            heroEyebrow="Master Akademik"
            heroTitle="Manajemen Kelas, Dosen Wali & Mahasiswa"
            heroActions={
                isSuperadmin && (
                    <>
                        <Link
                            href="/students/import"
                            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/12 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20"
                        >
                            <Upload className="h-3.5 w-3.5" />
                            Import Mahasiswa (.xlsx)
                        </Link>
                        <button
                            type="button"
                            onClick={openCreateModal}
                            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                        >
                            <Plus className="h-3.5 w-3.5" />
                            Tambah Kelas
                        </button>
                    </>
                )
            }
        >
            {classes.length === 0 ? (
                <div className="card-surface p-10 text-center">
                    <GraduationCap className="mx-auto h-10 w-10 text-[#0E4D45]/40" />
                    <h3 className="mt-3 text-base font-bold text-[#112420]">Belum ada data kelas</h3>
                    <p className="mt-1 text-xs text-slate-500">
                        Tambahkan kelas terlebih dahulu sebelum membuat mata kuliah dan mengimpor mahasiswa.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {classes.map((c, idx) => (
                        <div
                            key={c.id}
                            className={`card-surface animate-card stagger-${(idx % 6) + 1} flex flex-col justify-between p-5`}
                        >
                            <div>
                                <div className="flex items-start justify-between gap-2">
                                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECF2F0] text-[#0E4D45]">
                                        <GraduationCap className="h-5 w-5" />
                                    </span>
                                    <span className="rounded-full bg-[#0E4D45] px-3 py-1 font-mono text-[11px] font-bold text-white">
                                        {c.code}
                                    </span>
                                </div>
                                <h3 className="mt-4 text-base font-bold text-[#112420]">{c.name}</h3>
                                <p className="mt-1 text-xs text-slate-500">
                                    {c.prodi} · {c.semester} {c.academic_year}
                                </p>

                                <div className="mt-3 flex items-center gap-2 rounded-xl bg-[#FAFBF9] px-3 py-2 text-xs">
                                    <UserCheck className="h-3.5 w-3.5 shrink-0 text-[#0E4D45]" />
                                    <div className="min-w-0 truncate">
                                        <span className="text-slate-400">Dosen Wali: </span>
                                        <span className="font-semibold text-[#112420]">
                                            {c.advisor_name ?? 'Belum ditentukan'}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-5 flex items-center justify-between gap-2 border-t border-slate-100 pt-4">
                                <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-[#0E4D45] tabular-nums">
                                    <span className="inline-flex items-center gap-1">
                                        <Users className="h-3.5 w-3.5" />
                                        {c.student_count} Mhs
                                    </span>
                                    <span className="inline-flex items-center gap-1 text-slate-600">
                                        <BookOpen className="h-3.5 w-3.5 text-[#0E4D45]" />
                                        {c.course_count} Matkul
                                    </span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <Link
                                        href={`/classes/${c.id}`}
                                        className="rounded-full border border-[#DCE4E0] px-3 py-1.5 text-xs font-semibold text-[#0E4D45] hover:bg-[#ECF2F0]"
                                    >
                                        Detail
                                    </Link>
                                    {isSuperadmin && (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => openEditModal(c)}
                                                aria-label="Ubah kelas"
                                                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE4E0] text-slate-600 hover:bg-[#ECF2F0] hover:text-[#0E4D45]"
                                            >
                                                <Pencil className="h-3.5 w-3.5" />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setDeleteTarget(c)}
                                                aria-label="Hapus kelas"
                                                className="flex h-8 w-8 items-center justify-center rounded-full border border-red-200 text-red-600 hover:bg-red-50"
                                            >
                                                <Trash2 className="h-3.5 w-3.5" />
                                            </button>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Modal Tambah / Edit Kelas */}
            <Modal
                open={formOpen}
                onClose={() => setFormOpen(false)}
                title={editing ? `Ubah Kelas: ${editing.code}` : 'Tambah Kelas Baru'}
                subtitle="Kelola data kelas, dosen wali, pengelompokan mata kuliah, dan peserta ujian."
                maxWidth="md"
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Kode Kelas *</label>
                            <input
                                type="text"
                                required
                                value={form.data.code}
                                onChange={(e) => form.setData('code', e.target.value)}
                                placeholder="TI-2024-C"
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E4D45]/15"
                            />
                            {form.errors.code && <p className="mt-1 text-xs text-red-600">{form.errors.code}</p>}
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Nama Kelas *</label>
                            <input
                                type="text"
                                required
                                value={form.data.name}
                                onChange={(e) => form.setData('name', e.target.value)}
                                placeholder="Teknik Informatika C"
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E4D45]/15"
                            />
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700">Program Studi *</label>
                        <input
                            type="text"
                            required
                            value={form.data.prodi}
                            onChange={(e) => form.setData('prodi', e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E4D45]/15"
                        />
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Tahun Akademik *</label>
                            <input
                                type="text"
                                required
                                value={form.data.academic_year}
                                onChange={(e) => form.setData('academic_year', e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E4D45]/15"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Semester *</label>
                            <select
                                value={form.data.semester}
                                onChange={(e) => form.setData('semester', e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E4D45]/15"
                            >
                                <option value="Ganjil">Ganjil</option>
                                <option value="Genap">Genap</option>
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700">
                            Dosen Wali / Penanggung Jawab Kelas
                        </label>
                        <select
                            value={form.data.advisor_id ?? ''}
                            onChange={(e) =>
                                form.setData('advisor_id', e.target.value ? Number(e.target.value) : null)
                            }
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E4D45]/15"
                        >
                            <option value="">Belum ditentukan</option>
                            {lecturers.map((l) => (
                                <option key={l.id} value={l.id}>
                                    {l.nama_lengkap} (@{l.username})
                                </option>
                            ))}
                        </select>
                        <p className="mt-1 text-[11px] text-slate-400">
                            Dosen pengampu per mata kuliah diatur saat membuat/mengubah Mata Kuliah.
                        </p>
                    </div>

                    <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                        <button
                            type="button"
                            onClick={() => setFormOpen(false)}
                            className="rounded-full border border-[#DCE4E0] px-5 py-2 text-xs font-semibold text-slate-600 hover:bg-[#F5F6F1]"
                        >
                            Batal
                        </button>
                        <button
                            type="submit"
                            disabled={form.processing}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#0E4D45] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B3E38] disabled:opacity-60"
                        >
                            <Save className="h-3.5 w-3.5" />
                            {form.processing ? 'Menyimpan...' : editing ? 'Perbarui Kelas' : 'Simpan Kelas'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal Konfirmasi Hapus Kelas */}
            <ConfirmModal
                open={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={confirmDelete}
                processing={deleting}
                title="Hapus Kelas?"
                message={`Anda yakin ingin menghapus kelas "${deleteTarget?.code ?? ''} — ${deleteTarget?.name ?? ''}"? Relasi kelas pada mahasiswa dan mata kuliah akan dilepas.`}
                confirmLabel="Ya, Hapus Kelas"
            />
        </AppLayout>
    );
}
