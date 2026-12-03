import { apiFetch, unwrapList } from "@/lib/api";
import { initials } from "@/lib/format";
import type { CommunityComment, CommunityPost } from "@/data/community";

export interface BackendCommunityPost {
  id: string;
  user: string;
  author_name: string;
  author_role: "peternak" | "dokter" | "admin";
  category: string;
  content: string;
  repost_of?: string | null;
  ai_quota_used?: number;
  likes_count: number;
  comments_count: number;
  reposts_count?: number;
  is_liked: boolean;
  is_saved: boolean;
  deleted_at: string | null;
  created_at: string;
}

export interface BackendCommunityComment {
  id: string;
  user: string;
  author_name: string;
  author_role: "peternak" | "dokter" | "admin";
  parent_id?: string | null;
  content: string;
  created_at: string;
}

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "Baru saja";
  if (mins < 60) return `${mins} menit lalu`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return new Date(iso).toLocaleDateString("id-ID", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function mapBackendPost(p: BackendCommunityPost): CommunityPost {
  return {
    id: p.id,
    authorId: p.user,
    authorInitials: initials(p.author_name || "AN"),
    authorName: p.author_name || "Peternak",
    text: p.content,
    time: formatRelativeTime(p.created_at),
    tag: p.category || "",
  };
}

export function mapBackendComment(c: BackendCommunityComment): CommunityComment {
  return {
    id: c.id,
    authorInitials: initials(c.author_name || "AN"),
    authorName: c.author_name || "Pengguna",
    role: c.author_role === "dokter" ? "Dokter Hewan" : "Peternak",
    text: c.content,
    time: formatRelativeTime(c.created_at),
    ...(c.parent_id ? { parentId: c.parent_id } : {}),
  };
}

export const communityService = {
  async listPosts(params?: { category?: string; search?: string }) {
    const qs = new URLSearchParams();
    if (params?.category) qs.set("category", params.category);
    if (params?.search) qs.set("search", params.search);
    const query = qs.toString() ? `?${qs.toString()}` : "";
    const data = await apiFetch<
      BackendCommunityPost[] | { results: BackendCommunityPost[] }
    >(`/api/community/posts/${query}`);
    return unwrapList(data);
  },

  async createPost(payload: { category: string; content: string }) {
    return apiFetch<BackendCommunityPost>("/api/community/posts/", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  async updatePost(postId: string, payload: { category?: string; content?: string }) {
    return apiFetch<BackendCommunityPost>(`/api/community/posts/${postId}/`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    });
  },

  async deletePost(postId: string) {
    await apiFetch(`/api/community/posts/${postId}/`, { method: "DELETE" });
  },

  async listComments(postId: string) {
    const data = await apiFetch<
      BackendCommunityComment[] | { results: BackendCommunityComment[] }
    >(`/api/community/posts/${postId}/comments/`);
    return unwrapList(data);
  },

  async createComment(postId: string, content: string, parentId?: string) {
    return apiFetch<BackendCommunityComment>(
      `/api/community/posts/${postId}/comments/`,
      {
        method: "POST",
        body: JSON.stringify({
          content,
          ...(parentId ? { parent_id: parentId } : {}),
        }),
      }
    );
  },

  async repost(postId: string, content?: string) {
    return apiFetch<BackendCommunityPost>(
      `/api/community/posts/${postId}/repost/`,
      {
        method: "POST",
        body: JSON.stringify(content ? { content } : {}),
      }
    );
  },

  async askAi(postId: string, question: string) {
    return apiFetch<{
      id: string;
      question: string;
      answer: string;
      ai_quota_used: number;
      remaining_quota: number;
    }>(`/api/community/posts/${postId}/ask-ai/`, {
      method: "POST",
      body: JSON.stringify({ question }),
    });
  },

  async toggleLike(postId: string) {
    return apiFetch<{ liked: boolean; likes_count?: number }>(
      `/api/community/posts/${postId}/like/`,
      { method: "POST" }
    );
  },

  async toggleSave(postId: string) {
    return apiFetch<{ saved: boolean }>(
      `/api/community/posts/${postId}/save/`,
      { method: "POST" }
    );
  },

  async getArchive(tab: "saved" | "liked" | "commented" | "deleted") {
    const data = await apiFetch<
      BackendCommunityPost[] | { results: BackendCommunityPost[] }
    >(`/api/community/archive/?tab=${tab}`);
    return unwrapList(data);
  },
};

