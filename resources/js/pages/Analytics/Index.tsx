import { Link, router } from '@inertiajs/react';
import {
    Award,
    BarChart3,
    Clock,
    Download,
    Eye,
    Search,
    TrendingUp,
    Users,
} from 'lucide-react';
import { type FormEvent, useState } from 'react';

import {
    ExamTrendChart,
    GroupComparisonBars,
    ItemDifficultyChart,
    ScoreHistogramChart,
    type ExamTrendPoint,
    type GroupComparison,
    type HistogramBucket,
    type ItemAnalysisRow,
} from '../../components/AnalyticsCharts';
import { PackageBadge, StatusBadge } from '../../components/StatusBadge';
import { AppLayout } from '../../layouts/AppLayout';

interface IndividualRow {
    attempt_id: number;
    exam_id: number;
    exam_title: string;
    nim: string;
    nama_lengkap: string;
    class_code: string;
    package_code: string;
    package_label: string;
    status: string;
    duration_mins: number;
    auto_score: number;
    manual_score: number;
    final_score: number | null;
    grade_letter: string;
    is_passed: boolean | null;
    tab_violations_count: number;
}

interface AnalyticsData {
    kpi: {
        total_enrolled: number;
        total_submitted: number;
        total_graded: number;
        pending_essay: number;
        in_progress: number;
        average_score: number;
        median_score: number;
        highest_score: number;
        lowest_score: number;
        pass_rate: number;
        passed_count: number;
        failed_count: number;
        avg_duration_mins: number;
    };
    histogram: HistogramBucket[];
    class_comparisons: GroupComparison[];
    package_comparisons: GroupComparison[];
    item_analysis: ItemAnalysisRow[];
    exam_trends: ExamTrendPoint[];
    individuals: IndividualRow[];
}

interface Props {
    analytics: AnalyticsData;
    exams: { id: number; title: string; course_code: string; package_count: number }[];
    classes: { id: number; code: string; name: string }[];
    filters: { exam_id: number; class_id: number; package_code: string; status: string; q: string };
}

export default function AnalyticsIndex({ analytics, exams, classes, filters }: Props) {
    const [tab, setTab] = useState<'grafik' | 'individu'>('grafik');
    const [examID, setExamID] = useState(filters.exam_id ? String(filters.exam_id) : '');
    const [classID, setClassID] = useState(filters.class_id ? String(filters.class_id) : '');
    const [packageCode, setPackageCode] = useState(filters.package_code ?? '');
    const [status, setStatus] = useState(filters.status ?? '');
    const [q, setQ] = useState(filters.q ?? '');

    function applyFilter(e?: FormEvent) {
        e?.preventDefault();
        router.get(
            '/analytics',
            {
                exam_id: examID || undefined,
                class_id: classID || undefined,
                package_code: packageCode || undefined,
                status: status || undefined,
                q: q || undefined,
            },
            { preserveState: true, replace: true },
        );
    }

    const exportParams = new URLSearchParams();
    if (examID) exportParams.set('exam_id', examID);
    if (classID) exportParams.set('class_id', classID);
    if (packageCode) exportParams.set('package_code', packageCode);
    if (status) exportParams.set('status', status);
    if (q) exportParams.set('q', q);

    const kpi = analytics.kpi;
    const totalStatusBar =
        kpi.passed_count + kpi.failed_count + kpi.pending_essay + kpi.in_progress;

    return (
        <AppLayout
            heroEyebrow="Superadmin & Dosen · Evaluasi Akademik"
            heroTitle="Analitik Nilai Per Grafik & Per Individu"
            heroActions={
                <>
                    <div className="inline-flex rounded-full border border-white/20 bg-white/10 p-1">
                        <button
                            type="button"
                            onClick={() => setTab('grafik')}
                            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                                tab === 'grafik' ? 'bg-white text-[#0E4D45]' : 'text-white/80 hover:text-white'
                            }`}
                        >
                            <BarChart3 className="h-3.5 w-3.5" />
                            Per Grafik
                        </button>
                        <button
                            type="button"
                            onClick={() => setTab('individu')}
                            className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold transition-all ${
                                tab === 'individu' ? 'bg-white text-[#0E4D45]' : 'text-white/80 hover:text-white'
                            }`}
                        >
                            <Users className="h-3.5 w-3.5" />
                            Per Individu ({analytics.individuals.length})
                        </button>
                    </div>
                    <a
                        href={`/analytics/export?${exportParams.toString()}`}
                        className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                    >
                        <Download className="h-3.5 w-3.5" />
                        Export Excel (.xlsx)
                    </a>
                </>
            }
        >
            {/* 5 Floating KPI Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
                {[
                    {
                        label: 'Peserta Mengumpulkan',
                        val: `${kpi.total_submitted}/${kpi.total_enrolled}`,
                        chip: `${kpi.in_progress} aktif`,
                        icon: Users,
                    },
                    {
                        label: 'Rata-rata Nilai (Mean)',
                        val: kpi.average_score.toFixed(1),
                        chip: `Median ${kpi.median_score.toFixed(1)}`,
                        icon: BarChart3,
                    },
                    {
                        label: 'Tertinggi / Terendah',
                        val: `${kpi.highest_score.toFixed(0)} / ${kpi.lowest_score.toFixed(0)}`,
                        chip: 'Rentang',
                        icon: TrendingUp,
                    },
                    {
                        label: 'Tingkat Kelulusan',
                        val: `${kpi.pass_rate.toFixed(1)}%`,
                        chip: `${kpi.passed_count} Lulus`,
                        icon: Award,
                    },
                    {
                        label: 'Rata-rata Durasi',
                        val: `${kpi.avg_duration_mins.toFixed(0)} mnt`,
                        chip: `${kpi.pending_essay} esai`,
                        icon: Clock,
                    },
                ].map((c, idx) => {
                    const Icon = c.icon;
                    return (
                        <div
                            key={c.label}
                            className={`card-surface animate-card stagger-${idx + 1} flex flex-col justify-between p-5`}
                        >
                            <div className="flex items-center justify-between">
                                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#ECF2F0] text-[#0E4D45]">
                                    <Icon className="h-[18px] w-[18px]" />
                                </span>
                                <span className="rounded-full bg-[#ECF2F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0E4D45] tabular-nums">
                                    {c.chip}
                                </span>
                            </div>
                            <div className="mt-4">
                                <div className="text-[26px] leading-none font-bold text-[#112420] tabular-nums">
                                    {c.val}
                                </div>
                                <p className="mt-2 text-xs font-medium text-slate-500">{c.label}</p>
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Filter Bar */}
            <form
                onSubmit={applyFilter}
                className="card-surface mt-5 grid grid-cols-1 gap-3 p-4 sm:grid-cols-2 lg:grid-cols-6"
            >
                <select
                    value={examID}
                    onChange={(e) => setExamID(e.target.value)}
                    className="rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-xs font-semibold lg:col-span-2"
                >
                    <option value="">Semua Ujian</option>
                    {exams.map((ex) => (
                        <option key={ex.id} value={ex.id}>
                            [{ex.course_code}] {ex.title}
                        </option>
                    ))}
                </select>
                <select
                    value={classID}
                    onChange={(e) => setClassID(e.target.value)}
                    className="rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-xs"
                >
                    <option value="">Semua Kelas</option>
                    {classes.map((c) => (
                        <option key={c.id} value={c.id}>
                            {c.code} — {c.name}
                        </option>
                    ))}
                </select>
                <select
                    value={packageCode}
                    onChange={(e) => setPackageCode(e.target.value)}
                    className="rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-xs"
                >
                    <option value="">Semua Paket</option>
                    <option value="A">Paket A</option>
                    <option value="B">Paket B</option>
                    <option value="C">Paket C</option>
                    <option value="D">Paket D</option>
                    <option value="E">Paket E</option>
                </select>
                <div className="relative">
                    <Search className="pointer-events-none absolute top-2.5 left-3 h-3.5 w-3.5 text-slate-400" />
                    <input
                        type="text"
                        value={q}
                        onChange={(e) => setQ(e.target.value)}
                        placeholder="Cari NIM / Nama..."
                        className="w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] py-2 pr-3 pl-8 text-xs"
                    />
                </div>
                <div className="flex gap-2">
                    <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value)}
                        className="flex-1 rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-2.5 py-2 text-xs"
                    >
                        <option value="">Semua Status</option>
                        <option value="passed">Lulus</option>
                        <option value="failed">Tidak Lulus</option>
                        <option value="grading_pending">Koreksi Esai</option>
                    </select>
                    <button
                        type="submit"
                        className="rounded-full bg-[#0E4D45] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3E38]"
                    >
                        Terapkan
                    </button>
                </div>
            </form>

            {tab === 'grafik' ? (
                <div className="mt-5 space-y-5">
                    {/* Row 1: Histogram + Composition Segmented Bar */}
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                        <section className="card-surface p-6 lg:col-span-6">
                            <h2 className="text-[15px] font-semibold text-[#112420]">
                                1. Histogram Distribusi Nilai &amp; Predikat (A–E)
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-500">
                                Sebaran jumlah mahasiswa pada setiap rentang nilai akhir.
                            </p>
                            <div className="mt-3">
                                <ScoreHistogramChart buckets={analytics.histogram} />
                            </div>
                        </section>

                        <section className="card-surface flex flex-col justify-between p-6 lg:col-span-6">
                            <div>
                                <h2 className="text-[15px] font-semibold text-[#112420]">
                                    2. Komposisi Kelulusan &amp; Status Pengerjaan
                                </h2>
                                <p className="mt-0.5 text-xs text-slate-500">
                                    Proporsi peserta berdasarkan hasil akhir dan antrean koreksi esai.
                                </p>
                                <div className="mt-5 flex h-7 w-full gap-1 overflow-hidden rounded-xl bg-[#ECF2F0] p-1">
                                    {totalStatusBar === 0 ? (
                                        <div className="h-full w-full rounded bg-[#D5E6E3]" />
                                    ) : (
                                        [
                                            { label: 'Lulus', val: kpi.passed_count, color: '#0E4D45' },
                                            { label: 'Tidak Lulus', val: kpi.failed_count, color: '#DC2626' },
                                            { label: 'Koreksi Esai', val: kpi.pending_essay, color: '#F6D87A' },
                                            { label: 'Sedang Ujian', val: kpi.in_progress, color: '#73ABA3' },
                                        ]
                                            .filter((s) => s.val > 0)
                                            .map((s) => (
                                                <div
                                                    key={s.label}
                                                    title={`${s.label}: ${s.val}`}
                                                    style={{
                                                        width: `${Math.max((s.val / totalStatusBar) * 100, 8)}%`,
                                                        backgroundColor: s.color,
                                                    }}
                                                    className="h-full rounded-lg transition-all"
                                                />
                                            ))
                                    )}
                                </div>
                                <div className="mt-4 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                                    <div className="rounded-xl bg-[#ECF2F0] p-3">
                                        <p className="text-slate-500">Lulus</p>
                                        <p className="mt-1 text-lg font-bold text-[#0E4D45] tabular-nums">
                                            {kpi.passed_count}
                                        </p>
                                    </div>
                                    <div className="rounded-xl bg-red-50 p-3">
                                        <p className="text-slate-500">Tidak Lulus</p>
                                        <p className="mt-1 text-lg font-bold text-red-700 tabular-nums">
                                            {kpi.failed_count}
                                        </p>
                                    </div>
                                    <div className="rounded-xl bg-[#FDF6DC] p-3">
                                        <p className="text-slate-500">Koreksi Esai</p>
                                        <p className="mt-1 text-lg font-bold text-[#4A3A08] tabular-nums">
                                            {kpi.pending_essay}
                                        </p>
                                    </div>
                                    <div className="rounded-xl bg-[#F5F6F1] p-3">
                                        <p className="text-slate-500">Sedang Ujian</p>
                                        <p className="mt-1 text-lg font-bold text-slate-700 tabular-nums">
                                            {kpi.in_progress}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </section>
                    </div>

                    {/* Row 2: Class Comparison + Package A vs B Comparison */}
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                        <section className="card-surface p-6 lg:col-span-7">
                            <h2 className="text-[15px] font-semibold text-[#112420]">
                                3. Perbandingan Rata-rata &amp; Kelulusan Antar Kelas
                            </h2>
                            <div className="mt-4">
                                <GroupComparisonBars items={analytics.class_comparisons} />
                            </div>
                        </section>

                        <section className="card-surface p-6 lg:col-span-5">
                            <div className="flex items-center justify-between">
                                <h2 className="text-[15px] font-semibold text-[#112420]">
                                    4. Perbandingan Kesetaraan Paket (A vs B)
                                </h2>
                                <span className="rounded-full bg-[#ECF2F0] px-2.5 py-0.5 text-[11px] font-semibold text-[#0E4D45]">
                                    Fairness Check
                                </span>
                            </div>
                            <div className="mt-4">
                                <GroupComparisonBars
                                    items={analytics.package_comparisons}
                                    emptyText="Belum ada data lintas paket."
                                />
                            </div>
                        </section>
                    </div>

                    {/* Row 3: Item Analysis (1-50 Canonical Cross-Package) + Trend */}
                    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                        <section className="card-surface p-6 lg:col-span-7">
                            <div className="flex items-center justify-between">
                                <div>
                                    <h2 className="text-[15px] font-semibold text-[#112420]">
                                        5. Analisis Butir Soal Lintas Paket (No. 1–{analytics.item_analysis.length || 50})
                                    </h2>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        Persentase benar per soal kanonis (teragregasi akurat meski posisi berbeda di Paket A &amp; B).
                                    </p>
                                </div>
                            </div>
                            <div className="mt-4">
                                <ItemDifficultyChart items={analytics.item_analysis} />
                            </div>
                        </section>

                        <section className="card-surface p-6 lg:col-span-5">
                            <h2 className="text-[15px] font-semibold text-[#112420]">
                                6. Tren Rata-rata Nilai Lintas Ujian
                            </h2>
                            <p className="mt-0.5 text-xs text-slate-500">
                                Garis putus kuning menunjukkan standar KKM 70.
                            </p>
                            <div className="mt-4">
                                <ExamTrendChart points={analytics.exam_trends} />
                            </div>
                        </section>
                    </div>
                </div>
            ) : (
                /* Mode 2: Per Individu Leaderboard Table */
                <div className="card-surface animate-card mt-5 overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="min-w-full divide-y divide-[#EEF2EF] text-sm">
                            <thead className="bg-[#FAFBF9] text-left text-xs font-semibold text-slate-500">
                                <tr>
                                    <th className="px-4 py-3.5">#</th>
                                    <th className="px-4 py-3.5">Mahasiswa</th>
                                    <th className="px-4 py-3.5">Kelas &amp; Paket</th>
                                    <th className="px-4 py-3.5">Durasi</th>
                                    <th className="px-4 py-3.5">Objektif / Esai</th>
                                    <th className="px-4 py-3.5">Nilai Akhir</th>
                                    <th className="px-4 py-3.5">Status</th>
                                    <th className="px-4 py-3.5">Tab</th>
                                    <th className="px-5 py-3.5 text-right">Detail</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F0F4F2]">
                                {analytics.individuals.length === 0 ? (
                                    <tr>
                                        <td colSpan={9} className="px-5 py-10 text-center text-sm text-slate-500">
                                            Belum ada data nilai individu untuk filter ini.
                                        </td>
                                    </tr>
                                ) : (
                                    analytics.individuals.map((row, idx) => (
                                        <tr key={row.attempt_id} className="hover:bg-[#F5F6F1]/70">
                                            <td className="px-4 py-3.5 text-xs font-bold text-slate-400 tabular-nums">
                                                {idx + 1}
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <div className="font-semibold text-[#112420]">{row.nama_lengkap}</div>
                                                <div className="font-mono text-xs text-slate-500">
                                                    {row.nim} · {row.exam_title}
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="font-mono text-xs text-slate-600">{row.class_code}</span>
                                                    <PackageBadge label={row.package_label} />
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums">
                                                {row.duration_mins.toFixed(0)} mnt
                                            </td>
                                            <td className="px-4 py-3.5 text-xs text-slate-600 tabular-nums">
                                                {row.auto_score.toFixed(1)} / {row.manual_score.toFixed(1)}
                                            </td>
                                            <td className="px-4 py-3.5">
                                                <div className="flex items-center gap-1.5">
                                                    <span className="text-base font-bold text-[#0E4D45] tabular-nums">
                                                        {row.final_score !== null ? row.final_score.toFixed(1) : '-'}
                                                    </span>
                                                    <span className="rounded-full bg-[#ECF2F0] px-2 py-0.5 text-[10px] font-bold text-[#0E4D45]">
                                                        {row.grade_letter}
                                                    </span>
                                                </div>
                                            </td>
                                            <td className="px-4 py-3.5">
                                                {row.is_passed !== null ? (
                                                    <StatusBadge status={row.is_passed ? 'lulus' : 'tidak_lulus'} />
                                                ) : (
                                                    <StatusBadge status={row.status} />
                                                )}
                                            </td>
                                            <td className="px-4 py-3.5 text-xs font-semibold text-slate-600 tabular-nums">
                                                {row.tab_violations_count}x
                                            </td>
                                            <td className="px-5 py-3.5 text-right whitespace-nowrap">
                                                <Link
                                                    href={`/analytics/attempts/${row.attempt_id}`}
                                                    className="inline-flex items-center gap-1 rounded-full bg-[#0E4D45] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#0B3E38]"
                                                >
                                                    <Eye className="h-3.5 w-3.5" />
                                                    Lembar Jawaban
                                                </Link>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </AppLayout>
    );
}
