import { Link, router } from '@inertiajs/react';
import { Image as ImageIcon, Pencil, Plus, Search, Trash2, Upload } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { ConfirmModal } from '../../components/Modal';
import { StatusBadge } from '../../components/StatusBadge';
import { AppLayout } from '../../layouts/AppLayout';

interface QuestionRow {
    id: number;
    course_id: number;
    course_code: string;
    course_name: string;
    question_type: string;
    type_label: string;
    topic: string | null;
    difficulty: string;
    default_points: number;
    stem_html: string;
    media_ids: string;
    scoring_mode: string;
}

interface CourseOpt {
    id: number;
    code: string;
    name: string;
}

interface Props {
    questions: QuestionRow[];
    courses: CourseOpt[];
    filters: {
        course_id: number;
        question_type: string;
        difficulty: string;
        q: string;
    };
}

export default function QuestionsIndex({ questions, courses, filters }: Props) {
    const [q, setQ] = useState(filters.q ?? '');
    const [courseID, setCourseID] = useState(filters.course_id ? String(filters.course_id) : '');
    const [qType, setQType] = useState(filters.question_type ?? '');
    const [diff, setDiff] = useState(filters.difficulty ?? '');
    const [deleteTarget, setDeleteTarget] = useState<QuestionRow | null>(null);
    const [deleting, setDeleting] = useState(false);

    function confirmDelete() {
        if (!deleteTarget) return;
        setDeleting(true);
        router.delete(`/questions/${deleteTarget.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setDeleteTarget(null);
            },
        });
    }

    function applyFilter(e: FormEvent) {
        e.preventDefault();
        router.get(
            '/questions',
            {
                q: q || undefined,
                course_id: courseID || undefined,
                question_type: qType || undefined,
                difficulty: diff || undefined,
            },
            { preserveState: true, replace: true },
        );
    }

    function hasMedia(mediaJSON: string): boolean {
        try {
            const arr = JSON.parse(mediaJSON);
            return Array.isArray(arr) && arr.length > 0;
        } catch {
            return false;
        }
    }

    return (
        <AppLayout
            heroEyebrow="Bank Soal Terpusat · 1 Bank Soal → Auto Paket A/B"
            heroTitle="Manajemen Bank Soal"
            heroActions={
                <>
                    <Link
                        href="/questions/import"
                        className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/12 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20"
                    >
                        <Upload className="h-3.5 w-3.5" />
                        Upload Banyak Soal (.xlsx / .zip)
                    </Link>
                    <Link
                        href="/questions/create"
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Tambah 1 Soal
                    </Link>
                </>
            }
        >
            <form onSubmit={applyFilter} className="card-surface mb-5 grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-5">
                <div className="relative lg:col-span-2">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-4 w-4 text-slate-400" />
                    <input
                        type="text"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Cari isi soal atau topik..."
                        className="block w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] py-2 pr-3 pl-9 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                    />
                </div>
                <select
                    value={courseID}
                    onChange={(e) => setCourseID(e.target.value)}
                    className="rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                >
                    <option value="">Semua Mata Kuliah</option>
                    {courses.map((c) => (
                        <option key={c.id} value={c.id}>
                            {c.code} — {c.name}
                        </option>
                    ))}
                </select>
                <select
                    value={qType}
                    onChange={(e) => setQType(e.target.value)}
                    className="rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                >
                    <option value="">Semua Tipe Soal</option>
                    <option value="multiple_choice">Pilihan Ganda</option>
                    <option value="multiple_select">PG Kompleks</option>
                    <option value="matching">Pencocokan (Matching)</option>
                    <option value="true_false">Benar / Salah</option>
                    <option value="short_answer">Isian Singkat</option>
                    <option value="ordering">Pengurutan</option>
                    <option value="essay">Esai</option>
                </select>
                <div className="flex gap-2">
                    <select
                        value={diff}
                        onChange={(e) => setDiff(e.target.value)}
                        className="flex-1 rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                    >
                        <option value="">Kesulitan</option>
                        <option value="mudah">Mudah</option>
                        <option value="sedang">Sedang</option>
                        <option value="sulit">Sulit</option>
                    </select>
                    <button
                        type="submit"
                        className="rounded-full bg-[#0E4D45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3E38]"
                    >
                        Filter
                    </button>
                </div>
            </form>

            <div className="card-surface overflow-hidden">
                <div className="flex items-center justify-between border-b border-[#EEF2EF] px-5 py-3.5 text-xs text-slate-500">
                    <span>
                        Menampilkan <strong className="text-[#112420] tabular-nums">{questions.length}</strong> soal aktif.
                    </span>
                    <span>Semua soal otomatis diacak posisinya saat pembuatan Paket A / Paket B.</span>
                </div>
                <div className="overflow-x-auto">
                    <table className="min-w-full divide-y divide-[#EEF2EF] text-sm">
                        <thead className="bg-[#FAFBF9] text-left text-xs font-semibold text-slate-500">
                            <tr>
                                <th className="px-5 py-3.5">Soal &amp; Topik</th>
                                <th className="px-4 py-3.5">Tipe</th>
                                <th className="px-4 py-3.5">Kesulitan</th>
                                <th className="px-4 py-3.5">Bobot</th>
                                <th className="px-5 py-3.5 text-right">Aksi</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F0F4F2]">
                            {questions.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="px-5 py-10 text-center text-sm text-slate-500">
                                        Tidak ada soal sesuai filter.
                                    </td>
                                </tr>
                            ) : (
                                questions.map((item) => (
                                    <tr key={item.id} className="hover:bg-[#F5F6F1]/70">
                                        <td className="max-w-xl px-5 py-3.5">
                                            <div className="flex items-center gap-2 text-[11px] text-slate-500">
                                                <span className="font-mono font-semibold text-[#0E4D45]">
                                                    {item.course_code}
                                                </span>
                                                {item.topic && <span>· {item.topic}</span>}
                                                {hasMedia(item.media_ids) && (
                                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#ECF2F0] px-2 py-0.5 text-[10px] font-semibold text-[#0E4D45]">
                                                        <ImageIcon className="h-3 w-3" />
                                                        Gambar
                                                    </span>
                                                )}
                                            </div>
                                            <p className="mt-1 line-clamp-2 text-xs font-medium text-[#112420]">
                                                {item.stem_html}
                                            </p>
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <span className="rounded-full bg-[#ECF2F0] px-3 py-1 text-[11px] font-semibold text-[#0E4D45] whitespace-nowrap">
                                                {item.type_label}
                                            </span>
                                        </td>
                                        <td className="px-4 py-3.5">
                                            <StatusBadge status={item.difficulty} />
                                        </td>
                                        <td className="px-4 py-3.5 text-xs font-bold text-[#112420] tabular-nums">
                                            {item.default_points} pt
                                        </td>
                                        <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                            <div className="inline-flex items-center gap-1.5">
                                                <Link
                                                    href={`/questions/${item.id}/edit`}
                                                    className="inline-flex items-center gap-1 rounded-full border border-[#DCE4E0] px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-[#ECF2F0] hover:text-[#0E4D45]"
                                                >
                                                    <Pencil className="h-3 w-3" />
                                                    Ubah
                                                </Link>
                                                <button
                                                    type="button"
                                                    onClick={() => setDeleteTarget(item)}
                                                    className="inline-flex items-center gap-1 rounded-full border border-red-200 px-3 py-1 text-xs font-semibold text-red-700 hover:bg-red-50"
                                                >
                                                    <Trash2 className="h-3 w-3" />
                                                    Hapus
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <ConfirmModal
                open={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={confirmDelete}
                processing={deleting}
                title="Hapus Soal dari Bank Soal?"
                message={`Anda yakin ingin menonaktifkan soal "${deleteTarget?.stem_html.slice(0, 90) ?? ''}"? Soal pada ujian yang sudah berlangsung tetap aman karena tersimpan sebagai snapshot.`}
                confirmLabel="Ya, Hapus Soal"
            />
        </AppLayout>
    );
}
