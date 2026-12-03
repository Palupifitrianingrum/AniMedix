"use client";

import * as React from "react";
import { Bookmark, Heart, MessageCircle, Repeat2, Sparkles } from "lucide-react";
import { useCommunityStore } from "@/store/useCommunityStore";
import { useMounted } from "@/hooks/useMounted";

interface PostActionBarProps {
  postId: string;
  commentCount: number;
  onCommentClick?: () => void;
  onAskAiClick?: () => void;
}

export function PostActionBar({
  postId,
  commentCount,
  onCommentClick,
  onAskAiClick,
}: PostActionBarProps) {
  const mounted = useMounted();
  const {
    likes,
    reposts,
    likedIds,
    repostedIds,
    savedIds,
    toggleLike,
    toggleRepost,
    toggleSave,
  } = useCommunityStore();

  const likeCount = mounted ? (likes[postId] ?? 0) : 0;
  const repostCount = mounted ? (reposts[postId] ?? 0) : 0;
  const isLiked = mounted && likedIds.includes(postId);
  const isReposted = mounted && repostedIds.includes(postId);
  const isSaved = mounted && savedIds.includes(postId);

  return (
    <div className="flex items-center justify-between pt-1 text-xs font-medium text-slate-500">
      <div className="flex items-center gap-6 sm:gap-10">
        {onCommentClick ? (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onCommentClick();
            }}
            aria-label="Komentar"
            className="inline-flex items-center gap-1.5 hover:text-teal-base transition-colors cursor-pointer"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span className="tabular-nums">{commentCount}</span>
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 group-hover:text-teal-base transition-colors">
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span className="tabular-nums">{commentCount}</span>
          </span>
        )}

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleRepost(postId);
          }}
          aria-label="Repost"
          aria-pressed={isReposted}
          className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            isReposted ? "text-emerald-600 font-semibold" : "hover:text-emerald-600"
          }`}
        >
          <Repeat2 className="h-4 w-4" aria-hidden="true" />
          <span className="tabular-nums">{repostCount}</span>
        </button>

        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleLike(postId);
          }}
          aria-label="Suka"
          aria-pressed={isLiked}
          className={`inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
            isLiked ? "text-rose-500 font-semibold" : "hover:text-rose-500"
          }`}
        >
          <Heart
            className={`h-4 w-4 ${isLiked ? "fill-rose-500" : ""}`}
            aria-hidden="true"
          />
          <span className="tabular-nums">{likeCount}</span>
        </button>

        {onAskAiClick && (
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onAskAiClick();
            }}
            aria-label="Tanya AI tentang topik ini"
            className="inline-flex items-center gap-1 rounded-full border border-teal-accent/40 bg-teal-tint px-2.5 py-0.5 text-[11px] font-bold text-teal-base transition-colors hover:bg-teal-base hover:text-white cursor-pointer"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>Tanya AI</span>
          </button>
        )}
      </div>

      <button
        type="button"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          toggleSave(postId);
        }}
        aria-label={isSaved ? "Hapus dari tersimpan" : "Simpan diskusi"}
        aria-pressed={isSaved}
        className={`inline-flex items-center transition-colors cursor-pointer ${
          isSaved ? "text-teal-base" : "hover:text-teal-dark"
        }`}
      >
        <Bookmark
          className={`h-4 w-4 ${isSaved ? "fill-teal-base" : ""}`}
          aria-hidden="true"
        />
      </button>
    </div>
  );
}

