# 🎓 SILMA: Sistem Informasi Layanan Mahasiswa FTI Unand

SILMA adalah aplikasi web untuk mengurus surat akademik di Fakultas Teknologi Informasi (FTI) Universitas Andalas
dalam satu tempat: pengajuan, unggah berkas, verifikasi, penyusunan surat dari template, paraf dan persetujuan
pejabat, kode verifikasi (QR + hash), arsip, dan unduhan. Sebelumnya proses ini tersebar di Google Form, tanda
tangan basah, arsip PDF di komputer staf, dan WhatsApp.

> Surat yang diterbitkan memakai **persetujuan elektronik beserta kode verifikasi**, bukan tanda tangan
> elektronik tersertifikasi.

---

## 👥 Tim Pengembang (Kelompok 14 - PPSI 2026)

- **Project Manager (Ketua Tim):** Ahmad Iqbal Ramadhan
- **Anggota Tim:**
  - Allyah Shiera Gunawan
  - Maghfira Islami
  - Sherly Ayuma Putri
  - Giva Gusliana

👨‍🏫 **Dosen Pengampu:** Husnil Kamil, M.T.
🏢 **Departemen / Fakultas:** Sistem Informasi, Fakultas Teknologi Informasi, Universitas Andalas

---

## Layanan

1. Surat Keterangan Aktif Kuliah (Keperluan Pribadi dan Keperluan Orang Tua)
2. Surat Keterangan Lulus
3. Surat Keterangan Tidak Menerima Beasiswa
4. Permohonan Penyesuaian UKT
5. Pengembalian UKT
6. Pengunduran Diri atau Pindah Mahasiswa
7. Pendaftaran Wisuda Online atau Kliring Fakultas

Syarat dokumen tiap layanan ada di [docs/persyaratan-layanan.md](docs/persyaratan-layanan.md).

## Peran pengguna

| Peran | Ringkasnya |
| --- | --- |
| Mahasiswa | Mengajukan layanan, unggah berkas, pantau status, perbaiki, unduh surat, kelola profil dan email notifikasi |
| Staf Akademik | Verifikasi berkas, susun draf surat, kelola layanan/template/penanda tangan, arsip, rekap, kelola akun mahasiswa (tambah, impor Excel, reset sandi) |
| Kepala Seksi Umum & Akademik, Kepala Kantor, Wakil Dekan I | Memaraf atau menandatangani surat sesuai rantai persetujuan, mengembalikan dengan catatan, kelola Pengaturan TTE |
| Dekan | Menandatangani surat tertentu, membaca Log Aktivitas, kelola akun staf dan pejabat |

Rincian alur ada di [docs/alur-layar.md](docs/alur-layar.md) dan [docs/alur-status.md](docs/alur-status.md).

## Teknologi

- **Client:** Vite + React (JavaScript), folder [client/](client/)
- **Server:** Node.js + Express (REST API), folder [server/](server/)
- **Database:** MySQL/MariaDB (XAMPP)
- **Lainnya:** PDFKit dan pdf-lib (PDF), qrcode (QR), ExcelJS (impor akun), Nodemailer (email notifikasi), bcryptjs (hash kata sandi), JWT (sesi)

---

## Menjalankan di komputer sendiri

### 1. Yang perlu dipasang

- [Node.js](https://nodejs.org/) versi 20 atau lebih baru
- [XAMPP](https://www.apachefriends.org/) (MySQL/MariaDB dan phpMyAdmin)
- Git

### 2. Ambil kode dan pasang library

```bash
git clone https://github.com/Iqbal-cloud-ux/WebKemahasiswaanFTI_PPSI_Kelompok_14.git
cd WebKemahasiswaanFTI_PPSI_Kelompok_14
cd server && npm install
cd ../client && npm install
```

### 3. Siapkan database

1. Nyalakan **MySQL** di XAMPP Control Panel, lalu buka phpMyAdmin (`http://localhost/phpmyadmin`).
2. Buat database baru, misalnya `fti_kemahasiswaan_db`, dengan collation `utf8mb4_general_ci`.
3. Pilih database itu, buka tab **Import**, lalu impor [server/database/schema.sql](server/database/schema.sql).
4. Impor semua file di [server/database/migrations/](server/database/migrations/) **berurutan**, dari
   `001_...` sampai nomor terakhir. Semua migrasi aman dijalankan ulang.

Setiap ada file migrasi baru dari anggota lain, jalankan file itu saja (nomornya lebih besar dari yang terakhir
Anda jalankan).

### 4. Isi `server/.env`

Salin `server/.env.example` menjadi `server/.env`, lalu isi nilainya. Penjelasan tiap baris ada di dalam
`.env.example`. Nilai rahasia (JWT_SECRET, App Password email, dan lainnya) diminta ke ketua kelompok lewat
chat pribadi.

> ⚠️ Repositori ini **publik**. Jangan pernah meng-commit `.env`, menempelkan isinya di chat grup, atau
> menuliskan kata sandi dan kunci rahasia di kode maupun dokumen.

### 5. Isi data awal (akun uji palsu)

```bash
cd server
npm run seed
```

Perintah ini membuat jenis layanan, syarat, template, dan akun uji fiktif. Kata sandi semua akun uji adalah nilai
`SEED_PASSWORD` yang Anda isi sendiri di `.env`. Akun uji hanya untuk komputer lokal.

### 6. Jalankan

Buka dua terminal:

```bash
# terminal 1
cd server
npm run dev        # API di http://localhost:5000

# terminal 2
cd client
npm run dev        # aplikasi di http://localhost:5173
```

Buka `http://localhost:5173` di browser.

---

## Perintah penting (folder `server/`)

| Perintah | Kegunaan |
| --- | --- |
| `npm run dev` | Menjalankan server dengan muat ulang otomatis |
| `npm test` | Menjalankan tes unit (database tiruan, tidak menyentuh data Anda) |
| `npm run seed` | Data awal dan akun uji palsu |
| `npm run template:resmi` | Memperbarui template surat mengikuti contoh resmi FTI |
| `npm run buat-dekan -- --nip <NIP> --nama "<nama>" --email <email>` | Membuat akun Dekan baru, atau mengatur ulang kata sandi Dekan yang lupa. Kata sandi sementara dicetak sekali di terminal |
| `npm run cadangan` | Mencadangkan database dan folder `uploads/` |
| `npm run cadangan:daftar` | Melihat daftar cadangan |
| `npm run pulihkan -- <nama-cadangan>` | Memulihkan data dari cadangan (lihat di bawah) |

Di folder `client/`: `npm run dev`, `npm run build`, dan `npm run lint`.

---

## Email notifikasi

Saat status pengajuan menjadi **Selesai**, **Perlu Perbaikan**, atau **Ditolak**, SILMA mengirim email ke
**email notifikasi** mahasiswa, yaitu email pribadi yang wajib diisi saat login pertama. Email tidak pernah dikirim
ke email resmi Unand.

Atur lewat `EMAIL_MODE` di `server/.env`:

- **kosong**: email mati, aplikasi tetap berjalan normal.
- **`ethereal`**: kotak surat uji. Email tidak sampai ke penerima; tautan pratinjau dicetak di terminal server.
- **`smtp`**: kirim sungguhan. Untuk Gmail, isi `SMTP_USER` dengan alamat Gmail pengirim dan `SMTP_PASS` dengan
  **App Password** (Akun Google > Keamanan > Verifikasi 2 Langkah > Sandi aplikasi), bukan kata sandi Gmail.

Bila pengiriman selalu gagal dengan `ETIMEDOUT`, jaringan Anda memblokir port email. Coba pakai hotspot HP.
Catatan setiap pengiriman ada di tabel `kiriman_email`.

---

## Cadangan dan pemulihan data

Cadangan berisi **database** (semua tabel) dan **folder `server/uploads/`** (surat terbit dan berkas persyaratan).

```bash
cd server
npm run cadangan                                       # buat cadangan
npm run cadangan:daftar                                # lihat daftar
npm run pulihkan -- cadangan-20261209-101500           # periksa cadangan, belum mengubah apa pun
npm run pulihkan -- cadangan-20261209-101500 --ya      # pulihkan sungguhan
```

- Cadangan disimpan di `server/cadangan/<nama>/`: `data.sql`, salinan `uploads/`, dan `manifest.json` (jumlah
  baris per tabel, jumlah berkas, dan SHA-256 `data.sql`). Lokasinya bisa diubah lewat `CADANGAN_DIR` di `.env`.
- Sebelum memulihkan, **hentikan server**. Pemulihan otomatis membuat cadangan keadaan saat itu lebih dulu
  (`...-sebelum-pulih`), memeriksa SHA-256, lalu membandingkan jumlah baris dan berkas dengan manifest.
- `data.sql` juga bisa diimpor manual lewat phpMyAdmin.
- **Cadangan memuat data pribadi mahasiswa dan hash kata sandi.** Folder `server/cadangan/` diabaikan Git; jangan
  di-commit, diunggah ke tempat umum, atau dibagikan. Simpan salinan di media terpisah (misalnya diska eksternal).
- **Cadangan otomatis setiap hari:** isi `CADANGAN_JAM=02:00` di `server/.env`. Selama server menyala, cadangan
  `...-harian` dibuat setiap hari pada jam itu; bila server mati pada jam itu, cadangan dibuat saat server menyala lagi.
  Hanya 7 cadangan harian terakhir yang disimpan (ubah lewat `CADANGAN_SIMPAN`); cadangan manual dan
  `...-sebelum-pulih` tidak pernah dihapus otomatis.

---

## Pemantauan ketersediaan (uptime)

`GET /api/kesehatan` (tanpa login) menjawab `200` dengan `{ "status": "sehat", "database": "tersambung" }` bila server dan
database berjalan, atau `503` bila database bermasalah. Isinya sengaja minimal (tanpa data pengguna atau konfigurasi).

Untuk bukti KNF-02.b (ketersediaan minimal 90% per bulan), daftarkan alamat ini di layanan pemantau gratis
seperti UptimeRobot (jenis HTTP(s), interval 5 menit) setelah sistem dipasang di server. Laporan uptime-nya
dipakai sebagai catatan pemantauan. Alamat `localhost` tidak bisa dipantau dari internet.

---

## Aturan keamanan untuk anggota tim

- Jangan meng-commit `.env`, isi `server/uploads/`, isi `server/cadangan/`, atau folder `template-resmi/`.
- Jangan menulis data asli mahasiswa (nama, NIM, email, nomor HP), NIP pejabat, tanda tangan, atau stempel di
  kode, seed, tes, atau dokumen. Pakai data yang jelas fiktif.
- Kata sandi disimpan sebagai hash bcrypt dan tidak pernah dicatat di log.
- Hak akses diperiksa di server, bukan hanya di tampilan.

## Dokumentasi

- [AGENTS.md](AGENTS.md): panduan proyek dan keputusan desain
- [docs/alur-layar.md](docs/alur-layar.md): layar per peran
- [docs/alur-status.md](docs/alur-status.md): status pengajuan, penandatangan per surat, efek samping
- [docs/data.md](docs/data.md): tabel database dan migrasi
- [docs/persyaratan-layanan.md](docs/persyaratan-layanan.md): syarat dokumen tiap layanan
- Tugas dan progres: GitHub Issues dan Project "WBS PPSI Kelompok 14"
