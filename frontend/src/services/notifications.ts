import { apiFetch, unwrapList } from "@/lib/api";

export interface BackendNotification {
  id: string;
  title: string;
  message: string;
  is_read: boolean;
  created_at: string;
}

export const notificationsService = {
  async list(): Promise<BackendNotification[]> {
    const data = await apiFetch<
      BackendNotification[] | { results: BackendNotification[] }
    >("/api/notifications/");
    return unwrapList(data);
  },

  async markRead(id: string): Promise<void> {
    await apiFetch(`/api/notifications/${id}/read/`, { method: "POST" });
  },

  async markAllRead(): Promise<void> {
    await apiFetch("/api/notifications/read-all/", { method: "POST" });
  },
};

