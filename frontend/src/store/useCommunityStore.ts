import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";
import {
  CommunityComment,
  CommunityPost,
  CommentRole,
  STARTER_COMMENTS,
  STARTER_POSTS,
} from "@/data/community";
import { getAccessToken } from "@/lib/api";
import { useAuthStore } from "@/store/useAuthStore";
import {
  communityService,
  mapBackendComment,
  mapBackendPost,
} from "@/services/community";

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
  fetchPosts: () => Promise<void>;
  fetchComments: (postId: string) => Promise<void>;
  addPost: (post: Omit<CommunityPost, "id" | "time">) => string;
  updatePost: (postId: string, patch: { text: string; tag: string }) => void;
  deletePost: (postId: string) => void;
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
      fetchPosts: async () => {
        try {
          const rows = await communityService.listPosts();
          if (!rows.length) return;
          const posts = rows.map(mapBackendPost);
          const likes: Record<string, number> = {};
          const reposts: Record<string, number> = {};
          const likedIds: string[] = [];
          const savedIds: string[] = [];
          for (const r of rows) {
            likes[r.id] = r.likes_count ?? 0;
            reposts[r.id] = r.reposts_count ?? 0;
            if (r.is_liked) likedIds.push(r.id);
            if (r.is_saved) savedIds.push(r.id);
          }
          set((s) => ({
            posts,
            likes: { ...s.likes, ...likes },
            reposts: { ...s.reposts, ...reposts },
            likedIds,
            savedIds,
          }));
        } catch {
          // Gunakan data lokal jika backend belum tersedia
        }
      },
      fetchComments: async (postId) => {
        try {
          const rows = await communityService.listComments(postId);
          set((s) => ({
            comments: {
              ...s.comments,
              [postId]: rows.map(mapBackendComment),
            },
          }));
        } catch {
          // Gunakan data lokal jika backend belum tersedia
        }
      },
      addPost: (post) => {
        const tempId = "post-" + Date.now();
        const authorId = post.authorId ?? useAuthStore.getState().user?.id;
        set((s) => ({
          posts: [{ ...post, authorId, id: tempId, time: "Baru saja" }, ...s.posts],
          comments: { ...s.comments, [tempId]: [] },
          likes: { ...s.likes, [tempId]: 0 },
          reposts: { ...s.reposts, [tempId]: 0 },
        }));
        if (getAccessToken()) {
          communityService
            .createPost({
              category: post.tag || "Umum",
              content: post.text,
            })
            .then((created) => {
              const mapped = mapBackendPost(created);
              set((s) => ({
                posts: s.posts.map((p) => (p.id === tempId ? mapped : p)),
                comments: { ...s.comments, [mapped.id]: [] },
              }));
            })
            .catch(() => {});
        }
        return tempId;
      },
      updatePost: (postId, patch) => {
        set((s) => ({
          posts: s.posts.map((p) =>
            p.id === postId ? { ...p, text: patch.text, tag: patch.tag } : p
          ),
        }));
        if (getAccessToken() && !postId.startsWith("post-")) {
          communityService
            .updatePost(postId, {
              content: patch.text,
              category: patch.tag || "Umum",
            })
            .catch(() => {});
        }
      },
      deletePost: (postId) => {
        set((s) => ({
          posts: s.posts.filter((p) => p.id !== postId),
        }));
        if (getAccessToken() && !postId.startsWith("post-")) {
          communityService.deletePost(postId).catch(() => {});
        }
      },
      addComment: (postId, { role = "Peternak", ...comment }) => {
        const tempId = `c-${postId}-${Date.now()}`;
        set((s) => ({
          comments: {
            ...s.comments,
            [postId]: [
              ...(s.comments[postId] ?? []),
              { ...comment, role, id: tempId, time: "Baru saja" },
            ],
          },
        }));
        if (getAccessToken() && !postId.startsWith("post-")) {
          communityService
            .createComment(postId, comment.text, comment.parentId)
            .then((created) => {
              const mapped = mapBackendComment(created);
              set((s) => ({
                comments: {
                  ...s.comments,
                  [postId]: (s.comments[postId] ?? []).map((c) =>
                    c.id === tempId ? mapped : c
                  ),
                },
              }));
            })
            .catch(() => {});
        }
      },
      toggleLike: (postId) => {
        set((s) => {
          const isLiked = s.likedIds.includes(postId);
          const current = s.likes[postId] ?? 0;
          return {
            likedIds: isLiked
              ? s.likedIds.filter((id) => id !== postId)
              : [...s.likedIds, postId],
            likes: { ...s.likes, [postId]: Math.max(0, current + (isLiked ? -1 : 1)) },
          };
        });
        if (getAccessToken() && !postId.startsWith("post-") && !postId.startsWith("c-")) {
          communityService.toggleLike(postId).catch(() => {});
        }
      },
      toggleRepost: (postId) => {
        let shouldSync = false;
        set((s) => {
          const isReposted = s.repostedIds.includes(postId);
          shouldSync = !isReposted;
          const current = s.reposts[postId] ?? 0;
          return {
            repostedIds: isReposted
              ? s.repostedIds.filter((id) => id !== postId)
              : [...s.repostedIds, postId],
            reposts: { ...s.reposts, [postId]: Math.max(0, current + (isReposted ? -1 : 1)) },
          };
        });
        if (shouldSync && getAccessToken() && !postId.startsWith("post-")) {
          communityService
            .repost(postId)
            .then((created) => {
              const mapped = mapBackendPost(created);
              set((s) => ({
                posts: [mapped, ...s.posts],
              }));
            })
            .catch(() => {});
        }
      },
      toggleSave: (postId) => {
        set((s) => {
          const isSaved = s.savedIds.includes(postId);
          return {
            savedIds: isSaved
              ? s.savedIds.filter((id) => id !== postId)
              : [...s.savedIds, postId],
          };
        });
        if (getAccessToken() && !postId.startsWith("post-") && !postId.startsWith("c-")) {
          communityService.toggleSave(postId).catch(() => {});
        }
      },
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
