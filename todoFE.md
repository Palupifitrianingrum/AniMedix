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
- [x] Konsultasi (Sisi Peternak): Buat order, polling chat (`/api/consultations/{id}/messages/`), akhiri sesi (`/complete/`), & kirim ulasan/rating (`/review/`)
- [x] **Portal Dokter Hewan (`/dashboard/dokter/*`):**
  - Layout, Sidebar, Route Guard (`role === "dokter"`), dan Banner Gerbang Verifikasi.
  - Dashboard Dokter (`/dashboard/dokter`): 6 kartu ringkasan, panel *Perlu Tindakan* (Terima/Tolak), daftar *Konsultasi Aktif* dengan countdown, 5 notifikasi terbaru, dan grafik pendapatan 7/30 hari.
  - Daftar Konsultasi (`/dashboard/dokter/konsultasi`) & Ruang Konsultasi (`/dashboard/dokter/konsultasi/[id]`): polling chat `?after=`, timer sesi, info peternak/hewan/pembayaran, aksi Terima, Tolak (dengan alasan + info refund), dan Akhiri Konsultasi.
  - Pendapatan (`/dashboard/dokter/pendapatan`), Notifikasi (`/dashboard/dokter/notifikasi`), dan Profil & Pengaturan (`/dashboard/dokter/pengaturan` — 4 tab: Profil Umum, Data Praktik, Keamanan, Preferensi).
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

---

## Yang Masih Diperlukan & Perlu Dikerjakan

### 1. Integrasi AI Scan & Rekomendasi Dokter *(Menunggu Backend `scanning`)*
- [ ] **Sambungkan `/scan` ke Endpoint Scan Backend:** Saat `backend/scanning/views.py` (`/api/scans/` & `/api/scans/{id}/submit/`) selesai dibangun, ganti simulasi di `useScanStore` agar mengirim gambar/gejala ke backend dan menerima diagnosis CV + Tabular + Gemini.
- [ ] **Rekomendasi Dokter di `/scan/hasil`:** Gunakan `recommended_specialization` dari hasil scan untuk memanggil `GET /api/vets/?specialization=...` dan tampilkan dokter rekomendasi langsung di halaman hasil.
- [ ] **Teruskan Konteks ke Konsultasi:** Saat lanjut konsultasi dari `/scan/hasil`, kirim `animal` dan ringkasan hasil scan di `notes` ke `POST /api/consultations/`.

### 2. Pembayaran QRIS Live & Sinkronisasi Komunitas
- [ ] **Pembayaran QRIS Live (`/konsultasi/bayar/[orderId]`):** Tampilkan `qris_url` asli dari Midtrans dan lakukan polling status `payment.status === "paid"` dari `GET /api/consultations/{id}/` menggantikan tombol simulasi bayar manual.
- [ ] **Komunitas — Sinkronisasi Fitur Tambahan:**
  - Hapus atau sinkronkan fitur **Repost** dan **balasan bertingkat (`parentId`)** jika backend menambahkan dukungan di `community/models.py`.
  - *(Opsional sesuai `FLOW_APLIKASI.md`)* Tambahkan UI **Tanya LLM per Topik** (`POST /api/community/posts/{id}/ask-ai/`) + tampilan sisa kuota jika endpoint tersebut dibuat di backend.

### 3. Keamanan Route, Pengujian, & Operasional
- [ ] **Route Guard Portal Peternak & Admin:** Lindungi `/dashboard`, `/ternak`, `/riwayat`, `/arsip`, `/profil`, `/pengaturan`, dan `/admin/*` agar user yang belum login diarahkan ke `/login` dan tiap role (`peternak`, `dokter`, `admin`) tidak bisa mengakses portal role lain. *(Portal `/dashboard/dokter/*` sudah memiliki guard `role === "dokter"`).*
- [ ] **Hapus Data Fallback Statis Produksi (Opsional):** Saat database backend sudah di-seed (klinik, artikel, dokter terverifikasi), nonaktifkan fallback array statis agar UI selalu mencerminkan isi database.
- [ ] **Pengujian End-to-End (E2E):**
  - Restart container backend (`docker restart animedix_backend_1`) agar perubahan `backend/accounts/views.py` aktif.
  - Uji alur lengkap di browser: Peternak daftar dokter di `/profil` → Admin preview/unduh berkas & approve di `/admin/verifikasi` → Login sebagai dokter di `/dashboard/dokter` → Terima & chat konsultasi → Cek pendapatan.

---

## Endpoint Backend yang Masih Diperlukan / Disarankan

### A. Endpoint Baru yang Belum Ada di Backend (`backend/`)
| Modul | Method & Endpoint | Kegunaan di Frontend |
|---|---|---|
| **Scanning AI** | `POST /api/scans/` | Mulai sesi scan (unggah foto/jenis ternak, auto-buat `Animal` jika kosong, kembalikan pertanyaan `Symptom`) |
| **Scanning AI** | `POST /api/scans/{id}/submit/` | Kirim jawaban gejala + cerita bebas, jalankan Tabular + Gemini, kembalikan diagnosis & `recommended_specialization` |
| **Scanning AI** | `GET /api/scans/` & `GET /api/scans/{id}/` | Riwayat hasil scan AI yang tersimpan di server |
| **Ternak** | `GET /api/animals/{id}/medical-records/` | Riwayat medis terpadu (`MedicalRecord`: gabungan hasil scan AI & konsultasi dokter) di `/ternak/[id]` dan panel info ruang konsultasi dokter |
| **Dokter** *(Disarankan)* | `GET /api/vets/me/earnings/` | Rekap komisi total, belum cair, sudah cair, & agregat harian (saat ini masih dihitung di klien dari list konsultasi) |
| **Dokter** *(Disarankan)* | Trigger notifikasi otomatis | Buat notifikasi otomatis saat ada konsultasi baru, pembayaran lunas, hasil verifikasi, dan pencairan komisi |
| **Dokter** *(Disarankan)* | Serializer `animal_detail` di `ConsultationSerializer` | Mengembalikan detail `species`, `name_or_code`, `breed`, `age_group`, `history` di ruang konsultasi dokter |
| **Komunitas** *(Opsional)* | `POST /api/community/posts/{id}/repost/` | Jika fitur Repost di `/komunitas` ingin disimpan di server |
| **Komunitas** *(Opsional)* | Field `parent_id` pada `CommunityComment` | Jika balasan komentar bertingkat ingin disimpan di server |
| **Komunitas** *(Opsional)* | `POST /api/community/posts/{id}/ask-ai/` | Fitur Tanya LLM per topik dengan kuota (`FLOW_APLIKASI.md` 2.5) |

### B. Endpoint yang Sudah Ada di Backend & Belum Tersambung Penuh di Frontend
| Modul | Method & Endpoint | Kegunaan di Frontend |
|---|---|---|
| **Konsultasi** | `GET /api/consultations/{id}/` | Polling status `payment.status === "paid"` & tampilkan `qris_url` di `/konsultasi/bayar/[orderId]` |
| **Dokter Filter** | `GET /api/vets/?specialization=...` | Rekomendasi dokter otomatis di `/scan/hasil` sesuai `recommended_specialization` |
