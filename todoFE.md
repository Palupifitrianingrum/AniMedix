# TODO Frontend (`frontend/`) — AniMedix

Daftar pekerjaan frontend yang sudah terhubung dan yang masih diperlukan untuk menyelaraskan seluruh fitur dengan backend (`backend/`) serta rancangan alur di `FLOW_APLIKASI.md`.

---

## Sudah Terhubung (Baseline Saat Ini)
- [x] API client terpusat dengan JWT Bearer & auto-refresh (`/api/auth/token/refresh/`) di `frontend/src/lib/api.ts`
- [x] Auth lengkap: Register (tanpa `nik`), Login (`{ login, password }`), Verifikasi OTP Email (`/verify-email`), Resend OTP, Lupa & Reset Password (`/forgot-password`), Logout
- [x] Profil & Pengaturan: Update profil + upload avatar (`PATCH /api/users/me/`), ganti password (`/api/users/me/password/`), preferensi notifikasi/privasi (`/api/users/me/preferences/`)
- [x] Ternak: List & tambah ternak (`GET/POST /api/animals/`), upload foto ternak (`PATCH /api/animals/{id}/`)
- [x] Klinik, Dokter, Blog, & Komunitas: Fetch `/api/clinics/`, `/api/vets/`, `/api/education/`, `/api/community/posts/`, komentar, like, save, edit/hapus post milik sendiri (`PATCH/DELETE`), serta Arsip (`/api/community/archive/`)
- [x] Riwayat Pemeriksaan (`/riwayat`) & Notifikasi Lonceng (`/api/notifications/`)
- [x] Konsultasi: Buat order, polling chat (`/api/consultations/{id}/messages/`), akhiri sesi (`/complete/`), & kirim ulasan/rating (`/review/`)
- [x] Portal Admin (`/admin/*`): Sinkronisasi users, vets, transactions, logs, scans, settings, serta aksi suspend/activate, verify/revision/reject, disburse, & update settings

---

## Yang Masih Diperlukan di Frontend

### 1. Portal Dokter Hewan *(Belum Dibuat)*
- [ ] **Layout & Dashboard Dokter:** Halaman khusus untuk user dengan `role === "dokter"` (saat ini belum ada portal dokter di `frontend/src/app/`).
- [ ] **Halaman Verifikasi Dokter (`GET/POST /api/vets/me/verification/`):**
  - Form input `str_number`, `sip_number`, dan upload 3 berkas (`str_file`, `sip_file`, `diploma_file` — PDF/JPG/PNG maks 5 MB).
  - Tampilan status verifikasi (`pending`, `revision`, `verified`, `rejected`) beserta `revision_note` / `rejection_reason` dan fitur unggah ulang berkas saat `revision`.
- [ ] **Antrean Konsultasi Masuk Dokter:**
  - Daftar konsultasi dari `GET /api/consultations/` untuk dokter.
  - Tombol **Terima** (`POST /api/consultations/{id}/accept/`) dan **Tolak** (`POST /api/consultations/{id}/reject/` + alasan).
  - Akses room chat 2 arah dari sisi dokter.
- [ ] **Pengaturan Profil & Tarif Dokter (`PATCH /api/users/me/`):**
  - Form khusus field dokter: `specialization`, `city`, `experience_years`, dan `fee`.
- [ ] **Rekap Pendapatan / Komisi Dokter:** Menampilkan daftar komisi bersih (`vet_commission`) dan status pencairan (`is_disbursed`).

### 2. Integrasi AI Scan & Rekomendasi Dokter *(Menunggu Backend Fase 3)*
- [ ] **Sambungkan `/scan` ke Endpoint Scan Backend:** Saat `backend/scanning/views.py` (`/api/scans/` & `/api/scans/{id}/submit/`) selesai dibangun, ganti simulasi di `useScanStore` agar mengirim gambar/gejala ke backend dan menerima diagnosis CV + Tabular + Gemini.
- [ ] **Rekomendasi Dokter di `/scan/hasil`:** Gunakan `recommended_specialization` dari hasil scan untuk memanggil `GET /api/vets/?specialization=...` dan tampilkan dokter rekomendasi langsung di halaman hasil.
- [ ] **Teruskan Konteks ke Konsultasi:** Saat lanjut konsultasi dari `/scan/hasil`, kirim `animal` dan ringkasan hasil scan di `notes` ke `POST /api/consultations/`.

### 3. Penyempurnaan Fitur Peternak & Komunitas
- [x] **Update Jenis Ternak ke 6 Kategori Fix:** Pilihan `species` di `useLivestockStore.ts`, `services/livestock.ts`, `ternak/page.tsx`, `ternak/[id]/page.tsx`, dan `scan/page.tsx` sudah diperbarui ke 6 jenis (`sapi_kerbau`, `kambing_domba`, `ayam`, `babi`, `ikan_tambak`, `udang_tambak`).
- [x] **Detail Ternak (`/ternak/[id]`):** Edit data ternak (`PATCH /api/animals/{id}/`), hapus ternak (`DELETE /api/animals/{id}/`), dan pembacaan riwayat medis terpadu (`GET /api/animals/{id}/medical-records/`) sudah tersedia di frontend.
- [ ] **Pembayaran QRIS Live (`/konsultasi/bayar/[orderId]`):** Tampilkan `qris_url` asli dari Midtrans dan lakukan polling status `payment.status === "paid"` dari `GET /api/consultations/{id}/` menggantikan tombol simulasi bayar manual.
- [ ] **Komunitas — Sinkronisasi Fitur Tambahan:**
  - Hapus atau sinkronkan fitur **Repost** dan **balasan bertingkat (`parentId`)** jika backend menambahkan dukungan di `community/models.py`.
  - *(Opsional sesuai `FLOW_APLIKASI.md`)* Tambahkan UI **Tanya LLM per Topik** (`POST /api/community/posts/{id}/ask-ai/`) + tampilan sisa kuota jika endpoint tersebut dibuat di backend.

### 4. Kelengkapan Portal Admin (`/admin/*`)
- [ ] **CRUD Klinik di Admin:** Tambahkan form tambah/edit/hapus klinik (`POST/PATCH/DELETE /api/clinics/`) agar database klinik bisa diisi langsung dari UI admin.
- [ ] **CRUD Artikel Edukasi di Admin:** Tambahkan manajemen artikel (`POST/PATCH/DELETE /api/education/`) di panel admin.
- [ ] **Peringatan Wilayah & Unduh Berkas Privat:**
  - Sambungkan komponen `RegionAlerts` ke `GET /api/admin/alerts/` dan tombol kirim peringatan ke `POST /api/admin/alerts/notify/`.
  - Tambahkan tombol unduh/preview berkas STR/SIP/Ijazah dokter di `/admin/verifikasi` (`GET /api/admin/vets/{id}/documents/{str|sip|diploma}/`).
- [ ] **Hapus Role `Koperasi`:** Bersihkan opsi/data `Koperasi` di `frontend/src/lib/admin/seed.ts` dan `frontend/src/app/admin/pengguna/page.tsx` agar sesuai dengan 3 role resmi backend (`peternak`, `dokter`, `admin`).

### 5. Keamanan Route, Pengujian, & Deployment
- [ ] **Route Guard Berbasis Role:** Lindungi `/dashboard`, `/ternak`, `/riwayat`, `/arsip`, `/profil`, `/pengaturan`, `/admin/*`, dan portal dokter agar user yang belum login diarahkan ke `/login` dan role tidak bisa saling mengakses portal lain.
- [ ] **Hapus Data Fallback Statis Produksi (Opsional):** Saat database backend sudah di-seed (klinik, artikel, dokter terverifikasi), nonaktifkan fallback array statis agar UI selalu mencerminkan isi database.
- [ ] **Pengujian End-to-End (E2E):** Uji seluruh alur di browser dengan backend Django + PostgreSQL aktif (`docker-compose up -d --build` + `npm run dev`).

---

## Endpoint Backend yang Diperlukan Frontend

### A. Endpoint Baru yang Belum Ada di Backend (Perlu Dibuat di `backend/`)
| Modul | Method & Endpoint | Kegunaan di Frontend |
|---|---|---|
| **Scanning AI** | `POST /api/scans/` | Mulai sesi scan (unggah foto/jenis ternak, auto-buat `Animal` jika kosong, kembalikan pertanyaan `Symptom`) |
| **Scanning AI** | `POST /api/scans/{id}/submit/` | Kirim jawaban gejala + cerita bebas, jalankan Tabular + Gemini, kembalikan diagnosis & `recommended_specialization` |
| **Scanning AI** | `GET /api/scans/` & `GET /api/scans/{id}/` | Riwayat hasil scan AI yang tersimpan di server |
| **Ternak** | `GET /api/animals/{id}/medical-records/` | Riwayat medis terpadu (`MedicalRecord`: gabungan hasil scan AI & konsultasi dokter) di `/ternak/[id]` |
| **Ternak (Migrasi)** | Update `Animal.SPECIES` di `livestock/models.py` | Mendukung 6 jenis (`sapi_kerbau`, `kambing_domba`, `ayam`, `babi`, `ikan_tambak`, `udang_tambak`) |
| **Komunitas** *(Opsional)* | `POST /api/community/posts/{id}/repost/` | Jika fitur Repost di `/komunitas` ingin disimpan di server |
| **Komunitas** *(Opsional)* | Field `parent_id` pada `CommunityComment` | Jika balasan komentar bertingkat ingin disimpan di server |
| **Komunitas** *(Opsional)* | `POST /api/community/posts/{id}/ask-ai/` | Fitur Tanya LLM per topik dengan kuota (`FLOW_APLIKASI.md` 2.5) |

### B. Endpoint yang Sudah Ada di Backend & Perlu Disambungkan / Dilengkapi UI-nya
| Modul | Method & Endpoint | Kegunaan di Frontend |
|---|---|---|
| **Portal Dokter** | `GET/POST /api/vets/me/verification/` | Upload berkas STR, SIP, Ijazah & status verifikasi dokter |
| **Portal Dokter** | `POST /api/consultations/{id}/accept/` & `/reject/` | Terima / tolak konsultasi masuk oleh dokter |
| **Konsultasi** | `GET /api/consultations/{id}/` | Polling status `payment.status === "paid"` di `/konsultasi/bayar/[orderId]` |
| **Dokter Filter** | `GET /api/vets/?specialization=...` | Rekomendasi dokter otomatis di `/scan/hasil` sesuai `recommended_specialization` |
| **Admin CRUD** | `POST/PATCH/DELETE /api/clinics/` | Manajemen data klinik dari UI admin (saat ini DB klinik masih kosong) |
| **Admin CRUD** | `POST/PATCH/DELETE /api/education/` | Manajemen artikel blog edukasi dari UI admin |
| **Admin Peringatan** | `GET /api/admin/alerts/` & `POST /api/admin/alerts/notify/` | Peringatan wabah wilayah & kirim notifikasi massal ke peternak |
| **Admin Berkas** | `GET /api/admin/vets/{id}/documents/{str\|sip\|diploma}/` | Unduh/preview dokumen verifikasi dokter di `/admin/verifikasi` |


