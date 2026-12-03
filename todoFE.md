# TODO Frontend (`frontend/`) — AniMedix

Daftar pekerjaan frontend yang sudah selesai/terhubung dan yang masih diperlukan untuk menyelaraskan seluruh fitur dengan backend (`backend/`) serta rancangan alur di `FLOW_APLIKASI.md`.

---

## Sudah Terhubung & Selesai
- [x] API client terpusat dengan JWT Bearer & auto-refresh (`/api/auth/token/refresh/`) di `frontend/src/lib/api.ts`
- [x] Auth lengkap: Register (tanpa `nik`), Login (`{ login, password }`), Verifikasi OTP Email (`/verify-email`), Resend OTP, Lupa & Reset Password (`/forgot-password`), Logout
- [x] Profil & Pengaturan Peternak: Update profil + upload avatar (`PATCH /api/users/me/`), ganti password (`/api/users/me/password/`), preferensi notifikasi/privasi (`/api/users/me/preferences/`)
- [x] Ternak: List, tambah, edit, & hapus ternak (`GET/POST/PATCH/DELETE /api/animals/`), upload foto ternak, 6 kategori `species` fix, & pembacaan riwayat medis terpadu (`GET /api/animals/{id}/medical-records/`)
- [x] Klinik, Dokter, Blog, & Komunitas: Fetch `/api/clinics/`, `/api/vets/`, `/api/education/`, `/api/community/posts/`, komentar, like, save, edit/hapus post milik sendiri (`PATCH/DELETE`), serta Arsip (`/api/community/archive/`)
- [x] Riwayat Pemeriksaan (`/riwayat`) & Notifikasi Lonceng (`/api/notifications/`)
- [x] Konsultasi (Sisi Peternak): Modal pilih hewan (terdaftar + scan terbaru / tak terdaftar + riwayat scan / tanpa data), buat order (`animal`, `scan`, `notes`), polling chat (`/api/consultations/{id}/messages/`), akhiri sesi (`/complete/`), & kirim ulasan/rating (`/review/`)
- [x] Komunitas: Sinkronisasi `repost` (`POST /api/community/posts/{id}/repost/`) & balasan komentar bertingkat (`parent_id`), serta service `askAi` (`POST /api/community/posts/{id}/ask-ai/`)
- [x] Service Scan AI: `scansService` (`GET/POST /api/scans/`, `GET /api/scans/{id}/`) siap dipakai oleh halaman `/scan`
- [x] **Portal Dokter Hewan (`/dashboard/dokter/*`):**
  - Layout, Sidebar, Route Guard (`role === "dokter"`), dan Banner Gerbang Verifikasi.
  - Dashboard Dokter (`/dashboard/dokter`): 6 kartu ringkasan, panel *Perlu Tindakan* (Terima/Tolak), daftar *Konsultasi Aktif* dengan countdown, 5 notifikasi terbaru, dan grafik pendapatan 7/30 hari.
  - Daftar Konsultasi (`/dashboard/dokter/konsultasi`) & Ruang Konsultasi (`/dashboard/dokter/konsultasi/[id]`): polling chat `?after=`, timer sesi, info peternak/hewan/pembayaran, aksi Terima, Tolak (dengan alasan + info refund), dan Akhiri Konsultasi.
  - Pendapatan (`/dashboard/dokter/pendapatan` -> `GET /api/vets/me/earnings/`), Notifikasi (`/dashboard/dokter/notifikasi`), dan Profil & Pengaturan (`/dashboard/dokter/pengaturan` — 4 tab: Profil Umum, Data Praktik, Keamanan, Preferensi).
- [x] **Alur Daftar & Verifikasi Dokter di Profil User (`/profil`):**
  - Tombol **Daftar sebagai Dokter** di sidebar user (di bawah *Pusat Bantuan*) & di halaman `/profil`.
  - Form verifikasi STR, SIP, & Ijazah (`GET/POST /api/vets/me/verification/`, PDF/JPG/PNG maks 5 MB) yang langsung masuk ke antrean Admin.
  - Backend otomatis mempromosikan `role` dari `peternak` ke `dokter` saat Admin menyetujui berkas di `/admin/verifikasi`.
  - Tombol *Daftar sebagai dokter* di halaman publik `/dokter` sudah dihapus.
- [x] **Portal Admin (`/admin/*`):**
  - Sinkronisasi users, vets, transactions, logs, scans, settings, serta aksi suspend/activate, verify/revision/reject, disburse, & update settings.
  - Preview & Unduh berkas STR/SIP/Ijazah di `/admin/verifikasi` (`GET /api/admin/vets/{id}/documents/{str|sip|diploma}/`).
  - CRUD Klinik (`/admin/klinik` -> `POST/PATCH/DELETE /api/clinics/`) & CRUD Artikel Edukasi (`/admin/edukasi` -> `POST/PATCH/DELETE /api/education/`).
  - Integrasi `RegionAlerts` ke `GET /api/admin/alerts/` & `POST /api/admin/alerts/notify/`.
  - Penghapusan role `Koperasi` agar sesuai 3 role backend (`peternak`, `dokter`, `admin`).

- [x] **Scanning AI (`/scan`, `/scan/hasil`, `/riwayat`):** Terhubung ke `scansService` (`POST /api/scans/` & `GET /api/scans/` dengan fallback simulasi lokal) serta rekomendasi dokter otomatis via `GET /api/vets/?specialization=...`
- [x] **Pembayaran QRIS Live (`/konsultasi/bayar/[orderId]`):** Menampilkan `qris_url` asli dari Midtrans & polling `GET /api/consultations/{id}/` setiap 4 detik untuk status `payment.status === "paid"` (dengan fallback simulasi jika sandbox belum aktif)

---

## Yang Masih Diperlukan & Perlu Dikerjakan

### 1. Komunitas & Operasional
- [ ] **UI Tanya LLM per Topik (`/komunitas`):** *(Opsional)* Tambahkan UI pemanggil `communityService.askAi(postId, question)` + tampilan sisa kuota (`remaining_quota`).
- [ ] **Hapus Data Fallback Statis Produksi (Opsional):** Saat database backend sudah di-seed (klinik, artikel, dokter terverifikasi), nonaktifkan fallback array statis agar UI selalu mencerminkan isi database.
- [ ] **Pengujian End-to-End (E2E):**
  - Uji alur lengkap di browser: Peternak daftar dokter di `/profil` → Admin preview/unduh berkas & approve di `/admin/verifikasi` → Login sebagai dokter di `/dashboard/dokter` → Terima & chat konsultasi → Cek pendapatan.

---

## Endpoint Backend yang Belum Tersambung Penuh di Frontend UI
| Modul | Method & Endpoint | Kegunaan di Frontend |
|---|---|---|
| **Komunitas** *(Opsional)* | `POST /api/community/posts/{id}/ask-ai/` | Tambahkan UI Tanya LLM per topik di `/komunitas` via `communityService.askAi()` |
