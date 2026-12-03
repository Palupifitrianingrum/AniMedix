"use client";

import * as React from "react";
import { useAdminStore, adminName, matches, regionAlerts } from "@/store/useAdminStore";
import { adminService, BackendAdminAlert } from "@/services/admin";
import { getAccessToken } from "@/lib/api";
import { toast } from "@/store/useToastStore";
import { MiniItem, OkNote } from "./AdminUI";

/** Daftar peringatan wilayah (dipakai di Ringkasan & Pemantauan scan AI). */
export default function RegionAlerts() {
  const { data, query, update } = useAdminStore();
  const [apiAlerts, setApiAlerts] = React.useState<BackendAdminAlert[] | null>(null);
  const [sendingKey, setSendingKey] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!getAccessToken()) return;
    adminService
      .listAlerts()
      .then((rows) => setApiAlerts(rows))
      .catch(() => {});
  }, []);

  const rawList =
    apiAlerts !== null
      ? apiAlerts.map((a) => ({ deteksi: a.disease, wilayah: a.region, n: a.case_count }))
      : regionAlerts(data);

  const list = rawList.filter((a) => matches(query, a.deteksi, a.wilayah));

  const send = async (deteksi: string, wilayah: string) => {
    const key = `${deteksi}-${wilayah}`;
    setSendingKey(key);
    let sentCount: number | undefined;

    if (getAccessToken()) {
      try {
        const res = await adminService.notifyRegionAlert(wilayah, deteksi);
        sentCount = res?.sent_count;
      } catch (err: unknown) {
        toast(err instanceof Error ? err.message : "Gagal mengirim peringatan wilayah");
        setSendingKey(null);
        return;
      }
    }

    update(() => {}, {
      jenis: "Pengaturan",
      teks: `${adminName(data)} mengirim peringatan ${deteksi} ke peternak di ${wilayah}`,
    });
    toast(
      sentCount !== undefined
        ? `Peringatan dikirim ke ${sentCount} peternak di ${wilayah}`
        : `Peringatan dikirim ke peternak di ${wilayah}`
    );
    setSendingKey(null);
  };

  return (
    <ul>
      {list.map((a) => {
        const key = `${a.deteksi}-${a.wilayah}`;
        return (
          <MiniItem
            key={key}
            alert
            title={`${a.deteksi} di ${a.wilayah}`}
            sub={`${a.n} kasus berisiko tinggi, perlu koordinasi dengan dinas`}
            action={
              <button
                type="button"
                disabled={sendingKey === key}
                onClick={() => void send(a.deteksi, a.wilayah)}
                className="shrink-0 rounded-xl border border-border-hairline bg-white px-3.5 py-1.5 text-xs font-bold text-teal-dark hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
              >
                {sendingKey === key ? "Mengirim..." : "Kirim peringatan"}
              </button>
            }
          />
        );
      })}
      {!list.length && <OkNote>Tidak ada peringatan wilayah saat ini.</OkNote>}
    </ul>
  );
}
