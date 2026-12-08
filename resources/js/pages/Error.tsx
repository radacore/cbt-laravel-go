import { Link } from '@inertiajs/react';
import { ArrowLeft } from 'lucide-react';

export default function ErrorPage({ status }: { status?: number }) {
    const title =
        status === 403
            ? 'Akses Ditolak'
            : status === 404
              ? 'Halaman Tidak Ditemukan'
              : 'Terjadi Kesalahan Sistem';

    return (
        <div className="flex min-h-screen items-center justify-center bg-[#F5F6F1] px-5">
            <div className="card-surface max-w-md p-8 text-center">
                <span className="inline-flex rounded-full bg-[#ECF2F0] px-4 py-1 text-xs font-bold text-[#0E4D45] tabular-nums">
                    HTTP {status ?? 500}
                </span>
                <h1 className="mt-4 text-2xl font-bold text-[#112420]">{title}</h1>
                <p className="mt-2 text-xs leading-relaxed text-slate-500">
                    Anda tidak memiliki izin atau halaman yang dituju tidak tersedia.
                </p>
                <Link
                    href="/dashboard"
                    className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#0E4D45] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B3E38]"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Kembali ke Dashboard
                </Link>
            </div>
        </div>
    );
}
