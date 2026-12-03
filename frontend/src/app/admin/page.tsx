"use client";

import * as React from "react";
import Link from "next/link";
import { ShieldCheck, MessageSquare, Banknote } from "lucide-react";
import { useAdminStore, komisiOf, matches } from "@/store/useAdminStore";
import { Panel, PanelLink, Seg, StatRow, StatTile, MiniItem, OkNote } from "@/components/admin/AdminUI";
import { DonutChart, HBars, LineChart } from "@/components/admin/Charts";
import RegionAlerts from "@/components/admin/RegionAlerts";
import { DAY_MS, HARI, fmtDate, fmtDateTime, rp } from "@/lib/format";
import { useRouter } from "next/navigation";

/* Ringkasan portal admin (mengikuti gaya Dashboard Peternak) */

const LOG_AB = { Peternak: "PT", "Dokter hewan": "DR", Admin: "AD" } as const;
const CHART_COLORS = ["#21abb8", "#eb792b", "#9cb958", "#f6b73c", "#a9bcc0"];

export default function AdminDashboardPage() {
  const router = useRouter();
  const { data, stats, query } = useAdminStore();
  const [range, setRange] = React.useState<"7" | "14">("7");
  const [now] = React.useState(() => Date.now());

  const pending = data.vets.filter((v) => v.status === "menunggu");
  const lunas = data.konsultasi.filter((k) => k.status === "Lunas");
  const unpaid = stats?.consultations_by_status?.menunggu ?? data.konsultasi.filter((k) => k.status === "Menunggu").length;
  const komisi = stats?.commission_pending_disburse ?? lunas.filter((k) => !k.cair).reduce((a, k) => a + komisiOf(k, data), 0);
  const revenueTotal = stats?.revenue_paid ?? lunas.reduce((a, k) => a + k.tarif, 0);
  const tinggi = stats?.scans_needs_review ?? data.scans.filter((s) => s.risiko === "Tinggi" && s.status === "Baru").length;
  const pendingVetsCount = stats?.vets_pending ?? pending.length;
  const peternakCount = stats?.users_by_role?.peternak ?? data.users.filter((u) => u.peran === "Peternak").length;
  const dokterCount = stats?.users_by_role?.dokter ?? data.vets.filter((v) => v.status === "disetujui").length;

  const n = Number(range);
  const { lineData, lineLabels } = React.useMemo(() => {
    const dates = Array.from({ length: n }, (_, i) => {
      const d = new Date(now - (n - 1 - i) * DAY_MS);
      return {
        iso: d.toISOString().slice(0, 10),
        label: HARI[d.getDay()],
      };
    });
    const scansMap = stats?.daily_trend?.scans_7d;
    const vals = dates.map(({ iso }) => {
      if (scansMap) return scansMap[iso] ?? 0;
      return data.scans.filter((s) => new Date(s.ts).toISOString().slice(0, 10) === iso).length;
    });
    return { lineData: vals, lineLabels: dates.map((d) => d.label) };
  }, [n, now, stats, data.scans]);

  const diseaseItems = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of data.scans) {
      const label = s.deteksi && s.deteksi !== "-" ? s.deteksi : `Risiko ${s.risiko}`;
      counts[label] = (counts[label] ?? 0) + 1;
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([nama, count], idx) => ({
        nama,
        n: count,
        warna: CHART_COLORS[idx % CHART_COLORS.length],
      }));
  }, [data.scans]);

  const regionItems = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const s of data.scans) {
      if (s.wilayah && s.wilayah !== "-") {
        counts[s.wilayah] = (counts[s.wilayah] ?? 0) + 1;
      }
    }
    for (const v of data.vets) {
      if (v.kota && v.kota !== "-") {
        counts[v.kota] = (counts[v.kota] ?? 0) + 1;
      }
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([nama, count], idx) => ({
        nama,
        n: count,
        warna: CHART_COLORS[idx % CHART_COLORS.length],
      }));
  }, [data.scans, data.vets]);

  return (
    <>
      <StatRow>
        <StatTile
          label="Peternak terdaftar"
          value={peternakCount}
          note={`${stats?.animals_total ?? 0} ternak tercatat`}
          noteTone="ok"
        />
        <StatTile
          label="Dokter hewan mitra"
          value={dokterCount}
          note={`${pendingVetsCount} menunggu verifikasi`}
          tone="ok"
          noteTone={pendingVetsCount ? "warn" : "ok"}
        />
        <StatTile label="Pendapatan transaksi" value={rp(revenueTotal)} note="Pembayaran lunas" noteTone="mute" />
        <StatTile label="Kasus perlu tinjauan" value={tinggi} note={tinggi ? "Belum ditinjau" : "Semua sudah ditinjau"} tone={tinggi ? "bad" : "ok"} />
      </StatRow>

      {/* Aksi cepat */}
      <div className="mb-5 grid grid-cols-1 gap-4 md:grid-cols-3">
        {[
          { href: "/admin/verifikasi", icon: ShieldCheck, wash: "bg-teal-tint text-teal-base", title: "Verifikasi menunggu", desc: "Cek STR/SIP dokter hewan yang baru mendaftar.", val: `${pendingVetsCount} permohonan`, valCls: "text-teal-base" },
          { href: "/admin/konsultasi", icon: MessageSquare, wash: "bg-olive-wash text-olive-dark", title: "Pembayaran tertunda", desc: "Transaksi konsultasi yang belum dibayar peternak.", val: `${unpaid} transaksi`, valCls: "text-olive-dark" },
          { href: "/admin/konsultasi", icon: Banknote, wash: "bg-[#fff7ed] text-coral-accent", title: "Komisi belum dicairkan", desc: "Total yang perlu dibayarkan ke dokter hewan mitra.", val: rp(komisi), valCls: "text-coral-accent" },
        ].map(({ href, icon: Icon, wash, title, desc, val, valCls }) => (
          <Link key={title} href={href} className="flex gap-4 rounded-2xl border border-border-hairline bg-white p-5 shadow-[0_1px_3px_0_rgba(19,53,57,0.04)] transition-all hover:-translate-y-0.5 hover:shadow-md">
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${wash}`}>
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h4 className="font-display text-lg text-teal-dark">{title}</h4>
              <p className="text-[13px] text-slate-500">{desc}</p>
              <b className={`mt-2 block text-sm ${valCls}`}>{val}</b>
            </div>
          </Link>
        ))}
      </div>

      <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-[1.5fr_1fr]">
        <Panel
          title="Scan AI per hari"
          desc="Jumlah foto yang dipindai pengguna"
          action={<Seg value={range} onChange={setRange} options={[{ value: "7", label: "7 hari" }, { value: "14", label: "14 hari" }]} />}
        >
          <LineChart data={lineData} labels={lineLabels} />
        </Panel>
        <Panel title="Penyakit & kondisi terdeteksi" desc="Berdasarkan riwayat scan">
          {diseaseItems.length > 0 ? (
            <DonutChart centerLabel="deteksi" items={diseaseItems} />
          ) : (
            <OkNote>Belum ada data scan untuk ditampilkan.</OkNote>
          )}
        </Panel>
      </div>

      <div className="mb-5 grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Panel title="Permohonan dokter terbaru" desc="Menunggu verifikasi" action={<PanelLink href="/admin/verifikasi">Lihat semua</PanelLink>}>
          <ul>
            {pending
              .filter((v) => matches(query, v.nama, v.kota))
              .slice(0, 4)
              .map((v) => (
                <MiniItem
                  key={v.id}
                  bubble={v.nama}
                  title={v.nama}
                  sub={`${v.kota} · daftar ${fmtDate(v.tgl)}`}
                  action={
                    <button
                      type="button"
                      onClick={() => router.push(`/admin/verifikasi?periksa=${v.id}`)}
                      className="rounded-xl border border-border-hairline px-3.5 py-1.5 text-xs font-bold text-teal-dark hover:bg-slate-50 cursor-pointer"
                    >
                      Periksa
                    </button>
                  }
                />
              ))}
            {!pending.length && <OkNote>Belum ada permohonan baru.</OkNote>}
          </ul>
        </Panel>
        <Panel title="Peringatan wilayah" desc="Kasus risiko tinggi yang berkumpul di satu daerah" action={<PanelLink href="/admin/scan">Lihat scan</PanelLink>}>
          <RegionAlerts />
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <Panel title="Sebaran wilayah" desc="Berdasarkan scan & kota dokter">
          {regionItems.length > 0 ? (
            <HBars items={regionItems} />
          ) : (
            <OkNote>Belum ada data wilayah tercatat.</OkNote>
          )}
        </Panel>
        <Panel title="Aktivitas terbaru" desc="Seluruh peran pengguna" action={<PanelLink href="/admin/log">Lihat log</PanelLink>}>
          <ul>
            {data.logs
              .filter((l) => matches(query, l.teks))
              .slice(0, 5)
              .map((l) => (
                <MiniItem key={l.ts + l.teks} bubble={LOG_AB[l.peran]} title={l.teks} sub={`${l.peran} · ${fmtDateTime(l.ts)}`} />
              ))}
          </ul>
        </Panel>
      </div>
    </>
  );
}
