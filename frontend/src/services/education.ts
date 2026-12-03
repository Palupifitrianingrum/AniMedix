import { apiFetch, unwrapList } from "@/lib/api";
import type { Article } from "@/data/blog";

interface BackendArticle {
  id: string;
  author_name?: string | null;
  title: string;
  slug: string;
  summary: string;
  category: string;
  content: string;
  read_minutes: number;
  featured: boolean;
  tags: string[];
  published_at: string | null;
}

export function mapBackendArticle(a: BackendArticle): Article {
  const paragraphs = a.content
    ? a.content
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
        .map((text) => ({ type: "p" as const, text }))
    : [];

  return {
    slug: a.slug,
    category: a.category,
    tone: "teal",
    gradient: "from-[#e2f5f2] to-[#cbe8e3]",
    icon: "heart",
    title: a.title,
    desc: a.summary,
    date: a.published_at ? a.published_at.slice(0, 10) : "2026-10-01",
    readMinutes: a.read_minutes || 5,
    actionText: "Baca Artikel",
    author: a.author_name || "Tim Redaksi AniMedix",
    authorRole: "Dokter Hewan & Edukator",
    featured: a.featured,
    communityTag: a.tags?.[0],
    content: paragraphs.length ? paragraphs : [{ type: "p", text: a.summary }],
  };
}

export const educationService = {
  async list(params?: { category?: string; search?: string }): Promise<Article[]> {
    const qs = new URLSearchParams();
    if (params?.category) qs.set("category", params.category);
    if (params?.search) qs.set("search", params.search);
    const query = qs.toString() ? `?${qs.toString()}` : "";
    const data = await apiFetch<BackendArticle[] | { results: BackendArticle[] }>(
      `/api/education/${query}`,
      { skipAuth: true }
    );
    return unwrapList(data).map(mapBackendArticle);
  },

  async getBySlug(slug: string): Promise<Article> {
    const data = await apiFetch<BackendArticle>(`/api/education/${slug}/`, {
      skipAuth: true,
    });
    return mapBackendArticle(data);
  },
};
