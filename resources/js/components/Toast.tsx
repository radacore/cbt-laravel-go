import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

export interface ToastItem {
    id: number;
    type: 'success' | 'error';
    message: string;
}

type Listener = (toast: Omit<ToastItem, 'id'>) => void;
const listeners = new Set<Listener>();

export function showToast(type: 'success' | 'error', message: string) {
    for (const fn of listeners) {
        fn({ type, message });
    }
}

export function ToastContainer({
    flashSuccess,
    flashError,
    flashKey,
}: {
    flashSuccess: string | null;
    flashError: string | null;
    flashKey: unknown;
}) {
    const [toasts, setToasts] = useState<ToastItem[]>([]);

    function pushToast(type: 'success' | 'error', message: string) {
        const id = Date.now() + Math.floor(Math.random() * 10000);
        setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
        window.setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 4200);
    }

    useEffect(() => {
        const handler: Listener = ({ type, message }) => pushToast(type, message);
        listeners.add(handler);
        return () => {
            listeners.delete(handler);
        };
    }, []);

    useEffect(() => {
        if (flashSuccess) pushToast('success', flashSuccess);
        if (flashError) pushToast('error', flashError);
    }, [flashKey, flashSuccess, flashError]);

    if (toasts.length === 0 || typeof document === 'undefined') return null;

    return createPortal(
        <div
            aria-live="polite"
            className="pointer-events-none fixed top-5 right-5 z-[100] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
        >
            {toasts.map((t) => {
                const isSuccess = t.type === 'success';
                return (
                    <div
                        key={t.id}
                        role={isSuccess ? 'status' : 'alert'}
                        className={`animate-dropdown pointer-events-auto flex items-start gap-3 overflow-hidden rounded-2xl border bg-white p-4 shadow-xl ${
                            isSuccess ? 'border-[#0E4D45]/20' : 'border-red-200'
                        }`}
                    >
                        <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${
                                isSuccess
                                    ? 'bg-[#ECF2F0] text-[#0E4D45]'
                                    : 'bg-red-50 text-red-600'
                            }`}
                        >
                            {isSuccess ? (
                                <CheckCircle2 className="h-4 w-4" />
                            ) : (
                                <AlertCircle className="h-4 w-4" />
                            )}
                        </span>
                        <div className="min-w-0 flex-1 pt-0.5">
                            <p
                                className={`text-xs font-bold ${
                                    isSuccess ? 'text-[#0E4D45]' : 'text-red-700'
                                }`}
                            >
                                {isSuccess ? 'Berhasil' : 'Terjadi Kesalahan'}
                            </p>
                            <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                                {t.message}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
                            aria-label="Tutup notifikasi"
                            className="shrink-0 rounded-full p-1 text-slate-400 hover:bg-[#F5F6F1] hover:text-slate-600"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                );
            })}
        </div>,
        document.body,
    );
}
