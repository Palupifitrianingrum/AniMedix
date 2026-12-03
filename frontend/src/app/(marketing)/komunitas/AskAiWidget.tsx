"use client";

import * as React from "react";
import {
  ArrowRight,
  Loader2,
  MessageSquare,
  Minus,
  RotateCcw,
  Sparkles,
  ThumbsDown,
  ThumbsUp,
} from "lucide-react";
import { getAccessToken } from "@/lib/api";
import { communityService } from "@/services/community";
import type { CommunityPost } from "@/data/community";
import { cn } from "@/lib/utils";

interface AiMessage {
  id: string;
  role: "user" | "ai";
  text: string;
  feedback?: "up" | "down";
}

interface AskAiWidgetProps {
  posts: CommunityPost[];
  activePostId: string | null;
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onSelectPost: (postId: string) => void;
}

const QUICK_PROMPTS = [
  "Ringkas poin penting dari diskusi ini",
  "Apa langkah penanganan awal yang aman?",
  "Kapan harus segera konsultasi dokter hewan?",
];

export function AskAiWidget({
  posts,
  activePostId,
  isOpen,
  onOpenChange,
  onSelectPost,
}: AskAiWidgetProps) {
  const [input, setInput] = React.useState("");
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [threads, setThreads] = React.useState<Record<string, AiMessage[]>>({});
  const [quotas, setQuotas] = React.useState<Record<string, number>>({});
  const listRef = React.useRef<HTMLDivElement>(null);

  const selectedPost =
    posts.find((p) => p.id === activePostId) ?? posts[0] ?? null;
  const postId = selectedPost?.id ?? "";
  const messages = postId ? (threads[postId] ?? []) : [];
  const remainingQuota = postId ? quotas[postId] : undefined;

  React.useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight });
  }, [messages.length, loading]);

  const sendQuestion = async (rawQuestion: string) => {
    const q = rawQuestion.trim();
    if (!q || !selectedPost || loading) return;

    if (!getAccessToken()) {
      setError("Silakan login terlebih dahulu untuk menggunakan Tanya AI.");
      return;
    }
    if (selectedPost.id.startsWith("post-")) {
      setError("Topik contoh lokal belum tersimpan di server. Pilih atau buat topik baru.");
      return;
    }

    setError(null);
    setInput("");
    const userMsg: AiMessage = {
      id: `u-${Date.now()}`,
      role: "user",
      text: q,
    };
    setThreads((prev) => ({
      ...prev,
      [selectedPost.id]: [...(prev[selectedPost.id] ?? []), userMsg],
    }));
    setLoading(true);

    try {
      const res = await communityService.askAi(selectedPost.id, q);
      const aiMsg: AiMessage = {
        id: res.id || `a-${Date.now()}`,
        role: "ai",
        text: res.answer,
      };
      setThreads((prev) => ({
        ...prev,
        [selectedPost.id]: [...(prev[selectedPost.id] ?? []), aiMsg],
      }));
      setQuotas((prev) => ({
        ...prev,
        [selectedPost.id]: res.remaining_quota,
      }));
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal memperoleh jawaban AI. Coba lagi nanti.";
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendQuestion(input);
  };

  const setFeedback = (msgId: string, fb: "up" | "down") => {
    if (!postId) return;
    setThreads((prev) => ({
      ...prev,
      [postId]: (prev[postId] ?? []).map((m) =>
        m.id === msgId ? { ...m, feedback: m.feedback === fb ? undefined : fb } : m
      ),
    }));
  };

  const resetThread = () => {
    if (!postId) return;
    setThreads((prev) => ({ ...prev, [postId]: [] }));
    setError(null);
  };

  const hasConversation = messages.length > 0;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {isOpen && (
        <section
          aria-label="Tanya AniMedix AI"
          className="w-[min(92vw,390px)] overflow-hidden rounded-2xl border border-border-hairline bg-white shadow-2xl"
        >
          {!hasConversation ? (
            /* State 1: Initial / Welcome State */
            <>
              <div className="bg-gradient-to-br from-[#133539] via-[#1f646b] to-[#21abb8] p-5 text-white">
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-xl leading-none text-white">
                      Tanya AI
                    </h3>
                    {remainingQuota !== undefined && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-white/15 px-2 py-0.5 text-[11px] font-bold text-white">
                        <Sparkles className="h-3 w-3" />
                        Sisa {remainingQuota}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenChange(false)}
                    aria-label="Tutup Tanya AI"
                    className="rounded-lg p-1 text-white/80 hover:bg-white/15 hover:text-white cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                </div>

                <p className="mb-3 text-xs leading-relaxed text-white/90">
                  Dapatkan ringkasan dan saran awal dari asisten AI AniMedix
                  berdasarkan diskusi topik ini.
                </p>

                <form
                  onSubmit={handleSubmit}
                  className="flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 shadow-sm"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Tanyakan sesuatu..."
                    disabled={loading || !selectedPost}
                    className="w-full bg-transparent text-xs text-teal-dark placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loading || !input.trim() || !selectedPost}
                    aria-label="Kirim pertanyaan"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-300 text-white transition-colors enabled:bg-teal-base enabled:hover:bg-teal-dark disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5" />
                    )}
                  </button>
                </form>
              </div>

              <div className="space-y-3 bg-white p-5">
                <div>
                  <p className="text-xs font-bold text-teal-dark">
                    Butuh bantuan memulai?
                  </p>
                  <p className="text-xs text-slate-500">
                    Pilih pertanyaan cepat di bawah atau ketik pertanyaan Anda.
                  </p>
                </div>

                {error && (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">
                    {error}
                  </p>
                )}

                <div className="flex flex-col gap-2">
                  {QUICK_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={loading || !selectedPost}
                      onClick={() => void sendQuestion(prompt)}
                      className="rounded-xl border border-teal-accent/40 bg-gradient-to-r from-[#f0fdfa] to-white px-3.5 py-2.5 text-left text-xs font-semibold text-teal-dark transition-all hover:border-teal-base hover:shadow-xs disabled:opacity-50 cursor-pointer"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                <p className="pt-2 text-center text-[11px] text-slate-400">
                  Jawaban AI bersifat edukatif &amp; bukan pengganti dokter hewan.
                </p>
              </div>
            </>
          ) : (
            /* State 2: Active Conversation State */
            <>
              <div className="flex items-center justify-between border-b-2 border-teal-accent/60 bg-white px-4 py-3">
                <button
                  type="button"
                  onClick={resetThread}
                  title="Bersihkan percakapan topik ini"
                  aria-label="Bersihkan percakapan"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-teal-dark cursor-pointer"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
                <div className="flex items-center gap-2">
                  <span className="font-display text-base text-teal-dark">
                    Tanya AI
                  </span>
                  {remainingQuota !== undefined && (
                    <span className="rounded-md border border-teal-accent/40 bg-teal-tint px-2 py-0.5 text-[11px] font-bold text-teal-base">
                      Sisa {remainingQuota}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  aria-label="Perkecil Tanya AI"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-teal-dark cursor-pointer"
                >
                  <Minus className="h-4 w-4" />
                </button>
              </div>

              <div
                ref={listRef}
                className="flex h-72 flex-col gap-3.5 overflow-y-auto bg-white p-4"
              >
                {selectedPost && (
                  <div className="rounded-xl border border-border-hairline bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
                    <span className="font-bold text-teal-dark">Topik:</span>{" "}
                    {selectedPost.text.slice(0, 80)}
                    {selectedPost.text.length > 80 ? "..." : ""}
                  </div>
                )}

                {messages.map((m) =>
                  m.role === "user" ? (
                    <div key={m.id} className="flex justify-end">
                      <div className="max-w-[82%] rounded-2xl bg-slate-100 px-3.5 py-2 text-xs font-medium text-teal-dark">
                        {m.text}
                      </div>
                    </div>
                  ) : (
                    <div key={m.id} className="flex items-start gap-2.5">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#1f646b] to-[#21abb8] text-white">
                        <Sparkles className="h-3.5 w-3.5" />
                      </span>
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <p className="whitespace-pre-line text-xs leading-relaxed text-teal-dark">
                          {m.text}
                        </p>
                        <div className="flex items-center gap-2 text-slate-400">
                          <button
                            type="button"
                            onClick={() => setFeedback(m.id, "up")}
                            aria-label="Jawaban membantu"
                            className={cn(
                              "rounded p-0.5 hover:text-teal-base cursor-pointer",
                              m.feedback === "up" && "text-teal-base"
                            )}
                          >
                            <ThumbsUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setFeedback(m.id, "down")}
                            aria-label="Jawaban kurang membantu"
                            className={cn(
                              "rounded p-0.5 hover:text-rose-500 cursor-pointer",
                              m.feedback === "down" && "text-rose-500"
                            )}
                          >
                            <ThumbsDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  )
                )}

                {loading && (
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-teal-base" />
                    <span>Menyusun jawaban AI...</span>
                  </div>
                )}

                {error && (
                  <p className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-600">
                    {error}
                  </p>
                )}
              </div>

              <div className="border-t border-border-hairline bg-white p-3">
                <form
                  onSubmit={handleSubmit}
                  className="flex items-center gap-2 rounded-xl border border-slate-300 px-3 py-1.5 focus-within:border-teal-base"
                >
                  <input
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder="Tanyakan sesuatu..."
                    disabled={loading}
                    className="w-full bg-transparent text-xs text-teal-dark placeholder:text-slate-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={loading || !input.trim()}
                    aria-label="Kirim pertanyaan"
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-300 text-white transition-colors enabled:bg-teal-base enabled:hover:bg-teal-dark disabled:opacity-60 cursor-pointer"
                  >
                    {loading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5" />
                    )}
                  </button>
                </form>
                <p className="mt-2 text-center text-[11px] text-slate-400">
                  Jawaban AI bersifat edukatif &amp; bukan pengganti dokter hewan.
                </p>
              </div>
            </>
          )}
        </section>
      )}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => onOpenChange(!isOpen)}
        aria-label={isOpen ? "Tutup Tanya AI" : "Buka Tanya AI"}
        className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#133539] via-[#1f646b] to-[#21abb8] text-white shadow-lg transition-transform hover:scale-105 cursor-pointer"
      >
        <MessageSquare className="h-5 w-5" />
      </button>
    </div>
  );
}

