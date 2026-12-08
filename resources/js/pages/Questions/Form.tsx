import { Link, router } from '@inertiajs/react';
import { ArrowLeft, ImagePlus, Plus, Save, Trash2, X } from 'lucide-react';
import { type FormEvent, useState } from 'react';

import { AppLayout } from '../../layouts/AppLayout';
import {
    type ChoiceItem,
    type MatchingItem,
    type OrderingItem,
    type QuestionAnswerKey,
    type QuestionOptions,
    getCsrfToken,
} from '../../types/app';

interface CourseOpt {
    id: number;
    code: string;
    name: string;
}

interface EditQuestion {
    id: number;
    course_id: number;
    question_type: string;
    topic: string;
    difficulty: string;
    variant_group: string;
    default_points: number;
    stem_html: string;
    media_ids: string[];
    options: QuestionOptions;
    answer_key: QuestionAnswerKey;
    scoring_mode: string;
    explanation: string;
}

export default function QuestionForm({
    courses,
    editQuestion,
}: {
    courses: CourseOpt[];
    editQuestion?: EditQuestion;
}) {
    const isEdit = Boolean(editQuestion);

    const [courseID, setCourseID] = useState(String(editQuestion?.course_id ?? courses[0]?.id ?? ''));
    const [qType, setQType] = useState(editQuestion?.question_type ?? 'multiple_choice');
    const [topic, setTopic] = useState(editQuestion?.topic ?? '');
    const [difficulty, setDifficulty] = useState(editQuestion?.difficulty ?? 'sedang');
    const [points, setPoints] = useState(String(editQuestion?.default_points ?? 2));
    const [scoringMode, setScoringMode] = useState(editQuestion?.scoring_mode ?? 'exact');
    const [stemHTML, setStemHTML] = useState(editQuestion?.stem_html ?? '');
    const [explanation, setExplanation] = useState(editQuestion?.explanation ?? '');
    const [mediaIDs, setMediaIDs] = useState<string[]>(editQuestion?.media_ids ?? []);

    // Choices for MC & Multiple Select
    const [choices, setChoices] = useState<ChoiceItem[]>(
        editQuestion?.options?.choices?.length
            ? editQuestion.options.choices
            : [
                  { id: 'A', text: '', pin_last: false },
                  { id: 'B', text: '', pin_last: false },
                  { id: 'C', text: '', pin_last: false },
                  { id: 'D', text: '', pin_last: false },
              ],
    );
    const [correctID, setCorrectID] = useState(editQuestion?.answer_key?.correct_id ?? 'A');
    const [correctIDs, setCorrectIDs] = useState<string[]>(editQuestion?.answer_key?.correct_ids ?? ['A']);

    // Matching
    const [leftItems, setLeftItems] = useState<MatchingItem[]>(
        editQuestion?.options?.left_items?.length
            ? editQuestion.options.left_items
            : [
                  { id: 'L1', text: '' },
                  { id: 'L2', text: '' },
                  { id: 'L3', text: '' },
              ],
    );
    const [rightItems, setRightItems] = useState<MatchingItem[]>(
        editQuestion?.options?.right_items?.length
            ? editQuestion.options.right_items
            : [
                  { id: 'R1', text: '' },
                  { id: 'R2', text: '' },
                  { id: 'R3', text: '' },
                  { id: 'R4', text: '' },
              ],
    );
    const [pairs, setPairs] = useState<Record<string, string>>(
        editQuestion?.answer_key?.pairs ?? { L1: 'R1', L2: 'R2', L3: 'R3' },
    );

    // True/False
    const [boolValue, setBoolValue] = useState<boolean>(editQuestion?.answer_key?.bool_value ?? true);

    // Short Answer
    const [acceptedTexts, setAcceptedTexts] = useState(
        (editQuestion?.answer_key?.accepted_texts ?? []).join(' | '),
    );

    // Ordering
    const [orderItems, setOrderItems] = useState<OrderingItem[]>(
        editQuestion?.options?.items?.length
            ? editQuestion.options.items
            : [
                  { id: 'A', text: '' },
                  { id: 'B', text: '' },
                  { id: 'C', text: '' },
                  { id: 'D', text: '' },
              ],
    );

    // Essay Rubric
    const [rubric, setRubric] = useState(editQuestion?.answer_key?.rubric ?? '');

    const [uploading, setUploading] = useState(false);
    const [uploadErr, setUploadErr] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    async function uploadImageFile(file: File): Promise<string | null> {
        setUploading(true);
        setUploadErr(null);
        try {
            const fd = new FormData();
            fd.append('image', file);
            const res = await fetch('/media/questions', {
                method: 'POST',
                headers: { 'X-XSRF-TOKEN': getCsrfToken(), Accept: 'application/json' },
                body: fd,
            });
            const json = await res.json();
            if (!res.ok) {
                setUploadErr(json.error ?? 'Gagal mengunggah gambar.');
                return null;
            }
            return json.uuid as string;
        } catch {
            setUploadErr('Gagal terhubung ke server saat upload gambar.');
            return null;
        } finally {
            setUploading(false);
        }
    }

    async function handleStemImageUpload(file: File | undefined) {
        if (!file) return;
        const uid = await uploadImageFile(file);
        if (uid) setMediaIDs((prev) => [...prev, uid]);
    }

    async function handleChoiceImageUpload(idx: number, file: File | undefined) {
        if (!file) return;
        const uid = await uploadImageFile(file);
        if (uid) {
            setChoices((prev) => prev.map((c, i) => (i === idx ? { ...c, media_uuid: uid } : c)));
        }
    }

    function handleSubmit(e: FormEvent) {
        e.preventDefault();
        setSaving(true);

        const options: QuestionOptions = {};
        const answerKey: QuestionAnswerKey = {};

        if (qType === 'multiple_choice') {
            options.choices = choices.filter((c) => c.text.trim() !== '' || c.media_uuid);
            answerKey.correct_id = correctID;
        } else if (qType === 'multiple_select') {
            options.choices = choices.filter((c) => c.text.trim() !== '' || c.media_uuid);
            answerKey.correct_ids = correctIDs;
        } else if (qType === 'matching') {
            options.left_items = leftItems.filter((l) => l.text.trim() !== '');
            options.right_items = rightItems.filter((r) => r.text.trim() !== '');
            answerKey.pairs = pairs;
        } else if (qType === 'true_false') {
            answerKey.bool_value = boolValue;
        } else if (qType === 'short_answer') {
            answerKey.accepted_texts = acceptedTexts
                .split('|')
                .map((s) => s.trim())
                .filter(Boolean);
        } else if (qType === 'ordering') {
            const valid = orderItems.filter((o) => o.text.trim() !== '');
            options.items = valid;
            answerKey.correct_order = valid.map((o) => o.id);
        } else if (qType === 'essay') {
            answerKey.rubric = rubric;
        }

        const payload = {
            course_id: Number(courseID),
            question_type: qType,
            topic,
            difficulty,
            default_points: Number(points) || 2,
            scoring_mode: qType === 'essay' ? 'manual' : scoringMode,
            stem_html: stemHTML,
            media_ids: mediaIDs,
            options,
            answer_key: answerKey,
            explanation,
        };

        if (isEdit && editQuestion) {
            router.put(`/questions/${editQuestion.id}`, payload as unknown as Record<string, never>, {
                onFinish: () => setSaving(false),
            });
        } else {
            router.post('/questions', payload as unknown as Record<string, never>, {
                onFinish: () => setSaving(false),
            });
        }
    }

    return (
        <AppLayout
            heroEyebrow="Bank Soal · Input Satuan"
            heroTitle={isEdit ? `Edit Soal #${editQuestion?.id}` : 'Buat 1 Soal Baru (7 Tipe + Gambar)'}
            heroActions={
                <Link
                    href="/questions"
                    className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/18"
                >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    Kembali ke Bank Soal
                </Link>
            }
        >
            <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                <div className="card-surface space-y-5 p-6 lg:col-span-8">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-700">Mata Kuliah *</label>
                            <select
                                value={courseID}
                                onChange={(e) => setCourseID(e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                            >
                                {courses.map((c) => (
                                    <option key={c.id} value={c.id}>
                                        {c.code} — {c.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="sm:col-span-2">
                            <label className="block text-xs font-semibold text-slate-700">Tipe Soal *</label>
                            <select
                                value={qType}
                                onChange={(e) => {
                                    const next = e.target.value;
                                    setQType(next);
                                    if (next === 'matching' || next === 'multiple_select' || next === 'ordering') {
                                        setScoringMode('partial');
                                    } else if (next === 'essay') {
                                        setScoringMode('manual');
                                    } else {
                                        setScoringMode('exact');
                                    }
                                }}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm font-semibold text-[#0E4D45] focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                            >
                                <option value="multiple_choice">Pilihan Ganda Tunggal (A–E)</option>
                                <option value="multiple_select">Pilihan Ganda Kompleks (Banyak Jawaban)</option>
                                <option value="matching">Pencocokan (Matching Kiri ↔ Kanan)</option>
                                <option value="true_false">Benar / Salah</option>
                                <option value="short_answer">Isian Singkat</option>
                                <option value="ordering">Pengurutan (Ordering)</option>
                                <option value="essay">Esai / Uraian (Koreksi Manual)</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Topik / Bab</label>
                            <input
                                type="text"
                                value={topic}
                                onChange={(e) => setTopic(e.target.value)}
                                placeholder="Contoh: PostgreSQL"
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Kesulitan</label>
                            <select
                                value={difficulty}
                                onChange={(e) => setDifficulty(e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                            >
                                <option value="mudah">Mudah</option>
                                <option value="sedang">Sedang</option>
                                <option value="sulit">Sulit</option>
                            </select>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Bobot Poin</label>
                            <input
                                type="number"
                                step="0.5"
                                min="0.5"
                                value={points}
                                onChange={(e) => setPoints(e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm tabular-nums focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                            />
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-slate-700">Mode Skor</label>
                            <select
                                value={qType === 'essay' ? 'manual' : scoringMode}
                                disabled={qType === 'essay'}
                                onChange={(e) => setScoringMode(e.target.value)}
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                            >
                                <option value="exact">Exact (Semua benar)</option>
                                <option value="partial">Partial (Parsial)</option>
                                {qType === 'essay' && <option value="manual">Manual</option>}
                            </select>
                        </div>
                    </div>

                    {/* Question Stem + Image Attachment */}
                    <div>
                        <label className="block text-xs font-semibold text-slate-700">
                            Teks Pertanyaan Soal *
                        </label>
                        <textarea
                            required
                            rows={4}
                            value={stemHTML}
                            onChange={(e) => setStemHTML(e.target.value)}
                            placeholder="Tuliskan pertanyaan soal di sini..."
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm text-[#112420] focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                        />
                        <div className="mt-2 flex flex-wrap items-center gap-3">
                            <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-[#DCE4E0] bg-[#ECF2F0] px-4 py-1.5 text-xs font-semibold text-[#0E4D45] hover:bg-[#DCEBE6]">
                                <ImagePlus className="h-3.5 w-3.5" />
                                <span>{uploading ? 'Mengunggah...' : 'Tambah Gambar Soal (PNG/JPG/WEBP)'}</span>
                                <input
                                    type="file"
                                    accept="image/png,image/jpeg,image/webp"
                                    className="hidden"
                                    onChange={(e) => handleStemImageUpload(e.target.files?.[0])}
                                />
                            </label>
                            {uploadErr && <span className="text-xs text-red-600">{uploadErr}</span>}
                        </div>

                        {mediaIDs.length > 0 && (
                            <div className="mt-3 flex flex-wrap gap-3">
                                {mediaIDs.map((uid) => (
                                    <div
                                        key={uid}
                                        className="relative overflow-hidden rounded-2xl border border-[#DCE4E0] bg-[#FAFBF9] p-2"
                                    >
                                        <img
                                            src={`/media/questions/${uid}`}
                                            alt="Gambar soal"
                                            className="max-h-36 rounded-xl object-contain"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setMediaIDs((prev) => prev.filter((m) => m !== uid))}
                                            className="absolute top-2 right-2 flex h-6 w-6 items-center justify-center rounded-full bg-red-600 text-white"
                                        >
                                            <X className="h-3.5 w-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Dynamic Options Editor */}
                    {(qType === 'multiple_choice' || qType === 'multiple_select') && (
                        <div className="space-y-3 border-t border-slate-100 pt-4">
                            <div className="flex items-center justify-between">
                                <h3 className="text-xs font-bold text-[#112420]">
                                    Opsi Jawaban (Urutan A–E akan otomatis diacak antar Paket A &amp; Paket B)
                                </h3>
                                {choices.length < 6 && (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setChoices((prev) => [
                                                ...prev,
                                                { id: String.fromCharCode(65 + prev.length), text: '', pin_last: false },
                                            ])
                                        }
                                        className="inline-flex items-center gap-1 rounded-full bg-[#ECF2F0] px-3 py-1 text-xs font-semibold text-[#0E4D45]"
                                    >
                                        <Plus className="h-3 w-3" />
                                        Tambah Opsi
                                    </button>
                                )}
                            </div>
                            {choices.map((c, idx) => {
                                const isChecked =
                                    qType === 'multiple_choice'
                                        ? correctID === c.id
                                        : correctIDs.includes(c.id);
                                return (
                                    <div
                                        key={c.id}
                                        className={`rounded-2xl border p-3 ${
                                            isChecked ? 'border-[#0E4D45] bg-[#ECF2F0]/50' : 'border-[#E7ECE9] bg-[#FAFBF9]'
                                        }`}
                                    >
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-bold text-[#0E4D45]">
                                                <input
                                                    type={qType === 'multiple_choice' ? 'radio' : 'checkbox'}
                                                    name="correct_choice"
                                                    checked={isChecked}
                                                    onChange={() => {
                                                        if (qType === 'multiple_choice') {
                                                            setCorrectID(c.id);
                                                        } else {
                                                            setCorrectIDs((prev) =>
                                                                prev.includes(c.id)
                                                                    ? prev.filter((x) => x !== c.id)
                                                                    : [...prev, c.id],
                                                            );
                                                        }
                                                    }}
                                                    className="h-4 w-4 text-[#0E4D45]"
                                                />
                                                Kunci {c.id}
                                            </label>
                                            <input
                                                type="text"
                                                value={c.text}
                                                onChange={(e) =>
                                                    setChoices((prev) =>
                                                        prev.map((item, i) =>
                                                            i === idx ? { ...item, text: e.target.value } : item,
                                                        ),
                                                    )
                                                }
                                                placeholder={`Teks pilihan ${c.id}...`}
                                                className="min-w-[200px] flex-1 rounded-xl border border-[#DCE4E0] bg-white px-3 py-1.5 text-sm focus:border-[#0E4D45] focus:outline-none"
                                            />
                                            <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#DCE4E0] bg-white px-2.5 py-1 text-[11px] font-medium text-slate-600 hover:bg-[#ECF2F0]">
                                                <ImagePlus className="h-3 w-3" />
                                                Img
                                                <input
                                                    type="file"
                                                    accept="image/png,image/jpeg,image/webp"
                                                    className="hidden"
                                                    onChange={(e) => handleChoiceImageUpload(idx, e.target.files?.[0])}
                                                />
                                            </label>
                                            <label className="inline-flex items-center gap-1 text-[11px] text-slate-500">
                                                <input
                                                    type="checkbox"
                                                    checked={Boolean(c.pin_last)}
                                                    onChange={(e) =>
                                                        setChoices((prev) =>
                                                            prev.map((item, i) =>
                                                                i === idx ? { ...item, pin_last: e.target.checked } : item,
                                                            ),
                                                        )
                                                    }
                                                />
                                                Tetap di akhir
                                            </label>
                                        </div>
                                        {c.media_uuid && (
                                            <div className="mt-2 flex items-center gap-2">
                                                <img
                                                    src={`/media/questions/${c.media_uuid}`}
                                                    alt={`Opsi ${c.id}`}
                                                    className="h-16 rounded-lg border border-[#DCE4E0]"
                                                />
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setChoices((prev) =>
                                                            prev.map((item, i) =>
                                                                i === idx ? { ...item, media_uuid: null } : item,
                                                            ),
                                                        )
                                                    }
                                                    className="text-xs text-red-600 hover:underline"
                                                >
                                                    Hapus gambar
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {qType === 'matching' && (
                        <div className="space-y-4 border-t border-slate-100 pt-4">
                            <p className="rounded-xl bg-[#ECF2F0] px-3.5 py-2 text-xs text-[#0E4D45]">
                                Kolom kiri &amp; kanan akan otomatis diacak independen antar Paket A &amp; Paket B. Tambahkan item kanan ekstra sebagai pengecoh (*distractor*).
                            </p>
                            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-[#112420]">Premis Kiri &amp; Kunci Pasangan</span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const id = `L${leftItems.length + 1}`;
                                                setLeftItems((p) => [...p, { id, text: '' }]);
                                            }}
                                            className="text-xs font-semibold text-[#0E4D45] hover:underline"
                                        >
                                            + Tambah Kiri
                                        </button>
                                    </div>
                                    {leftItems.map((l, idx) => (
                                        <div key={l.id} className="space-y-1.5 rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] p-2.5">
                                            <div className="flex items-center gap-2">
                                                <span className="font-mono text-xs font-bold text-[#0E4D45]">{l.id}</span>
                                                <input
                                                    type="text"
                                                    value={l.text}
                                                    onChange={(e) =>
                                                        setLeftItems((p) =>
                                                            p.map((it, i) => (i === idx ? { ...it, text: e.target.value } : it)),
                                                        )
                                                    }
                                                    placeholder="Teks premis kiri..."
                                                    className="flex-1 rounded-lg border border-[#DCE4E0] bg-white px-2.5 py-1.5 text-xs"
                                                />
                                            </div>
                                            <select
                                                value={pairs[l.id] ?? ''}
                                                onChange={(e) => setPairs((p) => ({ ...p, [l.id]: e.target.value }))}
                                                className="w-full rounded-lg border border-[#DCE4E0] bg-white px-2.5 py-1 text-xs text-[#0E4D45]"
                                            >
                                                <option value="">-- Pilih Pasangan Benar --</option>
                                                {rightItems.map((r) => (
                                                    <option key={r.id} value={r.id}>
                                                        {r.id}: {r.text || '(kosong)'}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                    ))}
                                </div>

                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-bold text-[#112420]">Pilihan Kanan (Termasuk Pengecoh)</span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const id = `R${rightItems.length + 1}`;
                                                setRightItems((p) => [...p, { id, text: '' }]);
                                            }}
                                            className="text-xs font-semibold text-[#0E4D45] hover:underline"
                                        >
                                            + Tambah Kanan
                                        </button>
                                    </div>
                                    {rightItems.map((r, idx) => (
                                        <div key={r.id} className="flex items-center gap-2 rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] p-2.5">
                                            <span className="font-mono text-xs font-bold text-[#0E4D45]">{r.id}</span>
                                            <input
                                                type="text"
                                                value={r.text}
                                                onChange={(e) =>
                                                    setRightItems((p) =>
                                                        p.map((it, i) => (i === idx ? { ...it, text: e.target.value } : it)),
                                                    )
                                                }
                                                placeholder="Teks pilihan pasangan kanan..."
                                                className="flex-1 rounded-lg border border-[#DCE4E0] bg-white px-2.5 py-1.5 text-xs"
                                            />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    )}

                    {qType === 'true_false' && (
                        <div className="border-t border-slate-100 pt-4">
                            <label className="block text-xs font-semibold text-slate-700">Kunci Jawaban Benar/Salah</label>
                            <div className="mt-2 flex gap-3">
                                {[
                                    { val: true, label: 'Benar (TRUE)' },
                                    { val: false, label: 'Salah (FALSE)' },
                                ].map((opt) => (
                                    <button
                                        key={String(opt.val)}
                                        type="button"
                                        onClick={() => setBoolValue(opt.val)}
                                        className={`rounded-full px-5 py-2 text-xs font-semibold ${
                                            boolValue === opt.val
                                                ? 'bg-[#0E4D45] text-white'
                                                : 'border border-[#DCE4E0] bg-[#FAFBF9] text-slate-700'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {qType === 'short_answer' && (
                        <div className="border-t border-slate-100 pt-4">
                            <label className="block text-xs font-semibold text-slate-700">
                                Kunci Jawaban Diterima (pisahkan variasi dengan tanda <code>|</code>)
                            </label>
                            <input
                                type="text"
                                value={acceptedTexts}
                                onChange={(e) => setAcceptedTexts(e.target.value)}
                                placeholder="Contoh: HAVING | having"
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm focus:border-[#0E4D45] focus:bg-white focus:outline-none"
                            />
                        </div>
                    )}

                    {qType === 'ordering' && (
                        <div className="space-y-2 border-t border-slate-100 pt-4">
                            <div className="flex items-center justify-between">
                                <span className="text-xs font-bold text-[#112420]">
                                    Masukkan Item Sesuai Urutan Benar (1 → Akhir; saat ujian akan diacak otomatis per paket)
                                </span>
                                <button
                                    type="button"
                                    onClick={() =>
                                        setOrderItems((p) => [
                                            ...p,
                                            { id: String.fromCharCode(65 + p.length), text: '' },
                                        ])
                                    }
                                    className="text-xs font-semibold text-[#0E4D45] hover:underline"
                                >
                                    + Tambah Langkah
                                </button>
                            </div>
                            {orderItems.map((it, idx) => (
                                <div key={it.id} className="flex items-center gap-2">
                                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#0E4D45] text-xs font-bold text-white">
                                        {idx + 1}
                                    </span>
                                    <input
                                        type="text"
                                        value={it.text}
                                        onChange={(e) =>
                                            setOrderItems((p) =>
                                                p.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x)),
                                            )
                                        }
                                        placeholder={`Langkah ke-${idx + 1}...`}
                                        className="flex-1 rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2 text-sm"
                                    />
                                    {orderItems.length > 2 && (
                                        <button
                                            type="button"
                                            onClick={() => setOrderItems((p) => p.filter((_, i) => i !== idx))}
                                            className="text-red-500"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}

                    {qType === 'essay' && (
                        <div className="border-t border-slate-100 pt-4">
                            <label className="block text-xs font-semibold text-slate-700">
                                Rubrik / Kunci Acuan Penilaian Esai (hanya tampil bagi Dosen/Superadmin)
                            </label>
                            <textarea
                                rows={3}
                                value={rubric}
                                onChange={(e) => setRubric(e.target.value)}
                                placeholder="Tuliskan poin kriteria penilaian..."
                                className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2.5 text-sm"
                            />
                        </div>
                    )}

                    <div className="border-t border-slate-100 pt-4">
                        <label className="block text-xs font-semibold text-slate-700">
                            Pembahasan (Opsional)
                        </label>
                        <textarea
                            rows={2}
                            value={explanation}
                            onChange={(e) => setExplanation(e.target.value)}
                            placeholder="Penjelasan jawaban benar untuk review..."
                            className="mt-1.5 w-full rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3.5 py-2 text-sm"
                        />
                    </div>

                    <div className="flex justify-end gap-2.5 border-t border-slate-100 pt-4">
                        <Link
                            href="/questions"
                            className="rounded-full border border-[#DCE4E0] px-5 py-2.5 text-xs font-semibold text-slate-600"
                        >
                            Batal
                        </Link>
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-2 rounded-full bg-[#0E4D45] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0B3E38]"
                        >
                            <Save className="h-3.5 w-3.5" />
                            {saving ? 'Menyimpan...' : 'Simpan ke Bank Soal'}
                        </button>
                    </div>
                </div>

                {/* Live Preview Panel */}
                <aside className="card-surface h-fit p-5 lg:sticky lg:top-6 lg:col-span-4">
                    <span className="rounded-full bg-[#ECF2F0] px-3 py-1 text-[11px] font-semibold text-[#0E4D45]">
                        Live Preview Tampilan Mahasiswa
                    </span>
                    <p className="mt-4 text-sm leading-relaxed font-medium whitespace-pre-wrap text-[#112420]">
                        {stemHTML || 'Teks pertanyaan akan muncul di sini...'}
                    </p>
                    {mediaIDs.map((uid) => (
                        <img
                            key={uid}
                            src={`/media/questions/${uid}`}
                            alt="Preview"
                            className="mt-3 max-h-48 w-full rounded-xl border border-[#E7ECE9] bg-[#FAFBF9] object-contain p-1"
                        />
                    ))}
                    <div className="mt-4 space-y-2 text-xs text-slate-600">
                        {(qType === 'multiple_choice' || qType === 'multiple_select') &&
                            choices
                                .filter((c) => c.text || c.media_uuid)
                                .map((c) => (
                                    <div
                                        key={c.id}
                                        className="rounded-xl border border-[#DCE4E0] bg-[#FAFBF9] px-3 py-2"
                                    >
                                        <span className="mr-2 font-bold text-[#0E4D45]">{c.id}.</span>
                                        {c.text}
                                    </div>
                                ))}
                        {qType === 'matching' && (
                            <p className="rounded-xl bg-[#F5F6F1] p-3 text-xs text-slate-500">
                                {leftItems.filter((l) => l.text).length} premis kiri ×{' '}
                                {rightItems.filter((r) => r.text).length} pilihan kanan (otomatis diacak antar paket).
                            </p>
                        )}
                    </div>
                </aside>
            </form>
        </AppLayout>
    );
}
