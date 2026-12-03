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

### 1. Hapus Sisa Mock Data di Frontend *(Tanpa Perubahan Backend)*
- [ ] **Kartu Pengingat Medis (`/dashboard`):** Hapus kartu mock `Suntik Vitamin B Kompleks: Si Loreng (SP-002)` di `frontend/src/app/dashboard/page.tsx` atau sambungkan ke `GET /api/notifications/`.
- [ ] **Tombol Simulasi Bayar (`/konsultasi/bayar/[orderId]`):** Sembunyikan tombol simulasi (*Saya Sudah Bayar* / *Simulasikan gagal*) ketika `qrisUrl` Midtrans aktif atau di mode produksi.
- [ ] **Hapus Data Fallback Statis Produksi (Opsional):** Nonaktifkan fallback `DOCTORS`, `CLINICS`, `blog.ts`, dan `STARTER_POSTS` saat database backend sudah di-seed, serta tampilkan *empty state* jika kosong.
- [ ] **Aksi Pengguna Admin (`/admin/pengguna`):** Hapus tombol *Hapus akun* & *Reset kata sandi* di dialog detail jika tidak ada endpoint backend-nya, atau sambungkan bila endpoint tersedia.

### 2. Penyesuaian Backend (Serializer / Endpoint) + Frontend
- [ ] **Admin Pengguna (`animals_count`):** Tambah `animals_count` di `UserSerializer` (`backend/accounts/serializers.py`) agar kolom **Ternak** di `/admin/pengguna` tidak selalu `0`.
- [ ] **Admin Konsultasi (`farmer_name`, `vet_name`, `notes`):** Tambah field tersebut di `AdminTransactionSerializer` (`backend/activity/serializers.py`) agar kolom **Peternak**, **Dokter**, & **Topik** di `/admin/konsultasi` menampilkan data asli.
- [ ] **Admin Pemantauan Scan (`owner_name`, `disease_name`):** Tambah field tersebut di `AdminScanSerializer` (`backend/activity/serializers.py`) agar kolom **Pemilik** & **Deteksi** di `/admin/scan` tidak tampil `"-"` atau `severity_level`.
- [ ] **Status Kesehatan Ternak (`latest_status`):** Tambah field `latest_status` di `AnimalSerializer` (`backend/livestock/serializers.py`) dari `MedicalRecord` terbaru agar `statusLabel` ternak tidak selalu statis `"Sehat"`.
- [ ] **Durasi Sesi & Batas Bayar Dinamis:** Tambah endpoint konfigurasi publik (mis. `GET /api/config/`) untuk membaca `session_minutes` & `payment_minutes` dari `AppSettings` menggantikan konstanta statis `15` & `30` menit di `src/data/doctors.ts`.

### 3. Komunitas, Operasional, & Pengujian
- [ ] **UI Tanya LLM per Topik (`/komunitas`):** *(Opsional)* Tambahkan UI pemanggil `communityService.askAi(postId, question)` + tampilan sisa kuota (`remaining_quota`).
- [ ] **Seed Data & Konfigurasi Midtrans:** Isi data awal klinik, artikel, & dokter `verified` di DB; gunakan tunnel (`ngrok`/Cloudflare Tunnel) untuk tes webhook Midtrans Sandbox di `localhost` atau Server Key Production saat deploy.
- [ ] **Pengujian End-to-End (E2E):**
  - Uji alur lengkap di browser: Peternak daftar dokter di `/profil` → Admin preview/unduh berkas & approve di `/admin/verifikasi` → Login sebagai dokter di `/dashboard/dokter` → Terima & chat konsultasi → Cek pendapatan.

---

## Ringkasan Kebutuhan Backend Tambahan
| Modul | File / Endpoint | Kebutuhan |
|---|---|---|
| **Accounts** | `UserSerializer` (`GET /api/admin/users/`) | Tambah `animals_count` |
| **Activity** | `AdminTransactionSerializer` (`GET /api/admin/transactions/`) | Tambah `farmer_name`, `vet_name`, `notes` |
| **Activity** | `AdminScanSerializer` (`GET /api/admin/scans/`) | Tambah `owner_name`, `disease_name` |
| **Livestock** | `AnimalSerializer` (`GET /api/animals/`) | Tambah `latest_status` dari `MedicalRecord` terbaru |
| **Core** | `GET /api/config/` *(baru)* | Ekspos `session_minutes` & `payment_minutes` dari `AppSettings` |
| **Komunitas** *(Opsional)* | `POST /api/community/posts/{id}/ask-ai/` | Sudah ada di backend — tinggal pasang UI di `/komunitas` |
