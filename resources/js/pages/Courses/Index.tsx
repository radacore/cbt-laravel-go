import { Link, router, usePage } from '@inertiajs/react';
import { AlertCircle, BookOpen, GraduationCap, Pencil, Plus, Save, Trash2 } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { ConfirmModal, Modal } from '../../components/Modal';
import { AppLayout } from '../../layouts/AppLayout';
import type { SharedPageProps } from '../../types/app';

interface CourseClassAssignmentRow {
    course_id: number;
    class_id: number;
    class_code: string;
    class_name: string;
    lecturer_id: number | null;
    override_lecturer_id: number | null;
    lecturer_name: string | null;
}

interface CourseRow {
    id: number;
    code: string;
    name: string;
    lecturer_id: number | null;
    lecturer_name: string | null;
    question_count: number;
    exam_count: number;
    class_assignments: CourseClassAssignmentRow[];
}

interface LecturerOption {
    id: number;
    nama_lengkap: string;
    username: string;
}

interface ClassOption {
    id: number;
    code: string;
    name: string;
    prodi: string;
}

interface AssignmentDraft {
    class_id: number;
    lecturer_id: string; // '' means inherit course default lecturer
}

export default function CoursesIndex({
    courses,
    lecturers,
    classes,
}: {
    courses: CourseRow[];
    lecturers: LecturerOption[];
    classes: ClassOption[];
}) {
    const isSuperadmin = usePage<SharedPageProps>().props.auth.user?.role === 'superadmin';
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<CourseRow | null>(null);
    const [code, setCode] = useState('');
    const [name, setName] = useState('');
    const [lecturerID, setLecturerID] = useState(lecturers[0] ? String(lecturers[0].id) : '');
    const [assignments, setAssignments] = useState<AssignmentDraft[]>([]);
    const [formError, setFormError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const [deleteTarget, setDeleteTarget] = useState<CourseRow | null>(null);
    const [deleting, setDeleting] = useState(false);

    const defaultLecturerLabel =
        lecturers.find((l) => String(l.id) === lecturerID)?.nama_lengkap ?? 'Belum ditentukan';

    function openCreateModal() {
        setEditing(null);
        setCode('');
        setName('');
        setLecturerID(lecturers[0] ? String(lecturers[0].id) : '');
        setAssignments(classes[0] ? [{ class_id: classes[0].id, lecturer_id: '' }] : []);
        setFormError(null);
        setFormOpen(true);
    }

    function openEditModal(c: CourseRow) {
        setEditing(c);
        setCode(c.code);
        setName(c.name);
        setLecturerID(c.lecturer_id ? String(c.lecturer_id) : '');
        const existing = (c.class_assignments ?? []).map((a) => ({
            class_id: a.class_id,
            lecturer_id: a.override_lecturer_id ? String(a.override_lecturer_id) : '',
        }));
        setAssignments(existing);
        setFormError(null);
        setFormOpen(true);
    }

    function toggleClass(classID: number) {
        setFormError(null);
        setAssignments((prev) => {
            if (prev.some((a) => a.class_id === classID)) {
                return prev.filter((a) => a.class_id !== classID);
            }
            return [...prev, { class_id: classID, lecturer_id: '' }];
        });
    }

    function selectAllClasses() {
        setFormError(null);
        setAssignments((prev) => {
            const byId = new Map(prev.map((a) => [a.class_id, a.lecturer_id]));
            return classes.map((cl) => ({
                class_id: cl.id,
                lecturer_id: byId.get(cl.id) ?? '',
            }));
        });
    }

    function updateAssignmentLecturer(classID: number, lecID: string) {
        setAssignments((prev) =>
            prev.map((a) => (a.class_id === classID ? { ...a, lecturer_id: lecID } : a)),
        );
    }

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        if (assignments.length === 0) {
            setFormError('Pilih minimal 1 kelas terlebih dahulu untuk mata kuliah ini.');
            return;
        }
        setFormError(null);
        setSaving(true);
        const payload = {
            code,
            name,
            lecturer_id: lecturerID ? Number(lecturerID) : null,
            class_assignments: assignments.map((a) => ({
                class_id: a.class_id,
                lecturer_id: a.lecturer_id ? Number(a.lecturer_id) : null,
            })),
        };
        if (editing) {
            router.put(`/courses/${editing.id}`, payload, {
                onSuccess: () => {
                    setFormOpen(false);
                    setEditing(null);
                },
                onError: (errors) => {
                    const msg = Object.values(errors)[0];
                    if (msg) setFormError(msg);
                },
                onFinish: () => setSaving(false),
            });
        } else {
            router.post('/courses', payload, {
                onSuccess: () => {
                    setFormOpen(false);
                },
                onError: (errors) => {
                    const msg = Object.values(errors)[0];
                    if (msg) setFormError(msg);
                },
                onFinish: () => setSaving(false),
            });
        }
    }

    function confirmDelete() {
        if (!deleteTarget) return;
        setDeleting(true);
        router.delete(`/courses/${deleteTarget.id}`, {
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
            heroTitle="Mata Kuliah, Kelas & Dosen Pengampu"
            heroActions={
                isSuperadmin && (
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Tambah Mata Kuliah
                    </button>
                )
            }
        >
            {courses.length === 0 ? (
                <div className="card-surface p-10 text-center">
                    <BookOpen className="mx-auto h-10 w-10 text-[#0E4D45]/40" />
                    <h3 className="mt-3 text-base font-bold text-[#112420]">Belum ada mata kuliah</h3>
                    <p className="mt-1 text-xs text-slate-500">
                        Klik tombol Tambah Mata Kuliah dan pilih kelas beserta dosen pengampunya.
                    </p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {courses.map((c, idx) => (
                        <div
                            key={c.id}
                            className={`card-surface animate-card stagger-${(idx % 6) + 1} flex flex-col justify-between p-5`}
                        >
                            <div>
                                <div className="flex items-center justify-between">
                                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECF2F0] text-[#0E4D45]">
                                        <BookOpen className="h-5 w-5" />
                                    </span>
                                    <span className="rounded-full bg-[#0E4D45] px-3 py-1 font-mono text-[11px] font-bold text-white">
                                        {c.code}
                                    </span>
                                </div>
                                <h3 className="mt-4 text-base font-bold text-[#112420]">{c.name}</h3>
                                <p className="mt-1 text-xs text-slate-500">
                                    Dosen Utama:{' '}
                                    <span className="font-semibold text-[#112420]">
                                        {c.lecturer_name ?? 'Belum ditentukan'}
                                    </span>
                                </p>

                                {/* Daftar Kelas & Pengampu */}
                                <div className="mt-3.5 space-y-1.5 border-t border-slate-100 pt-3">
                                    <div className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                                        <GraduationCap className="h-3.5 w-3.5 text-[#0E4D45]" />
                                        Kelas &amp; Dosen Pengampu ({c.class_assignments?.length ?? 0})
                                    </div>
                                    {!c.class_assignments || c.class_assignments.length === 0 ? (
                                        <p className="rounded-xl bg-[#FDF6DC] px-3 py-1.5 text-[11px] font-medium text-[#6B500B]">
                                            Belum terhubung ke kelas. Klik Ubah untuk memilih kelas.
                                        </p>
                                    ) : (
                                        <div className="space-y-1.5">
                                            {c.class_assignments.map((a) => (
                                                <div
                                                    key={a.class_id}
                                                    className="flex items-center justify-between gap-2 rounded-xl bg-[#FAFBF9] px-2.5 py-1.5 text-[11px]"
                                                >
                                                    <span className="shrink-0 rounded-full bg-[#ECF2F0] px-2 py-0.5 font-mono font-bold text-[#0E4D45]">
                                                        {a.class_code}
                                                    </span>
                                                    <span className="truncate text-slate-600">
                                                        {a.lecturer_name ?? 'Belum ditentukan'}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4 text-xs">
                                <span className="font-semibold text-[#0E4D45] tabular-nums">
                                    {c.question_count} Soal · {c.exam_count} Ujian
                                </span>
                                {isSuperadmin && (
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => openEditModal(c)}
                                            className="inline-flex items-center gap-1 rounded-full border border-[#DCE4E0] px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-[#ECF2F0] hover:text-[#0E4D45]"
                                        >
                                            <Pencil className="h-3 w-3" />
                                            Ubah
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setDeleteTarget(c)}
                                            className="inline-flex items-center gap-1 rounded-full border border-red-200 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                                        >
                                            <Trash2 className="h-3 w-3" />
                                            Hapus
                                        </button>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}
                </div>
            )}

            {/* Modal Tambah / Edit Mata Kuliah */}
            <Modal
                open={formOpen}
                onClose={() => setFormOpen(false)}
                title={editing ? `Ubah Mata Kuliah: ${editing.code}` : 'Tambah Mata Kuliah Baru'}
                subtitle="Pilih kelas terlebih dahulu lalu tentukan dosen pengampu utama atau khusus per kelas."
                maxWidth="lg"
            >
                <form onSubmit={handleSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Kode Mata Kuliah *</label>
                            <input
                                type="text"
                                required
                                value={code}
                                onChange={(e) => setCode(e.target.value)}
                                placeholder="IF401"
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E4D45]/15"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700">
                                Dosen Pengampu Utama (Default)
                            </label>
                            <select
                                value={lecturerID}
                                onChange={(e) => setLecturerID(e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E4D45]/15"
                            >
                                <option value="">Belum ditugaskan</option>
                                {lecturers.map((l) => (
                                    <option key={l.id} value={l.id}>
                                        {l.nama_lengkap} (@{l.username})
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div>
                        <label className="block text-xs font-semibold text-slate-700">Nama Mata Kuliah *</label>
                        <input
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            placeholder="Rekayasa Perangkat Lunak"
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E4D45]/15"
                        />
                    </div>

                    {/* Wajib Pilih Kelas + Dosen per Kelas */}
                    <div className="rounded-2xl border border-[#DCE4E0] bg-[#FAFBF9] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <label className="block text-xs font-bold text-[#112420]">
                                    Pilih Kelas yang Mengambil Mata Kuliah Ini *
                                </label>
                                <p className="text-[11px] text-slate-500">
                                    Wajib pilih minimal 1 kelas. Anda dapat mengatur dosen berbeda untuk tiap kelas.
                                </p>
                            </div>
                            {classes.length > 0 && (
                                <button
                                    type="button"
                                    onClick={
                                        assignments.length === classes.length
                                            ? () => setAssignments([])
                                            : selectAllClasses
                                    }
                                    className="rounded-full border border-[#DCE4E0] bg-white px-3 py-1 text-[11px] font-semibold text-[#0E4D45] hover:bg-[#ECF2F0]"
                                >
                                    {assignments.length === classes.length ? 'Batalkan Semua' : 'Pilih Semua Kelas'}
                                </button>
                            )}
                        </div>

                        {classes.length === 0 ? (
                            <div className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-[#FDF6DC] px-3.5 py-3 text-xs text-[#5A4308]">
                                <span>Belum ada data kelas. Buat kelas terlebih dahulu.</span>
                                <Link
                                    href="/classes"
                                    className="shrink-0 rounded-full bg-[#0E4D45] px-3 py-1.5 text-[11px] font-semibold text-white"
                                >
                                    Ke Menu Kelas
                                </Link>
                            </div>
                        ) : (
                            <>
                                <div className="mt-3 flex flex-wrap gap-2">
                                    {classes.map((cl) => {
                                        const active = assignments.some((a) => a.class_id === cl.id);
                                        return (
                                            <button
                                                key={cl.id}
                                                type="button"
                                                onClick={() => toggleClass(cl.id)}
                                                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                                                    active
                                                        ? 'bg-[#0E4D45] text-white shadow-xs'
                                                        : 'border border-[#DCE4E0] bg-white text-slate-600 hover:bg-[#ECF2F0]'
                                                }`}
                                            >
                                                {cl.code} — {cl.name}
                                            </button>
                                        );
                                    })}
                                </div>

                                {assignments.length > 0 && (
                                    <div className="mt-4 space-y-2 border-t border-[#E6ECE9] pt-3">
                                        <p className="text-[11px] font-semibold text-slate-600">
                                            Dosen Pengampu per Kelas Terpilih ({assignments.length}):
                                        </p>
                                        <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
                                            {assignments.map((a) => {
                                                const cl = classes.find((x) => x.id === a.class_id);
                                                if (!cl) return null;
                                                return (
                                                    <div
                                                        key={a.class_id}
                                                        className="flex flex-col gap-2 rounded-xl border border-[#E6ECE9] bg-white px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
                                                    >
                                                        <div className="min-w-0">
                                                            <span className="rounded-full bg-[#ECF2F0] px-2.5 py-0.5 font-mono text-[11px] font-bold text-[#0E4D45]">
                                                                {cl.code}
                                                            </span>
                                                            <span className="ml-2 text-xs font-medium text-[#112420]">
                                                                {cl.name}
                                                            </span>
                                                        </div>
                                                        <select
                                                            value={a.lecturer_id}
                                                            onChange={(e) =>
                                                                updateAssignmentLecturer(a.class_id, e.target.value)
                                                            }
                                                            className="w-full rounded-lg border border-[#DCE4E0] bg-[#FAFBF9] px-2.5 py-1.5 text-xs text-slate-700 focus:border-[#0E4D45] focus:bg-white focus:outline-none sm:w-64"
                                                        >
                                                            <option value="">
                                                                Ikuti Dosen Utama ({defaultLecturerLabel})
                                                            </option>
                                                            {lecturers.map((l) => (
                                                                <option key={l.id} value={l.id}>
                                                                    {l.nama_lengkap} (@{l.username})
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </div>

                    {formError && (
                        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            <span>{formError}</span>
                        </div>
                    )}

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
                            disabled={saving || classes.length === 0}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#0E4D45] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B3E38] disabled:opacity-60"
                        >
                            <Save className="h-3.5 w-3.5" />
                            {saving ? 'Menyimpan...' : editing ? 'Perbarui Mata Kuliah' : 'Simpan Mata Kuliah'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal Konfirmasi Hapus Mata Kuliah */}
            <ConfirmModal
                open={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={confirmDelete}
                processing={deleting}
                title="Hapus Mata Kuliah?"
                message={`Anda yakin ingin menghapus mata kuliah "${deleteTarget?.name ?? ''}" (${deleteTarget?.code ?? ''})? Seluruh bank soal dan ujian di bawah mata kuliah ini akan ikut terhapus.`}
                confirmLabel="Ya, Hapus Mata Kuliah"
            />
        </AppLayout>
    );
}
