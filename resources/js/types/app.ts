export type UserRole = 'superadmin' | 'dosen' | 'mahasiswa';

export interface AuthUser {
    id: number;
    username: string;
    nama_lengkap: string;
    email: string | null;
    role: UserRole;
    role_label: string;
    class_id: number | null;
    class_code: string;
    class_name: string;
}

export interface NotificationItem {
    id: number;
    title: string;
    message: string;
    action_url: string | null;
    is_read: boolean;
    created_at: string;
}

export interface SharedPageProps {
    [key: string]: unknown;
    name: string;
    status: string | null;
    auth: {
        user: AuthUser | null;
    };
    headerNotifications: {
        unread_count: number;
        recent: NotificationItem[];
    };
}

export interface ChoiceItem {
    id: string;
    text: string;
    media_uuid?: string | null;
    pin_last?: boolean;
}

export interface MatchingItem {
    id: string;
    text: string;
    media_uuid?: string | null;
}

export interface OrderingItem {
    id: string;
    text: string;
}

export interface TrueFalseStatement {
    id: string;
    text: string;
}

export interface QuestionOptions {
    choices?: ChoiceItem[];
    left_items?: MatchingItem[];
    right_items?: MatchingItem[];
    statements?: TrueFalseStatement[];
    items?: OrderingItem[];
    placeholder?: string;
}

export interface QuestionAnswerKey {
    correct_id?: string;
    correct_ids?: string[];
    pairs?: Record<string, string>;
    bool_value?: boolean | null;
    bool_map?: Record<string, boolean>;
    accepted_texts?: string[];
    case_sensitive?: boolean;
    correct_order?: string[];
    rubric?: string;
}

export interface StudentAnswerPayload {
    selected_id?: string;
    selected_ids?: string[];
    pairs?: Record<string, string>;
    bool_value?: boolean | null;
    bool_map?: Record<string, boolean>;
    text?: string;
    order?: string[];
}

export function formatDateID(value: string | null | undefined): string {
    if (!value) return '-';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
    }).format(d);
}

export function formatDateTimeID(value: string | null | undefined): string {
    if (!value) return '-';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return value;
    return new Intl.DateTimeFormat('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(d);
}

export function formatCountdown(totalSeconds: number): string {
    const s = Math.max(0, Math.floor(totalSeconds));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    return [hrs, mins, secs].map((n) => String(n).padStart(2, '0')).join(':');
}

export function getCsrfToken(): string {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    return match ? decodeURIComponent(match[1]) : '';
}
