import { router } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowDown,
    ArrowLeft,
    ArrowRight,
    ArrowUp,
    CheckCircle2,
    Clock,
    Flag,
    Grid,
    Lock,
    Send,
    X,
    ZoomIn,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { PackageBadge } from '../../../components/StatusBadge';
import {
    formatCountdown,
    getCsrfToken,
    type QuestionOptions,
    type StudentAnswerPayload,
} from '../../../types/app';

interface RunnerQuestion {
    display_number: number;
    exam_question_id: number;
    question_type: string;
    type_label: string;
    topic?: string;
    difficulty: string;
    points: number;
    stem_html: string;
    media_ids: string[];
    options: QuestionOptions;
    saved_answer: StudentAnswerPayload | null;
    is_flagged: boolean;
}

interface Props {
    attempt: {
        id: number;
        status: string;
        started_at: string;
        expires_at: string;
        min_submit_at: string;
        tab_violations_count: number;
    };
    exam: {
        id: number;
        title: string;
        course_name: string;
        duration_minutes: number;
        min_submit_minutes: number;
        max_tab_violations: number;
    };
    packageInfo: {
        code: string;
        label: string;
    };
    questions: RunnerQuestion[];
    serverNow: string;
}

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function isAnswered(ans: StudentAnswerPayload | null | undefined): boolean {
    if (!ans) return false;
    if (ans.selected_id && ans.selected_id.trim() !== '') return true;
    if (ans.selected_ids && ans.selected_ids.length > 0) return true;
    if (ans.pairs && Object.values(ans.pairs).some((v) => v && v.trim() !== '')) return true;
    if (ans.bool_value !== undefined && ans.bool_value !== null) return true;
    if (ans.bool_map && Object.keys(ans.bool_map).length > 0) return true;
    if (ans.text && ans.text.trim() !== '') return true;
    if (ans.order && ans.order.length > 0) return true;
    return false;
}

export default function ExamRunner({ attempt, exam, packageInfo, questions, serverNow }: Props) {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [answersMap, setAnswersMap] = useState<Record<number, StudentAnswerPayload>>(() => {
        const init: Record<number, StudentAnswerPayload> = {};
        for (const q of questions) {
            if (q.saved_answer) init[q.exam_question_id] = q.saved_answer;
        }
        return init;
    });
    const [flagsMap, setFlagsMap] = useState<Record<number, boolean>>(() => {
        const init: Record<number, boolean> = {};
        for (const q of questions) {
            if (q.is_flagged) init[q.exam_question_id] = true;
        }
        return init;
    });

    const [navFilter, setNavFilter] = useState<'all' | 'unanswered' | 'flagged'>('all');
    const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
    const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);
    const [saveState, setSaveState] = useState<'saved' | 'saving' | 'error'>('saved');
    const [tabAlert, setTabAlert] = useState<string | null>(null);
    const [submitModalOpen, setSubmitModalOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);

    // Server-authoritative time offset (immune to client clock drift)
    const offsetRef = useRef<number>(new Date(serverNow).getTime() - Date.now());
    const expiresMs = useMemo(() => new Date(attempt.expires_at).getTime(), [attempt.expires_at]);
    const minSubmitMs = useMemo(() => new Date(attempt.min_submit_at).getTime(), [attempt.min_submit_at]);

    const [nowMs, setNowMs] = useState(() => Date.now() + offsetRef.current);
    const autoSubmittedRef = useRef(false);

    const remainingSecs = Math.max(0, Math.floor((expiresMs - nowMs) / 1000));
    const lockRemainingSecs = Math.max(0, Math.floor((minSubmitMs - nowMs) / 1000));
    const isSubmitLocked = lockRemainingSecs > 0 && remainingSecs > 0;

    const currentQ = questions[currentIndex];
    const currentAns = currentQ ? answersMap[currentQ.exam_question_id] ?? {} : {};
    const debounceRef = useRef<number | null>(null);

    const persistAnswer = useCallback(
        async (examQuestionID: number, payload?: StudentAnswerPayload, flagged?: boolean) => {
            setSaveState('saving');
            try {
                const res = await fetch(`/attempts/${attempt.id}/answer`, {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'X-XSRF-TOKEN': getCsrfToken(),
                    },
                    body: JSON.stringify({
                        exam_question_id: examQuestionID,
                        answer: payload ?? null,
                        is_flagged: flagged ?? null,
                    }),
                });
                const json = await res.json();
                if (!res.ok) {
                    setSaveState('error');
                    if (json.expired) {
                        router.visit(`/attempts/${attempt.id}/result`);
                    }
                    return;
                }
                if (json.serverNow) {
                    offsetRef.current = new Date(json.serverNow).getTime() - Date.now();
                }
                setSaveState('saved');
            } catch {
                setSaveState('error');
            }
        },
        [attempt.id],
    );

    const handleFinalSubmit = useCallback(
        async (isTimeout = false) => {
            if (submitting) return;
            setSubmitting(true);
            setSubmitError(null);
            try {
                const res = await fetch(`/attempts/${attempt.id}/submit`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'X-XSRF-TOKEN': getCsrfToken(),
                    },
                    body: JSON.stringify({}),
                });
                const json = await res.json();
                if (!res.ok) {
                    setSubmitError(json.error ?? 'Belum dapat mengumpulkan ujian saat ini.');
                    setSubmitting(false);
                    return;
                }
                router.visit(json.redirect_to ?? `/attempts/${attempt.id}/result`);
            } catch {
                if (!isTimeout) {
                    setSubmitError('Gagal mengirim jawaban. Periksa koneksi internet Anda.');
                }
                setSubmitting(false);
            }
        },
        [attempt.id, submitting],
    );

    // 1-second server-synced timer + auto-submit when expires_at is reached
    useEffect(() => {
        const timer = window.setInterval(() => {
            const serverCurrent = Date.now() + offsetRef.current;
            setNowMs(serverCurrent);
            if (serverCurrent >= expiresMs && !autoSubmittedRef.current) {
                autoSubmittedRef.current = true;
                void handleFinalSubmit(true);
            }
        }, 1000);
        return () => window.clearInterval(timer);
    }, [expiresMs, handleFinalSubmit]);

    // Tab switch / focus-loss integrity logger
    useEffect(() => {
        function onVisibilityChange() {
            if (document.hidden) {
                void fetch(`/attempts/${attempt.id}/violation`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'X-XSRF-TOKEN': getCsrfToken(),
                    },
                    body: JSON.stringify({ event_type: 'tab_hidden' }),
                })
                    .then((r) => r.json())
                    .then((json) => {
                        if (json.auto_submitted) {
                            router.visit(`/attempts/${attempt.id}/result`);
                        } else {
                            setTabAlert(
                                `Perhatian: perpindahan tab tercatat (${json.tab_violations_count}x). Tetap fokus di halaman ujian.`,
                            );
                        }
                    })
                    .catch(() => {});
            }
        }
        document.addEventListener('visibilitychange', onVisibilityChange);
        return () => document.removeEventListener('visibilitychange', onVisibilityChange);
    }, [attempt.id]);

    // Keyboard shortcuts (Left/Right arrow when not typing in input/textarea)
    useEffect(() => {
        function onKeyDown(e: KeyboardEvent) {
            const tag = (e.target as HTMLElement)?.tagName;
            if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
            if (e.key === 'ArrowRight') {
                setCurrentIndex((i) => Math.min(questions.length - 1, i + 1));
            } else if (e.key === 'ArrowLeft') {
                setCurrentIndex((i) => Math.max(0, i - 1));
            }
        }
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [questions.length]);

    function updateAnswer(next: StudentAnswerPayload, debounce = false) {
        if (!currentQ) return;
        const eqID = currentQ.exam_question_id;
        setAnswersMap((prev) => ({ ...prev, [eqID]: next }));

        if (debounce) {
            if (debounceRef.current) window.clearTimeout(debounceRef.current);
            debounceRef.current = window.setTimeout(() => {
                void persistAnswer(eqID, next);
            }, 600);
        } else {
            void persistAnswer(eqID, next);
        }
    }

    function toggleFlag() {
        if (!currentQ) return;
        const eqID = currentQ.exam_question_id;
        const nextFlag = !flagsMap[eqID];
        setFlagsMap((prev) => ({ ...prev, [eqID]: nextFlag }));
        void persistAnswer(eqID, undefined, nextFlag);
    }

    const stats = useMemo(() => {
        let answered = 0;
        let flagged = 0;
        for (const q of questions) {
            if (isAnswered(answersMap[q.exam_question_id])) answered++;
            if (flagsMap[q.exam_question_id]) flagged++;
        }
        return {
            total: questions.length,
            answered,
            flagged,
            unanswered: questions.length - answered,
        };
    }, [questions, answersMap, flagsMap]);

    const visibleNavQuestions = useMemo(() => {
        return questions
            .map((q, idx) => ({ q, idx }))
            .filter(({ q }) => {
                if (navFilter === 'unanswered') return !isAnswered(answersMap[q.exam_question_id]);
                if (navFilter === 'flagged') return Boolean(flagsMap[q.exam_question_id]);
                return true;
            });
    }, [questions, navFilter, answersMap, flagsMap]);

    // Ordering helper
    const currentOrderList = useMemo(() => {
        if (!currentQ || currentQ.question_type !== 'ordering') return [];
        const items = currentQ.options.items ?? [];
        const savedOrder = currentAns.order;
        if (savedOrder && savedOrder.length === items.length) {
            const byID = new Map(items.map((it) => [it.id, it]));
            return savedOrder.map((id) => byID.get(id)).filter((x): x is NonNullable<typeof x> => Boolean(x));
        }
        return items;
    }, [currentQ, currentAns.order]);

    function moveOrderItem(fromIdx: number, delta: number) {
        const toIdx = fromIdx + delta;
        if (toIdx < 0 || toIdx >= currentOrderList.length) return;
        const nextIds = currentOrderList.map((it) => it.id);
        const [moved] = nextIds.splice(fromIdx, 1);
        nextIds.splice(toIdx, 0, moved);
        updateAnswer({ order: nextIds });
    }

    const navPanelContent = (
        <div className="flex h-full flex-col">
            <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[#112420]">Navigasi Soal</h2>
                <span className="rounded-full bg-[#ECF2F0] px-2.5 py-0.5 text-[11px] font-bold text-[#0E4D45] tabular-nums">
                    {stats.answered} / {stats.total}
                </span>
            </div>

            {/* Progress Bar */}
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-[#ECF2F0]">
                <div
                    className="h-full rounded-full bg-[#0E4D45] transition-all duration-300"
                    style={{ width: `${stats.total > 0 ? (stats.answered / stats.total) * 100 : 0}%` }}
                />
            </div>

            <div className="mt-2.5 flex justify-between text-[11px] text-slate-500 tabular-nums">
                <span>Dijawab: {stats.answered}</span>
                <span>Ragu: {stats.flagged}</span>
                <span>Kosong: {stats.unanswered}</span>
            </div>

            {/* Quick Filters so student can jump to easy / unanswered / flagged questions */}
            <div className="mt-3 grid grid-cols-3 gap-1 rounded-full bg-[#F5F6F1] p-1 text-[11px] font-semibold">
                {[
                    { key: 'all', label: 'Semua' },
                    { key: 'unanswered', label: 'Kosong' },
                    { key: 'flagged', label: 'Ragu' },
                ].map((tab) => (
                    <button
                        key={tab.key}
                        type="button"
                        onClick={() => setNavFilter(tab.key as 'all' | 'unanswered' | 'flagged')}
                        className={`rounded-full py-1 transition-colors ${
                            navFilter === tab.key
                                ? 'bg-[#0E4D45] text-white shadow-xs'
                                : 'text-slate-600 hover:text-[#0E4D45]'
                        }`}
                    >
                        {tab.label}
                    </button>
                ))}
            </div>

            {/* 5-Column Question Number Grid (Ideal for 50 Questions!) */}
            <div className="-mx-1.5 mt-3 max-h-[396px] overflow-y-auto p-1.5">
                {visibleNavQuestions.length === 0 ? (
                    <p className="rounded-xl bg-[#F5F6F1] py-6 text-center text-xs text-slate-500">
                        Tidak ada nomor soal pada filter ini.
                    </p>
                ) : (
                    <div className="grid grid-cols-5 gap-2">
                        {visibleNavQuestions.map(({ q, idx }) => {
                            const active = idx === currentIndex;
                            const done = isAnswered(answersMap[q.exam_question_id]);
                            const flagged = Boolean(flagsMap[q.exam_question_id]);
                            return (
                                <button
                                    key={q.exam_question_id}
                                    type="button"
                                    onClick={() => {
                                        setCurrentIndex(idx);
                                        setMobileDrawerOpen(false);
                                    }}
                                    className={`relative flex h-10 items-center justify-center rounded-xl text-xs font-bold tabular-nums transition-all ${
                                        flagged
                                            ? 'bg-[#F6D87A] text-[#3B2E06]'
                                            : done
                                              ? 'bg-[#0E4D45] text-white'
                                              : 'border border-[#DCE4E0] bg-[#FAFBF9] text-slate-700 hover:border-[#0E4D45]'
                                    } ${active ? 'ring-2 ring-[#0E4D45] ring-offset-2' : ''}`}
                                >
                                    {q.display_number}
                                    {flagged && done && (
                                        <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-[#0E4D45]" />
                                    )}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Legend */}
            <div className="mt-4 flex flex-wrap gap-3 border-t border-slate-100 pt-3 text-[11px] text-slate-500">
                <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded bg-[#0E4D45]" />
                    Dijawab
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded bg-[#F6D87A]" />
                    Ragu-ragu
                </span>
                <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded border border-[#DCE4E0] bg-[#FAFBF9]" />
                    Kosong
                </span>
            </div>

            {/* Submit Button with Strict Minimum Time Lock Countdown */}
            <div className="mt-4 border-t border-slate-100 pt-4">
                {isSubmitLocked ? (
                    <div className="space-y-2">
                        <button
                            type="button"
                            disabled
                            className="inline-flex w-full cursor-not-allowed items-center justify-center gap-2 rounded-full bg-slate-200 px-4 py-3 text-xs font-bold text-slate-500"
                        >
                            <Lock className="h-3.5 w-3.5" />
                            Kumpulkan Ujian (Terkunci)
                        </button>
                        <div className="rounded-xl border border-[#E7C663] bg-[#FDF6DC] px-3 py-2 text-center text-[11px] font-semibold text-[#4A3A08] tabular-nums">
                            Belum mencapai {exam.min_submit_minutes} menit · Terbuka dalam{' '}
                            <strong>{formatCountdown(lockRemainingSecs)}</strong>
                        </div>
                    </div>
                ) : (
                    <button
                        type="button"
                        onClick={() => setSubmitModalOpen(true)}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#0E4D45] px-4 py-3 text-xs font-bold text-white shadow-sm hover:bg-[#0B3E38]"
                    >
                        <Send className="h-3.5 w-3.5" />
                        Kumpulkan Ujian
                    </button>
                )}
            </div>
        </div>
    );

    return (
        <div className="flex min-h-screen flex-col bg-[#F5F6F1] text-[#112420]">
            {/* Distraction-Free Deep Forest Teal Exam Top Bar */}
            <header className="sticky top-0 z-30 bg-gradient-to-r from-[#0E4D45] via-[#0F534A] to-[#0B3F39] text-white shadow-md">
                <div className="mx-auto flex h-[68px] max-w-[1380px] items-center justify-between gap-3 px-4 sm:px-6">
                    <div className="flex min-w-0 items-center gap-3">
                        <svg width="26" height="26" viewBox="0 0 28 28" fill="none" className="shrink-0">
                            <path d="M4 17.5L10.5 6H17L10.5 17.5H4Z" fill="#B5DFD7" />
                            <path d="M11 22L17.5 10.5H24L17.5 22H11Z" fill="#FFFFFF" />
                        </svg>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h1 className="truncate text-sm font-bold sm:text-base">{exam.title}</h1>
                                <PackageBadge label={packageInfo.label} />
                            </div>
                            <p className="hidden truncate text-[11px] text-white/70 sm:block">
                                {exam.course_name} · {questions.length} Soal · Bebas pilih nomor soal di panel kanan
                            </p>
                        </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2.5">
                        <span
                            className={`hidden items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold sm:inline-flex ${
                                saveState === 'saved'
                                    ? 'bg-white/12 text-white'
                                    : saveState === 'saving'
                                      ? 'bg-[#F6D87A] text-[#3B2E06]'
                                      : 'bg-red-500 text-white'
                            }`}
                        >
                            <CheckCircle2 className="h-3.5 w-3.5" />
                            {saveState === 'saved'
                                ? 'Tersimpan Otomatis'
                                : saveState === 'saving'
                                  ? 'Menyimpan...'
                                  : 'Koneksi Goyang'}
                        </span>

                        <div
                            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-sm font-bold tabular-nums ${
                                remainingSecs <= 300
                                    ? 'bg-red-500 text-white'
                                    : 'bg-white text-[#0E4D45]'
                            }`}
                        >
                            <Clock className="h-4 w-4" />
                            <span>{formatCountdown(remainingSecs)}</span>
                        </div>

                        <button
                            type="button"
                            onClick={() => setMobileDrawerOpen(true)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white lg:hidden"
                        >
                            <Grid className="h-4 w-4" />
                            <span>
                                {stats.answered}/{stats.total}
                            </span>
                        </button>
                    </div>
                </div>
            </header>

            {tabAlert && (
                <div className="mx-auto mt-3 w-full max-w-[1380px] px-4 sm:px-6">
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#E7C663] bg-[#FDF6DC] px-4 py-2.5 text-xs font-semibold text-[#4A3A08]">
                        <span className="inline-flex items-center gap-2">
                            <AlertTriangle className="h-4 w-4 shrink-0" />
                            {tabAlert}
                        </span>
                        <button type="button" onClick={() => setTabAlert(null)}>
                            <X className="h-4 w-4" />
                        </button>
                    </div>
                </div>
            )}

            {/* Main 2-Column Exam Canvas: Left (~72%) Question Area | Right (~28%) Sticky Navigation Panel */}
            <main className="mx-auto grid w-full max-w-[1380px] flex-1 grid-cols-1 gap-5 px-4 py-5 sm:px-6 lg:grid-cols-12">
                {/* LEFT: Active Question Card */}
                {currentQ && (
                    <section className="flex flex-col lg:col-span-8 xl:col-span-9">
                        <div className="card-surface flex-1 p-6 sm:p-7">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                                <div className="flex flex-wrap items-center gap-2">
                                    <span className="rounded-full bg-[#0E4D45] px-3.5 py-1 text-xs font-bold text-white tabular-nums">
                                        Soal {currentQ.display_number} dari {questions.length}
                                    </span>
                                    <span className="rounded-full bg-[#ECF2F0] px-3 py-1 text-xs font-semibold text-[#0E4D45]">
                                        {currentQ.type_label}
                                    </span>
                                    <span className="rounded-full bg-[#F5F6F1] px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums">
                                        {currentQ.points} Poin
                                    </span>
                                </div>
                                <button
                                    type="button"
                                    onClick={toggleFlag}
                                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-bold transition-colors ${
                                        flagsMap[currentQ.exam_question_id]
                                            ? 'bg-[#F6D87A] text-[#3B2E06]'
                                            : 'border border-[#DCE4E0] bg-[#FAFBF9] text-slate-600 hover:bg-[#FDF6DC]'
                                    }`}
                                >
                                    <Flag className="h-3.5 w-3.5" />
                                    {flagsMap[currentQ.exam_question_id] ? 'Ditandai Ragu-ragu' : 'Tandai Ragu-ragu'}
                                </button>
                            </div>

                            {/* Question Stem */}
                            <div className="mt-5 text-[15px] leading-relaxed font-medium whitespace-pre-wrap text-[#112420] sm:text-base">
                                {currentQ.stem_html}
                            </div>

                            {/* Question Images with Click-to-Zoom */}
                            {currentQ.media_ids.length > 0 && (
                                <div className="mt-4 flex flex-wrap gap-3">
                                    {currentQ.media_ids.map((uid) => {
                                        const url = `/media/questions/${uid}`;
                                        return (
                                            <button
                                                key={uid}
                                                type="button"
                                                onClick={() => setZoomImageUrl(url)}
                                                className="group relative w-full max-w-2xl overflow-hidden rounded-2xl border border-[#DCE4E0] bg-[#FAFBF9] p-3 text-left transition-all hover:border-[#0E4D45]"
                                            >
                                                <img
                                                    src={url}
                                                    alt="Ilustrasi soal"
                                                    className="mx-auto max-h-[440px] w-full rounded-xl bg-white object-contain"
                                                />
                                                <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#ECF2F0] px-3 py-1 text-[11px] font-semibold text-[#0E4D45]">
                                                    <ZoomIn className="h-3.5 w-3.5" />
                                                    Klik gambar untuk perbesar
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            {/* Interactive Answer Area for All 7 Question Types */}
                            <div className="mt-6">
                                {/* 1. Pilihan Ganda Tunggal */}
                                {currentQ.question_type === 'multiple_choice' && (() => {
                                    const choices = currentQ.options.choices ?? [];
                                    const hasImages = choices.some((c) => Boolean(c.media_uuid));
                                    return (
                                        <div
                                            className={
                                                hasImages
                                                    ? 'grid grid-cols-1 gap-4 sm:grid-cols-2'
                                                    : 'space-y-2.5'
                                            }
                                        >
                                            {choices.map((c, idx) => {
                                                const selected = currentAns.selected_id === c.id;
                                                const imgUrl = c.media_uuid ? `/media/questions/${c.media_uuid}` : null;
                                                return (
                                                    <div
                                                        key={c.id}
                                                        role="button"
                                                        tabIndex={0}
                                                        onClick={() => updateAnswer({ selected_id: c.id })}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter' || e.key === ' ') {
                                                                e.preventDefault();
                                                                updateAnswer({ selected_id: c.id });
                                                            }
                                                        }}
                                                        className={`flex cursor-pointer flex-col rounded-2xl border p-4 text-left transition-all ${
                                                            selected
                                                                ? 'border-[#0E4D45] bg-[#ECF2F0] ring-2 ring-[#0E4D45]/20'
                                                                : 'border-[#DCE4E0] bg-[#FAFBF9] hover:border-[#0E4D45]/50 hover:bg-white'
                                                        }`}
                                                    >
                                                        <div className="flex items-start gap-3">
                                                            <span
                                                                className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                                                                    selected
                                                                        ? 'bg-[#0E4D45] text-white'
                                                                        : 'border border-[#DCE4E0] bg-white text-[#0E4D45]'
                                                                }`}
                                                            >
                                                                {LETTERS[idx]}
                                                            </span>
                                                            <p className="pt-0.5 text-sm font-medium text-[#112420]">
                                                                {c.text}
                                                            </p>
                                                            {imgUrl && (
                                                                <button
                                                                    type="button"
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        setZoomImageUrl(imgUrl);
                                                                    }}
                                                                    className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-[#DCE4E0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0E4D45] hover:bg-[#ECF2F0]"
                                                                >
                                                                    <ZoomIn className="h-3 w-3" />
                                                                    Perbesar
                                                                </button>
                                                            )}
                                                        </div>
                                                        {imgUrl && (
                                                            <div className="mt-3 overflow-hidden rounded-xl border border-[#DCE4E0] bg-white p-2">
                                                                <img
                                                                    src={imgUrl}
                                                                    alt={`Opsi ${LETTERS[idx]}`}
                                                                    className="mx-auto max-h-80 w-full object-contain"
                                                                />
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    );
                                })()}

                                {/* 2. Pilihan Ganda Kompleks */}
                                {currentQ.question_type === 'multiple_select' && (() => {
                                    const choices = currentQ.options.choices ?? [];
                                    const hasImages = choices.some((c) => Boolean(c.media_uuid));
                                    return (
                                        <div className="space-y-2.5">
                                            <p className="text-xs font-semibold text-[#0E4D45]">
                                                Pilih satu atau lebih jawaban yang benar:
                                            </p>
                                            <div
                                                className={
                                                    hasImages
                                                        ? 'grid grid-cols-1 gap-4 sm:grid-cols-2'
                                                        : 'space-y-2.5'
                                                }
                                            >
                                                {choices.map((c, idx) => {
                                                    const selectedList = currentAns.selected_ids ?? [];
                                                    const selected = selectedList.includes(c.id);
                                                    const imgUrl = c.media_uuid
                                                        ? `/media/questions/${c.media_uuid}`
                                                        : null;
                                                    const toggleChoice = () => {
                                                        const next = selected
                                                            ? selectedList.filter((x) => x !== c.id)
                                                            : [...selectedList, c.id];
                                                        updateAnswer({ selected_ids: next });
                                                    };
                                                    return (
                                                        <div
                                                            key={c.id}
                                                            role="button"
                                                            tabIndex={0}
                                                            onClick={toggleChoice}
                                                            onKeyDown={(e) => {
                                                                if (e.key === 'Enter' || e.key === ' ') {
                                                                    e.preventDefault();
                                                                    toggleChoice();
                                                                }
                                                            }}
                                                            className={`flex cursor-pointer flex-col rounded-2xl border p-4 text-left transition-all ${
                                                                selected
                                                                    ? 'border-[#0E4D45] bg-[#ECF2F0] ring-2 ring-[#0E4D45]/20'
                                                                    : 'border-[#DCE4E0] bg-[#FAFBF9] hover:border-[#0E4D45]/50 hover:bg-white'
                                                            }`}
                                                        >
                                                            <div className="flex items-start gap-3">
                                                                <span
                                                                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg text-xs font-bold ${
                                                                        selected
                                                                            ? 'bg-[#0E4D45] text-white'
                                                                            : 'border border-[#DCE4E0] bg-white text-[#0E4D45]'
                                                                    }`}
                                                                >
                                                                    {selected ? '✓' : LETTERS[idx]}
                                                                </span>
                                                                <p className="text-sm font-medium text-[#112420]">
                                                                    {c.text}
                                                                </p>
                                                                {imgUrl && (
                                                                    <button
                                                                        type="button"
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            setZoomImageUrl(imgUrl);
                                                                        }}
                                                                        className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full border border-[#DCE4E0] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0E4D45] hover:bg-[#ECF2F0]"
                                                                    >
                                                                        <ZoomIn className="h-3 w-3" />
                                                                        Perbesar
                                                                    </button>
                                                                )}
                                                            </div>
                                                            {imgUrl && (
                                                                <div className="mt-3 overflow-hidden rounded-xl border border-[#DCE4E0] bg-white p-2">
                                                                    <img
                                                                        src={imgUrl}
                                                                        alt={`Opsi ${LETTERS[idx]}`}
                                                                        className="mx-auto max-h-80 w-full object-contain"
                                                                    />
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    );
                                })()}

                                {/* 3. Pencocokan (Matching) */}
                                {currentQ.question_type === 'matching' && (
                                    <div className="space-y-3">
                                        <p className="rounded-xl bg-[#ECF2F0] px-3.5 py-2 text-xs text-[#0E4D45]">
                                            Pasangkan setiap pernyataan di sisi kiri dengan pilihan jawaban yang paling sesuai di sisi kanan:
                                        </p>
                                        {(currentQ.options.left_items ?? []).map((left, idx) => {
                                            const currentPairs = currentAns.pairs ?? {};
                                            const chosenRight = currentPairs[left.id] ?? '';
                                            const leftImg = left.media_uuid
                                                ? `/media/questions/${left.media_uuid}`
                                                : null;
                                            return (
                                                <div
                                                    key={left.id}
                                                    className={`grid grid-cols-1 items-center gap-3 rounded-2xl border p-4 md:grid-cols-12 ${
                                                        chosenRight
                                                            ? 'border-[#0E4D45] bg-[#ECF2F0]/45'
                                                            : 'border-[#DCE4E0] bg-[#FAFBF9]'
                                                    }`}
                                                >
                                                    <div className="flex items-start gap-2.5 md:col-span-6">
                                                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#0E4D45] text-xs font-bold text-white">
                                                            {idx + 1}
                                                        </span>
                                                        <div className="min-w-0 flex-1">
                                                            <p className="text-sm font-semibold text-[#112420]">
                                                                {left.text}
                                                            </p>
                                                            {leftImg && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setZoomImageUrl(leftImg)}
                                                                    className="mt-2 block w-full overflow-hidden rounded-xl border border-[#DCE4E0] bg-white p-2 text-left hover:border-[#0E4D45]"
                                                                >
                                                                    <img
                                                                        src={leftImg}
                                                                        alt={left.text}
                                                                        className="mx-auto max-h-56 w-full object-contain"
                                                                    />
                                                                    <span className="mt-1 inline-flex items-center gap-1 text-[10px] font-semibold text-[#0E4D45]">
                                                                        <ZoomIn className="h-3 w-3" />
                                                                        Klik untuk perbesar
                                                                    </span>
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="md:col-span-6">
                                                        <select
                                                            value={chosenRight}
                                                            onChange={(e) => {
                                                                const nextPairs = {
                                                                    ...currentPairs,
                                                                    [left.id]: e.target.value,
                                                                };
                                                                if (!e.target.value) delete nextPairs[left.id];
                                                                updateAnswer({ pairs: nextPairs });
                                                            }}
                                                            className="w-full rounded-xl border border-[#DCE4E0] bg-white px-3.5 py-2.5 text-sm font-medium text-[#112420] focus:border-[#0E4D45] focus:outline-none focus:ring-2 focus:ring-[#0E4D45]/15"
                                                        >
                                                            <option value="">-- Pilih pasangan yang tepat --</option>
                                                            {(currentQ.options.right_items ?? []).map((r, rIdx) => (
                                                                <option key={r.id} value={r.id}>
                                                                    {LETTERS[rIdx]}. {r.text}
                                                                </option>
                                                            ))}
                                                        </select>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* 4. Benar / Salah */}
                                {currentQ.question_type === 'true_false' && (
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        {[
                                            { val: true, label: 'BENAR' },
                                            { val: false, label: 'SALAH' },
                                        ].map((opt) => {
                                            const selected = currentAns.bool_value === opt.val;
                                            return (
                                                <button
                                                    key={String(opt.val)}
                                                    type="button"
                                                    onClick={() => updateAnswer({ bool_value: opt.val })}
                                                    className={`rounded-2xl border p-5 text-center text-sm font-bold transition-all ${
                                                        selected
                                                            ? 'border-[#0E4D45] bg-[#0E4D45] text-white shadow-sm'
                                                            : 'border-[#DCE4E0] bg-[#FAFBF9] text-[#112420] hover:border-[#0E4D45]'
                                                    }`}
                                                >
                                                    {opt.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                {/* 5. Isian Singkat */}
                                {currentQ.question_type === 'short_answer' && (
                                    <div>
                                        <label className="block text-xs font-semibold text-slate-600">
                                            Ketikkan jawaban singkat Anda:
                                        </label>
                                        <input
                                            type="text"
                                            value={currentAns.text ?? ''}
                                            onChange={(e) => updateAnswer({ text: e.target.value }, true)}
                                            placeholder={currentQ.options.placeholder ?? 'Ketik jawaban di sini...'}
                                            className="mt-2 w-full rounded-2xl border border-[#DCE4E0] bg-[#FAFBF9] px-4 py-3 text-sm font-medium text-[#112420] focus:border-[#0E4D45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E4D45]/15"
                                        />
                                    </div>
                                )}

                                {/* 6. Pengurutan (Ordering) */}
                                {currentQ.question_type === 'ordering' && (
                                    <div className="space-y-2.5">
                                        <p className="rounded-xl bg-[#ECF2F0] px-3.5 py-2 text-xs text-[#0E4D45]">
                                            Susun urutan langkah dari <strong>pertama (1)</strong> hingga{' '}
                                            <strong>terakhir</strong> menggunakan tombol panah naik/turun:
                                        </p>
                                        {currentOrderList.map((item, idx) => (
                                            <div
                                                key={item.id}
                                                className="flex items-center justify-between gap-3 rounded-2xl border border-[#DCE4E0] bg-[#FAFBF9] px-4 py-3"
                                            >
                                                <div className="flex items-center gap-3">
                                                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#0E4D45] text-xs font-bold text-white tabular-nums">
                                                        {idx + 1}
                                                    </span>
                                                    <span className="text-sm font-medium text-[#112420]">{item.text}</span>
                                                </div>
                                                <div className="flex shrink-0 items-center gap-1">
                                                    <button
                                                        type="button"
                                                        disabled={idx === 0}
                                                        onClick={() => moveOrderItem(idx, -1)}
                                                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE4E0] bg-white text-[#0E4D45] hover:bg-[#ECF2F0] disabled:opacity-35"
                                                    >
                                                        <ArrowUp className="h-4 w-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={idx === currentOrderList.length - 1}
                                                        onClick={() => moveOrderItem(idx, 1)}
                                                        className="flex h-8 w-8 items-center justify-center rounded-full border border-[#DCE4E0] bg-white text-[#0E4D45] hover:bg-[#ECF2F0] disabled:opacity-35"
                                                    >
                                                        <ArrowDown className="h-4 w-4" />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* 7. Esai / Uraian */}
                                {currentQ.question_type === 'essay' && (
                                    <div>
                                        <textarea
                                            rows={7}
                                            value={currentAns.text ?? ''}
                                            onChange={(e) => updateAnswer({ text: e.target.value }, true)}
                                            placeholder={
                                                currentQ.options.placeholder ??
                                                'Tuliskan uraian jawaban Anda dengan jelas dan terstruktur...'
                                            }
                                            className="w-full rounded-2xl border border-[#DCE4E0] bg-[#FAFBF9] p-4 text-sm leading-relaxed text-[#112420] focus:border-[#0E4D45] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0E4D45]/15"
                                        />
                                        <p className="mt-1.5 text-right text-[11px] text-slate-400 tabular-nums">
                                            {(currentAns.text ?? '').trim().split(/\s+/).filter(Boolean).length} kata ·
                                            Tersimpan otomatis
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Bottom Prev / Next Bar */}
                        <div className="mt-4 flex items-center justify-between gap-3">
                            <button
                                type="button"
                                disabled={currentIndex === 0}
                                onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
                                className="inline-flex items-center gap-2 rounded-full border border-[#DCE4E0] bg-white px-5 py-2.5 text-xs font-semibold text-[#112420] shadow-xs hover:bg-[#ECF2F0] disabled:opacity-40"
                            >
                                <ArrowLeft className="h-3.5 w-3.5" />
                                Soal Sebelumnya
                            </button>

                            <button
                                type="button"
                                disabled={currentIndex >= questions.length - 1}
                                onClick={() => setCurrentIndex((i) => Math.min(questions.length - 1, i + 1))}
                                className="inline-flex items-center gap-2 rounded-full bg-[#0E4D45] px-5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#0B3E38] disabled:opacity-40"
                            >
                                Soal Berikutnya
                                <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                        </div>
                    </section>
                )}

                {/* RIGHT: Sticky Question Navigation Sidebar (50 Soal Grid!) */}
                <aside className="hidden lg:col-span-4 lg:block xl:col-span-3">
                    <div className="card-surface sticky top-[88px] p-5">{navPanelContent}</div>
                </aside>
            </main>

            {/* Mobile Right Slide-Over Navigation Drawer */}
            {mobileDrawerOpen && (
                <div className="fixed inset-0 z-50 flex justify-end bg-black/40 lg:hidden">
                    <div className="h-full w-80 max-w-full bg-white p-5 shadow-2xl">
                        <div className="mb-3 flex justify-end">
                            <button
                                type="button"
                                onClick={() => setMobileDrawerOpen(false)}
                                className="rounded-full bg-[#F5F6F1] p-2 text-slate-600"
                            >
                                <X className="h-4 w-4" />
                            </button>
                        </div>
                        {navPanelContent}
                    </div>
                </div>
            )}

            {/* Image Zoom Lightbox */}
            {zoomImageUrl && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
                    onClick={() => setZoomImageUrl(null)}
                >
                    <div className="relative max-h-[90vh] max-w-4xl overflow-auto rounded-2xl bg-white p-3">
                        <button
                            type="button"
                            onClick={() => setZoomImageUrl(null)}
                            className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-[#0E4D45] text-white"
                        >
                            <X className="h-4 w-4" />
                        </button>
                        <img src={zoomImageUrl} alt="Zoom soal" className="max-h-[84vh] w-auto object-contain" />
                    </div>
                </div>
            )}

            {/* Submit Confirmation Modal */}
            {submitModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="card-surface w-full max-w-md p-6">
                        <h3 className="text-lg font-bold text-[#112420]">Konfirmasi Kumpulkan Ujian</h3>
                        <p className="mt-2 text-xs leading-relaxed text-slate-600">
                            Anda telah menjawab <strong>{stats.answered}</strong> dari{' '}
                            <strong>{stats.total}</strong> soal
                            {stats.unanswered > 0 && (
                                <span className="text-red-600"> ({stats.unanswered} soal masih kosong)</span>
                            )}
                            {stats.flagged > 0 && (
                                <span className="text-amber-700"> dan {stats.flagged} soal ditandai ragu-ragu</span>
                            )}
                            . Setelah dikumpulkan, jawaban tidak dapat diubah lagi.
                        </p>

                        {submitError && (
                            <div className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700">
                                {submitError}
                            </div>
                        )}

                        <div className="mt-6 flex justify-end gap-2.5">
                            <button
                                type="button"
                                onClick={() => setSubmitModalOpen(false)}
                                className="rounded-full border border-[#DCE4E0] px-4 py-2 text-xs font-semibold text-slate-600"
                            >
                                Periksa Lagi
                            </button>
                            <button
                                type="button"
                                disabled={submitting}
                                onClick={() => handleFinalSubmit(false)}
                                className="rounded-full bg-[#0E4D45] px-5 py-2 text-xs font-bold text-white hover:bg-[#0B3E38] disabled:opacity-50"
                            >
                                {submitting ? 'Mengumpulkan...' : 'Ya, Kumpulkan Sekarang'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
