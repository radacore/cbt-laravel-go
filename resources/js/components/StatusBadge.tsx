const BADGE_STYLES: Record<string, string> = {
    published: 'bg-[#0E4D45] text-white',
    draft: 'bg-[#ECF2F0] text-[#0E4D45]',
    closed: 'bg-slate-200 text-slate-700',
    archived: 'bg-slate-100 text-slate-500',
    in_progress: 'bg-[#F6D87A] text-[#3B2E06]',
    grading_pending: 'bg-[#F6D87A] text-[#3B2E06]',
    submitted: 'bg-[#DCEBE6] text-[#0E4D45]',
    graded: 'bg-[#0E4D45] text-white',
    mudah: 'bg-[#ECF2F0] text-[#0E4D45]',
    sedang: 'bg-[#DCEBE6] text-[#0B3E38]',
    sulit: 'bg-[#F6D87A] text-[#3B2E06]',
    lulus: 'bg-[#0E4D45] text-white',
    tidak_lulus: 'bg-red-100 text-red-700',
};

const BADGE_LABELS: Record<string, string> = {
    published: 'Aktif / Dibuka',
    draft: 'Draf',
    closed: 'Ditutup',
    archived: 'Arsip',
    in_progress: 'Sedang Ujian',
    grading_pending: 'Koreksi Esai',
    submitted: 'Terkumpul',
    graded: 'Selesai Dinilai',
    mudah: 'Mudah',
    sedang: 'Sedang',
    sulit: 'Sulit',
    lulus: 'Lulus',
    tidak_lulus: 'Tidak Lulus',
};

export function StatusBadge({ status, label }: { status: string; label?: string }) {
    const cls = BADGE_STYLES[status] ?? 'bg-[#ECF2F0] text-[#0E4D45]';
    return (
        <span
            className={`inline-flex items-center rounded-full px-3 py-1 text-[11px] font-semibold whitespace-nowrap ${cls}`}
        >
            {label ?? BADGE_LABELS[status] ?? status}
        </span>
    );
}

export function PackageBadge({ label }: { label: string }) {
    const isB = label.endsWith('B');
    const isC = label.endsWith('C');
    const cls = isB
        ? 'bg-[#F6D87A] text-[#3B2E06]'
        : isC
          ? 'bg-[#DCEBE6] text-[#0B3E38]'
          : 'bg-[#0E4D45] text-white';
    return (
        <span
            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap ${cls}`}
        >
            {label}
        </span>
    );
}
