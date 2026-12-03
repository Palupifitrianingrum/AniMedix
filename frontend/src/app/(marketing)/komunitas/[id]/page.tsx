"use client";

import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, Heart, MessageCircle, MessagesSquare, Send, X } from "lucide-react";
import { Avatar, Badge, Button } from "@/components/ui";
import { PostActionBar } from "../PostActionBar";
import { PostOwnerMenu } from "../PostOwnerMenu";
import { useCommunityStore } from "@/store/useCommunityStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useMounted } from "@/hooks/useMounted";
import { initials } from "@/lib/format";
import { toast } from "@/store/useToastStore";

/* Detail diskusi komunitas - isi pertanyaan, daftar komentar, dan form balasan */

export default function DetailDiskusiPage() {
  const router = useRouter();
  const { id } = useParams<{ id: string }>();
  const mounted = useMounted();
  const { posts, comments, likes, likedIds, addComment, toggleLike, fetchComments } = useCommunityStore();

  React.useEffect(() => {
    if (!mounted || !id) return;
    fetchComments(id);
    const timer = setInterval(() => {
      if (!document.hidden) fetchComments(id);
    }, 5000);
    return () => clearInterval(timer);
  }, [mounted, id, fetchComments]);
  const user = useAuthStore((s) => s.user);
  const [text, setText] = React.useState("");
  const [replyTo, setReplyTo] = React.useState<{ id: string; authorName: string } | null>(null);
  const [expandedReplies, setExpandedReplies] = React.useState<Record<string, boolean>>({});
  const endRef = React.useRef<HTMLDivElement>(null);

  const authorName = user?.full_name || "Peternak";
  const post = posts.find((p) => p.id === id);
  const thread = comments[id] ?? [];
  const others = posts.filter((p) => p.id !== id).slice(0, 4);

  // Data diskusi tersimpan di localStorage, jadi baru ditampilkan setelah di browser.
  if (!mounted) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <div className="h-12 w-40 animate-pulse rounded-2xl bg-slate-100" />
        <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />
      </div>
    );
  }

  if (!post) {
    return (
      <div className="flex flex-col items-center gap-3 py-20 text-center">
        <MessagesSquare className="h-10 w-10 text-slate-400" aria-hidden="true" />
        <h1 className="font-display text-3xl text-teal-dark">Diskusi tidak ditemukan</h1>
        <p className="text-slate-500">Diskusi yang kamu cari mungkin sudah dihapus.</p>
        <Link href="/komunitas" className="mt-2 rounded-2xl bg-teal-accent px-6 py-3 font-bold text-white hover:bg-teal-base">
          Kembali ke komunitas
        </Link>
      </div>
    );
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    addComment(post.id, {
      authorInitials: initials(authorName),
      authorName,
      text: value,
      parentId: replyTo?.id,
    });
    if (replyTo) {
      setExpandedReplies((prev) => ({ ...prev, [replyTo.id]: true }));
    }
    setText("");
    setReplyTo(null);
    toast(replyTo ? "Balasan terkirim" : "Komentar terkirim");
    requestAnimationFrame(() => endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }));
  };

  const topLevelComments = thread.filter((c) => !c.parentId);
  const getReplies = (parentId: string) => thread.filter((c) => c.parentId === parentId);

  const startReply = (parentId: string, targetAuthor: string) => {
    setReplyTo({ id: parentId, authorName: targetAuthor });
    setText((prev) =>
      prev.startsWith(`@${targetAuthor}`) ? prev : `@${targetAuthor} ${prev}`
    );
    document.getElementById("komentar-input")?.focus();
  };

  const renderCommentText = (raw: string) => {
    const match = raw.match(/^(@[A-Za-z0-9_.\s]+?)(?=\s|$)/);
    if (!match) return raw;
    return (
      <>
        <span className="font-medium text-teal-base">{match[1]}</span>
        {raw.slice(match[1].length)}
      </>
    );
  };

  return (
    <>
      <title>{`AniMedix - Diskusi ${post.authorName}`}</title>
      <Link
        href="/komunitas"
        aria-label="Kembali ke komunitas"
        className="mb-6 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-border-hairline bg-white text-teal-dark hover:bg-slate-50 transition-colors"
      >
        <ChevronLeft className="h-5 w-5" />
      </Link>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-5">
          {/* Pertanyaan utama */}
          <article className="flex gap-4 rounded-2xl border border-border-hairline bg-white p-6 shadow-[0_4px_20px_-2px_rgba(19,53,57,0.05)]">
            <Avatar name={post.authorInitials} size="lg" colorPreset="neutral" className="rounded-2xl" />
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <div className="flex items-center gap-2">
                <b className="font-display text-xl text-teal-dark">{post.authorName}</b>
                <small className="text-xs font-bold text-slate-400">{post.time}</small>
                <PostOwnerMenu post={post} onDeleted={() => router.push("/komunitas")} />
              </div>
              <h1 className="font-body text-xl leading-snug text-teal-dark sm:text-2xl">{post.text}</h1>
              {post.tag && (
                <div>
                  <Badge variant="teal" size="sm">{post.tag}</Badge>
                </div>
              )}
              <PostActionBar
                postId={post.id}
                commentCount={thread.length}
                onCommentClick={() => document.getElementById("komentar-input")?.focus()}
              />
            </div>
          </article>

          {/* Komentar */}
          <section aria-labelledby="komentar" className="flex flex-col gap-4">
            <h2 id="komentar" className="px-1 font-display text-2xl text-teal-dark">
              Komentar ({thread.length})
            </h2>

            {topLevelComments.length ? (
              <div className="rounded-2xl border border-border-hairline bg-white p-5 sm:p-6">
                <ul className="flex flex-col gap-5">
                  {topLevelComments.map((c) => {
                    const isVet = c.role === "Dokter Hewan";
                    const replies = getReplies(c.id);
                    const isExpanded = !!expandedReplies[c.id];
                    const likeCount = mounted ? (likes[c.id] ?? 0) : 0;
                    const isLiked = mounted && likedIds.includes(c.id);

                    return (
                      <li key={c.id} className="flex flex-col">
                        <div className="flex items-start gap-3">
                          <Avatar
                            name={c.authorInitials}
                            size="md"
                            colorPreset={isVet ? "teal" : "neutral"}
                            className="rounded-full shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm leading-relaxed text-teal-dark">
                              <b className="font-display font-semibold mr-2">{c.authorName}</b>
                              <span className="whitespace-pre-line">{renderCommentText(c.text)}</span>
                            </p>
                            <div className="mt-1.5 flex items-center gap-3.5 text-xs text-slate-400 font-medium">
                              <span>{c.time}</span>
                              {likeCount > 0 && (
                                <span className="tabular-nums">{likeCount} suka</span>
                              )}
                              <button
                                type="button"
                                onClick={() => startReply(c.id, c.authorName)}
                                className="font-semibold text-slate-500 hover:text-teal-dark transition-colors cursor-pointer"
                              >
                                Balas
                              </button>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleLike(c.id)}
                            aria-label="Suka komentar"
                            aria-pressed={isLiked}
                            className={`mt-1 shrink-0 transition-colors cursor-pointer ${
                              isLiked ? "text-rose-500" : "text-slate-400 hover:text-rose-500"
                            }`}
                          >
                            <Heart className={`h-4 w-4 ${isLiked ? "fill-rose-500" : ""}`} />
                          </button>
                        </div>

                        {replies.length > 0 && (
                          <div className="ml-11 mt-3 flex flex-col gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedReplies((prev) => ({
                                  ...prev,
                                  [c.id]: !prev[c.id],
                                }))
                              }
                              className="inline-flex items-center gap-2.5 self-start text-xs font-semibold text-slate-500 hover:text-teal-dark transition-colors cursor-pointer"
                            >
                              <span className="inline-block h-px w-6 bg-slate-300" />
                              <span>
                                {isExpanded
                                  ? "Sembunyikan balasan"
                                  : `Lihat balasan (${replies.length})`}
                              </span>
                            </button>

                            {isExpanded && (
                              <ul className="flex flex-col gap-3.5 pt-1">
                                {replies.map((r) => {
                                  const rIsVet = r.role === "Dokter Hewan";
                                  const rLikeCount = mounted ? (likes[r.id] ?? 0) : 0;
                                  const rIsLiked = mounted && likedIds.includes(r.id);

                                  return (
                                    <li key={r.id} className="flex items-start gap-2.5">
                                      <Avatar
                                        name={r.authorInitials}
                                        size="sm"
                                        colorPreset={rIsVet ? "teal" : "neutral"}
                                        className="rounded-full shrink-0"
                                      />
                                      <div className="min-w-0 flex-1">
                                        <p className="text-sm leading-relaxed text-teal-dark">
                                          <b className="font-display font-semibold mr-2">{r.authorName}</b>
                                          <span className="whitespace-pre-line">{renderCommentText(r.text)}</span>
                                        </p>
                                        <div className="mt-1 flex items-center gap-3.5 text-xs text-slate-400 font-medium">
                                          <span>{r.time}</span>
                                          {rLikeCount > 0 && (
                                            <span className="tabular-nums">{rLikeCount} suka</span>
                                          )}
                                          <button
                                            type="button"
                                            onClick={() => startReply(c.id, r.authorName)}
                                            className="font-semibold text-slate-500 hover:text-teal-dark transition-colors cursor-pointer"
                                          >
                                            Balas
                                          </button>
                                        </div>
                                      </div>

                                      <button
                                        type="button"
                                        onClick={() => toggleLike(r.id)}
                                        aria-label="Suka balasan"
                                        aria-pressed={rIsLiked}
                                        className={`mt-1 shrink-0 transition-colors cursor-pointer ${
                                          rIsLiked ? "text-rose-500" : "text-slate-400 hover:text-rose-500"
                                        }`}
                                      >
                                        <Heart className={`h-3.5 w-3.5 ${rIsLiked ? "fill-rose-500" : ""}`} />
                                      </button>
                                    </li>
                                  );
                                })}
                              </ul>
                            )}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border-hairline bg-surface-bg px-6 py-10 text-center">
                <MessageCircle className="h-9 w-9 text-slate-400" aria-hidden="true" />
                <h3 className="font-display text-xl text-teal-dark">Belum ada komentar</h3>
                <p className="text-slate-500">Bagikan pengalamanmu untuk membantu peternak ini.</p>
              </div>
            )}
            <div ref={endRef} />
          </section>

          {/* Form komentar */}
          <form
            onSubmit={submit}
            className="flex flex-col gap-3 rounded-2xl border border-border-hairline bg-white p-6 shadow-[0_4px_20px_-2px_rgba(19,53,57,0.05)]"
          >
            {replyTo && (
              <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2 text-xs text-slate-600">
                <span>
                  Membalas <b className="text-teal-dark">@{replyTo.authorName}</b>
                </span>
                <button
                  type="button"
                  onClick={() => setReplyTo(null)}
                  aria-label="Batalkan balasan"
                  className="text-slate-400 hover:text-teal-dark cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}
            <label className="flex flex-col gap-2 text-sm font-bold text-slate-600">
              {replyTo ? "Tulis balasan" : "Tulis komentar"}
              <textarea
                id="komentar-input"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={500}
                required
                rows={3}
                placeholder="Bagikan saran atau pengalamanmu..."
                className="w-full resize-y rounded-xl bg-white border border-slate-200/90 px-4 py-3 font-body text-sm sm:text-[15px] text-teal-dark shadow-2xs placeholder:text-slate-400 focus:border-teal-accent focus:outline-none focus:ring-3 focus:ring-teal-accent/15"
              />
            </label>
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-400">{text.length}/500</span>
              <Button type="submit" variant="teal" shape="rounded" leftIcon={<Send className="h-4 w-4" aria-hidden="true" />}>
                Kirim komentar
              </Button>
            </div>
          </form>
        </div>

        {/* Sidebar */}
        <aside className="flex flex-col gap-5 rounded-2xl border border-border-hairline bg-white p-6 lg:sticky lg:top-32">
          <div>
            <h3 className="mb-3 font-display text-2xl text-teal-dark">Diskusi Lainnya</h3>
            <ul className="flex flex-col">
              {others.map((o) => (
                <li key={o.id} className="border-b border-border-hairline last:border-0">
                  <Link
                    href={`/komunitas/${o.id}`}
                    className="group flex items-start gap-2 py-3 text-sm font-bold text-teal-dark hover:text-teal-base"
                  >
                    <span className="flex-1 leading-snug">{o.text}</span>
                    <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/komunitas" className="mt-3 inline-block text-sm font-bold text-teal-base hover:text-teal-dark">
              Lihat semua diskusi
            </Link>
          </div>
          <div className="border-t border-border-hairline pt-5">
            <h3 className="mb-1.5 font-display text-2xl text-teal-dark">Butuh dokter hewan?</h3>
            <p className="mb-3 text-sm leading-relaxed text-slate-500">
              Saran sesama peternak membantu, tetapi untuk hewan yang sakit, konsultasikan langsung ke dokter hewan.
            </p>
            <Link
              href="/dokter"
              className="inline-flex items-center justify-center rounded-2xl bg-teal-accent px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-teal-base"
            >
              Tanya Dokter
            </Link>
          </div>
        </aside>
      </div>
    </>
  );
}
