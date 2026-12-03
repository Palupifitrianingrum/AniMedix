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
  Tag,
  Toolbar,
} from "@/components/admin/AdminUI";
import { AdminEducationPayload, adminService } from "@/services/admin";
import { useAdminStore, matches } from "@/store/useAdminStore";
import { confirmDialog } from "@/store/useConfirmStore";
import { toast } from "@/store/useToastStore";

type ArticleRow = AdminEducationPayload & { id: string };

const EMPTY_FORM: AdminEducationPayload = {
  title: "",
  slug: "",
  summary: "",
  category: "Kesehatan Ternak",
  content: "",
  read_minutes: 5,
  featured: false,
  tags: ["Ternak", "Edukasi"],
  published_at: new Date().toISOString().slice(0, 10),
};

function slugify(input: string) {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-");
}

export default function AdminEducationPage() {
  const { query } = useAdminStore();
  const [rows, setRows] = React.useState<ArticleRow[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [dialogOpen, setDialogOpen] = React.useState(false);
  const [editingSlug, setEditingSlug] = React.useState<string | null>(null);
  const [form, setForm] = React.useState<AdminEducationPayload>(EMPTY_FORM);
  const [tagsText, setTagsText] = React.useState("Ternak, Edukasi");
  const [saving, setSaving] = React.useState(false);

  const load = React.useCallback(async () => {
    setLoading(true);
    try {
      const list = await adminService.listRawArticles();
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

  const filtered = rows.filter((a) =>
    matches(query, a.title, a.slug, a.category, a.summary)
  );

  const openCreate = () => {
    setEditingSlug(null);
    setForm(EMPTY_FORM);
    setTagsText("Ternak, Edukasi");
    setDialogOpen(true);
  };

  const openEdit = (a: ArticleRow) => {
    setEditingSlug(a.slug);
    setForm({
      title: a.title,
      slug: a.slug,
      summary: a.summary,
      category: a.category,
      content: a.content,
      read_minutes: a.read_minutes || 5,
      featured: Boolean(a.featured),
      tags: a.tags || [],
      published_at: a.published_at ? a.published_at.slice(0, 10) : null,
    });
    setTagsText((a.tags || []).join(", "));
    setDialogOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.content.trim()) {
      toast("Judul dan isi artikel wajib diisi");
      return;
    }
    const payload: AdminEducationPayload = {
      ...form,
      slug: form.slug.trim() || slugify(form.title),
      tags: tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean),
    };
    setSaving(true);
    try {
      if (editingSlug) {
        await adminService.updateArticle(editingSlug, payload);
        toast("Artikel edukasi diperbarui");
      } else {
        await adminService.createArticle(payload);
        toast("Artikel edukasi baru diterbitkan");
      }
      setDialogOpen(false);
      await load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Gagal menyimpan artikel");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (a: ArticleRow) => {
    if (
      !(await confirmDialog({
        title: `Hapus artikel "${a.title}"?`,
        confirmText: "Hapus",
        isDestructive: true,
      }))
    ) {
      return;
    }
    try {
      await adminService.deleteArticle(a.slug);
      toast("Artikel dihapus");
      await load();
    } catch (err: unknown) {
      toast(err instanceof Error ? err.message : "Gagal menghapus artikel");
    }
  };

  return (
    <>
      <AdminPageHead
        title="Manajemen Artikel Edukasi"
        desc="Kelola artikel pengetahuan kesehatan ternak yang tampil di Blog AniMedix."
      >
        <Button variant="teal" shape="rounded" size="sm" onClick={openCreate}>
          <Plus className="mr-1.5 h-4 w-4" />
          Tulis Artikel
        </Button>
      </AdminPageHead>

      <Panel>
        <Toolbar>
          <strong>Daftar Artikel ({filtered.length})</strong>
        </Toolbar>
        <Table
          head={
            <tr>
              <th>Judul</th>
              <th>Kategori</th>
              <th>Waktu Baca</th>
              <th>Sorotan</th>
              <th>Tanggal Terbit</th>
              <th>Aksi</th>
            </tr>
          }
        >
          {loading ? (
            <EmptyRow cols={6}>Memuat artikel edukasi...</EmptyRow>
          ) : filtered.length === 0 ? (
            <EmptyRow cols={6}>Belum ada artikel edukasi.</EmptyRow>
          ) : (
            filtered.map((a) => (
              <tr key={a.id} className="hover:bg-[#f8fafc]">
                <td className="px-4 py-3">
                  <p className="font-bold text-teal-dark">{a.title}</p>
                  <p className="font-mono text-[11px] text-slate-400">/{a.slug}</p>
                </td>
                <td className="px-4 py-3 text-xs text-slate-700">{a.category}</td>
                <td className="px-4 py-3 font-mono text-xs text-slate-600">
                  {a.read_minutes} mnt
                </td>
                <td className="px-4 py-3">
                  <Tag tone={a.featured ? "green" : "gray"}>
                    {a.featured ? "Utama" : "Reguler"}
                  </Tag>
                </td>
                <td className="px-4 py-3 font-mono text-xs text-slate-500">
                  {a.published_at ? a.published_at.slice(0, 10) : "-"}
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <Button
                      variant="outline"
                      shape="rounded"
                      size="sm"
                      onClick={() => openEdit(a)}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="danger"
                      shape="rounded"
                      size="sm"
                      onClick={() => void handleDelete(a)}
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
        title={editingSlug ? "Edit Artikel Edukasi" : "Tulis Artikel Baru"}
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
              {saving ? "Menyimpan..." : "Simpan Artikel"}
            </Button>
          </>
        }
      >
        <form onSubmit={handleSave} className="grid gap-3 text-xs sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="mb-1 block font-bold text-slate-600">Judul Artikel</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) =>
                setForm({
                  ...form,
                  title: e.target.value,
                  slug: editingSlug ? form.slug : slugify(e.target.value),
                })
              }
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
              required
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-600">Slug URL</label>
            <input
              type="text"
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
              className="h-9 w-full rounded-xl border border-border-hairline px-3 font-mono"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-600">Kategori</label>
            <input
              type="text"
              value={form.category}
              onChange={(e) => setForm({ ...form, category: e.target.value })}
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-600">Estimasi Baca (menit)</label>
            <input
              type="number"
              min={1}
              value={form.read_minutes}
              onChange={(e) => setForm({ ...form, read_minutes: Number(e.target.value) || 5 })}
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold text-slate-600">Tags (pisahkan koma)</label>
            <input
              type="text"
              value={tagsText}
              onChange={(e) => setTagsText(e.target.value)}
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-bold text-slate-600">Ringkasan</label>
            <input
              type="text"
              value={form.summary}
              onChange={(e) => setForm({ ...form, summary: e.target.value })}
              className="h-9 w-full rounded-xl border border-border-hairline px-3"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block font-bold text-slate-600">Isi Artikel</label>
            <textarea
              rows={5}
              value={form.content}
              onChange={(e) => setForm({ ...form, content: e.target.value })}
              className="w-full rounded-xl border border-border-hairline p-3"
              required
            />
          </div>
          <label className="sm:col-span-2 flex items-center gap-2 font-bold text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={form.featured}
              onChange={(e) => setForm({ ...form, featured: e.target.checked })}
              className="h-4 w-4 accent-teal-primary"
            />
            Tampilkan sebagai artikel sorotan (featured)
          </label>
        </form>
      </AdminDialog>
    </>
  );
}
