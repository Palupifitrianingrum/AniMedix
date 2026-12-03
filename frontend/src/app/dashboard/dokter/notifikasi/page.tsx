"use client";

import React from "react";
import { Bell, CheckCheck } from "lucide-react";
import { useDoctorPortalStore } from "@/store/useDoctorPortalStore";
import { cn } from "@/lib/utils";
import { toast } from "@/components/dokter/DoctorToast";

export default function DoctorNotificationsPage() {
  const { notifications, markAllNotificationsRead, refreshNotifications } =
    useDoctorPortalStore();

  React.useEffect(() => {
    void refreshNotifications();
  }, [refreshNotifications]);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const handleMarkAll = async () => {
    await markAllNotificationsRead();
    toast("Semua notifikasi ditandai sudah dibaca");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="font-mono text-[11px] font-bold uppercase tracking-[0.14em] text-teal-primary">
            Pusat Pemberitahuan
          </p>
          <h1 className="mt-1 font-display text-2xl font-bold text-foreground sm:text-[28px]">
            Notifikasi Dokter ({unreadCount} belum dibaca)
          </h1>
        </div>

        <button
          type="button"
          onClick={() => void handleMarkAll()}
          disabled={unreadCount === 0}
          className="inline-flex items-center gap-2 rounded-xl border border-border-hairline bg-white px-4 py-2 text-xs font-bold text-teal-dark transition hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
        >
          <CheckCheck className="h-4 w-4" />
          Tandai Semua Terbaca
        </button>
      </div>

      <section className="rounded-2xl border border-border-hairline bg-white p-5">
        {notifications.length === 0 ? (
          <div className="py-12 text-center">
            <Bell className="mx-auto h-8 w-8 text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-slate-600">
              Belum ada notifikasi dari sistem.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {notifications.map((n) => (
              <div
                key={n.id}
                className={cn(
                  "rounded-xl border border-border-hairline p-4 transition",
                  !n.is_read ? "bg-[#eef7f8]" : "bg-[#f8fafc]"
                )}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-sm text-foreground">{n.title}</strong>
                  <span className="font-mono text-[11px] text-slate-400">
                    {new Date(n.created_at).toLocaleString("id-ID")}
                  </span>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">{n.message}</p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

