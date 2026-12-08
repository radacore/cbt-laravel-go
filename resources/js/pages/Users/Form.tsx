import { Link, router } from '@inertiajs/react';
import { ArrowLeft, Save } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { AppLayout } from '../../layouts/AppLayout';

interface RoleOpt {
    id: number;
    name: string;
    label: string;
}

interface ClassOpt {
    id: number;
    code: string;
    name: string;
}

interface EditUser {
    id: number;
    role_id: number;
    class_id: number | null;
    username: string;
    nama_lengkap: string;
    email: string | null;
    is_active: boolean;
}

export default function UserForm({
    editUser,
    roles,
    classes,
}: {
    editUser?: EditUser;
    roles: RoleOpt[];
    classes: ClassOpt[];
}) {
    const isEdit = Boolean(editUser);
    const [roleID, setRoleID] = useState(String(editUser?.role_id ?? roles[0]?.id ?? ''));
    const [classID, setClassID] = useState(editUser?.class_id ? String(editUser.class_id) : '');
    const [username, setUsername] = useState(editUser?.username ?? '');
    const [namaLengkap, setNamaLengkap] = useState(editUser?.nama_lengkap ?? '');
    const [email, setEmail] = useState(editUser?.email ?? '');
    const [password, setPassword] = useState('');
    const [isActive, setIsActive] = useState(editUser?.is_active ?? true);
    const [processing, setProcessing] = useState(false);

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setProcessing(true);
        const payload = {
            role_id: Number(roleID),
            class_id: classID ? Number(classID) : null,
            username,
            nama_lengkap: namaLengkap,
            email: email.trim() || null,
            password: password.trim() || (isEdit ? null : ''),
            is_active: isActive,
        };
        if (isEdit && editUser) {
            router.put(`/users/${editUser.id}`, payload, { onFinish: () => setProcessing(false) });
        } else {
            router.post('/users', payload, { onFinish: () => setProcessing(false) });
        }
    }

    return (
        <AppLayout
            heroEyebrow="Superadmin · Formulir Akun"
            heroTitle={isEdit ? `Ubah Akun: ${editUser?.nama_lengkap}` : 'Tambah Akun Baru'}
            heroActions={
                <Link
                    href="/users"
                    className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/18"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Kembali
                </Link>
            }
        >
            <form onSubmit={handleSubmit} className="card-surface mx-auto max-w-2xl space-y-5 p-7">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                        <label className="block text-xs font-semibold text-slate-700">Peran *</label>
                        <select
                            value={roleID}
                            onChange={(e) => setRoleID(e.target.value)}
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
                        <label className="block text-xs font-semibold text-slate-700">Kelas (Khusus Mahasiswa)</label>
                        <select
                            value={classID}
                            onChange={(e) => setClassID(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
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
                            value={username}
                            onChange={(e) => setUsername(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-slate-700">Nama Lengkap *</label>
                        <input
                            type="text"
                            required
                            value={namaLengkap}
                            onChange={(e) => setNamaLengkap(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                        <label className="block text-xs font-semibold text-slate-700">Email</label>
                        <input
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-semibold text-slate-700">
                            Password {isEdit ? '(kosongkan jika tetap)' : '*'}
                        </label>
                        <input
                            type="password"
                            required={!isEdit}
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                        />
                    </div>
                </div>

                {isEdit && (
                    <label className="flex items-center gap-2 text-xs text-slate-700">
                        <input
                            type="checkbox"
                            checked={isActive}
                            onChange={(e) => setIsActive(e.target.checked)}
                            className="h-4 w-4 rounded border-slate-300 text-[#0E4D45]"
                        />
                        Akun aktif dan diperbolehkan login
                    </label>
                )}

                <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-5">
                    <Link
                        href="/users"
                        className="rounded-full border border-[#DCE4E0] px-5 py-2.5 text-xs font-semibold text-slate-600"
                    >
                        Batal
                    </Link>
                    <button
                        type="submit"
                        disabled={processing}
                        className="inline-flex items-center gap-2 rounded-full bg-[#0E4D45] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B3E38]"
                    >
                        <Save className="h-3.5 w-3.5" />
                        Simpan Akun
                    </button>
                </div>
            </form>
        </AppLayout>
    );
}
