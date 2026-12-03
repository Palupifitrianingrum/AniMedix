# Dokumentasi Flow Pengguna, Flow Data, Flow Aplikasi, dan Kesenjangan Sistem — AniMedix

Dokumen ini menjelaskan alur pengguna (*user flow*), alur data (*data flow*), alur aplikasi (*application flow*), serta kesenjangan (*gap*) antara rancangan/kebutuhan dengan implementasi **backend** (`backend/`) dan **frontend** (`frontend/`) saat ini.

> **Acuan Kode:** Seluruh endpoint, nama model, field, dan status pada dokumen ini mengacu langsung pada implementasi aktual di `backend/` (`accounts`, `livestock`, `consultation`, `scanning`, `community`, `education`, `clinics`, `activity`, `core`) serta rencana kerja di `TODO.md`.

---

## Daftar Isi
1. [Arsitektur & Aktor Sistem](#1-arsitektur--aktor-sistem)
2. [Flow Pengguna: PETERNAK](#2-flow-pengguna-peternak)
3. [Flow Pengguna: DOKTER HEWAN](#3-flow-pengguna-dokter-hewan)
4. [Flow Pengguna: ADMIN](#4-flow-pengguna-admin)
5. [Ringkasan Flow Data & Status Transisi](#5-ringkasan-flow-data--status-transisi)
6. [Kesenjangan Backend & Frontend Saat Ini](#6-kesenjangan-backend--frontend-saat-ini)

---

## 1. Arsitektur & Aktor Sistem

AniMedix menggunakan arsitektur terpisah:
- **Frontend:** Next.js (`frontend/`) — antarmuka pengguna untuk Landing Page, Peternak, Dokter Hewan, dan Admin. *(Catatan: saat ini frontend masih banyak menggunakan mock data di `src/services/` dan `src/data/`).*
- **Backend Utama:** Django + Django REST Framework (`backend/`) — autentikasi JWT (`SimpleJWT`), manajemen data relasional (PostgreSQL), penyimpanan file publik (`MEDIA_ROOT`) & privat (`PRIVATE_MEDIA_ROOT`), integrasi pembayaran (Midtrans QRIS), dan orkestrasi AI.
- **Service ML (Rancangan Fase 3):** FastAPI (`artificial-intelligence/serving/`) — melayani inferensi model Computer Vision (`convnext_tiny`) dan model Tabular gejala.
- **LLM (Rancangan Fase 3):** Google Gemini (`google-genai`) — menggabungkan hasil CV, hasil tabular, jawaban gejala, cerita peternak, dan referensi penyakit (`Disease`) menjadi penjelasan medis dan rekomendasi perawatan.

Terdapat **3 peran (`User.role`)** yang valid di database:
1. `peternak` — Pengguna pemilik ternak.
2. `dokter` — Dokter hewan (harus melewati verifikasi STR/SIP oleh admin sebelum bisa menerima konsultasi).
3. `admin` — Pengelola sistem, verifikator dokter, moderator scan/wilayah, dan penulis artikel.

---

## 2. Flow Pengguna: PETERNAK

### 2.1 Landing Page, Registrasi & Verifikasi OTP Email (Skenario 1–2)

```mermaid
sequenceDiagram
    actor P as Peternak
    participant FE as Frontend
    participant BE as Backend (/api/auth/)
    participant Mail as Email (SMTP)

    P->>FE: Buka Landing Page (/) → Klik Daftar (/register)
    P->>FE: Isi username, full_name, email, password, role="peternak", (opsional: phone, farm_scale)
    FE->>BE: POST /api/auth/register/
    BE->>BE: Validasi unik username/email & kekuatan password
    BE->>BE: Buat User (email_verified=False) + buat EmailOTP (6 digit HMAC hash, exp 10 menit)
    BE->>Mail: Kirim OTP ke email
    BE-->>FE: 201 Created (tanpa token JWT)
    FE-->>P: Arahkan ke halaman input OTP

    P->>FE: Masukkan kode OTP 6 digit
    FE->>BE: POST /api/auth/verify-email/ {email, code}
    BE->>BE: Cek hash OTP, kedaluwarsa (10m), maks 5x salah
    BE->>BE: Set User.email_verified = True
    BE-->>FE: 200 OK {access, refresh, user} (Auto-login)
    FE-->>P: Masuk ke Dashboard (/dashboard)
```

- **Data Registrasi (`POST /api/auth/register/`):**
  - Wajib: `username` (unik case-insensitive, disimpan huruf kecil), `full_name`, `email` (unik case-insensitive), `password` (minimal 8 karakter, lolos validator Django: tidak umum & tidak mirip nama/email), `role` (`"peternak"`).
  - Opsional: `phone`, `farm_scale` (`"kecil"` | `"menengah"` | `"besar"`).
  - *Catatan:* Field `nik` **tidak digunakan** di backend.
- **Kasus Tepi & Kirim Ulang:**
  - Jika email pernah didaftarkan orang lain tetapi **belum** terverifikasi (`email_verified=False`), registrasi ulang dengan email tersebut akan menimpa data akun lama dan mengirim OTP baru.
  - Kirim ulang OTP: `POST /api/auth/resend-otp/` `{email}` (jeda *cooldown* 60 detik, dibatasi 5 kali per jam).

---

### 2.2 Login & Masuk Dashboard (Skenario 3)

- **Alur Aplikasi:**
  1. Peternak membuka `/login`, mengisi `login` (bisa berupa **email** atau **username**) dan `password`.
  2. Frontend memanggil `POST /api/auth/login/` (dibatasi *throttle* `5/min`).
  3. **Validasi Backend:**
     - Jika akun ditangguhkan admin (`is_active=False`) → login ditolak.
     - Jika password benar tetapi `email_verified=False` → mengembalikan **HTTP 403** dengan kode `email_not_verified`, sehingga frontend mengarahkan peternak ke halaman verifikasi OTP.
     - Jika sukses → mengembalikan JWT `access` (berlaku 15 menit), `refresh` (berlaku 7 hari, rotasi otomatis + blacklist), dan objek `user`.
  4. Peternak diarahkan ke `/dashboard`.

---

### 2.3 Lupa Password — Sesuai Kode Backend (Skenario 4)

Alur lupa password **sudah tersedia penuh** di `backend/accounts/views.py` (`ForgotPasswordView` & `ResetPasswordView`):

```mermaid
sequenceDiagram
    actor P as Peternak
    participant FE as Frontend
    participant BE as Backend (/api/auth/)
    participant Mail as Email (SMTP)

    P->>FE: Klik "Lupa Password" → masukkan email
    FE->>BE: POST /api/auth/forgot-password/ {email}
    BE->>BE: Cek rate limit per email
    alt Akun ada, email_verified=True, is_active=True
        BE->>BE: Buat EmailOTP (purpose="reset_password")
        BE->>Mail: Kirim OTP 6 digit ke email
    end
    BE-->>FE: 200 OK ("Jika email terdaftar, kode reset password telah dikirim.")

    P->>FE: Masukkan email, kode OTP, dan new_password
    FE->>BE: POST /api/auth/reset-password/ {email, code, new_password}
    BE->>BE: Verifikasi OTP + validasi kekuatan new_password
    BE->>BE: Simpan password baru + revoke_all_tokens(user)
    BE-->>FE: 200 OK ("Password berhasil direset. Silakan login kembali.")
    FE-->>P: Arahkan ke halaman Login
```

- **Keamanan:** Respons `/forgot-password/` selalu sama baik email terdaftar maupun tidak (mencegah *email enumeration*). Setelah password direset, seluruh `OutstandingToken` milik user di-blacklist sehingga semua sesi aktif di perangkat lain otomatis keluar.

---

### 2.4 Mengelola Data Hewan Ternak di Dashboard (Skenario 5)

Model `Animal` (`backend/livestock/models.py`) diakses melalui endpoint `GET/POST /api/animals/` dan `GET/PATCH/DELETE /api/animals/{id}/` (hanya pemilik yang bisa mengakses, mendukung filter `?species=` dan pencarian).

**Data yang bisa diisikan pada setiap hewan ternak:**

| Field | Wajib? | Tipe / Pilihan | Keterangan |
|---|---|---|---|
| `species` | Ya | Target fix: `sapi/kerbau`, `kambing/domba`, `ayam`, `babi`, `ikan tambak`, `udang tambak` | Jenis hewan ternak *(di kode backend saat ini baru tersedia `sapi`, `kambing`, `domba` — lihat Bagian 6.1)* |
| `name_or_code` | Ya | String (maks 100) | Nama atau kode panggilan hewan |
| `tag_id` | Opsional | String (maks 30) | Unik per pemilik (case-insensitive). Jika dikosongkan, backend otomatis membuat tag berurutan per jenis (saat ini: `SP-001`, `KB-001`, `DM-001`; perlu ditambah prefix untuk `ayam`, `babi`, `ikan tambak`, `udang tambak`) |
| `breed` | Opsional | String (maks 100) | Ras/keturunan ternak (mis. Limousin, Etawa) |
| `age_group` | Opsional | String (maks 50) | Kelompok umur (mis. Dewasa, Pedet, Anakan) |
| `history` | Opsional | Text | Riwayat kesehatan, vaksinasi, atau catatan umum ternak |
| `photo` | Opsional | Image (multipart) | Foto profil hewan (maks 5 MB) |

> **Aturan Riwayat Medis Per Ternak (`MedicalRecord`):**
> Setiap **pemeriksaan AI (`Scan`)** dan **konsultasi dokter hewan (`Consultation`)** dilakukan secara spesifik untuk **1 profil hewan (`Animal`)**. Setiap kali pemeriksaan AI atau konsultasi selesai, sistem akan menambahkan catatan ke riwayat medis (`MedicalRecord`) hewan tersebut (`animal`, `disease`, `detection_result` / referensi konsultasi, `notes`, `status`: `aktif` | `sembuh` | `dalam_perawatan`, `recorded_at`). *(Lihat kesenjangan implementasi di Bagian 6.1).*

---

### 2.5 Komunitas Peternak (Skenario 6)

Peternak dapat terhubung dengan peternak lain (maupun dokter/admin) di halaman `/komunitas`. Setiap postingan (`CommunityPost`) berfungsi sebagai **room topik diskusi** yang memiliki balasan komentar bertingkat/kronologis (`CommunityComment`):
- **Lihat & Buat Topik/Postingan:** `GET /api/community/posts/` (filter `?category=`, cari `?search=`) dan `POST /api/community/posts/` `{category, content}`.
- **Edit & Hapus:** `PATCH/DELETE /api/community/posts/{id}/` (hanya pemilik postingan atau admin; hapus bersifat *soft-delete* dengan mengisi `deleted_at`).
- **Komentar / Obrolan dalam Room Topik:** `GET /api/community/posts/{id}/comments/` dan `POST /api/community/posts/{id}/comments/` `{content}`.
- **Interaksi (Like & Simpan):** `POST /api/community/posts/{id}/like/` dan `POST /api/community/posts/{id}/save/` (bersifat *toggle*).
- **Arsip:** `GET /api/community/archive/?tab=saved|liked|commented|deleted` untuk melihat postingan yang disimpan, disukai, dikomentari, atau dihapus.
- **Tanya LLM per Topik dengan Kuota Tertentu *(Rancangan Tambahan)*:**
  - Di dalam setiap *room* topik (`CommunityPost`), pengguna dapat menanyakan permasalahan yang sedang dibahas pada topik tersebut ke **LLM (Gemini)** (misalnya untuk merangkum diskusi atau meminta saran awal terkait topik).
  - **Aturan Kuota per Topik:** Setiap topik memiliki batas kuota pertanyaan AI (misalnya `ai_quota_limit` per `CommunityPost`, diatur di `AppSettings` atau konstanta sistem, dengan penghitung `ai_quota_used` pada topik tersebut).
  - **Alur Data (`POST /api/community/posts/{id}/ask-ai/` `{question}`):**
    1. Backend mengunci baris topik (`transaction.atomic()` + `select_for_update()`) dan memeriksa apakah `ai_quota_used < ai_quota_limit`. Jika kuota topik sudah habis → tolak permintaan dengan pesan kuota topik telah tercapai.
    2. Backend menyusun konteks dari `CommunityPost` (`category`, `content`) + komentar terbaru pada topik (`CommunityComment`) + `question` pengguna (dengan proteksi *prompt injection* dan larangan dosis obat), lalu mengirimkannya ke Gemini.
    3. Jawaban LLM disimpan sebagai balasan AI pada topik tersebut (atau entri `CommunityComment` khusus bertanda AI) dan `ai_quota_used` bertambah `1`, lalu sisa kuota (`remaining_quota`) dikembalikan ke frontend. *(Lihat kesenjangan implementasi di Bagian 6.1).*

---

### 2.6 Konsultasi Dokter Hewan, Pembayaran QRIS & Chat 2 Arah (Skenario 7)

```mermaid
sequenceDiagram
    actor P as Peternak
    participant BE as Backend
    participant MT as Midtrans (QRIS)
    actor D as Dokter Hewan

    P->>BE: GET /api/vets/?specialization=...
    BE-->>P: Daftar dokter terverifikasi (kota, spesialisasi, tarif, rating, jml konsultasi)

    P->>BE: POST /api/consultations/ {vet, animal, notes?}
    BE->>BE: Buat Consultation (status="menunggu", terikat 1 animal) + Payment (status="pending", exp 15m)
    BE-->>P: 201 Created (detail konsultasi & order_id)

    P->>BE: POST /api/consultations/{id}/pay/
    BE->>MT: Buat transaksi QRIS (amount = fee dokter atau AppSettings.tarif)
    MT-->>BE: qris_url
    BE-->>P: Kembalikan qris_url + expires_at

    P->>MT: Scan & bayar QRIS
    MT->>BE: POST /api/payments/midtrans/webhook/ (settlement + signature_key)
    BE->>BE: Verifikasi signature → Payment.status = "paid"

    D->>BE: POST /api/consultations/{id}/accept/
    BE->>BE: Cek payment=="paid" → status="berlangsung", started_at=now
    BE-->>D: Konsultasi dimulai

    loop Selama <= AppSettings.session_minutes (default 30 menit)
        P->>BE: POST /api/consultations/{id}/messages/ {message}
        D->>BE: GET /api/consultations/{id}/messages/?after=<ISO>
        D->>BE: POST /api/consultations/{id}/messages/ {message}
    end

    Note over BE: Jika waktu habis saat kirim pesan, atau salah satu klik /complete/
    BE->>BE: status="selesai", ended_at=now
    P->>BE: POST /api/consultations/{id}/review/ {rating: 1..5, comment}
```

- **Aturan Bisnis Penting:**
  - **Spesifik 1 Hewan & Catatan Medis:** Konsultasi ditujukan untuk **1 hewan ternak spesifik** (`animal`), dan setelah konsultasi selesai (`status="selesai"`), sistem menambahkan catatan riwayat medis (`MedicalRecord`) pada hewan tersebut. *(Catatan: di backend saat ini, `animal` pada `Consultation` masih opsional dan auto-create `MedicalRecord` belum diimplementasikan — lihat Bagian 6.1).*
  - **Tarif:** Mengambil `VetProfile.fee`; jika kosong (`null`), memakai `AppSettings.tarif` (default Rp35.000). Komisi dokter dihitung saat order dibuat (`AppSettings.vet_commission_percent`, default 80%).
  - **Batas Bayar:** Default `15 menit` (`AppSettings.payment_minutes`). Lewat batas → `Payment.status = "expired"`.
  - **Penolakan Dokter:** Jika dokter memanggil `POST /api/consultations/{id}/reject/` `{reason}`, status konsultasi menjadi `"ditolak"` dan `Payment.status` otomatis diubah menjadi `"refunded"`.
  - **Mekanisme Chat:** Menggunakan **polling REST** (`GET .../messages/?after=<timestamp>`) selama status `"berlangsung"` dan durasi belum melewati `AppSettings.session_minutes` (default `30 menit`).

---

### 2.7 Pemeriksaan Kondisi Hewan dengan AI (Skenario 8–10)

> **Status Implementasi:** Alur di bawah ini adalah **rancangan resmi Fase 3** (`TODO.md` bagian 2). Pada kode saat ini, `backend/scanning/views.py` masih kosong dan service ML/Gemini belum dibangun.

```mermaid
flowchart LR
    A["1. Pilih jenis ternak<br/>& unggah foto"] --> B["POST /api/scans/<br/>(Auto-buat Animal jika kosong)"]
    B --> C["Service ML: Model CV<br/>(convnext_tiny)"]
    B --> D["Ambil Bank Pertanyaan<br/>(Symptom per species)"]
    D --> E["2. Jawab pertanyaan Ya/Tidak/Tahu<br/>+ Cerita bebas (maks 1000 char)"]
    E --> F["POST /api/scans/{id}/submit/"]
    F --> G["Service ML: Model Tabular<br/>(probabilitas penyakit)"]
    C --> H["Google Gemini<br/>(CV + Tabular + Jawaban + Cerita + Ref Disease)"]
    G --> H
    H --> I["3. Hasil Diagnosis JSON + Rekomendasi<br/>+ Fallback Disease jika LLM gagal"]
```

1. **Langkah A (`POST /api/scans/`):**
   - Peternak memilih `species` dari 6 jenis hewan fix (**Sapi/Kerbau**, **Kambing/Domba**, **Ayam**, **Babi**, **Ikan Tambak**, **Udang Tambak**) dan opsional memilih `animal` yang sudah ada, lalu mengunggah 1 foto kondisi hewan.
   - Jika `animal` tidak dipilih, backend otomatis membuat profil `Animal` baru dengan kode tag otomatis per jenis.
   - Foto langsung dikirim ke Service ML (`POST /predict/image`). Tiap jenis hewan dirancang memiliki model CV & model tabular masing-masing (di kode saat ini, model CV `convnext_tiny` baru tersedia untuk **sapi** dengan 4 kelas: `foot_and_mouth`, `lumpy_skin_disease`, `mastitis`, dan `healthy`).
   - Backend mengembalikan sesi `Scan` (`status="questioning"`) beserta daftar pertanyaan gejala dari tabel `Symptom` sesuai jenis ternak.
2. **Langkah B & C (`POST /api/scans/{id}/submit/`):**
   - Frontend menampilkan pertanyaan gejala satu per satu seperti chat (jawaban: `true` Ya, `false` Tidak, `null` Tidak tahu).
   - Pertanyaan terakhir selalu cerita bebas: *"Ceritakan gejala yang Anda lihat secara detail."* (maks 1000 karakter).
   - Jawaban biner dikirim ke Service ML (`POST /predict/symptoms`) → model tabular menghasilkan probabilitas per penyakit.
   - Hasil CV + hasil tabular + jawaban + cerita bebas + data referensi tabel `Disease` dikirim ke **Google Gemini** (tanpa data pribadi peternak; foto tidak dikirim kecuali admin menyalakan `llm_send_image`).
3. **Output & Aturan Pengaman:**
   - Gemini mengembalikan JSON terstruktur (`disease_code`, `disease_name`, `risk_level`, `summary`, `detected_symptoms`, `first_aid_actions`, `treatment_warnings`, `recommended_specialization`) + disclaimer (*bukan pengganti dokter hewan*).
   - Hasil pemeriksaan otomatis tercatat ke riwayat medis (`MedicalRecord`) milik `Animal` yang diperiksa.
   - Jika hasil CV dan tabular berbeda, atau keyakinan di bawah `AppSettings.ai_min_confidence` (default 70%), maka `needs_review = True` dan peternak disarankan berkonsultasi ke dokter.
   - Jika Gemini timeout/error → *fallback* ke deskripsi & rekomendasi statis di tabel `Disease`.

---

### 2.8 Konsultasi Hasil Pemeriksaan AI & Rekomendasi Keahlian Dokter (Skenario 11)

- **Sistem Rekomendasi Keahlian Dokter:**
  - Hasil pemeriksaan AI (dari Gemini maupun *fallback* tabel `Disease`) selalu menyertakan field/variabel **`recommended_specialization`** (contoh: `"Ruminansia"`, `"Unggas"`, `"Babi"`, `"Akuakultur"`).
  - Di halaman hasil pemeriksaan (`/scan/hasil`), frontend menggunakan nilai `recommended_specialization` tersebut untuk memanggil `GET /api/vets/?specialization={recommended_specialization}` sehingga dokter hewan dengan keahlian yang paling sesuai dengan penyakit/jenis ternak langsung muncul sebagai rekomendasi utama.
- **Lanjut ke Konsultasi:** Peternak memilih salah satu dokter rekomendasi (atau mencari dokter lain), lalu masuk ke alur **Skenario 7** (`POST /api/consultations/` dengan menyertakan `animal` dan ringkasan hasil scan pada `notes`, diikuti pembayaran QRIS → chat).

---

### 2.9 Pengaturan Diri & Akses Artikel Edukasi (Skenario 12–13)

- **Pengaturan Profil (`GET/PATCH /api/users/me/`):** Mengubah `full_name`, `phone`, `address`, `bio`, `avatar` (multipart maks 2 MB), dan `farm_scale`.
- **Ganti Password (`POST /api/users/me/password/`):** Memvalidasi `current_password` & `new_password`, lalu mencabut semua token lama.
- **Preferensi (`GET/PATCH /api/users/me/preferences/`):** Mengatur `notify_email`, `notify_push`, `profile_public`, dan `language` (`"id"` | `"en"`).
- **Notifikasi (`GET /api/notifications/`):** Melihat peringatan wilayah atau notifikasi lain, serta menandai dibaca (`POST .../read/` atau `.../read-all/`).
- **Artikel Edukasi (`GET /api/education/` & `GET /api/education/{slug}/`):** Mengakses artikel yang sudah dipublikasikan (`published_at != null`), filter `?category=` / `?featured=true`, atau pencarian `?search=`.
- **Klinik Terdekat (`GET /api/clinics/`):** Mencari klinik hewan terdekat menggunakan parameter `?lat=&lng=&radius_km=` (perhitungan jarak Haversine) atau filter `province`, `regency`, `district`.

---

## 3. Flow Pengguna: DOKTER HEWAN

### 3.1 Registrasi, Login & Verifikasi Dokumen SIP/STR (Skenario 2)

```mermaid
stateDiagram-v2
    [*] --> BelumKirimBerkas: Register role="dokter" + OTP
    BelumKirimBerkas --> pending: POST /api/vets/me/verification/<br/>(STR, SIP, 3 berkas)
    pending --> verified: Admin POST .../verify/
    pending --> revision: Admin POST .../request-revision/
    pending --> rejected: Admin POST .../reject/
    revision --> pending: Dokter unggah ulang berkas
    verified --> rejected: Admin POST .../reject/
```

1. **Registrasi & OTP:** Dokter mendaftar lewat `POST /api/auth/register/` dengan `role="dokter"` (tanpa `farm_scale`). Sistem otomatis membuat `VetProfile` (`verification_status="pending"`, `submitted_at=None`). Dokter memverifikasi OTP email lalu login.
2. **Unggah Berkas Verifikasi (`GET/POST /api/vets/me/verification/`):**
   - Dokter wajib melengkapi `str_number`, `sip_number`, serta 3 file: `str_file`, `sip_file`, `diploma_file` (format PDF/JPG/PNG, validasi *magic bytes*, maks 5 MB per file).
   - File disimpan di `PrivateStorage` (`PRIVATE_MEDIA_ROOT`), tidak dapat diakses publik via URL media biasa.
   - Jika statusnya `revision`, dokter dapat melihat `revision_note` dan mengirim ulang dokumen yang diperbaiki.
   - Selama status belum `verified`, dokter **tidak muncul** di daftar pencarian peternak (`GET /api/vets/`) dan **ditolak** saat mencoba menerima/menolak konsultasi (`IsVerifiedVet`).

### 3.2 Menerima & Menjalankan Konsultasi (Skenario 1)

1. Dokter melihat daftar konsultasi masuk pada `GET /api/consultations/` (otomatis terfilter `vet = user`).
2. Dokter hanya bisa menerima (`POST /api/consultations/{id}/accept/`) jika `Payment.status == "paid"`. Jika menolak (`POST /api/consultations/{id}/reject/` `{reason}`), pembayaran peternak otomatis berstatus `"refunded"`.
3. Chat 2 arah dilakukan melalui `GET/POST /api/consultations/{id}/messages/` dalam batas waktu `session_minutes` (30 menit), lalu dapat ditutup dengan `POST /api/consultations/{id}/complete/`.

### 3.3 Notifikasi & Rekap Pendapatan (Skenario 3)

- **Yang Sudah Ada di Kode:**
  - Setiap konsultasi di `GET /api/consultations/` menyertakan objek `payment` yang memuat `amount` (tarif bruto), `vet_commission` (pendapatan bersih dokter setelah dipotong komisi platform), `status` (`pending`/`paid`/`expired`/`refunded`), `is_disbursed` (apakah sudah dicairkan admin), dan `disbursed_at`.
  - Dokter memiliki akses ke `GET /api/notifications/` untuk melihat notifikasi masuk.
- **Catatan Kesenjangan:** Belum ada endpoint khusus rekap/ringkasan pendapatan dokter (misal total saldo belum cair vs sudah cair), dan belum ada pembuatan `Notification` otomatis saat pembayaran lunas, konsultasi masuk, atau komisi dicairkan (lihat bagian [Kesenjangan](#6-kesenjangan-backend--frontend-saat-ini)).

### 3.4 Pengaturan Profil Dokter (Skenario 4)

Melalui `GET/PATCH /api/users/me/`, dokter dapat mengatur:
- Data umum: `full_name`, `phone`, `address`, `bio`, `avatar`.
- Data khusus dokter (`VET_FIELDS`): `specialization` (spesialisasi), `city` (kota praktik), `experience_years` (tahun pengalaman), dan `fee` (tarif konsultasi dalam Rupiah; jika dikosongkan/null maka memakai tarif global dari admin).
- Ganti password (`/api/users/me/password/`) dan preferensi (`/api/users/me/preferences/`).

---

## 4. Flow Pengguna: ADMIN

Admin (`role="admin"` atau `is_superuser=True`) memiliki akses penuh melalui endpoint `/api/admin/*`, `/api/education/`, `/api/clinics/`, dan `/api/payments/{id}/disburse/`.

### 4.1 Dashboard Statistik & Monitoring (Skenario 1)
- **Statistik & Grafik (`GET /api/admin/stats/`):** Menampilkan `users_total`, `users_by_role`, `vets_pending`, `animals_total`, `scans_total`, `scans_needs_review`, `consultations_by_status`, `revenue_paid`, `commission_pending_disburse`, serta `daily_trend` (scan & konsultasi 7 hari terakhir).
- **Log Aktivitas (`GET /api/admin/logs/`):** Audit trail otomatis (`ActivityLog`) yang mencatat verifikasi dokter, suspend/aktivasi user, review scan, pencairan komisi, dan peringatan wilayah (filter `?activity_type=` dan `?role=`).

### 4.2 Verifikasi Dokter Hewan (Skenario 3)
- **Antrean (`GET /api/admin/vets/`):** Hanya menampilkan dokter yang sudah mengirim berkas (`submitted_at != null`), dapat difilter `?status=pending|revision|verified|rejected`.
- **Unduh Berkas Privat:** `GET /api/admin/vets/{id}/documents/{str|sip|diploma}/` mengembalikan file asli dari `PrivateStorage`.
- **Keputusan Admin:**
  - Setujui: `POST /api/admin/vets/{id}/verify/` (`pending` → `verified`).
  - Minta Revisi: `POST /api/admin/vets/{id}/request-revision/` `{note}` (`pending` → `revision`).
  - Tolak: `POST /api/admin/vets/{id}/reject/` `{reason}` (`pending`/`revision`/`verified` → `rejected`).

### 4.3 Manajemen Pengguna, Transaksi & Pengaturan Global (Skenario 1 & 2)
- **Pengguna (`GET /api/admin/users/`):** Filter berdasarkan `role`, `is_active`, `email_verified`, dan pencarian. Admin dapat menangguhkan atau mengaktifkan akun lewat `POST /api/admin/users/{id}/suspend/` dan `activate/` (tidak bisa menangguhkan akun sendiri).
- **Transaksi & Pencairan Komisi:**
  - `GET /api/admin/transactions/` (filter `?status=` & `?is_disbursed=`).
  - `POST /api/payments/{id}/disburse/` untuk menandai komisi dokter telah dicairkan (`is_disbursed=True`, `disbursed_at=now`), dengan syarat `payment.status == "paid"` dan `consultation.status == "selesai"`.
- **Pengaturan Aplikasi (`GET/PATCH /api/admin/settings/`):** Mengatur singleton `AppSettings`:
  - `tarif` (tarif global default, Rp35.000)
  - `session_minutes` (durasi chat, default 30 menit, rentang 5–180)
  - `payment_minutes` (batas bayar QRIS, default 15 menit, rentang 1–120)
  - `vet_commission_percent` (bagian dokter, default 80%)
  - `ai_min_confidence` (ambang keyakinan AI, default 70%)
  - `ai_flag_low_confidence` (boolean)
  - `ai_region_alert_threshold` (ambang kasus risiko tinggi per wilayah, default 2)

### 4.4 Pemantauan Scan, Peringatan Wilayah, Klinik & Artikel (Skenario 1 & 4)
- **Pemantauan Scan:** `GET/PATCH /api/admin/scans/` (filter `needs_review`, `review_status`, `region`) untuk mengubah `review_status` (`Baru` / `Ditinjau` / `Diteruskan`) dan menambahkan `admin_advice`.
- **Peringatan Wilayah:** `GET /api/admin/alerts/` mengagregasi kasus `severity_level="Tinggi"` per `region` yang mencapai threshold. Admin dapat mengirim peringatan massal ke peternak terdampak via `POST /api/admin/alerts/notify/` (membuat `Notification` untuk peternak di wilayah tersebut).
- **Kelola Klinik:** `POST/PATCH/DELETE /api/clinics/` untuk menambah/memperbarui data klinik (nama, alamat, provinsi, kabupaten, kecamatan, lat/lng, telepon, jam buka, layanan, jadwal, rating).
- **Tambah & Kelola Artikel Edukasi (`POST/PATCH/DELETE /api/education/`):**
  - Admin dapat membuat artikel baru dengan field: `title`, `slug`, `summary`, `category`, `content`, `read_minutes`, `featured` (boolean), `tags` (JSON list), dan `published_at` (jika `null`, artikel berstatus draft dan hanya terlihat oleh admin). `author` otomatis diisi oleh user admin yang sedang login.

---

## 5. Ringkasan Flow Data & Status Transisi

| Entitas | Alur Status | Pemicu Perubahan |
|---|---|---|
| **User** | `email_verified: False → True`<br/>`is_active: True ↔ False` | OTP `/verify-email/`<br/>Admin `/suspend/` & `/activate/` |
| **VetProfile** | `pending → verified \| revision \| rejected`<br/>`revision → pending` | Aksi Admin (`/verify/`, `/request-revision/`, `/reject/`)<br/>Dokter unggah ulang berkas |
| **Consultation** | `menunggu → berlangsung → selesai`<br/>`menunggu → ditolak` | Dokter `/accept/` (syarat lunas) → `/complete/` atau timeout 30m<br/>Dokter `/reject/` |
| **Payment** | `pending → paid \| expired`<br/>`paid → refunded`<br/>`is_disbursed: False → True` | Webhook Midtrans / batas waktu 15m<br/>Dokter `/reject/` atau webhook refund<br/>Admin `/disburse/` |
| **Scan** *(rancangan)* | `questioning → done \| abandoned` | `POST /scans/` → `POST /scans/{id}/submit/` (atau kedaluwarsa 24 jam) |

---

## 6. Kesenjangan Backend & Frontend Saat Ini

Berikut adalah daftar kesenjangan (*gap*) yang ditemukan dari penelusuran langsung kode `backend/` dan `frontend/`:

### 6.1 Kesenjangan Kritis di Backend
1. **Fitur Scan & Diagnosis AI (Fase 3) Belum Diimplementasikan:**
   - `backend/scanning/views.py` masih kosong dan app `scanning` belum didaftarkan di `backend/config/urls.py`.
   - Model `Symptom` (bank pertanyaan per jenis hewan) dan `ScanAnswer` belum ada.
   - Model `Scan` saat ini masih memakai `image_url` (teks), belum memakai `ImageField` dengan `PrivateStorage`, serta belum memiliki field `species`, `symptoms_text`, dan `status` (`questioning`/`done`/`abandoned`).
   - Service ML (`artificial-intelligence/serving/`) dan klien `scanning/ml.py` + integrasi Gemini (`scanning/llm.py`) belum dibuat; bobot model CV/tabular dan `model_schema.json` final juga masih menunggu penyediaan model.
2. **Notifikasi Otomatis & Rekap Pendapatan Dokter Belum Lengkap:**
   - Endpoint rekap pendapatan khusus dokter (agregasi total pendapatan, komisi belum cair, komisi sudah cair) belum tersedia; dokter saat ini hanya bisa melihat rincian `payment` per item konsultasi.
   - Model `Notification` baru terhubung otomatis pada fitur peringatan wilayah admin (`AdminRegionNotifyView`). Event penting lain—seperti konsultasi baru masuk, pembayaran QRIS lunas, hasil verifikasi dokter (`verified`/`revision`/`rejected`), dan pencairan komisi dokter (`disburse`)—belum memicu pembuatan `Notification` secara otomatis.
3. **Tautan Konsultasi ke Hewan Spesifik, Hasil Scan & Riwayat Medis (`MedicalRecord`):**
   - **Konsultasi belum wajib terikat 1 hewan:** Di [consultation/models.py](file:///home/muhammad-nafal-zakin-rustanto/Project/AniMedix/backend/consultation/models.py#L21-L23) dan `ConsultationCreateSerializer`, field `animal` masih bersifat opsional (`null=True, blank=True`), padahal aturan bisnis mengharuskan konsultasi dilakukan spesifik untuk 1 profil hewan.
   - **Pencatatan otomatis `MedicalRecord` belum ada:** Model `MedicalRecord` di [scanning/models.py](file:///home/muhammad-nafal-zakin-rustanto/Project/AniMedix/backend/scanning/models.py#L50-L68) baru memiliki relasi ke `animal`, `disease`, dan `detection_result`—belum memiliki FK ke `Consultation`, belum ada proses otomatis membuat `MedicalRecord` saat pemeriksaan AI maupun saat konsultasi dokter selesai, serta belum ada endpoint riwayat medis gabungan per hewan (butir 18 `TODO.md` belum dikerjakan).
   - **Tautan ke hasil scan:** `Consultation` juga belum memiliki FK opsional ke `Scan` atau `DetectionResult`, sehingga pengajuan konsultasi dari hasil AI (Skenario 11) baru bisa diteruskan lewat teks `notes`.
4. **Data Lokasi & Status Online Dokter:**
   - `VetListSerializer` baru menampilkan `city` (teks), belum mengekspos relasi `clinic` (koordinat lat/lng) atau pencarian dokter terdekat berbasis jarak, serta belum ada status ketersediaan/online dokter.
5. **Daftar Jenis Hewan di `livestock/models.py` Belum Diperbarui ke 6 Jenis Fix:**
   - Saat ini `Animal.SPECIES`, `CheckConstraint` (`animals_species_valid`), dan `SPECIES_PREFIX` di [livestock/models.py](file:///home/muhammad-nafal-zakin-rustanto/Project/AniMedix/backend/livestock/models.py#L14-L38) baru mendukung 3 jenis (`sapi`, `kambing`, `domba`).
   - Perlu migrasi untuk menyesuaikan ke 6 jenis hewan fix (**Sapi/Kerbau**, **Kambing/Domba**, **Ayam**, **Babi**, **Ikan Tambak**, **Udang Tambak**) beserta prefix tag otomatisnya.
6. **Rekomendasi Keahlian Dokter (`recommended_specialization`) Belum Terstandarisasi:**
   - Field `VetProfile.specialization` di [accounts/models.py](file:///home/muhammad-nafal-zakin-rustanto/Project/AniMedix/backend/accounts/models.py#L124) saat ini masih berupa teks bebas (`CharField`), sedangkan `Disease` di [scanning/models.py](file:///home/muhammad-nafal-zakin-rustanto/Project/AniMedix/backend/scanning/models.py#L7-L18) belum memiliki field `recommended_specialization` untuk fallback statis. Agar sistem rekomendasi dari hasil AI akurat, daftar keahlian antara `VetProfile`, `Disease`, dan output LLM perlu diseragamkan.
7. **Fitur Tanya LLM per Topik Komunitas & Kuotanya Belum Ada:**
   - Model `CommunityPost` di [community/models.py](file:///home/muhammad-nafal-zakin-rustanto/Project/AniMedix/backend/community/models.py#L9-L20) belum memiliki pelacak kuota AI (`ai_quota_used` / tabel log query AI), `AppSettings` belum menyimpan batas kuota per topik, dan belum ada endpoint `POST /api/community/posts/{id}/ask-ai/` maupun integrasi LLM pada app `community`.
8. **Kesiapan Produksi & Pengujian Lintas Fitur (Fase 7):**
   - Penyimpanan media/dokumen masih menggunakan filesystem lokal (`MEDIA_ROOT` / `PRIVATE_MEDIA_ROOT`), belum object storage (S3/Azure Blob).
   - Email default menggunakan `console.EmailBackend` (perlu kredensial SMTP Gmail/Brevo di `.env`), dan Midtrans masih menggunakan konfigurasi sandbox.

### 6.2 Kesenjangan di Frontend (`frontend/`)
1. **Masih Menggunakan Mock Data:** Sebagian besar service dan store (`frontend/src/services/auth.ts`, `src/data/*.ts`, `src/store/*`) masih memakai data tiruan (*mock*), belum terhubung ke endpoint Django `/api/*`.
2. **Perbedaan Skema Auth & Validasi:**
   - Mock frontend masih memuat `nik` saat registrasi dan mengirim `emailOrUsername`, sedangkan backend membutuhkan `username`, `full_name`, `email`, `password`, `role` saat register, dan field `login` saat login.
   - Halaman verifikasi OTP email (`verify-email`, `resend-otp`, serta penanganan HTTP `403 email_not_verified`) dan halaman reset password via OTP belum tersambung ke backend.
   - Validasi password di frontend minimal 6 karakter, sedangkan backend memakai validator Django (minimal 8 karakter).
3. **Perbedaan Fitur Lain:**
   - Peran `Koperasi` yang muncul di UI admin frontend tidak ada di backend (backend hanya memiliki 3 role: `peternak`, `dokter`, `admin`).
   - Alur scan di frontend masih berupa unggah 1 langkah dengan preset mock (seperti Scabies/Ringworm), belum mengikuti alur bertahap (foto + jenis hewan → pertanyaan chat → cerita bebas → hasil CV + tabular + Gemini).
