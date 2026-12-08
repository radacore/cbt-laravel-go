import { Link, usePage } from '@inertiajs/react';
import { ArrowLeft, BookOpen, Upload, UserCheck, Users } from 'lucide-react';

import { AppLayout } from '../../layouts/AppLayout';
import type { SharedPageProps } from '../../types/app';

interface ClassItem {
    id: number;
    code: string;
    name: string;
    prodi: string;
    academic_year: string;
    semester: string;
    advisor_id: number | null;
    advisor_name: string | null;
}

interface ClassCourseRow {
    course_id: number;
    course_code: string;
    course_name: string;
    lecturer_id: number | null;
    lecturer_name: string | null;
}

interface StudentRow {
    id: number;
    username: string;
    nama_lengkap: string;
    email: string | null;
    is_active: boolean;
}

export default function ClassShow({
    classItem,
    courses = [],
    students,
}: {
    classItem: ClassItem;
    courses?: ClassCourseRow[];
    students: StudentRow[];
}) {
    const isSuperadmin = usePage<SharedPageProps>().props.auth.user?.role === 'superadmin';

    return (
        <AppLayout
            heroEyebrow={`${classItem.prodi} · ${classItem.semester} ${classItem.academic_year}`}
            heroTitle={`${classItem.code} — ${classItem.name}`}
            heroActions={
                <>
                    <Link
                        href="/classes"
                        className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/18"
                    >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        Kembali
                    </Link>
                    {isSuperadmin && (
                        <Link
                            href="/students/import"
                            className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                        >
                            <Upload className="h-3.5 w-3.5" />
                            Import Mahasiswa (.xlsx)
                        </Link>
                    )}
                </>
            }
        >
            <div className="space-y-5">
                {/* Summary Strip */}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div className="card-surface flex items-center gap-3.5 p-5">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ECF2F0] text-[#0E4D45]">
                            <UserCheck className="h-5 w-5" />
                        </span>
                        <div className="min-w-0">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                Dosen Wali Kelas
                            </p>
                            <p className="mt-0.5 truncate text-sm font-bold text-[#112420]">
                                {classItem.advisor_name ?? 'Belum ditentukan'}
                            </p>
                        </div>
                    </div>

                    <div className="card-surface flex items-center gap-3.5 p-5">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ECF2F0] text-[#0E4D45]">
                            <BookOpen className="h-5 w-5" />
                        </span>
                        <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                Mata Kuliah Diambil
                            </p>
                            <p className="mt-0.5 text-lg font-extrabold text-[#112420] tabular-nums">
                                {courses.length} Mata Kuliah
                            </p>
                        </div>
                    </div>

                    <div className="card-surface flex items-center gap-3.5 p-5">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#ECF2F0] text-[#0E4D45]">
                            <Users className="h-5 w-5" />
                        </span>
                        <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-400">
                                Mahasiswa Terdaftar
                            </p>
                            <p className="mt-0.5 text-lg font-extrabold text-[#112420] tabular-nums">
                                {students.length} Mahasiswa
                            </p>
                        </div>
                    </div>
                </div>

                {/* Courses & Lecturers teaching in this class */}
                <div className="card-surface overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#EEF2EF] px-6 py-4">
                        <div>
                            <h2 className="text-sm font-semibold text-[#112420]">
                                Mata Kuliah &amp; Dosen Pengampu di Kelas Ini ({courses.length})
                            </h2>
                            <p className="text-xs text-slate-500">
                                Setiap mata kuliah dapat memiliki dosen pengampu khusus untuk kelas {classItem.code}.
                            </p>
                        </div>
                        {isSuperadmin && (
                            <Link
                                href="/courses"
                                className="rounded-full border border-[#DCE4E0] px-3.5 py-1.5 text-xs font-semibold text-[#0E4D45] hover:bg-[#ECF2F0]"
                            >
                                Atur di Menu Matkul
                            </Link>
                        )}
                    </div>
                    {courses.length === 0 ? (
                        <div className="px-6 py-8 text-center text-xs text-slate-500">
                            Belum ada mata kuliah yang dihubungkan ke kelas ini. Tambahkan melalui menu{' '}
                            <Link href="/courses" className="font-semibold text-[#0E4D45] underline">
                                Mata Kuliah
                            </Link>
                            .
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-3 p-5 md:grid-cols-2 lg:grid-cols-3">
                            {courses.map((cr) => (
                                <div
                                    key={cr.course_id}
                                    className="flex items-start justify-between gap-3 rounded-2xl border border-[#E7ECE9] bg-[#FAFBF9] p-4"
                                >
                                    <div className="min-w-0">
                                        <span className="inline-block rounded-full bg-[#0E4D45] px-2.5 py-0.5 font-mono text-[10px] font-bold text-white">
                                            {cr.course_code}
                                        </span>
                                        <p className="mt-2 text-sm font-bold text-[#112420]">{cr.course_name}</p>
                                        <p className="mt-1 text-xs text-slate-500">
                                            Dosen:{' '}
                                            <span className="font-semibold text-[#0E4D45]">
                                                {cr.lecturer_name ?? 'Belum ditentukan'}
                                            </span>
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Student Roster */}
                <div className="card-surface overflow-hidden">
                    <div className="flex items-center justify-between border-b border-[#EEF2EF] px-6 py-4">
                        <div>
                            <h2 className="text-sm font-semibold text-[#112420]">
                                Daftar Akun Mahasiswa ({students.length})
                            </h2>
                            <p className="text-xs text-slate-500">
                                Urutan NIM digunakan oleh strategi distribusi paket otomatis selang-seling (Paket A, B,
                                A, B...).
                            </p>
                        </div>
                    </div>
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-[#EEF2EF] text-sm">
                            <thead className="bg-[#FAFBF9] text-left text-xs font-semibold text-slate-500">
                                <tr>
                                    <th className="px-5 py-3.5">No</th>
                                    <th className="px-4 py-3.5">NIM / Username</th>
                                    <th className="px-4 py-3.5">Nama Lengkap</th>
                                    <th className="px-4 py-3.5">Email</th>
                                    <th className="px-4 py-3.5">Pola Paket (2 Paket)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F0F4F2]">
                                {students.length === 0 ? (
                                    <tr>
                                        <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                                            Belum ada mahasiswa terdaftar di kelas ini.
                                        </td>
                                    </tr>
                                ) : (
                                    students.map((st, i) => (
                                        <tr key={st.id} className="hover:bg-[#F5F6F1]/70">
                                            <td className="px-5 py-3.5 text-xs text-slate-500 tabular-nums">
                                                {i + 1}
                                            </td>
                                            <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#0E4D45]">
                                                {st.username}
                                            </td>
                                            <td className="px-4 py-3.5 font-semibold text-[#112420]">
                                                {st.nama_lengkap}
                                            </td>
                                            <td className="px-4 py-3.5 text-xs text-slate-600">{st.email ?? '-'}</td>
                                            <td className="px-4 py-3.5">
                                                <span
                                                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                                                        i % 2 === 0
                                                            ? 'bg-[#0E4D45] text-white'
                                                            : 'bg-[#F6D87A] text-[#3B2E06]'
                                                    }`}
                                                >
                                                    {i % 2 === 0 ? 'Paket A' : 'Paket B'}
                                                </span>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            </div>
        </AppLayout>
    );
}
