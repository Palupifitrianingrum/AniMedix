# TODO Backend AniMedix

Disusun dari: model backend yang ada, commit backend terbaru, kode pipeline AI (`artificial-intelligence/`), dan kebutuhan data di `frontend/` (saat ini masih mock).
Satu butir = satu commit, dengan test. Centang saat selesai. Penomoran butir tetap (butir baru memakai huruf, misalnya `10a`).

**Daftar isi:** [Status](#0-status) · [Keputusan](#1-keputusan-yang-sudah-diambil) · [Alur diagnosis](#2-alur-diagnosis-foto--gejala--cv--tabular--llm) · [OTP dan email + tutorial](#3-otp-email-dan-tutorial-gmail-smtp) · [Kesenjangan](#4-kesenjangan-frontend-vs-backend) · [Rencana kerja](#5-rencana-kerja) · [Frontend](#6-perlu-disesuaikan-di-frontend) · [Keputusan terbuka](#7-keputusan-terbuka-yang-belum-fix)

---

## 0. Status

| Fase | Isi | Status |
|---|---|---|
| 0 | Model, auth JWT, permission, pagination, verifikasi dokter dasar | Selesai |
| 1 | Fondasi dan akun (butir 5–10) | **Selesai** |
| 1b | OTP email: verifikasi register dan lupa password (butir 10a–10d) | **Selesai** |
| 2 | Ternak (11–12) | **Selesai** |
| 3 | Scan dan diagnosis AI: sesi foto + gejala + dua model + LLM (13–18) | Belum |
| 4 | Konsultasi dan chat (19–24) | **Selesai** |
| 5 | Portal admin (25–30) | **Selesai** |
| 6 | Konten dan sosial (31–35) | **Selesai** |
| 7 | Penyempurnaan domain, rekomendasi, notifikasi & komunitas AI (41–45) | **Selesai** |
| 8 | Integrasi Frontend Next.js ke Backend Django (46–48) | Belum |
| 9 | Lintas fitur, testing, CI/CD & deploy (36–40) | Belum |

### Sudah ada (acuan untuk frontend)
Dokumentasi interaktif: `/api/docs/` (aktif saat `DEBUG` atau `API_DOCS_ENABLED=True`), skema di `/api/schema/`.

| Endpoint | Akses | Keterangan |
|---|---|---|
| `POST /api/auth/register/` | publik | `username`, `full_name`, `email`, `password`, `role` (peternak/dokter), opsional `phone`, `farm_scale` |
| `POST /api/auth/login/` | publik | field `login` = email **atau** username, plus `password` |
| `POST /api/auth/token/refresh/`, `POST /api/auth/logout/` | token | rotasi dan blacklist refresh token |
| `GET/PATCH /api/users/me/` | login | `full_name`, `phone`, `address`, `bio`, `avatar` (multipart, maks 2 MB), `farm_scale`; dokter: `specialization`, `city`, `experience_years`, `fee` |
| `POST /api/users/me/password/` | login | ganti password, semua sesi lama dicabut |
| `GET /api/vets/` | peternak | dokter terverifikasi, filter `?specialization=`; `fee` kosong = tarif global |
| `GET/POST /api/vets/me/verification/` | dokter | kirim STR, SIP, dan 3 berkas (PDF/JPG/PNG, maks 5 MB) |
| `GET /api/admin/vets/` + `verify/`, `reject/`, `request-revision/`, `documents/{str\|sip\|diploma}/` | admin | antrean verifikasi (hanya yang sudah kirim berkas) |
| `POST /api/admin/users/{id}/suspend\|activate/` | admin | tangguhkan atau aktifkan akun |
| `GET /api/settings/` | login | tarif dan durasi sesi |
| `GET/PATCH /api/admin/settings/` | admin | tarif, durasi, komisi, batas bayar, ambang AI |

Format error seragam: `{"detail": "...", "errors": {field: [...]} | null}`.

---

## 1. Keputusan yang sudah diambil

| Topik | Keputusan |
|---|---|
| Akun | Register: `username` (unik, buatan user) + `full_name` + `email` + `password`. NIK **tidak dipakai**. Login dengan email **atau** username. |
| Verifikasi email | OTP 6 digit lewat email saat register. **Akun tidak bisa login sampai OTP benar.** Juga dipakai untuk lupa password. |
| Layanan email | **Gmail SMTP + App Password** (dev dan demo). Produksi nanti pindah ke relay khusus (misalnya Brevo). |
| Dokter | Nomor izin praktik (STR dan SIP) tidak diisi saat register, baru saat tahap verifikasi. |
| Status verifikasi | `pending` (menunggu), `revision` (perlu dokumen), `verified`, `rejected`, dengan alasan penolakan dan catatan revisi. |
| Pembayaran | **Midtrans sandbox** (QRIS), dengan webhook. |
| Tarif | Per dokter (`fee`). Kalau kosong, memakai tarif global dari pengaturan admin. |
| Alur konsultasi | Pilih dokter → bayar (batas 15 menit) → chat dibuka 30 menit → selesai. |
| Chat | Polling REST dulu, WebSocket hanya kalau nanti perlu. |
| Diagnosis | **Sesi bertahap**: foto + jenis ternak → pertanyaan gejala dari **bank pertanyaan per jenis hewan** (ya/tidak) → pertanyaan terakhir cerita bebas. Foto masuk **model CV**, jawaban ya/tidak masuk **model tabular**, keduanya ditambah cerita bebas masuk **Google Gemini** → diagnosis akhir + rekomendasi. Detail di bagian 2. |
| Foto ke Gemini | **Tidak dikirim** secara default, tapi bisa diatur admin (pengaturan `llm_send_image`, default mati). |
| Profil hewan | Scan **selalu terikat ke satu hewan**. Kalau peternak belum punya profil, backend **membuat profil hewan baru otomatis** dari jenis ternak. |
| Model AI | Disediakan **Anda**, menyusul (CV dan tabular). Backend dibuat menyesuaikan lewat file skema fitur/kelas yang menyertai model. |
| Jenis ternak | Daftar akhir bergantung pada dataset yang didapat (belum fix). Dibuat berbasis konfigurasi, sementara CV hanya **sapi**. |

---

## 2. Alur diagnosis (foto + gejala → CV + tabular → LLM)

### 2.1 Alur

Satu pemeriksaan adalah **satu sesi** dengan tiga masukan dan dua model, lalu LLM menggabungkan semuanya.

```
 PETERNAK                  BACKEND (Django)                  SERVICE ML                 GEMINI
    │                            │                                │                        │
    │ A. foto + jenis ternak     │                                │                        │
    ├───────────────────────────►│ cari/buat profil hewan         │                        │
    │                            │ simpan Scan (status:           │                        │
    │                            │   questioning)                 │                        │
    │                            │ foto ─────────────────────────►│ MODEL CV               │
    │                            │◄──────────── label + keyakinan ┤                        │
    │◄───────────────────────────┤ daftar pertanyaan dari BANK    │                        │
    │  pertanyaan ya/tidak       │ per jenis hewan                │                        │
    │                            │                                │                        │
    │ B. jawab satu per satu     │                                │                        │
    │    (tampil seperti chat)   │                                │                        │
    │ C. pertanyaan terakhir:    │                                │                        │
    │    "ceritakan gejala       │                                │                        │
    │     secara detail"         │                                │                        │
    ├──── kirim semua jawaban ──►│ jawaban ya/tidak ─────────────►│ MODEL TABULAR          │
    │                            │◄──────── probabilitas penyakit ┤                        │
    │                            │ hasil CV + hasil tabular +     │                        │
    │                            │ jawaban + cerita bebas + ──────┼───────────────────────►│ diagnosis akhir
    │                            │ data referensi Disease         │                        │ + rekomendasi
    │                            │◄───────────────────────────────┼───── JSON terstruktur ─┤
    │◄───── hasil lengkap ───────┤ simpan + catat riwayat         │                        │
```

1. **Langkah A, foto dan jenis ternak.** Peternak mengunggah satu foto bagian tubuh yang sakit dan memilih **jenis ternak**. Boleh memilih hewan yang sudah terdaftar. Kalau tidak, backend **membuat profil hewan baru otomatis** (lihat 2.2). Foto langsung diproses model CV.
2. **Langkah B, pertanyaan gejala.** Backend mengirim daftar pertanyaan ya/tidak dari **bank pertanyaan sesuai jenis hewan** (misalnya "Apakah ternak demam?", "Apakah ada lepuh di mulut?"). Frontend menampilkannya satu per satu seperti percakapan. Pilihan jawaban: ya, tidak, atau tidak tahu.
3. **Langkah C, pertanyaan terakhir.** Selalu pertanyaan yang sama: **"Ceritakan gejala yang Anda lihat secara detail."** Isinya teks bebas (maksimal 1000 karakter).
4. **Pemrosesan.** Jawaban ya/tidak masuk **model tabular** (keluaran: probabilitas per penyakit). Lalu semuanya masuk ke Gemini: hasil CV, hasil tabular, jawaban ya/tidak (dalam bentuk kalimat), cerita bebas, dan referensi penyakit. Gemini mengembalikan **diagnosis akhir dan rekomendasi perawatan**.
5. **Simpan dan tampilkan.** Hasil disimpan, tampil di halaman hasil, lalu masuk riwayat pemeriksaan.

Pertanyaan **hanya bergantung pada jenis hewan**, bukan pada hasil CV. Jadi CV dan pertanyaan tidak saling menunggu.

### 2.2 Profil hewan otomatis
- Scan selalu punya `animal`. Kalau permintaan membawa `animal` (id milik sendiri), pakai itu. Kalau tidak, backend membuat `Animal` baru dari jenis ternak.
- Kode otomatis per jenis dan per pemilik, mengikuti format frontend: `SP-001` (sapi), `KB-001` (kambing), `DM-001` (domba), berurutan dan unik. Nama boleh diisi lewat `animal_name`, kalau kosong memakai kodenya.
- Respons menyertakan `animal.created=true/false`, supaya frontend bisa menampilkan "Profil hewan baru dibuat" dan mengajak melengkapi data (ras, umur).
- Pembuatan kode dilakukan dalam transaksi, dengan constraint unik per pemilik dari butir 11 sebagai pengaman.
- Syarat: butir 11 (field tambahan `Animal`) dikerjakan lebih dulu.

### 2.3 Aturan penting
- **Keyakinan:** angka keyakinan berasal dari model, bukan buatan LLM. Respons memuat keyakinan CV dan probabilitas model tabular secara terpisah. Angka utama yang ditampilkan: keyakinan CV, atau probabilitas tabular kalau CV tidak tersedia.
- **Dua model tidak sepakat:** kalau penyakit teratas CV berbeda dari model tabular, hasil ditandai `needs_review` dan peternak diarahkan ke dokter. Gemini diminta mempertimbangkan keduanya, dan boleh menyimpulkan "tidak dapat dipastikan".
- **Keyakinan rendah:** di bawah `ai_min_confidence` (pengaturan admin, default 70) → `needs_review=true`, tampilkan ajakan foto ulang dan konsultasi dokter.
- **Jenis ternak tanpa model:** jalur disesuaikan secara otomatis.
  - tanpa CV → langkah foto dilewati untuk klasifikasi, foto tetap disimpan;
  - tanpa model tabular → jawaban ya/tidak langsung diteruskan ke Gemini sebagai teks;
  - tanpa keduanya → Gemini bekerja dari jawaban dan cerita saja, dengan tanda **"tanpa klasifikasi model"** dan saran dokter.
- **Gemini gagal atau timeout:** pakai fallback statis dari tabel `Disease` (deskripsi dan rekomendasi hasil seed), dengan `ai_status="fallback"`. Fitur tidak pernah mati total.
- **Service ML mati:** untuk jenis yang punya model, scan ditolak dengan 503 dan pesan jelas. Tidak diproses diam-diam tanpa model.
- **Selalu ada disclaimer** (bukan pengganti dokter hewan) plus tombol ke konsultasi. LLM diperintahkan tidak memberi dosis obat spesifik.
- **Cerita peternak = input tidak tepercaya** (prompt injection): ditaruh di blok terpisah dalam prompt, panjang dibatasi, dan output wajib JSON sesuai skema.
- **Privasi:** hanya hasil model, jawaban, cerita, dan jenis ternak yang dikirim ke Gemini. Tidak ada nama, kontak, atau lokasi. **Foto tidak ikut dikirim** kecuali admin menyalakan `llm_send_image`.
- **Sesi terbengkalai:** sesi `questioning` yang tidak diselesaikan dalam 24 jam ditandai `abandoned` (dibersihkan berkala). Peternak boleh melanjutkan sesi selama masih berlaku, lewat `GET /api/scans/{id}/`.

### 2.4 Model CV (temuan dari `artificial-intelligence/`)
- Arsitektur `convnext_tiny` (timm), input 224×224, normalisasi mean/std dari data latih.
- **4 kelas:** `foot_and_mouth`, `healthy`, `lumpy_skin_disease`, `mastitis`. Data: dataset Kaggle `cowhealth-6k-cow-disease-detection`, jadi **hanya sapi**.
- Frontend punya preset Scabies/Ringworm yang **tidak ada** di model. Preset itu hanya contoh mock dan akan dibuang.
- Pemetaan label → penyakit (disimpan di seed `Disease`):

| Label CV | Penyakit | Risiko awal |
|---|---|---|
| `foot_and_mouth` | Penyakit Mulut dan Kuku (PMK) | Tinggi |
| `lumpy_skin_disease` | Lumpy Skin Disease (LSD) | Tinggi |
| `mastitis` | Mastitis | Sedang |
| `healthy` | Sehat | Rendah |

### 2.5 Model tabular dan bank pertanyaan
- **Input:** vektor fitur biner dari jawaban ya/tidak. Setiap pertanyaan punya `code` yang stabil (misalnya `demam`, `lepuh_mulut`) dan **harus sama persis** dengan nama fitur model tabular. Jawaban "tidak tahu" dikirim sebagai 0 dan diberitahukan ke Gemini sebagai "tidak diketahui".
- **Output:** probabilitas per penyakit. Kelas yang dikenali model tabular bisa berbeda dari model CV, dan keduanya dipetakan ke tabel `Disease` lewat kode.
- **Bank pertanyaan** disimpan di tabel `Symptom` (jenis ternak, `code`, teks pertanyaan, urutan, aktif/tidak). Dikelola lewat Django admin dan diisi lewat seed.
- **Anda yang menyediakan model dan daftar fitur.** Draf isi bank pertanyaan bisa saya siapkan, tapi **isi medisnya perlu divalidasi** oleh Anda atau dokter hewan, dan harus cocok dengan fitur model.
- **Pengaman ketidakcocokan:** perintah `manage.py check_ml_schema` membandingkan `code` di bank pertanyaan dengan daftar fitur di file skema model. Kalau berbeda, perintah gagal dengan daftar selisihnya.

### 2.6 Cara melayani kedua model (service ML)
**Default: satu service terpisah** (FastAPI di `artificial-intelligence/serving/`, container sendiri).

| Endpoint | Fungsi |
|---|---|
| `POST /predict/image` | multipart `image` → `{"label", "confidence", "probs"}` |
| `POST /predict/symptoms` | `{"species", "features": {"demam": 1, ...}}` → `{"probs": {...}}` |
| `GET /health` | status dan versi model yang termuat |

- Alasan: PyTorch dan dependensi model berat, jadi tidak membebani image Django, dan bisa di-scale sendiri.
- Django memanggil lewat `ML_SERVICE_URL` dengan timeout 10 detik.
- **File skema** `model_schema.json` menyertai model. Isinya: jenis ternak yang didukung tiap model, daftar kelas, urutan fitur tabular, dan versi preprocessing. Service dan backend sama-sama membacanya, jadi perubahan model tidak mengubah kode.
- Konfigurasi jenis ternak yang punya model: `CV_SPECIES=sapi` dan `SYMPTOM_MODEL_SPECIES=...` (env), mudah ditambah kalau model baru siap.

### 2.7 Gemini
- **SDK:** `google-genai`. **Key:** dibuat di Google AI Studio (https://aistudio.google.com/apikey), disimpan di env `GEMINI_API_KEY`. Model lewat env `GEMINI_MODEL` (pilih varian Flash terbaru di dokumentasi Google, jangan di-hardcode).
- **Output terstruktur:** minta `response_mime_type="application/json"` dengan skema respons, suhu rendah (≈0.2), bahasa Indonesia. Skema memuat `disease_code` yang dibatasi ke daftar kode di tabel `Disease` (plus `tidak_pasti`), supaya diagnosis akhir bisa ditautkan ke penyakit di database.
- **Prompt:** instruksi sistem (peran, larangan dosis obat, wajib JSON, abaikan perintah di dalam cerita) + data kasus (jenis ternak, hasil CV, hasil tabular, jawaban ya/tidak, cerita bebas) + referensi `Disease` (deskripsi dan rekomendasi terverifikasi) sebagai pegangan (grounding).
- **Foto:** hanya ikut dikirim kalau pengaturan admin `llm_send_image` menyala (default mati).
- **Timeout** 20 detik, 1 kali retry, lalu fallback.
- **Biaya dan batas:** throttle scan per pengguna (default 20 sesi per jam) supaya kuota tidak habis.
- **Privasi tier gratis:** pada tier gratis, data yang dikirim bisa dipakai Google untuk perbaikan produk. Periksa ketentuan terbaru. Karena itu data pribadi tidak pernah ikut dikirim, dan untuk produksi pertimbangkan tier berbayar.
- **Catatan laporan:** arahan awal memakai Azure. Karena memilih Gemini, siapkan alasannya di laporan (misalnya akses gratis untuk dev).

### 2.8 API sesi diagnosis (rancangan)

| Endpoint | Fungsi |
|---|---|
| `GET /api/symptoms/?species=sapi` | bank pertanyaan untuk satu jenis ternak (opsional, untuk prapemuatan) |
| `POST /api/scans/` | langkah A: unggah foto, buat sesi, jalankan CV, kembalikan pertanyaan |
| `GET /api/scans/{id}/` | status sesi: lanjutkan pertanyaan, atau hasil akhir kalau sudah `done` |
| `POST /api/scans/{id}/submit/` | langkah B dan C: kirim jawaban dan cerita, jalankan tabular dan LLM |
| `GET /api/scans/` | riwayat scan milik sendiri (pagination) |
| `GET /api/scans/{id}/image/` | foto (hanya pemilik dan admin) |

**`POST /api/scans/`** (multipart: `image`, `species`, opsional `animal`, `animal_name`) → 201:
```json
{
  "id": "uuid",
  "status": "questioning",
  "species": "sapi",
  "animal": { "id": "uuid", "code": "SP-003", "name": "SP-003", "created": true },
  "questions": [
    { "id": "uuid", "code": "demam", "text": "Apakah ternak demam atau badannya terasa panas?" },
    { "id": "uuid", "code": "lepuh_mulut", "text": "Apakah ada lepuh atau luka di mulut dan lidah?" }
  ],
  "final_question": { "text": "Ceritakan gejala yang Anda lihat secara detail.", "max_length": 1000 }
}
```

**`POST /api/scans/{id}/submit/`** (JSON):
```json
{
  "answers": [
    { "question": "uuid", "answer": true },
    { "question": "uuid", "answer": null }
  ],
  "symptoms_text": "tidak mau makan sejak 2 hari, air liur berlebih"
}
```
`answer`: `true` = ya, `false` = tidak, `null` = tidak tahu. Semua pertanyaan di sesi harus dijawab, dan `symptoms_text` wajib.

**Respons akhir** (200, status `done`):
```json
{
  "id": "uuid",
  "status": "done",
  "created_at": "2026-12-01T08:00:00Z",
  "image_url": "https://…/api/scans/<id>/image/",
  "species": "sapi",
  "animal": { "id": "uuid", "code": "SP-003", "name": "SP-003", "created": true },
  "cv": { "available": true, "label": "foot_and_mouth", "confidence": 96.4 },
  "symptom_model": {
    "available": true,
    "top": [ { "disease": "PMK", "probability": 88.1 }, { "disease": "LSD", "probability": 6.2 } ]
  },
  "answers": [ { "question": "Apakah ternak demam…?", "answer": true } ],
  "symptoms_text": "tidak mau makan sejak 2 hari, air liur berlebih",
  "needs_review": false,
  "diagnosis": {
    "disease_code": "foot_and_mouth",
    "disease_name": "Penyakit Mulut dan Kuku (PMK)",
    "scientific_name": "Foot-and-Mouth Disease",
    "risk_level": "Tinggi",
    "summary": "…",
    "detected_symptoms": ["…"],
    "first_aid_actions": ["…"],
    "treatment_warnings": ["…"],
    "recommended_specialization": "Ruminansia"
  },
  "ai_status": "ok",
  "disclaimer": "Hasil ini bukan pengganti pemeriksaan dokter hewan."
}
```
- `ai_status`: `ok` | `fallback` | `skipped` (tanpa LLM).
- Field `diagnosis` memetakan langsung ke `DiseaseDiagnosis` di `useScanStore.ts` (frontend mengubah snake_case ke camelCase). `recommended_specialization` bisa dipakai ke `GET /api/vets/?specialization=` untuk menampilkan dokter sungguhan.

---

## 3. OTP, email, dan tutorial Gmail SMTP

### 3.1 Desain OTP

**Model baru `EmailOTP`:** `user` (FK), `purpose` (`verify_email` | `reset_password`), `code_hash`, `expires_at`, `attempts`, `used_at`, `created_at`.

**Field baru di `User`:** `email_verified` (bool). **Terpisah dari `is_active`.** `is_active` dipakai admin untuk menangguhkan akun. Kalau verifikasi dan suspend memakai field yang sama, pengguna yang ditangguhkan bisa mengaktifkan dirinya lagi lewat OTP.

**Aturan keamanan:**
- Kode 6 digit dari `secrets.randbelow` (bukan `random`), berlaku **10 menit**, sekali pakai.
- Disimpan sebagai **hash** (HMAC dengan `SECRET_KEY`), tidak pernah polos.
- Maksimal **5 kali salah** per kode, lalu kode hangus.
- Kirim ulang: jeda **60 detik**, maksimal 5 permintaan per jam per email (throttle).
- Lupa password: respons **selalu sama** apa pun emailnya terdaftar atau tidak (mencegah penebakan email).
- Kode lama otomatis tidak berlaku saat kode baru dibuat.

**Endpoint:**

| Endpoint | Fungsi |
|---|---|
| `POST /api/auth/register/` | Membuat akun `email_verified=False`, mengirim OTP. **Tidak lagi mengembalikan token.** |
| `POST /api/auth/verify-email/` `{email, code}` | Menandai terverifikasi, lalu mengembalikan token (langsung login). |
| `POST /api/auth/resend-otp/` `{email}` | Kirim ulang OTP verifikasi. |
| `POST /api/auth/forgot-password/` `{email}` | Kirim OTP reset (hanya jika akun ada dan terverifikasi). |
| `POST /api/auth/reset-password/` `{email, code, new_password}` | Ganti password, dan semua sesi lama dicabut. |

**Login sebelum verifikasi:** setelah password benar tetapi `email_verified=False`, respons **403** dengan kode `email_not_verified`, supaya frontend bisa mengarahkan ke halaman OTP.

**Kasus tepi:**
- Email milik korban didaftarkan orang lain tapi tidak diverifikasi, sehingga pemilik asli tidak bisa daftar. **Solusi:** kalau email sudah ada tapi **belum terverifikasi**, register menimpa data akun itu (username, password baru) dan mengirim OTP baru. Kalau sudah terverifikasi, tetap "Email sudah terdaftar".
- Akun yang tidak pernah diverifikasi dibersihkan setelah 7 hari (management command).
- Pengguna yang sudah ada saat migrasi diberi `email_verified=True`. Superuser dari `createsuperuser` juga terverifikasi.

**Pengujian:** Django otomatis memakai backend email in-memory saat test (`mail.outbox`). Test tidak mengirim email sungguhan. Waktu kedaluwarsa diuji dengan memajukan jam.

### 3.2 Konfigurasi email di Django (rencana butir 10a)
`config/settings.py` membaca dari env, dengan default **mencetak email ke konsol** supaya dev tidak perlu SMTP:

```python
EMAIL_BACKEND = config("EMAIL_BACKEND", default="django.core.mail.backends.console.EmailBackend")
EMAIL_HOST = config("EMAIL_HOST", default="smtp.gmail.com")
EMAIL_PORT = config("EMAIL_PORT", default=587, cast=int)
EMAIL_USE_TLS = config("EMAIL_USE_TLS", default=True, cast=bool)
EMAIL_HOST_USER = config("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = config("EMAIL_HOST_PASSWORD", default="")
DEFAULT_FROM_EMAIL = config("DEFAULT_FROM_EMAIL", default="AniMedix <noreply@animedix.local>")
```

### 3.3 Tutorial: Gmail SMTP dengan App Password

**Syarat:** akun Google dengan **Verifikasi 2 Langkah (2-Step Verification)** aktif. Tanpa itu, opsi App Password tidak muncul. Password Google asli **jangan** dipakai di aplikasi.

**A. Buat App Password**
1. Buka https://myaccount.google.com → menu **Keamanan** (Security).
2. Di bagian "Cara Anda login ke Google", aktifkan **Verifikasi 2 Langkah** (kalau belum) dan ikuti langkahnya.
3. Buka https://myaccount.google.com/apppasswords (atau cari "App passwords" di kolom pencarian akun).
4. Isi nama aplikasi, misalnya `AniMedix`, lalu klik **Buat** (Create).
5. Google menampilkan **16 karakter** dalam kotak kuning. **Salin sekarang**, karena tidak akan ditampilkan lagi. Tulis tanpa spasi.

> Tidak muncul? Penyebab umum: 2-Step Verification belum aktif, akun hanya memakai security key, akun terdaftar di **Advanced Protection**, atau akun kantor/kampus (Workspace) yang App Password-nya dimatikan admin. Pakai akun Gmail pribadi biasa.

**B. Pasang di backend**

Untuk menjalankan lokal (`runserver`), isi `backend/.env`:
```
EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
EMAIL_HOST_USER=alamatkamu@gmail.com
EMAIL_HOST_PASSWORD=abcdefghijklmnop
DEFAULT_FROM_EMAIL=AniMedix <alamatkamu@gmail.com>
```
Untuk Docker Compose, taruh nilai yang sama di file `.env` **di root repo** (compose membacanya otomatis), lalu teruskan lewat `environment:` di `docker-compose.yml` (`EMAIL_HOST_USER: ${EMAIL_HOST_USER}` dan seterusnya).

**C. Uji kirim**
```bash
cd backend
python manage.py sendtestemail tujuan@gmail.com
```
Kalau berhasil, email tiba dalam beberapa detik. Kalau muncul `SMTPAuthenticationError (535)`: App Password salah ketik, atau yang terpasang adalah password Google biasa.

**D. Catatan**
- **Jangan commit** `.env`. `.env.example` hanya berisi nilai kosong atau contoh.
- Batas kirim Gmail sekitar 500 penerima per hari untuk akun pribadi, cukup untuk demo.
- Email dari Gmail kadang masuk **Spam**. Untuk demo, minta penguji cek folder spam.
- Pengirim yang tampil selalu alamat Gmail itu, dan `DEFAULT_FROM_EMAIL` yang berbeda akan ditimpa Gmail.
- Kalau App Password bocor, **cabut** di halaman App passwords lalu buat yang baru.
- Untuk produksi, gunakan layanan relay khusus. Alternatif gratis: **Brevo** (SMTP relay, sekitar 300 email per hari, bisa memakai domain sendiri). Cukup ganti `EMAIL_HOST`, `EMAIL_HOST_USER`, dan `EMAIL_HOST_PASSWORD` di env, tanpa mengubah kode. Cek nilai host dan port di dashboard Brevo.

---

## 4. Kesenjangan frontend vs backend

| Area | Frontend butuh | Backend sekarang |
|---|---|---|
| ~~Akun~~ | ~~username, login email/username, address, bio, avatar~~ | **Sudah ada** |
| ~~Suspend dan ganti password~~ | | **Sudah ada** |
| ~~Verifikasi dokter~~ | STR, SIP, status revisi | **Sudah ada** |
| Verifikasi email | Halaman OTP, lupa password | Belum ada (butir 10a–10d) |
| Dokter | Rating, jumlah konsultasi, status online, hewan dan bagian tubuh yang ditangani | Belum ada |
| Ternak | `tagId`, nama, ras (`breed`), umur, riwayat, kategori, foto | `name_or_code`, `species`, `age_group`, `photo_url`. Tidak ada `breed` dan `history` |
| Scan | Alur bertahap: **jenis ternak**, pertanyaan gejala bergaya chat, cerita bebas, hasil dengan risiko `Rendah`/`Sedang`/`Tinggi` | Scan satu langkah, tidak ada bank gejala, jawaban, cerita, status sesi, `needs_review`, hasil LLM. `severity_level` teks bebas |
| Konsultasi | Order ID, deadline bayar, sesi 30 menit, status `Lunas`/`Menunggu`/`Kedaluwarsa`/`Dikembalikan`, flag `cair` | `Payment` hanya `pending`/`paid`/`expired`. Tidak ada refund dan payout |
| Klinik | Provinsi, kabupaten, kecamatan, buka/tutup, jarak, rating, jadwal mingguan, layanan | Hanya nama, alamat, lat/long, telepon, jam operasional |
| Komunitas | Post, komentar dengan label role | Model ada, belum ada API |
| Arsip | Disukai, dikomentari, disimpan, dihapus | Tidak ada model Like, Saved, dan soft-delete |
| Edukasi | `slug`, deskripsi, menit baca, unggulan, tag komunitas | Tidak ada `slug`, ringkasan, `featured`, `read_minutes` |
| Admin | Statistik, grafik, log aktivitas, notifikasi, peringatan wilayah | Tidak ada endpoint agregat. `ActivityLog` hanya `activity_type` + `reference_id` |
| Pengaturan peternak | Preferensi notifikasi, privasi, bahasa | Tidak ada |

---

## 5. Rencana kerja

### Fase 1: Fondasi dan akun (selesai)
- [x] **5.** Dokumentasi API OpenAPI (`drf-spectacular`, `/api/docs/`)
- [x] **6.** Akun: `username` unik (tidak peka huruf besar-kecil), login email/username, register tanpa NIK/alamat/telepon
- [x] **7.** Profil: `address`, `bio`, `avatar` (upload gambar) + `POST /api/users/me/password/`
- [x] **8.** Suspend pengguna: `is_active` sungguhan, token ditolak saat ditangguhkan (`POST /api/admin/users/{id}/suspend|activate/`)
- [x] **9.** Verifikasi dokter v2 (STR, SIP, berkas privat, status revisi, aksi admin)
- [x] **10.** Pengaturan aplikasi (`AppSettings` singleton): tarif, durasi, komisi, batas bayar, ambang AI

### Fase 1b: Verifikasi email dengan OTP (selesai)
Desain dan tutorial ada di [bagian 3](#3-otp-email-dan-tutorial-gmail-smtp).
- [x] **10a.** Fondasi: model `EmailOTP`, field `User.email_verified` (pengguna lama jadi `True`), util buat/verifikasi OTP (hash, kedaluwarsa, batas percobaan), pengaturan email di `settings.py` + `.env.example`
- [x] **10b.** Register dan verifikasi: `register` kirim OTP tanpa token, `verify-email` (lalu login otomatis), `resend-otp` (jeda 60 detik), login ditolak 403 `email_not_verified`, register menimpa akun yang belum terverifikasi
- [x] **10c.** Lupa password: `forgot-password` (respons seragam), `reset-password` (cabut semua sesi), throttle per email
- [x] **10d.** Pembersihan akun yang tidak diverifikasi (management command, 7 hari) dan test alur lengkap (register → OTP → login; lupa password)

### Fase 2: Ternak (selesai)
- [x] **11.** `Animal`: tambah `breed`, `history`, kategori (sapi/kambing/domba), tag unik per pemilik (dipakai juga oleh pembuatan profil otomatis di butir 14a)
- [x] **12.** CRUD `/api/animals/` (milik sendiri, `IsOwner`, filter kategori dan pencarian) + upload foto

### Fase 3: Scan dan diagnosis AI
Alur lengkap di [bagian 2](#2-alur-diagnosis-foto--gejala--cv--tabular--llm). Butir 13–15 tidak butuh model, jadi bisa dikerjakan lebih dulu. Butir 15 dan 16 diuji dengan **mock** sampai model Anda tersedia.
- [ ] **13.** Seed data `Disease`: PMK, LSD, mastitis, sehat (dan penyakit untuk 6 jenis hewan fix), dengan `code` (sama dengan label model), deskripsi, rekomendasi terverifikasi, `recommended_specialization`, dan risiko `Rendah`/`Sedang`/`Tinggi`. Rapikan `severity_level` jadi pilihan tetap.
- [ ] **13a.** Bank pertanyaan: model `Symptom` (jenis ternak, `code` unik per jenis, teks pertanyaan, urutan, aktif), registrasi di Django admin, `GET /api/symptoms/?species=`, seed awal (draf yang perlu divalidasi), perintah `check_ml_schema` (bandingkan `code` dengan fitur di `model_schema.json`)
- [ ] **14.** Migrasi `scanning`:
  - `Scan`: `animal` tetap wajib, tambah `species`, `symptoms_text`, `image` (penyimpanan **privat**, ganti `image_url`), `status` (`questioning`/`done`/`abandoned`), `needs_review`, `review_status` (`Baru`/`Ditinjau`/`Diteruskan`), `region`
  - Model baru `ScanAnswer` (`scan`, `symptom`, `answer` boolean nullable)
  - Hasil: `DetectionResult.disease` boleh kosong (`tidak_pasti`), tambah `cv_label`, `cv_probs`, `symptom_probs`, `ai_analysis` (JSON), `ai_model`, `ai_status` (`ok`/`fallback`/`skipped`)
- [ ] **14a.** Profil hewan otomatis: helper yang memakai hewan milik pengguna kalau `animal` diberikan, atau membuat `Animal` baru dengan kode otomatis per jenis (`SP-001`, `KB-001`, `DM-001`), dalam transaksi. Butuh butir 11.
- [ ] **15.** Service ML dan kliennya:
  - `artificial-intelligence/serving/`: FastAPI `POST /predict/image`, `POST /predict/symptoms`, `GET /health`, Dockerfile, service di compose, membaca `model_schema.json`
  - `scanning/ml.py`: klien dengan `ML_SERVICE_URL`, timeout 10 detik, error `MLUnavailable`, konfigurasi `CV_SPECIES` dan `SYMPTOM_MODEL_SPECIES`
  - **Butuh model dari Anda** (bobot CV, bobot tabular, `mean/std`, daftar kelas, urutan fitur). Sampai tersedia, test memakai klien tiruan.
- [ ] **16.** `scanning/llm.py` dengan **Gemini**: prompt (sistem + kasus + referensi `Disease` sebagai dokumen grounding), output JSON terstruktur dengan `disease_code` terbatas ke seed, `consistency_status` (`konsisten`/`kurang_konsisten`/`bertentangan`), `consistency_note`, dan `recommended_specialization`, timeout 20 detik + 1 retry, fallback ke `Disease`, bahasa Indonesia, tanpa dosis obat. Otomatis set `needs_review=True` jika kurang/tidak konsisten. Tambah `AppSettings.llm_send_image` (default mati, diatur admin). Env: `GEMINI_API_KEY`, `GEMINI_MODEL`. Test memakai mock, tanpa memanggil API sungguhan.
- [ ] **17.** Endpoint sesi diagnosis (bagian 2.8): `POST /api/scans/`, `GET /api/scans/{id}/`, `POST /api/scans/{id}/submit/`, `GET /api/scans/`, `GET /api/scans/{id}/image/`. Validasi foto (tipe, ukuran, isi), semua pertanyaan wajib dijawab, batas panjang cerita, throttle 20 sesi per jam, aturan di bagian 2.3 (dua model tidak sepakat, keyakinan rendah, jalur tanpa model, fallback). Pembersihan sesi terbengkalai 24 jam.
- [ ] **18.** `MedicalRecord` otomatis saat scan selesai (`done`) dan endpoint riwayat pemeriksaan gabungan (scan + konsultasi) per hewan untuk halaman riwayat

### Fase 4: Konsultasi dan chat (selesai)
- [x] **19.** Alur konsultasi: buat (dokter harus terverifikasi), terima/tolak dokter, selesai, transisi status eksplisit
- [x] **20.** Pembayaran Midtrans sandbox: order QRIS, deadline 15 menit (dari `AppSettings.payment_minutes`), webhook dengan verifikasi signature, status `expired`
- [x] **21.** Chat: `GET/POST /api/consultations/{id}/messages/` (polling `?after=`), dibuka setelah lunas, tertutup setelah 30 menit (`session_minutes`)
- [x] **22.** Komisi dokter (`vet_commission_percent`), refund (`Dikembalikan`), flag `cair`
- [x] **23.** Rating dan ulasan dokter (model baru), dengan `rating` dan `consultation_count` di daftar dokter
- [x] **24.** Test end-to-end alur konsultasi

### Fase 5: Portal admin (selesai)
- [x] **25.** Daftar pengguna + filter, daftar transaksi konsultasi
- [x] **26.** Pemantauan scan: ubah `review_status`, saran admin, kasus `needs_review`
- [x] **27.** Peringatan wilayah (agregasi kasus berisiko tinggi per penyakit dan wilayah di atas `ai_region_alert_threshold`) + kirim notifikasi ke peternak
- [x] **28.** Statistik dan grafik dashboard (endpoint agregat)
- [x] **29.** `ActivityLog` v2 (jenis, teks, peran), pencatatan otomatis dari aksi lain, `GET /api/admin/logs/`
- [x] **30.** Notifikasi (model + endpoint baca/tandai dibaca)

### Fase 6: Konten dan sosial (selesai)
- [x] **31.** Klinik: tambah provinsi/kabupaten/kecamatan, layanan, jadwal, rating. Daftar + pencarian terdekat (haversine).
- [x] **32.** Komunitas: CRUD post dan komentar, filter kategori
- [x] **33.** Like, simpan (saved), dan soft-delete untuk halaman arsip
- [x] **34.** Edukasi: tambah `slug`, ringkasan, `read_minutes`, `featured`. Daftar publik dan detail.
- [x] **35.** Preferensi pengguna (notifikasi, privasi, bahasa)

### Fase 7: Penyempurnaan domain, rekomendasi, notifikasi & komunitas AI (selesai)
Mengatasi seluruh kesenjangan backend yang tercatat di [docs/FLOW_APLIKASI.md](docs/FLOW_APLIKASI.md) Bagian 6.1.
- [x] **41.** Migrasi 6 jenis hewan fix di `livestock`: perbarui `Animal.SPECIES`, `CheckConstraint` (`animals_species_valid`), dan `SPECIES_PREFIX` untuk **Sapi/Kerbau**, **Kambing/Domba**, **Ayam**, **Babi**, **Ikan Tambak**, dan **Udang Tambak** beserta tag otomatisnya.
- [x] **42.** Konsultasi wajib 1 hewan, tautan scan & `MedicalRecord` otomatis: wajibkan `Consultation.animal` (non-null di model & `ConsultationCreateSerializer`), tambah FK opsional `Consultation.scan`, tambah FK `MedicalRecord.consultation`, dan buat `MedicalRecord` otomatis saat konsultasi selesai (`status="selesai"`).
- [x] **43.** Standardisasi keahlian dokter, lokasi klinik & status online: seragamkan pilihan `VetProfile.specialization` dengan `Disease.recommended_specialization` dan output LLM; ekspos relasi `clinic` (nama, alamat, koordinat lat/lng) serta field `is_online` pada `GET /api/vets/`.
- [x] **44.** Rekap pendapatan dokter & notifikasi otomatis:
  - Buat endpoint `GET /api/vets/me/earnings/` (agregasi total pendapatan kotor, komisi bersih, saldo belum cair, saldo sudah cair, dan riwayat per konsultasi).
  - Picu pembuatan `Notification` otomatis saat: konsultasi baru masuk ke dokter, pembayaran QRIS lunas, status verifikasi dokter berubah (`verified`/`revision`/`rejected`), dan komisi dicairkan admin (`disburse`).
- [x] **45.** Fitur Tanya LLM per topik komunitas berkuota: tambah `ai_quota_used` pada `CommunityPost` (dan/atau model log `CommunityAIQuery`), tambah `AppSettings.community_ai_quota` (batas tanya AI per topik), serta buat endpoint `POST /api/community/posts/{id}/ask-ai/` dengan `transaction.atomic()` + `select_for_update()` untuk mengirim konteks topik + komentar terbaru + pertanyaan user ke Gemini dan menyimpan jawabannya.

### Fase 8: Integrasi Frontend Next.js ke Backend Django
Panduan lengkap menghubungkan `frontend/` (yang saat ini masih menggunakan mock data di `src/services/` dan `src/data/`) ke seluruh endpoint API backend:
- [ ] **46.** API Client, Auth JWT & OTP:
  - Buat HTTP client terpusat dengan `NEXT_PUBLIC_API_URL`, header `Authorization: Bearer <access>`, interceptor auto-refresh ke `POST /api/auth/token/refresh/` saat `401`, dan parser error seragam `{detail, errors}`.
  - Hubungkan `/register` ke `POST /api/auth/register/` (hapus `nik`; kirim `username`, `full_name`, `email`, `password` min 8 karakter, `role`, dan `farm_scale` khusus peternak).
  - Hubungkan halaman verifikasi OTP (`/verify-email/` & `resend-otp/` dengan timer 60 detik), `/login` (kirim field `login` untuk email/username, tangani HTTP `403 email_not_verified`), serta alur lupa password (`/forgot-password/` → `/reset-password/`).
- [ ] **47.** Integrasi Dashboard Peternak:
  - **Ternak (`/animals`, `/ternak`):** hubungkan ke CRUD `/api/animals/` dengan 6 jenis hewan fix dan upload foto multipart.
  - **Scan AI (`/scan`, `/scan/hasil`):** ganti mock upload 1 langkah menjadi alur bertahap (`POST /api/scans/` → chat pertanyaan ya/tidak/tidak tahu + `final_question` → `POST /api/scans/{id}/submit/` → tampilkan `diagnosis`, `consistency_status`, `needs_review`, dan tombol konsultasi dokter terfilter `?specialization=recommended_specialization`; buang preset mock Scabies).
  - **Konsultasi (`/konsultasi`, `/dokter`):** pilih dokter dari `GET /api/vets/`, wajib pilih 1 `animal` saat `POST /api/consultations/`, tampilkan QRIS dari `pay/`, polling status lunas & chat `GET/POST .../messages/?after=` dengan countdown `session_minutes`, serta form ulasan `review/`.
  - **Komunitas, Edukasi, Klinik & Profil:** hubungkan `/komunitas` & `/arsip` (termasuk tombol Tanya AI per topik + sisa kuota), `/blog` (`/api/education/`), `/klinik` (geolokasi `?lat=&lng=`), `/riwayat` (riwayat medis gabungan per hewan), `/profil` & `/pengaturan` (`/api/users/me/`, `/me/password/`, `/me/preferences/`), dan lonceng notifikasi (`/api/notifications/`).
- [ ] **48.** Integrasi Portal Dokter Hewan & Portal Admin:
  - **Portal Dokter:** halaman unggah berkas verifikasi STR/SIP/Ijazah (`GET/POST /api/vets/me/verification/`, tampilkan status & catatan `revision_note`/`rejection_reason`), daftar konsultasi masuk (`accept`/`reject` + chat), halaman rekap pendapatan (`/api/vets/me/earnings/`), dan pengaturan tarif/lokasi/spesialisasi (`/api/users/me/`).
  - **Portal Admin:** hubungkan `/admin` (`stats/`, `logs/`), `/admin/verifikasi` (antrean + unduh berkas privat + `verify`/`request-revision`/`reject`), `/admin/pengguna` (`suspend`/`activate`, hapus role `Koperasi` dari UI), `/admin/konsultasi` (`transactions/` + `disburse/`), `/admin/scan` (tinjau scan + `alerts/` + `alerts/notify/`), `/admin/pengaturan` (`AppSettings`), serta manajemen artikel edukasi (`/api/education/`) dan klinik (`/api/clinics/`).

### Fase 9: Lintas fitur, testing, CI/CD dan deploy
- [ ] **36.** Test menyeluruh untuk semua app (`accounts`, `core`, `livestock`, `scanning` dengan mock ML/LLM, `consultation`, `community`, `education`, `clinics`, `activity`)
- [ ] **37.** Penyimpanan objek untuk produksi (foto scan, avatar, dokumen dokter): pindah dari volume lokal ke Azure Blob atau S3, tetap dengan validasi tipe dan ukuran
- [ ] **38.** Konfigurasi produksi & deploy: gunicorn, `DEBUG=False`, static/media, secret, relay email produksi (pengganti Gmail, misalnya Brevo), tier Gemini berbayar, Midtrans production
- [ ] **39.** CI/CD (GitHub Actions: automated test, lint, build image, dan pipeline deploy)
- [ ] **40.** README backend & runbook deployment (setup, env, menjalankan, daftar endpoint)

---

## 6. Perlu disesuaikan di frontend
(bukan pekerjaan backend)

**Sudah berubah di backend (frontend belum mengikuti):**
- **Register:** hapus NIK, alamat, dan telepon. Kirim `username`, `full_name`, `email`, `password`, `role`.
- **Login:** kirim field `login` (email atau username), bukan `email`. Simpan `access` dan `refresh`.
- **Error:** bentuk `{detail, errors: {field: [...]}}`.
- **Password:** minimal 6 di frontend, sedangkan backend memakai validator Django (minimal 8, tidak terlalu umum, tidak mirip email/nama). Ganti password mencabut semua sesi, jadi arahkan ke login ulang.
- **Avatar:** URL sudah absolut. Upload pakai `multipart/form-data`, maksimal 2 MB.
- **Dokter:** tampilkan status `pending`/`revision`/`verified`/`rejected` dengan `rejection_reason` dan `revision_note`. Halaman pengiriman berkas ke `POST /api/vets/me/verification/`.
- **Skala `confidence`:** backend kirim 0–100, selaras dengan `useScanStore`.

**Akan berubah (Fase 1b dan 3):**
- **Halaman OTP:** setelah register, arahkan ke halaman masukkan kode (tombol kirim ulang dengan hitung mundur 60 detik). Lupa password: halaman email, halaman kode + password baru. Tangani login 403 `email_not_verified`.
- **Alur scan bertahap** (menggantikan form unggah foto satu langkah):
  1. Pilih **jenis ternak** (dan opsional hewan yang sudah terdaftar), unggah foto → `POST /api/scans/`.
  2. Tampilkan pertanyaan ya/tidak/tidak tahu **satu per satu seperti chat**, dari `questions`.
  3. Pertanyaan terakhir: kolom cerita bebas (`final_question`, maksimal 1000 karakter).
  4. Kirim semuanya ke `POST /api/scans/{id}/submit/`, tampilkan layar menunggu (analisis bisa beberapa detik).
  5. Halaman hasil memakai bentuk respons di bagian 2.8.
- **Profil hewan baru otomatis:** kalau `animal.created=true`, tampilkan info "Profil hewan baru dibuat" dan ajakan melengkapi data (ras, umur).
- **Halaman hasil:** tampilkan `needs_review`, `ai_status`, dan jalur "tanpa klasifikasi model". Buang preset mock Scabies. Tombol ke konsultasi dokter selalu ada.
- **Sesi tertunda:** kalau pengguna keluar di tengah pertanyaan, bisa dilanjutkan lewat `GET /api/scans/{id}/` selama 24 jam.
- Peran `Koperasi` di halaman admin belum ada di backend (lihat keputusan terbuka).

---

## 7. Keputusan terbuka (yang belum fix)

**Sudah dijawab:** layanan email (Gmail SMTP), LLM (Gemini), alur OTP (tidak bisa login sebelum verifikasi), sumber pertanyaan gejala (bank per jenis hewan), masukan model tabular (jawaban ya/tidak; cerita bebas hanya ke LLM), penyedia model (Anda, menyusul), foto ke Gemini (tidak, bisa diatur admin), scan terikat hewan (profil baru otomatis kalau belum ada).

**Perlu jawaban Anda** (default saya tetap berlaku sampai ada jawaban):

| # | Pertanyaan | Default saya |
|---|---|---|
| 1 | **Daftar jenis ternak akhir** dan dataset untuk selain sapi | CV hanya sapi. Jenis lain tetap bisa memakai pertanyaan gejala dan LLM. Tambah ke `CV_SPECIES` dan `SYMPTOM_MODEL_SPECIES` saat model baru siap |
| 2 | **Isi bank pertanyaan gejala**: siapa yang menulis dan memvalidasi? Berapa pertanyaan per jenis? | Saya buat draf awal (sekitar 8–10 pertanyaan per jenis), Anda atau dokter hewan yang memvalidasi, dan **harus cocok** dengan fitur model tabular |
| 3 | **Bentuk model Anda**: format berkas (`.pt`, ONNX, `.pkl`/`.joblib` untuk tabular), dan isi `model_schema.json` | Saya tetapkan formatnya saat model tiba. Tolong sertakan: bobot, `mean/std`, daftar kelas, **urutan fitur tabular**, versi preprocessing |
| 4 | **Jawaban "tidak tahu"** pada pertanyaan gejala boleh? | **Boleh**: dikirim 0 ke model tabular, dan disebut "tidak diketahui" ke Gemini |
| 5 | **Angka keyakinan utama** di halaman hasil, karena sekarang ada dua model | Keyakinan **CV** bila ada, kalau tidak probabilitas tabular. Keduanya tetap ada di respons |
| 6 | **Satu foto atau beberapa** per scan? | **Satu foto** |
| 7 | **Retensi foto scan**: disimpan berapa lama? | Disimpan selama akun aktif, privat, dihapus saat akun dihapus |
| 8 | **Ambang keyakinan rendah** | Memakai `AppSettings.ai_min_confidence` (default 70), bisa diubah admin |
| 9 | **Peran "Koperasi"** muncul di daftar pengguna admin tapi tidak ada di backend | **Dibuang dari frontend** (role tetap 3) |
| 10 | **Wilayah peternak** untuk peringatan wilayah | Field `regency` (teks) di profil peternak |
| 11 | **Notifikasi** | Hanya dalam aplikasi (tabel + endpoint). Email/WhatsApp tidak dibuat |
| 12 | **Rating klinik** | Dihitung dari ulasan seperti rating dokter, atau diisi manual admin |

**Yang perlu Anda siapkan** (blocker):
- [ ] Akun Gmail + App Password (tutorial di bagian 3) → sebelum butir 10b diuji dengan email sungguhan. Tanpa ini, email tercetak di konsol.
- [ ] `GEMINI_API_KEY` dari Google AI Studio → sebelum butir 16 diuji dengan Gemini sungguhan. Test otomatis tidak membutuhkannya.
- [ ] **Model CV dan model tabular** beserta `model_schema.json` (dari Anda, menyusul) → sebelum butir 15 bisa dijalankan dengan model asli. Butir 13–14a dan pengujian dengan mock tidak terblokir.
- [ ] Akun Midtrans sandbox + URL publik untuk webhook (misalnya ngrok saat dev) → sebelum butir 20.
