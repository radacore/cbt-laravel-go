import { AlertTriangle, Trash2, X } from 'lucide-react';
import { type ReactNode, useEffect } from 'react';
import { createPortal } from 'react-dom';

interface ModalProps {
    open: boolean;
    onClose: () => void;
    title: string;
    subtitle?: string;
    maxWidth?: 'sm' | 'md' | 'lg' | 'xl';
    children: ReactNode;
}

const WIDTH_CLASS: Record<NonNullable<ModalProps['maxWidth']>, string> = {
    sm: 'max-w-md',
    md: 'max-w-lg',
    lg: 'max-w-2xl',
    xl: 'max-w-4xl',
};

export function Modal({
    open,
    onClose,
    title,
    subtitle,
    maxWidth = 'lg',
    children,
}: ModalProps) {
    useEffect(() => {
        if (!open) return;
        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === 'Escape') onClose();
        }
        document.addEventListener('keydown', handleKeyDown);
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = '';
        };
    }, [open, onClose]);

    if (!open || typeof document === 'undefined') return null;

    return createPortal(
        <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-[#0B3E38]/50 p-4 backdrop-blur-[2px]"
            onClick={onClose}
            role="dialog"
            aria-modal="true"
        >
            <div
                onClick={(e) => e.stopPropagation()}
                className={`animate-card flex max-h-[90vh] w-full flex-col overflow-hidden rounded-[24px] border border-[#E7ECE9] bg-white shadow-2xl ${WIDTH_CLASS[maxWidth]}`}
            >
                <div className="flex items-start justify-between gap-4 border-b border-[#EEF2EF] bg-[#FAFBF9] px-6 py-4">
                    <div>
                        <h2 className="text-base font-bold text-[#112420]">{title}</h2>
                        {subtitle && <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>}
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Tutup modal"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#DCE4E0] bg-white text-slate-500 transition-colors hover:border-[#0E4D45] hover:text-[#0E4D45]"
                    >
                        <X className="h-4 w-4" />
                    </button>
                </div>
                <div className="overflow-y-auto px-6 py-5">{children}</div>
            </div>
        </div>,
        document.body,
    );
}

interface ConfirmModalProps {
    open: boolean;
    onClose: () => void;
    onConfirm: () => void;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: 'danger' | 'warning';
    processing?: boolean;
}

export function ConfirmModal({
    open,
    onClose,
    onConfirm,
    title,
    message,
    confirmLabel = 'Ya, Hapus',
    cancelLabel = 'Batal',
    variant = 'danger',
    processing = false,
}: ConfirmModalProps) {
    const isDanger = variant === 'danger';

    return (
        <Modal open={open} onClose={onClose} title={title} maxWidth="sm">
            <div className="flex items-start gap-3.5">
                <span
                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${
                        isDanger ? 'bg-red-50 text-red-600' : 'bg-[#FDF6DC] text-[#4A3A08]'
                    }`}
                >
                    {isDanger ? <Trash2 className="h-5 w-5" /> : <AlertTriangle className="h-5 w-5" />}
                </span>
                <p className="pt-1 text-sm leading-relaxed text-slate-600">{message}</p>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5 border-t border-slate-100 pt-4">
                <button
                    type="button"
                    disabled={processing}
                    onClick={onClose}
                    className="rounded-full border border-[#DCE4E0] px-5 py-2 text-xs font-semibold text-slate-600 hover:bg-[#F5F6F1] disabled:opacity-50"
                >
                    {cancelLabel}
                </button>
                <button
                    type="button"
                    disabled={processing}
                    onClick={onConfirm}
                    className={`rounded-full px-5 py-2 text-xs font-semibold text-white shadow-xs transition-colors disabled:opacity-50 ${
                        isDanger
                            ? 'bg-red-600 hover:bg-red-700'
                            : 'bg-[#0E4D45] hover:bg-[#0B3E38]'
                    }`}
                >
                    {processing ? 'Memproses...' : confirmLabel}
                </button>
            </div>
        </Modal>
    );
}
