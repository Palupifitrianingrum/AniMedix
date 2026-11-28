# TODO Backend AniMedix

Disusun dari: model backend yang ada, 8 commit backend terakhir, dan kebutuhan data di `frontend/` (saat ini masih mock).
Satu butir = satu commit, dengan test. Centang saat selesai.

## 0. Sudah selesai
- [x] Model + migrasi 8 app (accounts, scanning, livestock, consultation, clinics, community, education, activity)
- [x] Auth JWT: register, login, refresh, logout, `GET/PATCH /api/users/me/`
- [x] Permission per role (`IsPeternak`, `IsDokter`, `IsAdmin`, `IsVerifiedVet`, `IsOwner`)
- [x] Pagination, filter, ordering, format error seragam `{detail, errors}`
- [x] Verifikasi dokter oleh admin (`/api/admin/vets/`)
- [x] Daftar dokter terverifikasi untuk peternak (`GET /api/vets/`)

## 1. Keputusan yang sudah diambil
| Topik | Keputusan |
|---|---|
| Akun | Register hanya `username` (unik, buatan user) + `email` + `password`. NIK **tidak dipakai**. Login dengan email **atau** username. |
| Dokter | Nomor izin praktik (STR dan SIP) **tidak** diisi saat register, baru saat tahap verifikasi. |
| Status verifikasi | 4 status: `menunggu`, `revisi`, `disetujui`, `ditolak` (ikut frontend). Ada alasan penolakan dan catatan revisi. |
| Pembayaran | **Midtrans sandbox** (QRIS), dengan webhook. |
| Tarif | Per dokter (`fee`). Kalau kosong, memakai tarif global dari pengaturan admin. |
| Alur konsultasi | Pilih dokter → bayar (batas 15 menit) → chat dibuka 30 menit → selesai (dari `PAY_MINUTES` dan `SESSION_MINUTES` di frontend). |
| Chat | Polling REST dulu, WebSocket hanya kalau nanti perlu. |
| Diagnosis | Model CV memberi label, Azure OpenAI menjelaskan, dengan fallback ke `Disease.recommendation`. |

## 2. Kesenjangan frontend vs backend

| Area | Frontend butuh | Backend sekarang |
|---|---|---|
| Akun | `username`, login email/username, `address`, `bio`, `avatar` | Hanya email. Tidak ada username, address, bio, avatar |
| Akun admin | Suspend pengguna (`Aktif`/`Ditangguhkan`), ganti password | `is_active` selalu `True`. Belum ada endpoint ganti password |
| Dokter | STR, SIP, kota, pengalaman, `fee`, rating, jumlah konsultasi, status online, hewan dan bagian tubuh yang ditangani, status `revisi` | Hanya `license_number`, `specialization`, 3 status |
| Ternak | `tagId`, nama, ras (`breed`), umur, riwayat, kategori sapi/kambing/domba, foto | `name_or_code`, `species`, `age_group`, `photo_url`. Tidak ada `breed` dan `history` |
| Scan | Status `Baru`/`Ditinjau`/`Diteruskan`, risiko `Rendah`/`Sedang`/`Tinggi`, saran, wilayah, `confidence` 0–100 | `Disease.severity_level` teks bebas. Tidak ada status tinjau, tidak ada wilayah |
| Konsultasi | Order ID, deadline bayar, sesi 30 menit, status bayar `Lunas`/`Menunggu`/`Kedaluwarsa`/`Dikembalikan`, flag `cair` (dana dicairkan) | `Payment` hanya `pending`/`paid`/`expired`. Tidak ada refund dan payout |
| Klinik | Provinsi, kabupaten, kecamatan, buka/tutup, jarak, rating, jadwal mingguan, layanan | Hanya nama, alamat, lat/long, telepon, jam operasional |
| Komunitas | Post, komentar dengan label role | Ada (`CommunityPost`, `CommunityComment`) |
| Arsip | Daftar yang disukai, dikomentari, disimpan, dihapus | Tidak ada model Like, Saved, dan soft-delete |
| Edukasi | `slug`, deskripsi, menit baca, unggulan, tag komunitas | Tidak ada `slug`, ringkasan, `featured`, `read_minutes` |
| Admin | Statistik, grafik, log aktivitas, notifikasi, peringatan wilayah, pengaturan (tarif, durasi, komisi, ambang AI) | Tidak ada endpoint agregat. `ActivityLog` hanya `activity_type` + `reference_id` |
| Pengaturan peternak | Preferensi notifikasi, privasi, bahasa | Tidak ada |

## 3. Rencana kerja

### Fase 1: Fondasi dan akun
- [x] **5.** Dokumentasi API OpenAPI (`drf-spectacular`, `/api/docs/`)
- [x] **6.** Akun: `username` unik (tidak peka huruf besar-kecil), login email/username, register tanpa NIK/alamat/telepon. Dokter tidak wajib `license_number` saat register.
- [x] **7.** Profil: `address`, `bio`, `avatar` (upload gambar) di `PATCH /api/users/me/`, plus `POST /api/users/me/password/` (ganti password)
- [x] **8.** Suspend pengguna: field `is_active` sungguhan, token ditolak saat ditangguhkan (admin: `POST /api/admin/users/{id}/suspend|activate/`)
- [x] **9.** Verifikasi dokter v2:
  - `VetProfile`: `str_number`, `sip_number`, `city`, `experience_years`, `fee` (nullable), `rejection_reason`, `revision_note`
  - Status `revisi`
  - Dokter mengirim berkas lewat `POST /api/vets/me/verification/` (STR, SIP, dokumen)
  - Admin: `verify`, `reject` (dengan alasan), `request-revision` (dengan catatan)
  - Migrasi data `license_number` yang lama
- [x] **10.** Pengaturan aplikasi (singleton `AppSettings`): tarif global, durasi sesi, komisi, batas bayar, ambang AI. `GET /api/settings/` (semua pengguna, hanya tarif dan durasi) dan `GET/PATCH /api/admin/settings/` (admin, semua field).

### Fase 2: Ternak
- [ ] **11.** `Animal`: tambah `breed`, `history`, kategori sapi/kambing/domba, tag unik per pemilik
- [ ] **12.** CRUD `/api/animals/` (milik sendiri, `IsOwner`, filter kategori dan pencarian) + upload foto

### Fase 3: Scan dan diagnosis AI
- [ ] **13.** Seed data `Disease` (deskripsi, rekomendasi, risiko `Rendah`/`Sedang`/`Tinggi`)
- [ ] **14.** Migrasi: `Scan.farmer_notes`, `DetectionResult.ai_explanation`, `Scan.region`, `Scan.review_status`
- [ ] **15.** Klien inferensi model CV (service terpisah atau pemanggilan langsung)
- [ ] **16.** `scanning/llm.py` (Azure OpenAI, timeout, fallback ke `Disease.recommendation`)
- [ ] **17.** `POST /api/scans/` (foto + ternak + catatan), `GET /api/scans/`, detail
- [ ] **18.** `MedicalRecord` dan riwayat pemeriksaan gabungan (scan + konsultasi) untuk halaman riwayat

### Fase 4: Konsultasi dan chat
- [ ] **19.** Alur konsultasi: buat (dokter harus terverifikasi), terima/tolak dokter, selesai, transisi status eksplisit
- [ ] **20.** Pembayaran Midtrans sandbox: buat order QRIS, deadline 15 menit, webhook dengan verifikasi signature, status `expired`
- [ ] **21.** Chat: `GET/POST /api/consultations/{id}/messages/` (polling `?after=`), dibuka setelah lunas, tertutup setelah 30 menit
- [ ] **22.** Komisi dokter, refund (`Dikembalikan`), dan flag `cair`
- [ ] **23.** Rating dan ulasan dokter (model baru), dengan `rating` dan `consultation_count` di daftar dokter
- [ ] **24.** Test end-to-end alur konsultasi

### Fase 5: Portal admin
- [ ] **25.** Daftar pengguna + filter, daftar transaksi konsultasi
- [ ] **26.** Pemantauan scan: ubah status `Baru`/`Ditinjau`/`Diteruskan`, saran admin
- [ ] **27.** Peringatan wilayah (agregasi kasus berisiko tinggi per penyakit dan wilayah di atas ambang) + kirim notifikasi ke peternak
- [ ] **28.** Statistik dan grafik dashboard (endpoint agregat)
- [ ] **29.** `ActivityLog` v2 (jenis, teks, peran), pencatatan otomatis dari aksi lain, `GET /api/admin/logs/`
- [ ] **30.** Notifikasi (model + endpoint baca/tandai dibaca)

### Fase 6: Konten dan sosial
- [ ] **31.** Klinik: tambah provinsi/kabupaten/kecamatan, layanan, jadwal, rating. Daftar + pencarian terdekat (haversine).
- [ ] **32.** Komunitas: CRUD post dan komentar, filter kategori
- [ ] **33.** Like, simpan (saved), dan soft-delete untuk halaman arsip
- [ ] **34.** Edukasi: tambah `slug`, ringkasan, `read_minutes`, `featured`. Daftar publik dan detail.
- [ ] **35.** Preferensi pengguna (notifikasi, privasi, bahasa)

### Fase 7: Lintas fitur dan rilis
- [ ] **36.** Test untuk semua app (sekarang hanya `accounts`)
- [ ] **37.** Validasi upload (tipe dan ukuran), penyimpanan Azure Blob
- [ ] **38.** Konfigurasi produksi: gunicorn, `DEBUG=False`, static/media, secret
- [ ] **39.** CI (GitHub Actions: test dan lint)
- [ ] **40.** README backend (setup, env, menjalankan, daftar endpoint)

## 4. Perlu disesuaikan di frontend (bukan pekerjaan backend)
- Form register: hapus NIK, alamat, dan telepon. Ganti dengan username + email + password. Dokter tidak mengisi nomor izin saat register.
- Password: frontend menulis minimal 6 karakter, backend memakai validator Django (minimal 8, tidak terlalu umum, tidak mirip email/nama).
- Parsing error: bentuk baru `{detail, errors: {field: [...]}}`.
- Login: kirim `email` (atau `username` setelah butir 6), dan simpan `access`/`refresh` token. Mock auth sekarang perlu diganti.
- Skala `confidence`: backend kirim 0–100, selaras dengan `useScanStore`.
- Peran `Koperasi` di halaman admin belum ada di backend (lihat keputusan terbuka).

## 5. Keputusan terbuka (default saya, ubah kalau tidak cocok)
- **Peran "Koperasi"** muncul di daftar pengguna admin tapi tidak ada di backend. Default: **dibuang dari frontend** (role tetap 3).
- **Wilayah peternak** untuk peringatan wilayah. Default: field `regency` (teks) di profil peternak, diisi saat melengkapi profil.
- **Notifikasi**: Default: hanya dalam aplikasi (tabel + endpoint). Email/WhatsApp tidak dibuat.
- **Rating klinik**: Default: dihitung dari ulasan seperti rating dokter, atau diisi manual admin jika ulasan klinik tidak dibuat.
- **Midtrans** butuh akun sandbox dan URL publik untuk webhook (misalnya ngrok saat dev). Perlu disiapkan sebelum butir 20.
- **Azure** butuh endpoint, key, dan nama deployment Azure OpenAI sebelum butir 16.
