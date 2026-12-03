"use client";

import * as React from "react";
import Link from "next/link";
import { MessagesSquare } from "lucide-react";
import { Avatar, Badge, Button, PageHeader, Select } from "@/components/ui";
import { PostActionBar } from "./PostActionBar";
import { PostOwnerMenu } from "./PostOwnerMenu";
import { AskAiWidget } from "./AskAiWidget";
import { COMMUNITY_TAGS } from "@/data/community";
import { useCommunityStore } from "@/store/useCommunityStore";
import { useAuthStore } from "@/store/useAuthStore";
import { useMounted } from "@/hooks/useMounted";
import { initials } from "@/lib/format";
import { toast } from "@/store/useToastStore";
import { cn } from "@/lib/utils";

/* Komunitas.png - forum diskusi peternak */

export default function KomunitasPage() {
  const mounted = useMounted();
  const { posts, comments, addPost, fetchPosts } = useCommunityStore();
  const user = useAuthStore((s) => s.user);
  const [text, setText] = React.useState("");
  const [tag, setTag] = React.useState("");
  const [filter, setFilter] = React.useState("");
  const [aiOpen, setAiOpen] = React.useState(false);
  const [aiPostId, setAiPostId] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!mounted) return;
    fetchPosts();
    const timer = setInterval(() => {
      if (!document.hidden) fetchPosts();
    }, 5000);
    return () => clearInterval(timer);
  }, [mounted, fetchPosts]);

  const authorName = user?.full_name || "Peternak";
  // Postingan tersimpan di localStorage, jadi baru ditampilkan setelah di browser.
  const visible = mounted ? posts.filter((p) => !filter || p.tag === filter) : [];

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    addPost({ authorInitials: initials(authorName), authorName, text: value, tag });
    setText("");
    setFilter("");
    toast("Diskusi terkirim");
  };

  return (
    <>
      <PageHeader title="Komunitas Peternak" description="Berbagi pengalaman dan berdiskusi bersama peternak lainnya" />

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex flex-col gap-4">
          {/* Composer */}
          <form onSubmit={submit} className="flex flex-col gap-4 rounded-2xl border border-border-hairline bg-white p-6 shadow-[0_4px_20px_-2px_rgba(19,53,57,0.05)]">
            <label className="flex flex-col gap-2 text-sm font-bold text-slate-600">
              Mulai diskusi
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={280}
                required
                rows={3}
                placeholder="Apa yang ingin kamu tanyakan atau bagikan?"
                className="w-full resize-y rounded-xl bg-white border border-slate-200/90 px-4 py-3 font-body text-sm sm:text-[15px] text-teal-dark shadow-2xs placeholder:text-slate-400 focus:border-teal-accent focus:outline-none focus:ring-3 focus:ring-teal-accent/15"
              />
            </label>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
              <label className="flex flex-1 flex-col gap-2 text-sm font-bold text-slate-600">
                Topik
                <Select
                  value={tag}
                  onChange={(e) => setTag(e.target.value)}
                  options={[{ value: "", label: "Tanpa topik" }, ...COMMUNITY_TAGS]}
                />
              </label>
              <Button type="submit" variant="teal" shape="rounded" className="h-11">
                Post
              </Button>
            </div>
          </form>

          {/* Daftar postingan - tiap kartu membuka halaman diskusi & komentar */}
          {visible.map((p) => {
            const count = comments[p.id]?.length ?? 0;
            return (
              <Link
                key={p.id}
                href={`/komunitas/${p.id}`}
                aria-label={`Buka diskusi dari ${p.authorName}: ${p.text}`}
                className="group block rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-accent focus-visible:ring-offset-2"
              >
                <article className="flex gap-4 rounded-2xl border border-border-hairline bg-white p-6 transition-all group-hover:border-teal-accent/50 group-hover:shadow-[0_8px_24px_-8px_rgba(19,53,57,0.15)]">
                  <Avatar name={p.authorInitials} size="lg" colorPreset="neutral" className="rounded-2xl" />
                  <div className="flex min-w-0 flex-1 flex-col gap-2">
                    <div className="flex items-center gap-2">
                      <b className="font-display text-lg text-teal-dark">{p.authorName}</b>
                      <small className="text-xs font-bold text-slate-400">{p.time}</small>
                      <PostOwnerMenu post={p} />
                    </div>
                    <p className="text-base text-teal-dark">{p.text}</p>
                    {p.tag && (
                      <div>
                        <Badge variant="teal" size="sm">{p.tag}</Badge>
                      </div>
                    )}
                    <PostActionBar
                      postId={p.id}
                      commentCount={count}
                      onAskAiClick={() => {
                        setAiPostId(p.id);
                        setAiOpen(true);
                      }}
                    />
                  </div>
                </article>
              </Link>
            );
          })}

          {mounted && !visible.length && (
            <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border-hairline bg-surface-bg px-6 py-12 text-center">
              <MessagesSquare className="h-10 w-10 text-slate-400" aria-hidden="true" />
              <h3 className="font-display text-2xl text-teal-dark">Belum ada diskusi di topik ini</h3>
              <p className="text-slate-500">Jadilah yang pertama bertanya.</p>
            </div>
          )}
        </div>

        {/* Sidebar topik */}
        <aside className="flex flex-col gap-5 rounded-2xl border border-border-hairline bg-white p-6 lg:sticky lg:top-32">
          <div>
            <h3 className="mb-3 font-display text-2xl text-teal-dark">Topik Populer</h3>
            <div className="flex flex-wrap gap-2">
              {COMMUNITY_TAGS.map((t) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={filter === t}
                  onClick={() => setFilter((f) => (f === t ? "" : t))}
                  className={cn(
                    "rounded-full border px-4 py-2 text-xs font-bold transition-colors cursor-pointer",
                    filter === t
                      ? "border-teal-base bg-teal-base text-white"
                      : "border-border-hairline bg-white text-teal-base hover:bg-teal-tint"
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div className="border-t border-border-hairline pt-5">
            <h3 className="mb-1.5 font-display text-2xl text-teal-dark">Pedoman Komunitas</h3>
            <p className="text-sm leading-relaxed text-slate-500">
              Berdiskusilah dengan sopan, bagikan informasi yang bermanfaat, dan konfirmasikan saran kesehatan hewan
              kepada dokter hewan.
            </p>
          </div>
        </aside>
      </div>

      {mounted && (
        <AskAiWidget
          posts={visible.length > 0 ? visible : posts}
          activePostId={aiPostId}
          isOpen={aiOpen}
          onOpenChange={setAiOpen}
          onSelectPost={setAiPostId}
        />
      )}
    </>
  );
}
