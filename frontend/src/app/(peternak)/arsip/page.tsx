"use client";

import * as React from "react";
import Link from "next/link";
import {
  Heart,
  MessageSquare,
  Bookmark,
  Trash2,
  ChevronRight,
  ExternalLink,
} from "lucide-react";
import { Button, Modal } from "@/components/ui";
import { useAuthStore } from "@/store/useAuthStore";
import { useCommunityStore } from "@/store/useCommunityStore";
import { useMounted } from "@/hooks/useMounted";
import { communityService, mapBackendPost } from "@/services/community";
import type { CommunityPost } from "@/data/community";

type ArchiveTab = "liked" | "commented" | "saved" | "deleted";

interface ArchiveSection {
  id: ArchiveTab;
  title: string;
  description: string;
  count: number;
  icon: React.ReactNode;
}

export default function ArchivePage() {
  const mounted = useMounted();
  const isLoggedIn = useAuthStore((s) => s.isLoggedIn);
  const currentUserName = useAuthStore((s) => s.user?.full_name);

  const { posts, comments, likedIds, savedIds } = useCommunityStore();

  const [activeTab, setActiveTab] = React.useState<ArchiveTab | null>(null);
  const [apiArchive, setApiArchive] = React.useState<
    Partial<Record<ArchiveTab, CommunityPost[]>>
  >({});

  React.useEffect(() => {
    if (!mounted || !isLoggedIn) return;
    const tabs: ArchiveTab[] = ["liked", "commented", "saved", "deleted"];
    Promise.all(
      tabs.map(async (tab) => {
        try {
          const rows = await communityService.getArchive(tab);
          return [tab, rows.map(mapBackendPost)] as const;
        } catch {
          return [tab, undefined] as const;
        }
      })
    ).then((entries) => {
      const next: Partial<Record<ArchiveTab, CommunityPost[]>> = {};
      for (const [tab, list] of entries) {
        if (list !== undefined) next[tab] = list;
      }
      setApiArchive(next);
    });
  }, [mounted, isLoggedIn]);

  const localLiked = mounted
    ? posts.filter((p) => likedIds.includes(p.id))
    : [];
  const localSaved = mounted
    ? posts.filter((p) => savedIds.includes(p.id))
    : [];
  const localCommented = mounted
    ? posts.filter((p) =>
        (comments[p.id] ?? []).some(
          (c) => currentUserName && c.authorName === currentUserName
        )
      )
    : [];

  const dataByTab: Record<ArchiveTab, CommunityPost[]> = {
    liked: apiArchive.liked ?? localLiked,
    commented: apiArchive.commented ?? localCommented,
    saved: apiArchive.saved ?? localSaved,
    deleted: apiArchive.deleted ?? [],
  };

  const archiveSections: ArchiveSection[] = [
    {
      id: "liked",
      title: "Postingan Disukai (Like)",
      description: "Daftar diskusi komunitas yang telah Anda sukai.",
      count: dataByTab.liked.length,
      icon: <Heart className="w-5 h-5 text-rose-500 fill-rose-500/20" />,
    },
    {
      id: "commented",
      title: "Komentar Saya (Comments)",
      description: "Diskusi komunitas yang pernah Anda komentari.",
      count: dataByTab.commented.length,
      icon: <MessageSquare className="w-5 h-5 text-teal-base" />,
    },
    {
      id: "saved",
      title: "Tersimpan (Saved)",
      description: "Diskusi komunitas yang Anda simpan.",
      count: dataByTab.saved.length,
      icon: <Bookmark className="w-5 h-5 text-[#739744] fill-[#739744]/20" />,
    },
    {
      id: "deleted",
      title: "Baru Dihapus (Recently Deleted)",
      description: "Diskusi yang baru saja Anda hapus.",
      count: dataByTab.deleted.length,
      icon: <Trash2 className="w-5 h-5 text-slate-500" />,
    },
  ];

  const activeSection = archiveSections.find((s) => s.id === activeTab) || null;
  const activeItems = activeTab ? dataByTab[activeTab] : [];

  return (
    <div className="w-full flex flex-col gap-6">
      <div>
        <h1 className="font-display text-4xl sm:text-5xl text-teal-dark tracking-tight">
          Arsip
        </h1>
        <p className="text-xs sm:text-sm font-body text-slate-500 font-semibold mt-1">
          Koleksi aktivitas komunitas, diskusi tersimpan, dan riwayat interaksi Anda
        </p>
      </div>

      <div className="bg-surface-card border border-border-hairline rounded-2xl p-6 sm:p-10 shadow-[0_1px_3px_0_rgba(19,53,57,0.04)] flex flex-col gap-4">
        {archiveSections.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setActiveTab(item.id)}
            className="group w-full flex items-center justify-between p-5 sm:p-6 rounded-2xl border border-slate-200/90 bg-slate-50/60 hover:bg-white hover:border-teal-accent/60 hover:shadow-md transition-all duration-200 text-left cursor-pointer"
          >
            <div className="flex items-center gap-3.5">
              <div className="w-10 h-10 rounded-2xl bg-white border border-slate-100 flex items-center justify-center shadow-2xs group-hover:scale-105 transition-transform">
                {item.icon}
              </div>
              <span className="font-display text-base sm:text-lg text-teal-dark group-hover:text-teal-base transition-colors">
                {item.title}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-400 font-body px-2.5 py-1 rounded-full bg-slate-100 tabular-nums">
                {item.count} Item
              </span>
              <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-teal-accent group-hover:translate-x-1 transition-all" />
            </div>
          </button>
        ))}
      </div>

      <Modal
        isOpen={!!activeSection}
        onClose={() => setActiveTab(null)}
        className="max-w-lg text-left items-stretch"
      >
        {activeSection && (
          <>
            <h2 className="font-display text-2xl text-teal-dark flex items-center gap-2">
              {activeSection.icon}
              <span>{activeSection.title}</span>
            </h2>
            <p className="text-xs text-slate-500 font-body mt-1 mb-4">
              {activeSection.description}
            </p>

            {activeItems.length > 0 ? (
              <div className="flex flex-col gap-3 max-h-80 overflow-y-auto pr-1">
                {activeItems.map((post) => (
                  <Link
                    key={post.id}
                    href={`/komunitas/${post.id}`}
                    className="p-4 rounded-2xl bg-slate-50 border border-slate-100 hover:border-teal-accent/50 flex items-start justify-between gap-3 transition-colors"
                  >
                    <div className="min-w-0 flex flex-col gap-1">
                      {post.tag && (
                        <span className="text-xs font-bold text-teal-base font-body">
                          {post.tag}
                        </span>
                      )}
                      <p className="text-sm font-display text-teal-dark line-clamp-2">
                        {post.text}
                      </p>
                      <span className="text-[11px] text-slate-400 font-body">
                        {post.authorName} • {post.time}
                      </span>
                    </div>
                    <ExternalLink className="w-4 h-4 text-slate-400 shrink-0 mt-1" />
                  </Link>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center">
                <p className="text-sm font-display text-teal-dark">
                  Belum ada item
                </p>
                <p className="text-xs text-slate-500 font-body mt-1">
                  Aktivitas Anda pada kategori ini akan muncul di sini.
                </p>
              </div>
            )}

            <div className="flex justify-end mt-4 pt-3 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                onClick={() => setActiveTab(null)}
              >
                Tutup
              </Button>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
