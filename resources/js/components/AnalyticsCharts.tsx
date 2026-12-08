export interface HistogramBucket {
    label: string;
    grade: string;
    count: number;
}

export interface GroupComparison {
    key: string;
    label: string;
    participants: number;
    avg_score: number;
    median_score: number;
    max_score: number;
    pass_rate: number;
}

export interface ItemAnalysisRow {
    canonical_no: number;
    exam_question_id: number;
    question_type: string;
    type_label: string;
    topic: string;
    stem_preview: string;
    answered: number;
    correct_count: number;
    correct_rate: number;
    category: string;
}

export interface ExamTrendPoint {
    exam_id: number;
    title: string;
    exam_type: string;
    avg_score: number;
    pass_rate: number;
    participants: number;
}

const TEAL_BARS = ['#C8E0DC', '#9EC7C1', '#4A8980', '#155F56', '#0E4D45'];

export function ScoreHistogramChart({ buckets }: { buckets: HistogramBucket[] }) {
    const maxCount = Math.max(1, ...buckets.map((b) => b.count));

    return (
        <div className="space-y-4">
            <div className="grid h-48 grid-cols-5 items-end gap-3 pt-4">
                {buckets.map((b, idx) => {
                    const pct = Math.round((b.count / maxCount) * 100);
                    return (
                        <div key={b.grade} className="flex h-full flex-col items-center justify-end gap-1.5">
                            <span className="text-xs font-bold text-[#112420] tabular-nums">{b.count}</span>
                            <div className="flex w-full flex-1 items-end">
                                <div
                                    title={`${b.label} (Grade ${b.grade}): ${b.count} mahasiswa`}
                                    style={{
                                        height: `${Math.max(b.count > 0 ? 10 : 3, pct)}%`,
                                        backgroundColor: TEAL_BARS[idx % TEAL_BARS.length],
                                    }}
                                    className="w-full rounded-t-xl transition-all duration-500"
                                />
                            </div>
                            <div className="text-center leading-tight">
                                <div className="text-xs font-bold text-[#0E4D45]">{b.grade}</div>
                                <div className="text-[10px] text-slate-500 tabular-nums">{b.label}</div>
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export function GroupComparisonBars({
    items,
    emptyText = 'Belum ada data perbandingan.',
}: {
    items: GroupComparison[];
    emptyText?: string;
}) {
    if (items.length === 0) {
        return (
            <div className="rounded-2xl bg-[#F5F6F1] px-4 py-8 text-center text-xs text-slate-500">
                {emptyText}
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {items.map((item) => (
                <div key={item.key} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="truncate font-semibold text-[#112420]">{item.label}</span>
                        <span className="shrink-0 text-slate-500 tabular-nums">
                            Rata-rata <strong className="text-[#0E4D45]">{item.avg_score.toFixed(1)}</strong> ·
                            Median {item.median_score.toFixed(1)} · Lulus {item.pass_rate.toFixed(0)}% (
                            {item.participants} mhs)
                        </span>
                    </div>
                    <div className="grid grid-cols-1 gap-1">
                        <div className="h-3 w-full overflow-hidden rounded-full bg-[#ECF2F0]">
                            <div
                                className="h-full rounded-full bg-[#0E4D45] transition-all duration-500"
                                style={{ width: `${Math.min(100, item.avg_score)}%` }}
                            />
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F5F6F1]">
                            <div
                                className="h-full rounded-full bg-[#73ABA3] transition-all duration-500"
                                style={{ width: `${Math.min(100, item.pass_rate)}%` }}
                            />
                        </div>
                    </div>
                </div>
            ))}
            <div className="flex items-center gap-4 pt-1 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#0E4D45]" />
                    Rata-rata Nilai (0–100)
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-[#73ABA3]" />
                    Tingkat Kelulusan (%)
                </span>
            </div>
        </div>
    );
}

export function ItemDifficultyChart({ items }: { items: ItemAnalysisRow[] }) {
    if (items.length === 0) {
        return (
            <div className="rounded-2xl bg-[#F5F6F1] px-4 py-8 text-center text-xs text-slate-500">
                Pilih satu ujian pada filter untuk menampilkan analisis butir soal (1–50).
            </div>
        );
    }

    return (
        <div className="space-y-4">
            <div className="overflow-x-auto pb-2">
                <div
                    className="flex h-44 items-end gap-1.5"
                    style={{ minWidth: `${Math.max(460, items.length * 22)}px` }}
                >
                    {items.map((it) => {
                        const color =
                            it.correct_rate < 30
                                ? '#DC2626'
                                : it.correct_rate > 85
                                  ? '#73ABA3'
                                  : '#0E4D45';
                        return (
                            <div
                                key={it.exam_question_id}
                                className="group relative flex h-full flex-1 flex-col items-center justify-end"
                                title={`Soal #${it.canonical_no} (${it.type_label}) — Benar: ${it.correct_count}/${it.answered} (${it.correct_rate.toFixed(0)}%) · ${it.stem_preview}`}
                            >
                                <div className="flex w-full flex-1 items-end">
                                    <div
                                        style={{
                                            height: `${Math.max(6, it.correct_rate)}%`,
                                            backgroundColor: color,
                                        }}
                                        className="w-full rounded-t-md transition-opacity group-hover:opacity-80"
                                    />
                                </div>
                                <span className="mt-1 text-[9px] font-semibold text-slate-500 tabular-nums">
                                    {it.canonical_no}
                                </span>
                            </div>
                        );
                    })}
                </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#73ABA3]" />
                    Terlalu Mudah (&gt;85%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#0E4D45]" />
                    Ideal (30–85%)
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" />
                    Sangat Sulit (&lt;30%)
                </span>
            </div>
        </div>
    );
}

export function ExamTrendChart({ points }: { points: ExamTrendPoint[] }) {
    if (points.length === 0) {
        return (
            <div className="rounded-2xl bg-[#F5F6F1] px-4 py-8 text-center text-xs text-slate-500">
                Belum ada riwayat ujian untuk menampilkan tren nilai.
            </div>
        );
    }

    const width = 560;
    const height = 170;
    const padX = 32;
    const padY = 20;
    const plotW = width - padX * 2;
    const plotH = height - padY * 2;

    const coords = points.map((p, idx) => {
        const x =
            points.length === 1 ? padX + plotW / 2 : padX + (idx / (points.length - 1)) * plotW;
        const y = padY + (1 - Math.min(100, Math.max(0, p.avg_score)) / 100) * plotH;
        return { x, y, ...p };
    });

    const linePath = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x} ${c.y}`).join(' ');
    const areaPath =
        coords.length > 1
            ? `${linePath} L ${coords[coords.length - 1].x} ${height - padY} L ${coords[0].x} ${height - padY} Z`
            : '';

    return (
        <div>
            <svg viewBox={`0 0 ${width} ${height}`} className="h-44 w-full overflow-visible">
                {[0, 50, 70, 100].map((v) => {
                    const y = padY + (1 - v / 100) * plotH;
                    return (
                        <g key={v}>
                            <line
                                x1={padX}
                                y1={y}
                                x2={width - padX}
                                y2={y}
                                stroke={v === 70 ? '#F6D87A' : '#E7ECE9'}
                                strokeDasharray={v === 70 ? '4 4' : undefined}
                                strokeWidth={v === 70 ? 1.5 : 1}
                            />
                            <text
                                x={padX - 6}
                                y={y + 3}
                                textAnchor="end"
                                className="fill-slate-400 text-[10px]"
                            >
                                {v}
                            </text>
                        </g>
                    );
                })}
                {areaPath && <path d={areaPath} fill="#0E4D45" fillOpacity="0.09" />}
                {coords.length > 1 && (
                    <path
                        d={linePath}
                        fill="none"
                        stroke="#0E4D45"
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                )}
                {coords.map((c) => (
                    <g key={c.exam_id}>
                        <circle
                            cx={c.x}
                            cy={c.y}
                            r="5"
                            fill="#FFFFFF"
                            stroke="#0E4D45"
                            strokeWidth="2.5"
                        />
                        <text
                            x={c.x}
                            y={c.y - 10}
                            textAnchor="middle"
                            className="fill-[#112420] text-[10px] font-bold"
                        >
                            {c.avg_score.toFixed(1)}
                        </text>
                    </g>
                ))}
            </svg>
            <div className="mt-2 flex flex-wrap gap-2 text-[11px] text-slate-600">
                {points.map((p) => (
                    <span
                        key={p.exam_id}
                        className="rounded-full bg-[#ECF2F0] px-2.5 py-0.5 font-medium text-[#0E4D45]"
                    >
                        {p.title.slice(0, 28)}
                        {p.title.length > 28 ? '…' : ''} ({p.participants} mhs)
                    </span>
                ))}
            </div>
        </div>
    );
}
