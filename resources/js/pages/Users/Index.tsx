import { Link, router, usePage } from '@inertiajs/react';
import {
    GraduationCap,
    Pencil,
    RotateCcw,
    Save,
    Search,
    ShieldCheck,
    Trash2,
    Upload,
    UserPlus,
} from 'lucide-react';
import { type FormEvent, useEffect, useMemo, useState } from 'react';

import { ConfirmModal, Modal } from '../../components/Modal';
import { AppLayout } from '../../layouts/AppLayout';
import type { SharedPageProps } from '../../types/app';

interface UserRow {
    id: number;
    role_id: number;
    role_name: string;
    role_label: string;
    class_id: number | null;
    class_code: string | null;
    class_name: string | null;
    username: string;
    nama_lengkap: string;
    email: string | null;
    is_active: boolean;
}

interface RoleSummary {
    id: number;
    name: string;
    label: string;
    user_count: number;
}

interface ClassOption {
    id: number;
    code: string;
    name: string;
}

interface Props {
    users: UserRow[];
    roles: RoleSummary[];
    classes: ClassOption[];
    filters: { tab: string; q: string; role_id: number; class_id: number };
    tabCounts: { mahasiswa: number; staff: number };
}

export default function UsersIndex({ users, roles, classes, filters, tabCounts }: Props) {
    const currentUser = usePage<SharedPageProps>().props.auth.user;
    const activeTab = filters.tab === 'staff' ? 'staff' : 'mahasiswa';

    const [q, setQ] = useState(filters.q ?? '');
    const [classID, setClassID] = useState(filters.class_id ? String(filters.class_id) : '');
    const [roleID, setRoleID] = useState(filters.role_id ? String(filters.role_id) : '');

    // Sync local filter state whenever Inertia updates filters prop
    useEffect(() => {
        setQ(filters.q ?? '');
        setClassID(filters.class_id ? String(filters.class_id) : '');
        setRoleID(filters.role_id ? String(filters.role_id) : '');
    }, [filters.tab, filters.q, filters.class_id, filters.role_id]);

    // Multi-select bulk delete state
    const [selectedIDs, setSelectedIDs] = useState<number[]>([]);
    const [bulkConfirmOpen, setBulkConfirmOpen] = useState(false);
    const [bulkDeleting, setBulkDeleting] = useState(false);

    // Clear selection when visible list changes
    useEffect(() => {
        setSelectedIDs((prev) => prev.filter((id) => users.some((u) => u.id === id)));
    }, [users]);

    const selectableIDs = useMemo(
        () => users.filter((u) => u.id !== currentUser?.id).map((u) => u.id),
        [users, currentUser?.id],
    );
    const allSelected =
        selectableIDs.length > 0 && selectableIDs.every((id) => selectedIDs.includes(id));

    // Create / Edit Modal state
    const [formOpen, setFormOpen] = useState(false);
    const [editing, setEditing] = useState<UserRow | null>(null);
    const [fRoleID, setFRoleID] = useState(String(roles[0]?.id ?? ''));
    const [fClassID, setFClassID] = useState('');
    const [fUsername, setFUsername] = useState('');
    const [fNama, setFNama] = useState('');
    const [fEmail, setFEmail] = useState('');
    const [fPassword, setFPassword] = useState('');
    const [fActive, setFActive] = useState(true);
    const [saving, setSaving] = useState(false);

    // Single Delete Confirm Modal state
    const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);
    const [deleting, setDeleting] = useState(false);

    const staffRoles = useMemo(
        () => roles.filter((r) => r.name === 'dosen' || r.name === 'superadmin'),
        [roles],
    );

    function navigateFilter(overrides: {
        tab?: string;
        q?: string;
        class_id?: string;
        role_id?: string;
    }) {
        const nextTab = overrides.tab ?? activeTab;
        const nextQ = overrides.q !== undefined ? overrides.q : q;
        const nextClass =
            nextTab === 'mahasiswa'
                ? overrides.class_id !== undefined
                    ? overrides.class_id
                    : classID
                : '';
        const nextRole =
            nextTab === 'staff'
                ? overrides.role_id !== undefined
                    ? overrides.role_id
                    : roleID
                : '';

        router.get(
            '/users',
            {
                tab: nextTab,
                q: nextQ.trim() || undefined,
                class_id: nextClass || undefined,
                role_id: nextRole || undefined,
            },
            { preserveState: true, replace: true },
        );
    }

    function switchTab(nextTab: 'mahasiswa' | 'staff') {
        setSelectedIDs([]);
        navigateFilter({ tab: nextTab, q: '', class_id: '', role_id: '' });
    }

    function applyFilter(e: FormEvent) {
        e.preventDefault();
        navigateFilter({});
    }

    function toggleSelectAll() {
        if (allSelected) {
            setSelectedIDs([]);
        } else {
            setSelectedIDs(selectableIDs);
        }
    }

    function toggleSelectOne(id: number) {
        setSelectedIDs((prev) =>
            prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
        );
    }

    function confirmBulkDelete() {
        if (selectedIDs.length === 0) return;
        setBulkDeleting(true);
        router.post(
            '/users/bulk-delete',
            { ids: selectedIDs },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSelectedIDs([]);
                    setBulkConfirmOpen(false);
                },
                onFinish: () => setBulkDeleting(false),
            },
        );
    }

    function openCreateModal() {
        setEditing(null);
        const defaultRole =
            activeTab === 'mahasiswa'
                ? roles.find((r) => r.name === 'mahasiswa')
                : roles.find((r) => r.name === 'dosen');
        setFRoleID(String(defaultRole?.id ?? roles[0]?.id ?? ''));
        setFClassID(activeTab === 'mahasiswa' ? classID : '');
        setFUsername('');
        setFNama('');
        setFEmail('');
        setFPassword('');
        setFActive(true);
        setFormOpen(true);
    }

    function openEditModal(u: UserRow) {
        setEditing(u);
        setFRoleID(String(u.role_id));
        setFClassID(u.class_id ? String(u.class_id) : '');
        setFUsername(u.username);
        setFNama(u.nama_lengkap);
        setFEmail(u.email ?? '');
        setFPassword('');
        setFActive(u.is_active);
        setFormOpen(true);
    }

    function handleSaveUser(e: FormEvent) {
        e.preventDefault();
        setSaving(true);
        const selectedRole = roles.find((r) => String(r.id) === fRoleID);
        const payload = {
            role_id: Number(fRoleID),
            class_id: selectedRole?.name === 'mahasiswa' && fClassID ? Number(fClassID) : null,
            username: fUsername,
            nama_lengkap: fNama,
            email: fEmail.trim() || null,
            password: fPassword.trim() || (editing ? null : ''),
            is_active: fActive,
        };
        if (editing) {
            router.put(`/users/${editing.id}`, payload, {
                preserveScroll: true,
                onSuccess: () => {
                    setFormOpen(false);
                    setEditing(null);
                },
                onFinish: () => setSaving(false),
            });
        } else {
            router.post('/users', payload, {
                preserveScroll: true,
                onSuccess: () => {
                    setFormOpen(false);
                },
                onFinish: () => setSaving(false),
            });
        }
    }

    function confirmDelete() {
        if (!deleteTarget) return;
        setDeleting(true);
        router.delete(`/users/${deleteTarget.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteTarget(null);
            },
        });
    }

    const selectedRoleObj = roles.find((r) => String(r.id) === fRoleID);
    const hasActiveFilter = Boolean(q.trim() || classID || roleID);

    return (
        <AppLayout
            heroEyebrow="Superadmin · Manajemen Hak Akses"
            heroTitle="Kelola Akun Pengguna"
            heroActions={
                <>
                    <div className="inline-flex rounded-full border border-white/20 bg-white/10 p-1">
                        <button
                            type="button"
                            onClick={() => switchTab('mahasiswa')}
                            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                                activeTab === 'mahasiswa'
                                    ? 'bg-white text-[#0E4D45]'
                                    : 'text-white/80 hover:text-white'
                            }`}
                        >
                            <GraduationCap className="h-3.5 w-3.5" />
                            Data Mahasiswa ({tabCounts.mahasiswa})
                        </button>
                        <button
                            type="button"
                            onClick={() => switchTab('staff')}
                            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                                activeTab === 'staff'
                                    ? 'bg-white text-[#0E4D45]'
                                    : 'text-white/80 hover:text-white'
                            }`}
                        >
                            <ShieldCheck className="h-3.5 w-3.5" />
                            Dosen &amp; Superadmin ({tabCounts.staff})
                        </button>
                    </div>
                    <Link
                        href="/students/import"
                        className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/12 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20"
                    >
                        <Upload className="h-3.5 w-3.5" />
                        Import .xlsx
                    </Link>
                    <button
                        type="button"
                        onClick={openCreateModal}
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                    >
                        <UserPlus className="h-3.5 w-3.5" />
                        Tambah Akun
                    </button>
                </>
            }
        >
            {/* Filter Bar */}
            <form onSubmit={applyFilter} className="card-surface mb-4 flex flex-col gap-3 p-4 sm:flex-row">
                <div className="relative flex-1">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                    <input
                        type="text"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder={
                            activeTab === 'mahasiswa'
                                ? 'Cari NIM, nama mahasiswa, kelas, atau email...'
                                : 'Cari username, nama dosen/superadmin, atau email...'
                        }
                        className="block w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] py-2 pr-3 pl-9 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                    />
                </div>

                {activeTab === 'mahasiswa' ? (
                    <select
                        value={classID}
                        onChange={(e) => {
                            const next = e.target.value;
                            setClassID(next);
                            navigateFilter({ class_id: next });
                        }}
                        className="rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2 text-sm font-medium text-[#112420] focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                    >
                        <option value="">Semua Kelas ({tabCounts.mahasiswa} mhs)</option>
                        {classes.map((c) => (
                            <option key={c.id} value={c.id}>
                                {c.code} — {c.name}
                            </option>
                        ))}
                    </select>
                ) : (
                    <select
                        value={roleID}
                        onChange={(e) => {
                            const next = e.target.value;
                            setRoleID(next);
                            navigateFilter({ role_id: next });
                        }}
                        className="rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2 text-sm font-medium text-[#112420] focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                    >
                        <option value="">Semua Dosen &amp; Superadmin</option>
                        {staffRoles.map((r) => (
                            <option key={r.id} value={r.id}>
                                {r.label} ({r.user_count})
                            </option>
                        ))}
                    </select>
                )}

                <div className="flex items-center gap-2">
                    <button
                        type="submit"
                        className="rounded-full bg-[#0E4D45] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B3E38]"
                    >
                        Cari
                    </button>
                    {hasActiveFilter && (
                        <button
                            type="button"
                            onClick={() => navigateFilter({ q: '', class_id: '', role_id: '' })}
                            title="Reset filter"
                            className="inline-flex items-center gap-1 rounded-full border border-[#DCE4E0] px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-[#F5F6F1]"
                        >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reset
                        </button>
                    )}
                </div>
            </form>

            {/* Bulk Action Bar (Appears when 1+ rows checked) */}
            {selectedIDs.length > 0 && (
                <div className="card-surface animate-card mb-4 flex flex-wrap items-center justify-between gap-3 border-red-200 bg-red-50/70 px-5 py-3">
                    <div className="flex items-center gap-2.5 text-xs font-semibold text-[#112420]">
                        <span className="rounded-full bg-[#0E4D45] px-2.5 py-0.5 font-bold text-white tabular-nums">
                            {selectedIDs.length}
                        </span>
                        <span>akun dipilih untuk aksi massal</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setSelectedIDs([])}
                            className="rounded-full border border-[#DCE4E0] bg-white px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-[#F5F6F1]"
                        >
                            Batal Pilih
                        </button>
                        <button
                            type="button"
                            onClick={() => setBulkConfirmOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-red-600 px-4 py-1.5 text-xs font-semibold text-white shadow-xs hover:bg-red-700"
                        >
                            <Trash2 className="h-3.5 w-3.5" />
                            Hapus Terpilih ({selectedIDs.length})
                        </button>
                    </div>
                </div>
            )}

            {/* Users Table */}
            <div className="card-surface overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#EEF2EF] px-5 py-3 text-xs text-slate-500">
                    <span>
                        Menampilkan <strong className="text-[#112420] tabular-nums">{users.length}</strong>{' '}
                        {activeTab === 'mahasiswa' ? 'akun mahasiswa' : 'akun dosen & superadmin'}
                        {classID && (
                            <>
                                {' '}
                                di kelas{' '}
                                <strong className="text-[#0E4D45]">
                                    {classes.find((c) => String(c.id) === classID)?.code}
                                </strong>
                            </>
                        )}
                    </span>
                    {selectableIDs.length > 0 && (
                        <button
                            type="button"
                            onClick={toggleSelectAll}
                            className="font-semibold text-[#0E4D45] hover:underline"
                        >
                            {allSelected ? 'Batal Pilih Semua' : `Pilih Semua (${selectableIDs.length})`}
                        </button>
                    )}
                </div>

                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-[#EEF2EF] text-sm">
                        <thead className="bg-[#FAFBF9] text-left text-xs font-semibold text-slate-500">
                            <tr>
                                <th className="w-11 px-4 py-3.5">
                                    <input
                                        type="checkbox"
                                        aria-label="Pilih semua akun"
                                        checked={allSelected}
                                        disabled={selectableIDs.length === 0}
                                        onChange={toggleSelectAll}
                                        className="h-4 w-4 rounded border-slate-300 text-[#0E4D45] focus:ring-[#0E4D45]"
                                    />
                                </th>
                                <th className="px-4 py-3.5">Nama Lengkap</th>
                                <th className="px-4 py-3.5">
                                    {activeTab === 'mahasiswa' ? 'NIM' : 'Username'}
                                </th>
                                {activeTab === 'mahasiswa' ? (
                                    <th className="px-4 py-3.5">Kelas</th>
                                ) : (
                                    <th className="px-4 py-3.5">Peran</th>
                                )}
                                <th className="px-4 py-3.5">Email</th>
                                <th className="px-5 py-3.5 text-right">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0F4F2]">
                            {users.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">
                                        Tidak ada akun yang cocok dengan filter saat ini.
                                    </td>
                                </tr>
                            ) : (
                                users.map((u) => {
                                    const isSelf = currentUser?.id === u.id;
                                    const checked = selectedIDs.includes(u.id);
                                    return (
                                        <tr
                                            key={u.id}
                                            className={`transition-colors ${
                                                checked ? 'bg-[#ECF2F0]/65' : 'hover:bg-[#F5F6F1]/70'
                                            }`}
                                        >
                                            <td className="px-4 py-3.5">
                                                <input
                                                    type="checkbox"
                                                    aria-label={`Pilih ${u.nama_lengkap}`}
                                                    disabled={isSelf}
                                                    checked={checked}
                                                    onChange={() => toggleSelectOne(u.id)}
                                                    className="h-4 w-4 rounded border-slate-300 text-[#0E4D45] focus:ring-[#0E4D45] disabled:cursor-not-allowed disabled:opacity-35"
                                                />
                                            </td>
                                            <td className="px-4 py-3.5 font-semibold text-[#112420]">
                                                {u.nama_lengkap}
                                                {isSelf && (
                                                    <span className="ml-2 rounded-full bg-[#ECF2F0] px-2 py-0.5 text-[10px] font-semibold text-[#0E4D45]">
                                                        Anda
                                                    </span>
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 font-mono text-xs text-slate-700">
                                                {u.username}
                                            </td>
                                            {activeTab === 'mahasiswa' ? (
                                                <td className="px-4 py-3.5">
                                                    {u.class_code ? (
                                                        <span className="inline-flex rounded-full bg-[#ECF2F0] px-3 py-1 font-mono text-[11px] font-semibold text-[#0E4D45]">
                                                            {u.class_code}
                                                        </span>
                                                    ) : (
                                                        <span className="text-xs text-slate-400">Belum ada kelas</span>
                                                    )}
                                                </td>
                                            ) : (
                                                <td className="px-4 py-3.5">
                                                    <span
                                                        className={`inline-flex rounded-full px-3 py-1 text-[11px] font-semibold ${
                                                            u.role_name === 'superadmin'
                                                                ? 'bg-[#0E4D45] text-white'
                                                                : 'bg-[#ECF2F0] text-[#0E4D45]'
                                                        }`}
                                                    >
                                                        {u.role_label}
                                                    </span>
                                                </td>
                                            )}
                                            <td className="px-4 py-3.5 text-xs text-slate-600">
                                                {u.email ?? '-'}
                                            </td>
                                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                                <div className="inline-flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => openEditModal(u)}
                                                        className="inline-flex items-center gap-1 rounded-full border border-[#DCE4E0] px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-[#ECF2F0] hover:text-[#0E4D45]"
                                                    >
                                                        <Pencil className="h-3 w-3" />
                                                        Ubah
                                                    </button>
                                                    {!isSelf && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setDeleteTarget(u)}
                                                            className="inline-flex items-center gap-1 rounded-full border border-red-200 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                                                        >
                                                            <Trash2 className="h-3 w-3" />
                                                            Hapus
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Modal Tambah / Ubah Akun */}
            <Modal
                open={formOpen}
                onClose={() => setFormOpen(false)}
                title={editing ? `Ubah Akun: ${editing.nama_lengkap}` : 'Tambah Akun Baru'}
                subtitle="Atur peran, kelas, dan kredensial login pengguna."
                maxWidth="lg"
            >
                <form onSubmit={handleSaveUser} className="space-y-4">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Peran *</label>
                            <select
                                value={fRoleID}
                                onChange={(e) => setFRoleID(e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                            >
                                {roles.map((r) => (
                                    <option key={r.id} value={r.id}>
                                        {r.label}
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Kelas (Mahasiswa)</label>
                            <select
                                value={fClassID}
                                disabled={selectedRoleObj?.name !== 'mahasiswa'}
                                onChange={(e) => setFClassID(e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none disabled:opacity-50"
                            >
                                <option value="">Tidak terikat kelas</option>
                                {classes.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.code} — {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700">NIM / Username *</label>
                            <input
                                type="text"
                                required
                                value={fUsername}
                                onChange={(e) => setFUsername(e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Nama Lengkap *</label>
                            <input
                                type="text"
                                required
                                value={fNama}
                                onChange={(e) => setFNama(e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Email</label>
                            <input
                                type="email"
                                value={fEmail}
                                onChange={(e) => setFEmail(e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700">
                                Password {editing ? '(kosongkan jika tidak diubah)' : '*'}
                            </label>
                            <input
                                type="password"
                                required={!editing}
                                value={fPassword}
                                onChange={(e) => setFPassword(e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                            />
                        </div>
                    </div>

                    {editing && (
                        <label className="flex items-center gap-2 text-xs text-slate-700">
                            <input
                                type="checkbox"
                                checked={fActive}
                                onChange={(e) => setFActive(e.target.checked)}
                                className="h-4 w-4 rounded border-slate-300 text-[#0E4D45]"
                            />
                            Akun aktif dan diperbolehkan login
                        </label>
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
                            disabled={saving}
                            className="inline-flex items-center gap-1.5 rounded-full bg-[#0E4D45] px-5 py-2 text-xs font-semibold text-white hover:bg-[#0B3E38] disabled:opacity-60"
                        >
                            <Save className="h-3.5 w-3.5" />
                            {saving ? 'Menyimpan...' : editing ? 'Perbarui Akun' : 'Simpan Akun'}
                        </button>
                    </div>
                </form>
            </Modal>

            {/* Modal Konfirmasi Hapus 1 Akun */}
            <ConfirmModal
                open={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={confirmDelete}
                processing={deleting}
                title="Hapus Akun Pengguna?"
                message={`Anda yakin ingin menghapus akun "${deleteTarget?.nama_lengkap ?? ''}" (@${deleteTarget?.username ?? ''})?`}
                confirmLabel="Ya, Hapus Akun"
            />

            {/* Modal Konfirmasi Hapus Massal */}
            <ConfirmModal
                open={bulkConfirmOpen}
                onClose={() => setBulkConfirmOpen(false)}
                onConfirm={confirmBulkDelete}
                processing={bulkDeleting}
                title={`Hapus ${selectedIDs.length} Akun Sekaligus?`}
                message={`Sebanyak ${selectedIDs.length} akun terpilih akan dihapus secara permanen beserta riwayat pengerjaan ujiannya (akun aktif Anda sendiri & Superadmin terakhir tetap dilindungi).`}
                confirmLabel={`Ya, Hapus ${selectedIDs.length} Akun`}
            />
        </AppLayout>
    );
}
