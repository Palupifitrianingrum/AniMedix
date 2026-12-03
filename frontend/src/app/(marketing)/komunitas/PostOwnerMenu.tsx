"use client";

import * as React from "react";
import { MoreHorizontal, Pencil, Trash2 } from "lucide-react";
import { Button, Modal, Select } from "@/components/ui";
import { COMMUNITY_TAGS, type CommunityPost } from "@/data/community";
import { useAuthStore } from "@/store/useAuthStore";
import { useCommunityStore } from "@/store/useCommunityStore";
import { confirmDialog } from "@/store/useConfirmStore";
import { toast } from "@/store/useToastStore";
import { useMounted } from "@/hooks/useMounted";

interface PostOwnerMenuProps {
  post: CommunityPost;
  onDeleted?: () => void;
}

export function PostOwnerMenu({ post, onDeleted }: PostOwnerMenuProps) {
  const mounted = useMounted();
  const { user, isLoggedIn } = useAuthStore();
  const { updatePost, deletePost } = useCommunityStore();

  const [menuOpen, setMenuOpen] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);
  const [editText, setEditText] = React.useState(post.text);
  const [editTag, setEditTag] = React.useState(post.tag);
  const menuRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    if (menuOpen) document.addEventListener("mousedown", onOutside);
    return () => document.removeEventListener("mousedown", onOutside);
  }, [menuOpen]);

  const isOwner =
    mounted &&
    isLoggedIn &&
    !!user &&
    (post.authorId
      ? post.authorId === user.id
      : post.authorName === user.full_name);

  if (!isOwner) return null;

  const handleOpenEdit = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuOpen(false);
    setEditText(post.text);
    setEditTag(post.tag);
    setEditOpen(true);
  };

  const handleDelete = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setMenuOpen(false);
    const ok = await confirmDialog({
      title: "Hapus postingan ini?",
      description: "Postingan yang dihapus akan dipindahkan ke arsip.",
      confirmText: "Hapus",
      isDestructive: true,
    });
    if (!ok) return;
    deletePost(post.id);
    toast("Postingan dihapus");
    onDeleted?.();
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editText.trim()) return;
    updatePost(post.id, { text: editText.trim(), tag: editTag });
    setEditOpen(false);
    toast("Postingan diperbarui");
  };

  return (
    <>
      <div
        ref={menuRef}
        className="relative ml-auto shrink-0"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
        }}
      >
        <button
          type="button"
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setMenuOpen((prev) => !prev);
          }}
          aria-label="Opsi postingan"
          aria-expanded={menuOpen}
          className="flex h-8 w-8 items-center justify-center rounded-full text-slate-400 hover:bg-slate-100 hover:text-teal-dark transition-colors cursor-pointer"
        >
          <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
        </button>

        {menuOpen && (
          <div className="absolute right-0 mt-1 w-36 rounded-xl border border-slate-200 bg-white p-1.5 shadow-lg z-30">
            <button
              type="button"
              onClick={handleOpenEdit}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-teal-dark hover:bg-slate-50 cursor-pointer"
            >
              <Pencil className="h-3.5 w-3.5 text-teal-base" />
              <span>Edit</span>
            </button>
            <button
              type="button"
              onClick={handleDelete}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs font-medium text-rose-600 hover:bg-rose-50 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Hapus</span>
            </button>
          </div>
        )}
      </div>

      <Modal
        isOpen={editOpen}
        onClose={() => setEditOpen(false)}
        className="max-w-lg text-left items-stretch"
      >
        <h2 className="font-display text-2xl text-teal-dark mb-1">
          Edit Postingan
        </h2>
        <p className="text-xs text-slate-500 font-body mb-4">
          Perbarui isi diskusi atau topik pembahasan Anda.
        </p>

        <form onSubmit={handleSaveEdit} className="flex flex-col gap-4">
          <textarea
            rows={4}
            maxLength={500}
            required
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-teal-dark focus:outline-none focus:ring-2 focus:ring-teal-accent"
          />

          <div>
            <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5">
              Topik
            </label>
            <Select
              value={editTag}
              onChange={(e) => setEditTag(e.target.value)}
              options={[
                { value: "", label: "Tanpa topik" },
                ...COMMUNITY_TAGS.map((t) => ({ value: t, label: t })),
              ]}
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditOpen(false)}
            >
              Batal
            </Button>
            <Button type="submit" variant="teal">
              Simpan Perubahan
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}

