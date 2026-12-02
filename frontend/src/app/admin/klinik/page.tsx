"use client";

import * as React from "react";
import { Plus, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui";
import AdminDialog from "@/components/admin/AdminDialog";
import {
  AdminPageHead,
  EmptyRow,
  Panel,
  Table,
  Toolbar,
} from "@/components/admin/AdminUI";
import { AdminClinicPayload, adminService } from "@/services/admin";
import { useAdminStore, matches } from "@/store/useAdminStore";
import { confirmDialog } from "@/store/useConfirmStore";
import { toast } from "@/store/useToastStore";

type ClinicRow = AdminClinicPayload & { id: string };

const EMPTY_FORM: AdminClinicPayload = {
  name: "",
  address: "",
  province: "",
  regency: "",
  district: "",
  phone: "",
  operating_hours: "08:00 - 17:00",
  services: "Pemeriksaan Umum, Vaksinasi, Bedah Minor",
  rating: 4.8,
};

export default function AdminClinicsPage() {
  const { query } = useAdminStore();
  const [rows, setRows] = React.useState<ClinicRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<AdminClinicPayload>(EMPTY_FORM);
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const list = await adminService.listRawClinics();
      setRows(list);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  const filtered = rows.filter((c) =>
    matches(query, c.name, c.address, c.province, c.regency, c.services)
  );

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setDialogOpen(true);
  };

  const openEdit = (c: ClinicRow) => {
    setEditingId(c.id);
    setForm({
      name: c.name,
      address: c.address,
      province: c.province,
      regency: c.regency,
      district: c.district,
      phone: c.phone,
      operating_hours: c.operating_hours,
      services: c.services,
      rating: c.rating ?? 4.8,
    });
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.address.trim()) {
      toast("Nama klinik dan alamat wajib diisi");
      return;
    }
    setSaving(true);
    try {
      if (editingId) {
        await adminService.updateClinic(editingId, form);
        toast("Data klinik berhasil diperbarui");
      } else {
        await adminService.createClinic(form);
        toast("Klinik baru berhasil ditambahkan");
      }
      setDialogOpen(false);
      await load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Gagal menyimpan data klinik");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (c: ClinicRow) => {
    if (
      !(await confirmDialog({
        title: `Hapus klinik "${c.name}"?`,
        confirmText: "Hapus",
        isDestructive: true,
      }))
    ) {
      return;
    }
    try {
      await adminService.deleteClinic(c.id);
      toast("Klinik dihapus");
      await load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Gagal menghapus klinik");
    }
  };

  return (
    <>
      <AdminPageHead
        title="Manajemen Klinik & Puskeswan"
        desc="Tambah, perbarui, atau hapus data klinik hewan yang tampil di halaman publik."
      >
        <Button variant="teal" shape="rounded" size="sm" onClick={openCreate}>
          <Plus className="mr-1.5 h-4 w-4" />
          Tambah Klinik
        </Button>
      </AdminPageHead>

      <Panel>
        <Toolbar>
          <strong>Daftar Klinik ({filtered.length})</strong>
        </Toolbar>
        <Table
          head={
            <tr>
              <th>Nama Klinik</th>
              <th>Wilayah</th>
              <th>Jam Operasional</th>
              <th>Layanan</th>
              <th>Telepon</th>
              <th>Aksi</th>
            </tr>
          }
        >
          {loading ? (
            <EmptyRow cols={6}>Memuat data klinik...</EmptyRow>
          ) : filtered.length === 0 ? (
            <EmptyRow cols={6}>Belum ada data klinik.</EmptyRow>
          ) : (
            filtered.map((c) => (
              <tr key={c.id} className="hover:bg-[#f8fafc]">
                <td className="px-4 py-3">
                  <p className="font-bold text-teal-dark">{c.name}</p>
                  <p className="text-xs text-slate-500">{c.address}</p>
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">
                  {c.district}, {c.regency}, {c.province}
                </td>
                <td className="px-4 py-3 text-xs text-slate-600">{c.operating_hours}</td>
                <td className="px-4 py-3 text-xs text-slate-600">{c.services}</td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600">{c.phone}</td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      shape="rounded"
                      size="sm"
                      onClick={() => openEdit(c)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="danger"
                      shape="rounded"
                      size="sm"
                      onClick={() => void handleDelete(c)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </td>
              </tr>
            ))
          )}
        </Table>
      </Panel>

      <AdminDialog
        isOpen={dialogOpen}
        onClose={() => setDialogOpen(false)}
        title={editingId ? "Edit Data Klinik" : "Tambah Klinik Baru"}
        actions={
          <>
            <Button
              variant="outline"
              shape="rounded"
              size="sm"
              onClick={() => setDialogOpen(false)}
            >
              Batal
            </Button>
            <Button
              variant="teal"
              shape="rounded"
              size="sm"
              disabled={saving}
              onClick={handleSave}
            >
              {saving ? "Menyimpan..." : "Simpan"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="grid gap-3 text-xs sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block font-bold text-slate-600">Nama Klinik</label>
            <input
              type="text"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
              required
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-bold text-slate-600">Alamat Lengkap</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
              required
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-600">Provinsi</label>
            <input
              type="text"
              value={form.province}
              onChange={(e) => setForm({ ...form, province: e.target.value })}
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-600">Kabupaten/Kota</label>
            <input
              type="text"
              value={form.regency}
              onChange={(e) => setForm({ ...form, regency: e.target.value })}
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-600">Kecamatan</label>
            <input
              type="text"
              value={form.district}
              onChange={(e) => setForm({ ...form, district: e.target.value })}
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-600">Nomor Telepon</label>
            <input
              type="text"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-600">Jam Operasional</label>
            <input
              type="text"
              value={form.operating_hours}
              onChange={(e) => setForm({ ...form, operating_hours: e.target.value })}
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-600">Rating</label>
            <input
              type="number"
              step="0.1"
              min="1"
              max="5"
              value={form.rating ?? 4.8}
              onChange={(e) => setForm({ ...form, rating: Number(e.target.value) })}
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-bold text-slate-600">Layanan</label>
            <input
              type="text"
              value={form.services}
              onChange={(e) => setForm({ ...form, services: e.target.value })}
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
            />
          </div>
        </form>
      </AdminDialog>
    </>
  );
}
