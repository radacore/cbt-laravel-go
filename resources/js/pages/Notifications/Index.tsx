import { router } from '@inertiajs/react';
import { Bell, CheckCheck } from 'lucide-react';

import { AppLayout } from '../../layouts/AppLayout';
import { formatDateTimeID, type NotificationItem } from '../../types/app';

export default function NotificationsIndex({ notifications }: { notifications: NotificationItem[] }) {
    return (
        <AppLayout
            heroEyebrow="Pusat Informasi"
            heroTitle="Notifikasi Internal"
            heroActions={
                <button
                    type="button"
                    onClick={() => router.post('/notifications/read-all')}
                    className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-semibold text-[#0E4D45] shadow-sm hover:bg-[#ECF2F0]"
                >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Tandai Semua Dibaca
                </button>
            }
        >
            <div className="card-surface divide-y divide-[#EEF2EF] overflow-hidden">
                {notifications.length === 0 ? (
                    <div className="px-6 py-12 text-center text-sm text-slate-500">
                        Belum ada notifikasi untuk akun Anda.
                    </div>
                ) : (
                    notifications.map((n) => (
                        <button
                            key={n.id}
                            type="button"
                            onClick={() => router.post(`/notifications/${n.id}/read`)}
                            className={`flex w-full items-start gap-3.5 px-6 py-4 text-left transition-colors hover:bg-[#F5F6F1] ${
                                !n.is_read ? 'bg-[#ECF2F0]/55' : ''
                            }`}
                        >
                            <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#ECF2F0] text-[#0E4D45]">
                                <Bell className="h-4 w-4" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-2">
                                    <p className="text-sm font-semibold text-[#112420]">{n.title}</p>
                                    {!n.is_read && (
                                        <span className="rounded-full bg-[#F6D87A] px-2.5 py-0.5 text-[10px] font-bold text-[#3B2E06]">
                                            Baru
                                        </span>
                                    )}
                                </div>
                                <p className="mt-1 text-xs text-slate-600">{n.message}</p>
                                <p className="mt-1.5 text-[11px] text-slate-400 tabular-nums">
                                    {formatDateTimeID(n.created_at)}
                                </p>
                            </div>
                        </button>
                    ))
                )}
            </div>
        </AppLayout>
    );
}
