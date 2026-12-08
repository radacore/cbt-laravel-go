import { Link, usePage } from '@inertiajs/react';
import {
    ArrowUpRight,
    BarChart3,
    Calendar,
    ClipboardCheck,
    Clock,
    FileQuestion,
    GraduationCap,
    Layers,
    Lock,
    PenTool,
    Play,
    Plus,
    Upload,
    Users,
} from 'lucide-react';

import {
    GroupComparisonBars,
    ScoreHistogramChart,
    type GroupComparison,
    type HistogramBucket,
} from '../components/AnalyticsCharts';
import { PackageBadge, StatusBadge } from '../components/StatusBadge';
import { AppLayout } from '../layouts/AppLayout';
import { formatDateTimeID, type SharedPageProps } from '../types/app';

interface ExamCard {
    id: number;
    title: string;
    course_name: string;
    exam_type: string;
    status: string;
    starts_at: string;
    ends_at: string;
    duration_minutes: number;
    min_submit_minutes: number;
    package_count: number;
    question_count: number;
    attempt_count: number;
    attempt_status: string | null;
    attempt_id: number | null;
    final_score: number | null;
    package_label: string | null;
}

interface RecentAttempt {
    attempt_id: number;
    exam_title: string;
    nim: string;
    nama_lengkap: string;
    class_code: string;
    package_label: string;
    status: string;
    final_score: number | null;
    grade_letter: string;
}

interface Props {
    stats: Record<string, number>;
    recentExams?: ExamCard[];
    recentAttempts?: RecentAttempt[];
    classComparisons?: GroupComparison[];
    packageComparisons?: GroupComparison[];
    histogram?: HistogramBucket[];
    studentExams?: ExamCard[];
}

export default function Dashboard({
    stats,
    recentExams = [],
    recentAttempts = [],
    classComparisons = [],
    packageComparisons = [],
    histogram = [],
    studentExams = [],
}: Props) {
    const { auth } = usePage<SharedPageProps>().props;
    const user = auth.user;
    const role = user?.role ?? 'mahasiswa';

    if (role === 'mahasiswa') {
        return (
            <AppLayout
                heroEyebrow={`Mahasiswa · ${user?.username ?? ''} · ${user?.class_code ?? 'Belum ada kelas'}`}
                heroTitle={`Selamat Datang, ${user?.nama_lengkap ?? 'Mahasiswa'}`}
                heroActions={
                    <Link
                        href="/student/exams"
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                    >
                        <ClipboardCheck className="h-3.5 w-3.5" />
                        Lihat Semua Ujian
                    </Link>
                }
            >
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    {[
                        { label: 'Total Ujian Kelas', val: stats.total_exams ?? 0, chip: 'Terjadwal', icon: ClipboardCheck },
                        { label: 'Belum Dikerjakan', val: stats.pending_exams ?? 0, chip: 'Siap', icon: Clock },
                        { label: 'Sudah Selesai', val: stats.completed ?? 0, chip: 'Terkumpul', icon: GraduationCap },
                        {
                            label: 'Rata-rata Nilai Anda',
                            val: (stats.average_score ?? 0).toFixed(1),
                            chip: 'Skala 100',
                            icon: BarChart3,
                        },
                    ].map((kpi, idx) => {
                        const Icon = kpi.icon;
                        return (
                            <div
                                key={kpi.label}
                                className={`card-surface animate-card stagger-${idx + 1} flex flex-col justify-between p-5`}
                            >
                                <div className="flex items-center justify-between">
                                    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECF2F0] text-[#0E4D45]">
                                        <Icon className="h-[18px] w-[18px]" />
                                    </span>
                                    <span className="rounded-full bg-[#ECF2F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0E4D45]">
                                        {kpi.chip}
                                    </span>
                                </div>
                                <div className="mt-4">
                                    <div className="text-[28px] leading-none font-bold tracking-tight text-[#112420] tabular-nums">
                                        {kpi.val}
                                    </div>
                                    <p className="mt-2 text-xs font-medium text-slate-500">{kpi.label}</p>
                                </div>
                            </div>
                        );
                    })}
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2">
                    {studentExams.length === 0 ? (
                        <div className="card-surface col-span-full p-10 text-center text-sm text-slate-500">
                            Belum ada ujian yang dijadwalkan untuk kelas Anda saat ini.
                        </div>
                    ) : (
                        studentExams.map((ex) => (
                            <div
                                key={ex.id}
                                className="card-surface animate-card stagger-2 flex flex-col justify-between p-6"
                            >
                                <div>
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <span className="rounded-full bg-[#ECF2F0] px-3 py-1 text-[11px] font-semibold text-[#0E4D45]">
                                            {ex.course_name}
                                        </span>
                                        <div className="flex items-center gap-1.5">
                                            {ex.package_label && <PackageBadge label={ex.package_label} />}
                                            <StatusBadge status={ex.attempt_status ?? ex.status} />
                                        </div>
                                    </div>
                                    <h2 className="mt-3 text-lg font-bold text-[#112420]">{ex.title}</h2>
                                    <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                                        <span className="inline-flex items-center gap-1">
                                            <FileQuestion className="h-3.5 w-3.5 text-[#0E4D45]" />
                                            {ex.question_count} Soal
                                        </span>
                                        <span className="inline-flex items-center gap-1">
                                            <Clock className="h-3.5 w-3.5 text-[#0E4D45]" />
                                            {ex.duration_minutes} Menit
                                        </span>
                                        {ex.min_submit_minutes > 0 && (
                                            <span className="inline-flex items-center gap-1 rounded-full bg-[#FDF6DC] px-2.5 py-0.5 text-[11px] font-semibold text-[#4A3A08]">
                                                <Lock className="h-3 w-3" />
                                                Kunci Submit: Min. {ex.min_submit_minutes} mnt
                                            </span>
                                        )}
                                    </div>
                                    <p className="mt-2 text-[11px] text-slate-400">
                                        Jadwal: {formatDateTimeID(ex.starts_at)} s.d. {formatDateTimeID(ex.ends_at)}
                                    </p>
                                </div>

                                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                                    {ex.final_score !== null ? (
                                        <div className="text-xs text-slate-600">
                                            Nilai Akhir:{' '}
                                            <strong className="text-base text-[#0E4D45] tabular-nums">
                                                {ex.final_score.toFixed(1)}
                                            </strong>
                                        </div>
                                    ) : (
                                        <span className="text-xs text-slate-500">
                                            {ex.package_count > 1
                                                ? `Sistem ${ex.package_count} Paket Otomatis (A–${String.fromCharCode(64 + ex.package_count)})`
                                                : 'Paket Tunggal'}
                                        </span>
                                    )}

                                    {ex.attempt_id && ex.attempt_status === 'in_progress' ? (
                                        <Link
                                            href={`/attempts/${ex.attempt_id}`}
                                            className="inline-flex items-center gap-1.5 rounded-full bg-[#F6D87A] px-4 py-2 text-xs font-bold text-[#3B2E06] hover:bg-[#eec959]"
                                        >
                                            <Play className="h-3.5 w-3.5" />
                                            Lanjutkan Ujian
                                        </Link>
                                    ) : ex.attempt_id ? (
                                        <Link
                                            href={`/attempts/${ex.attempt_id}/result`}
                                            className="inline-flex items-center gap-1.5 rounded-full border border-[#DCE4E0] px-4 py-2 text-xs font-semibold text-[#0E4D45] hover:bg-[#ECF2F0]"
                                        >
                                            Lihat Hasil
                                        </Link>
                                    ) : (
                                        <Link
                                            href={`/student/exams/${ex.id}`}
                                            className="inline-flex items-center gap-1.5 rounded-full bg-[#0E4D45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3E38]"
                                        >
                                            <Play className="h-3.5 w-3.5" />
                                            Masuk Ruang Ujian
                                        </Link>
                                    )}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </AppLayout>
        );
    }

    return (
        <AppLayout
            heroEyebrow="Selamat Datang,"
            heroTitle={user?.nama_lengkap ?? 'Pengelola CBT'}
            heroActions={
                <>
                    <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/8 px-4 py-2 text-xs font-medium text-white">
                        <Calendar className="h-3.5 w-3.5 text-white/80" />
                        <span>Semester Ganjil 2026/2027</span>
                    </div>
                    {role === 'superadmin' && (
                        <Link
                            href="/students/import"
                            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/12 px-4 py-2.5 text-xs font-semibold text-white hover:bg-white/20"
                        >
                            <Upload className="h-3.5 w-3.5" />
                            Import Mahasiswa .xlsx
                        </Link>
                    )}
                    <Link
                        href="/exams/create"
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                    >
                        <Plus className="h-3.5 w-3.5" />
                        Buat Ujian &amp; Paket A/B
                    </Link>
                </>
            }
        >
            {/* Row 1: 5 Floating Bento KPI Cards matching risalah-dprd */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                <Link
                    href="/classes"
                    className="card-surface animate-card stagger-1 group flex flex-col justify-between p-5 transition-transform hover:-translate-y-0.5"
                >
                    <div className="flex items-center justify-between">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECF2F0] text-[#0E4D45]">
                            <Users className="h-[18px] w-[18px]" />
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E7ECE9] text-slate-500 group-hover:border-[#0E4D45] group-hover:text-[#0E4D45]">
                            <ArrowUpRight className="h-4 w-4" />
                        </span>
                    </div>
                    <div className="mt-4">
                        <div className="flex items-center gap-2">
                            <span className="text-[28px] leading-none font-bold text-[#112420] tabular-nums">
                                {stats.total_students ?? 0}
                            </span>
                            <span className="rounded-full bg-[#0E4D45] px-2.5 py-0.5 text-[11px] font-semibold text-white tabular-nums">
                                {stats.total_classes ?? 0} Kelas
                            </span>
                        </div>
                        <p className="mt-2 text-xs font-medium text-slate-500">Total Mahasiswa Aktif</p>
                    </div>
                </Link>

                <Link
                    href="/questions"
                    className="card-surface animate-card stagger-2 group flex flex-col justify-between p-5 transition-transform hover:-translate-y-0.5"
                >
                    <div className="flex items-center justify-between">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECF2F0] text-[#0E4D45]">
                            <FileQuestion className="h-[18px] w-[18px]" />
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E7ECE9] text-slate-500 group-hover:border-[#0E4D45] group-hover:text-[#0E4D45]">
                            <ArrowUpRight className="h-4 w-4" />
                        </span>
                    </div>
                    <div className="mt-4">
                        <div className="flex items-center gap-2">
                            <span className="text-[28px] leading-none font-bold text-[#112420] tabular-nums">
                                {stats.total_questions ?? 0}
                            </span>
                            <span className="rounded-full bg-[#ECF2F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0E4D45]">
                                7 Tipe
                            </span>
                        </div>
                        <p className="mt-2 text-xs font-medium text-slate-500">Bank Soal Siap Pakai</p>
                    </div>
                </Link>

                <Link
                    href="/exams"
                    className="card-surface animate-card stagger-3 group flex flex-col justify-between p-5 transition-transform hover:-translate-y-0.5"
                >
                    <div className="flex items-center justify-between">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECF2F0] text-[#0E4D45]">
                            <Layers className="h-[18px] w-[18px]" />
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E7ECE9] text-slate-500 group-hover:border-[#0E4D45] group-hover:text-[#0E4D45]">
                            <ArrowUpRight className="h-4 w-4" />
                        </span>
                    </div>
                    <div className="mt-4">
                        <div className="flex items-center gap-2">
                            <span className="text-[28px] leading-none font-bold text-[#112420] tabular-nums">
                                {stats.total_exams ?? 0}
                            </span>
                            <span className="rounded-full bg-[#0E4D45] px-2.5 py-0.5 text-[11px] font-semibold text-white">
                                Auto Paket
                            </span>
                        </div>
                        <p className="mt-2 text-xs font-medium text-slate-500">Paket Ujian Terjadwal</p>
                    </div>
                </Link>

                <Link
                    href="/grading"
                    className="card-surface animate-card stagger-4 group flex flex-col justify-between p-5 transition-transform hover:-translate-y-0.5"
                >
                    <div className="flex items-center justify-between">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECF2F0] text-[#0E4D45]">
                            <PenTool className="h-[18px] w-[18px]" />
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E7ECE9] text-slate-500 group-hover:border-[#0E4D45] group-hover:text-[#0E4D45]">
                            <ArrowUpRight className="h-4 w-4" />
                        </span>
                    </div>
                    <div className="mt-4">
                        <div className="flex items-center gap-2">
                            <span className="text-[28px] leading-none font-bold text-[#112420] tabular-nums">
                                {stats.pending_essays ?? 0}
                            </span>
                            <span className="rounded-full bg-[#F6D87A] px-2.5 py-0.5 text-[11px] font-semibold text-[#3B2E06]">
                                Esai
                            </span>
                        </div>
                        <p className="mt-2 text-xs font-medium text-slate-500">Menunggu Koreksi Esai</p>
                    </div>
                </Link>

                <Link
                    href="/analytics"
                    className="card-surface animate-card stagger-5 group flex flex-col justify-between p-5 transition-transform hover:-translate-y-0.5"
                >
                    <div className="flex items-center justify-between">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECF2F0] text-[#0E4D45]">
                            <BarChart3 className="h-[18px] w-[18px]" />
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E7ECE9] text-slate-500 group-hover:border-[#0E4D45] group-hover:text-[#0E4D45]">
                            <ArrowUpRight className="h-4 w-4" />
                        </span>
                    </div>
                    <div className="mt-4">
                        <div className="flex items-center gap-2">
                            <span className="text-[28px] leading-none font-bold text-[#112420] tabular-nums">
                                {(stats.average_score ?? 0).toFixed(1)}
                            </span>
                            <span className="rounded-full bg-[#ECF2F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0E4D45] tabular-nums">
                                {(stats.pass_rate ?? 0).toFixed(0)}% Lulus
                            </span>
                        </div>
                        <p className="mt-2 text-xs font-medium text-slate-500">Rata-rata Nilai Ujian</p>
                    </div>
                </Link>
            </div>

            {/* Row 2: 3-Column Bento Grid */}
            <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
                <section className="card-surface animate-card stagger-3 flex flex-col p-5 lg:col-span-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-[15px] font-semibold text-[#112420]">Ujian &amp; Paket Aktif</h2>
                        <Link href="/exams" className="text-xs font-semibold text-[#0E4D45] hover:underline">
                            Semua
                        </Link>
                    </div>
                    <div className="mt-4 flex-1 space-y-2.5">
                        {recentExams.length === 0 ? (
                            <div className="rounded-2xl bg-[#F5F6F1] px-4 py-8 text-center text-xs text-slate-500">
                                Belum ada ujian yang dibuat.
                            </div>
                        ) : (
                            recentExams.slice(0, 4).map((ex) => (
                                <Link
                                    key={ex.id}
                                    href={`/exams/${ex.id}/packages`}
                                    className="flex items-center justify-between gap-3 rounded-2xl p-2.5 transition-colors hover:bg-[#F5F6F1]"
                                >
                                    <div className="min-w-0">
                                        <p className="truncate text-[13px] font-semibold text-[#112420]">
                                            {ex.title}
                                        </p>
                                        <p className="truncate text-[11px] text-slate-500">
                                            {ex.question_count} Soal · {ex.duration_minutes} mnt · {ex.package_count} Paket
                                        </p>
                                    </div>
                                    <StatusBadge status={ex.status} />
                                </Link>
                            ))
                        )}
                    </div>
                </section>

                <section className="card-surface animate-card stagger-4 flex flex-col p-5 lg:col-span-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-[15px] font-semibold text-[#112420]">Distribusi Nilai</h2>
                        <Link href="/analytics" className="text-xs font-semibold text-[#0E4D45] hover:underline">
                            Analitik Lengkap
                        </Link>
                    </div>
                    <div className="mt-2">
                        <ScoreHistogramChart buckets={histogram} />
                    </div>
                </section>

                <section className="card-surface animate-card stagger-5 flex flex-col p-5 lg:col-span-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-[15px] font-semibold text-[#112420]">
                            Kesetaraan Paket (A vs B)
                        </h2>
                        <span className="rounded-full bg-[#ECF2F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0E4D45]">
                            Fairness Check
                        </span>
                    </div>
                    <div className="mt-4">
                        <GroupComparisonBars
                            items={packageComparisons}
                            emptyText="Belum ada hasil nilai per paket."
                        />
                    </div>
                </section>
            </div>

            {/* Row 3: Class Comparison & Recent Student Scores */}
            <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
                <section className="card-surface animate-card stagger-5 p-5 lg:col-span-6">
                    <div className="flex items-center justify-between">
                        <h2 className="text-[15px] font-semibold text-[#112420]">
                            Perbandingan Rata-rata per Kelas
                        </h2>
                        <Link href="/analytics" className="text-xs font-semibold text-[#0E4D45] hover:underline">
                            Lihat Grafik
                        </Link>
                    </div>
                    <div className="mt-4">
                        <GroupComparisonBars
                            items={classComparisons}
                            emptyText="Belum ada data nilai antar kelas."
                        />
                    </div>
                </section>

                <section className="card-surface animate-card stagger-6 p-5 lg:col-span-6">
                    <div className="flex items-center justify-between">
                        <h2 className="text-[15px] font-semibold text-[#112420]">
                            Peringkat Nilai Mahasiswa Terbaru
                        </h2>
                        <Link
                            href="/analytics"
                            className="text-xs font-semibold text-[#0E4D45] hover:underline"
                        >
                            Lihat Per Individu
                        </Link>
                    </div>
                    <div className="mt-4 space-y-2">
                        {recentAttempts.length === 0 ? (
                            <div className="rounded-2xl bg-[#F5F6F1] px-4 py-8 text-center text-xs text-slate-500">
                                Belum ada mahasiswa yang menyelesaikan ujian.
                            </div>
                        ) : (
                            recentAttempts.map((a) => (
                                <Link
                                    key={a.attempt_id}
                                    href={`/analytics/attempts/${a.attempt_id}`}
                                    className="flex items-center justify-between gap-3 rounded-2xl px-3 py-2 transition-colors hover:bg-[#F5F6F1]"
                                >
                                    <div className="min-w-0">
                                        <p className="truncate text-xs font-semibold text-[#112420]">
                                            {a.nama_lengkap}{' '}
                                            <span className="font-mono font-normal text-slate-500">
                                                ({a.nim})
                                            </span>
                                        </p>
                                        <p className="truncate text-[11px] text-slate-500">
                                            {a.class_code} · {a.exam_title}
                                        </p>
                                    </div>
                                    <div className="flex shrink-0 items-center gap-2">
                                        <PackageBadge label={a.package_label} />
                                        <span className="min-w-[42px] text-right text-sm font-bold text-[#0E4D45] tabular-nums">
                                            {a.final_score !== null ? a.final_score.toFixed(1) : '-'}
                                        </span>
                                    </div>
                                </Link>
                            ))
                        )}
                    </div>
                </section>
            </div>
        </AppLayout>
    );
}
