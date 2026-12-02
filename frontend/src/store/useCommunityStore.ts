import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  CommunityComment,
  CommunityPost,
  CommentRole,
  STARTER_COMMENTS,
  STARTER_POSTS,
} from "@/data/community";

const DEFAULT_LIKES: Record<string, number> = {
  "post-1": 12,
  "post-2": 8,
  "post-3": 15,
  "post-4": 6,
};

const DEFAULT_REPOSTS: Record<string, number> = {
  "post-1": 3,
  "post-2": 2,
  "post-3": 4,
  "post-4": 1,
};

interface CommunityState {
  posts: CommunityPost[];
  /** id diskusi -> komentar (urut terlama ke terbaru) */
  comments: Record<string, CommunityComment[]>;
  likes: Record<string, number>;
  reposts: Record<string, number>;
  likedIds: string[];
  repostedIds: string[];
  savedIds: string[];
  addPost: (post: Omit<CommunityPost, "id" | "time">) => string;
  addComment: (
    postId: string,
    comment: {
      authorInitials: string;
      authorName: string;
      text: string;
      role?: CommentRole;
      parentId?: string;
    }
  ) => void;
  toggleLike: (postId: string) => void;
  toggleRepost: (postId: string) => void;
  toggleSave: (postId: string) => void;
}

export const useCommunityStore = create<CommunityState>()(
  persist(
    (set) => ({
      posts: STARTER_POSTS,
      comments: STARTER_COMMENTS,
      likes: DEFAULT_LIKES,
      reposts: DEFAULT_REPOSTS,
      likedIds: [],
      repostedIds: [],
      savedIds: [],
      addPost: (post) => {
        const id = "post-" + Date.now();
        set((s) => ({
          posts: [{ ...post, id, time: "Baru saja" }, ...s.posts],
          comments: { ...s.comments, [id]: [] },
          likes: { ...s.likes, [id]: 0 },
          reposts: { ...s.reposts, [id]: 0 },
        }));
        return id;
      },
      addComment: (postId, { role = "Peternak", ...comment }) =>
        set((s) => ({
          comments: {
            ...s.comments,
            [postId]: [
              ...(s.comments[postId] ?? []),
              { ...comment, role, id: `c-${postId}-${Date.now()}`, time: "Baru saja" },
            ],
          },
        })),
      toggleLike: (postId) =>
        set((s) => {
          const isLiked = s.likedIds.includes(postId);
          const current = s.likes[postId] ?? 0;
          return {
            likedIds: isLiked
              ? s.likedIds.filter((id) => id !== postId)
              : [...s.likedIds, postId],
            likes: { ...s.likes, [postId]: Math.max(0, current + (isLiked ? -1 : 1)) },
          };
        }),
      toggleRepost: (postId) =>
        set((s) => {
          const isReposted = s.repostedIds.includes(postId);
          const current = s.reposts[postId] ?? 0;
          return {
            repostedIds: isReposted
              ? s.repostedIds.filter((id) => id !== postId)
              : [...s.repostedIds, postId],
            reposts: { ...s.reposts, [postId]: Math.max(0, current + (isReposted ? -1 : 1)) },
          };
        }),
      toggleSave: (postId) =>
        set((s) => {
          const isSaved = s.savedIds.includes(postId);
          return {
            savedIds: isSaved
              ? s.savedIds.filter((id) => id !== postId)
              : [...s.savedIds, postId],
          };
        }),
    }),
    {
      name: "animedix_community_posts",
      version: 3,
      storage: createJSONStorage(() => localStorage),
      migrate: (persisted) => {
        const old = (persisted ?? {}) as Partial<CommunityState> & {
          posts?: (CommunityPost & { comments?: number })[];
        };
        const posts = (old.posts ?? STARTER_POSTS).map((p) => {
          const copy: Record<string, unknown> = { ...p };
          delete copy.comments;
          return copy as unknown as CommunityPost;
        });
        const missing = STARTER_POSTS.filter((sp) => !posts.some((p) => p.id === sp.id));
        return {
          posts: [...posts, ...missing],
          comments: old.comments ?? STARTER_COMMENTS,
          likes: { ...DEFAULT_LIKES, ...(old.likes ?? {}) },
          reposts: { ...DEFAULT_REPOSTS, ...(old.reposts ?? {}) },
          likedIds: old.likedIds ?? [],
          repostedIds: old.repostedIds ?? [],
          savedIds: old.savedIds ?? [],
        } as CommunityState;
      },
    }
  )
);
