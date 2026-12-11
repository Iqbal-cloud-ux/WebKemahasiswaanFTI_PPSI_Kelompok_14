# AGENTS.md - Sistem Informasi Layanan Kemahasiswaan FTI Unand

Panduan untuk agent AI (GitHub Copilot, Claude Code, dan sejenisnya). Baca file ini lebih dulu,
lalu buka file di `docs/` sesuai kebutuhan tugas. Bahasa komunikasi dan teks antarmuka: **Indonesia**.

## Aturan kerja untuk agent

- **Jangan menebak.** Bagian bertanda `[BELUM FINAL]` belum diputuskan tim. Tanyakan ke pengguna
  sebelum mengimplementasikannya, atau pilih opsi paling sederhana lalu beri tahu pengguna.
- **Sumber kebenaran tugas:** GitHub Issues dan GitHub Project "WBS PPSI Kelompok 14". Kerjakan
  satu sub-issue per tugas, dan jangan melebar ke fitur lain.
- **Repositori ini PUBLIK.** Siapa pun bisa membaca kode dan riwayat commit. Jangan pernah menulis
  atau meng-commit isi `.env`, kata sandi, kunci rahasia, isi folder `server/uploads/`, atau data
  pribadi mahasiswa (termasuk nama dan NIM asli). File `.env`, `node_modules/`, dan isi `server/uploads/` sudah diabaikan lewat `.gitignore`;
  jangan menghapus aturan itu. Jangan menempelkan data asli mahasiswa pada contoh kode atau seed data;
  pakai data palsu.
- **Struktur database boleh berubah** sesuai kebutuhan pengembangan. Sumber kebenaran skema adalah
  `server/database/schema.sql` ditambah migrasi di `server/database/migrations/` (ringkasannya di
  `docs/data.md`); ERD A3 hanya rancangan awal. Periksa itu dulu sebelum menulis kueri. Setiap
  perubahan tabel dibuat sebagai file migrasi bernomor baru, dan beri tahu pengguna sebelumnya.
- **Ikuti pola kode yang sudah ada** (lihat alur `routes -> controllers -> services/models` pada
  fitur autentikasi di `server/src`). Jangan refactor di luar tugas yang diminta.
- Perubahan kecil dan terfokus. Jelaskan apa yang diubah dan bagaimana mengujinya.

## Status pekerjaan: ambil langsung dari GitHub

Daftar tugas, siapa pengerjanya, dan mana yang sudah selesai **tidak ditulis di file ini** karena
cepat basi. Ambil dari GitHub setiap kali pengguna bertanya "apa yang harus dikerjakan" atau sebelum
memulai tugas. Repositori: `Iqbal-cloud-ux/WebKemahasiswaanFTI_PPSI_Kelompok_14`. Project:
"WBS PPSI Kelompok 14" (nomor 3, pemilik `Iqbal-cloud-ux`).

Aturan membaca status:

- Issue **open** = belum selesai. Issue **closed** = Done (selesai). Status Done di Project otomatis
  menutup issue.
- Ada tiga jenis issue: **issue utama** (satu fitur besar, tidak dikerjakan langsung, progresnya naik
  dari sub-issue), **sub-issue** (tugas kecil milik satu orang, inilah yang dikerjakan), dan **issue
  tunggal** (berdiri sendiri, misalnya dokumen A1 sampai A5; label `issue-tunggal`).
- Satu tugas = satu sub-issue atau issue tunggal. Baca deskripsi issue-nya sebelum mengerjakan, dan
  jangan mengerjakan issue yang milik orang lain tanpa diminta pengguna.

Perintah yang bisa dijalankan di terminal (butuh GitHub CLI `gh` yang sudah login):

```
gh issue list --state open --limit 100 --json number,title,assignees,milestone,labels
gh issue list --state closed --limit 100 --json number,title,assignees,milestone
gh issue view NOMOR --comments
gh project item-list 3 --owner Iqbal-cloud-ux --limit 100 --format json
gh api repos/Iqbal-cloud-ux/WebKemahasiswaanFTI_PPSI_Kelompok_14/issues/NOMOR/sub_issues
```

Bila `gh project` menolak akses, minta pengguna menjalankan `gh auth refresh -s read:project`.
Bila `gh` belum ada atau belum login, bilang ke pengguna; jangan menebak status dari ingatan.
Saat melaporkan, ringkas per milestone: apa yang sudah Done, apa yang sedang dikerjakan, apa yang belum
dimulai, dan tugas milik pengguna yang sedang bertanya.

## Tentang proyek

Nama aplikasi: **SILMA** (Sistem Informasi Layanan Mahasiswa FTI Unand). Logo ada di `client/public/`:
`silma-logo.webp` (logo lengkap), `silma-ikon.png` (ikon S, juga untuk sidebar dan kartu), `favicon-silma.png` (favicon).

Platform web untuk mendigitalkan layanan surat akademik di Fakultas Teknologi Informasi (FTI)
Universitas Andalas. Sebelumnya prosesnya terpisah-pisah (Google Form, tanda tangan basah, arsip PDF
di komputer staf, WhatsApp). Sistem ini menyatukan: pengajuan, unggah berkas, verifikasi, pembuatan
surat dari template, persetujuan oleh pejabat penandatangan yang berbeda per jenis surat, kode verifikasi
(QR + hash), arsip, dan unduhan. Penandatangan tiap jenis surat ada di `docs/alur-status.md`
("Penandatangan per jenis surat"); tidak semua surat ditandatangani Dekan.

Jenis layanan (surat):

1. Surat Keterangan Aktif Kuliah, dipecah di sistem menjadi dua layanan: Keperluan Pribadi dan
   Keperluan Orang Tua
2. Surat Keterangan Lulus
3. Surat Keterangan Tidak Menerima Beasiswa
4. Permohonan Penyesuaian UKT (di A1 sampai A3 disebut Penurunan UKT)
5. Pengembalian UKT
6. Pengunduran Diri atau Pindah Mahasiswa
7. Pendaftaran Wisuda Online atau Kliring Fakultas

Syarat dokumen tiap layanan ada di `docs/persyaratan-layanan.md`. Data awal layanan, syarat, template,
dan akun uji (palsu) dibuat lewat `npm run seed` di folder `server/`.

Konteks: tugas kelompok mata kuliah PPSI (Kelompok 14), dosen pengampu Husnil Kamil, M.T.
Dokumen proyek: A1 (proposal), A2 (spesifikasi), A3 (rancangan); A4 dan A5 menyusul.
Prototipe tampilan: Figma "WebKemahasiswaanFTI"
(https://www.figma.com/design/mS37dDPrsYLJraWTbmcdG0/WebKemahasiswaanFTI).

## Teknologi dan struktur folder

Monorepo dengan dua aplikasi terpisah:

```
client/   Frontend: Vite + React (JavaScript, bukan TypeScript)
  src/
    App.jsx                 daftar rute per peran (React Router); jangan menaruh halaman di sini. Portal tiap
                            peran dan /verifikasi dimuat terpisah (React.lazy); CSS tetap diimpor di main.jsx
    main.jsx                titik masuk, BrowserRouter, impor CSS (urutan impor CSS penting)
    pages/auth/             LoginPage.jsx, GantiSandiAwalPage.jsx (wajib ganti kata sandi sementara/awal; mahasiswa juga mengisi email notifikasi) + login.css
    pages/mahasiswa/        MahasiswaPortal.jsx (rute /mahasiswa/... + state bersama) dan satu file per halaman
    pages/staf/             StafPortal.jsx (cek akses + rute /staf/...) dan satu file per halaman,
                            termasuk ManajemenAkunPage.jsx (#131)
    pages/galat/            AksesDitolakPage.jsx (403) dan TidakDitemukanPage.jsx (404)
    pages/pimpinan/         PimpinanPortal.jsx (rute /kepala-seksi/..., /kepala-kantor/..., /wakil-dekan/..., /wakil-dekan-2/...): antrean paraf
                            atau tanda tangan menurut rantai surat,
                            detail pemeriksaan, riwayat pengesahan + pimpinan.css (juga dipakai halaman Dekan)
    pages/dekan/            DekanPortal.jsx (rute /dekan/...): beranda, antrean keputusan, tinjau surat,
                            riwayat keputusan, log aktivitas (khusus Dekan), Manajemen Akun staf dan pejabat
                            (AkunPejabatPage.jsx, /dekan/akun; juga dipakai admin di portal pimpinan)
    pages/verifikasi/       VerifikasiSuratPage.jsx: halaman publik /verifikasi (tanpa login)
    pages/PeranBelumTersediaPage.jsx  cadangan untuk peran yang tidak dikenal
    layouts/                StudentLayout.jsx, StaffLayout.jsx, PimpinanLayout.jsx (sidebar + bar atas) + portal.css
    hooks/useSession.js     login, logout, perpanjangan, pemeriksaan sesi tiap menit, dan sinkron antar-tab
    hooks/useDataServer.js  ambil data dari server: { status: memuat|siap|galat, data, pesan } + muat ulang
    hooks/usePesanOtomatis.js  menutup pesan berhasil setelah beberapa detik
    services/api.js         semua fetch ke server (tambahkan endpoint baru di sini); bacaHasil() membaca respons
                            dan mengakhiri sesi bila server menjawab 401
    utils/                  roles.js (peran), statusPengajuan.js (label/warna status), berkas.js (aturan unggah),
                            semester.js, nim.js (struktur NIM), isian.js, validasiForm.js, fotoProfil.js
    styles/dasar.css        gaya dasar elemen HTML
    components/             komponen bersama: PenjagaPeran.jsx (belum login -> Login, peran lain -> 403),
                            ErrorBoundary.jsx (penangkap galat tampilan), KartuPesan.jsx, InputIsian.jsx,
                            PratinjauBerkas.jsx (pop-up berkas lewat /api/berkas/:id),
                            PdfSematan.jsx (PDF langsung di halaman, diambil dengan token)
  vite.config.js  eslint.config.js  index.html  package.json
server/   Backend: Node.js + Express (REST API)
  src/
    config/db.js            koneksi database
    controllers/            logika penanganan request: auth, akun, berkas, dekan, draf, layanan, log,
                            notifikasi, paraf, pengajuan, profil, rekap, surat, verifikasi
    middlewares/            authMiddleware.js (token + versi token + status akun + peran), loginLimiter.js,
                            pembatasLaju.js (batas permintaan publik per IP),
                            unggahBerkas.js (terima berkas PDF/JPG/PNG maks 5 MB)
    models/                 akses data (user, log, layanan, pengajuan, notifikasi)
    routes/                 definisi endpoint, didaftarkan di app.js
    services/               logika bisnis; statusService.js = satu-satunya tempat mengubah
                            pengajuan.status (riwayat + notifikasi + log dalam satu transaksi);
                            emailService.js = antrean dan pengiriman email notifikasi (Nodemailer)
    utils/                  responseHandler.js (format respons), galat.js (GalatAplikasi),
                            transaksi.js (denganTransaksi), semester.js, token.js (buat token login),
                            statusStudi.js (status akun mahasiswa), nim.js, nomorSurat.js, templateSurat.js,
                            rantaiPersetujuan.js (rantai paraf dan penandatangan per surat), formulirLampiran.js
                            (formulir permohonan Pengunduran Diri), gabungPdf.js
    app.js                  konfigurasi Express (rute, CORS, penanganan galat JSON)
  test/                     tes unit dengan database tiruan: npm test
  database/schema.sql       struktur tabel (tanpa data), diimpor lewat phpMyAdmin
  database/migrations/      perubahan skema bernomor urut (001_..., 002_...)
  database/migrasi.js       npm run migrasi: schema.sql bila database kosong, lalu migrasi yang belum tercatat di tabel
                            riwayat_migrasi (12 Desember 2026); migrasi baru wajib aman dijalankan ulang
  database/seed.js          data awal dan akun uji palsu (npm run seed)
  database/buatDekan.js     akun Dekan baru atau atur ulang kata sandi Dekan (npm run buat-dekan); hanya satu Dekan aktif
  database/dataAwal.js      data awal produksi (12 Desember 2026): npm run data-awal membuat 8 layanan, syarat, dan template
                            resmi (5 aktif, 3 nonaktif) tanpa akun uji dan tanpa akun mahasiswa; akun pejabat dan Staf Akademik
                            disalin dari komputer pengembangan lewat npm run data-awal:ekspor ke server/data-awal/pejabat.json
                            (diabaikan Git; berisi hash kata sandi), lalu dipindahkan ke server secara manual seperti .env
  database/cadangan.js      cadangan dan pemulihan database + uploads/ (npm run cadangan, cadangan:daftar, pulihkan);
                            hasilnya di server/cadangan/ (diabaikan Git, memuat data pribadi). Cadangan harian otomatis
                            (src/services/cadanganHarianService.js, CADANGAN_JAM di .env) menyimpan 7 cadangan harian
                            terakhir (keputusan pengguna 9 Desember 2026); cadangan manual tidak dihapus otomatis
                            Berkas uploads disalin bertahap (12 Desember 2026) ke gudang bersama server/cadangan/berkas/
                            (nama = SHA-256 isi; berkas yang sudah ada tidak disalin lagi); manifest tiap cadangan mencatat
                            daftar berkasnya. Berkas gudang yang tak dirujuk cadangan mana pun dibersihkan setelah rotasi harian
  database/templateResmi.js template surat mengikuti contoh resmi FTI (npm run template:resmi)
  uploads/letters/          surat hasil generate (PDF)
  uploads/requirements/     berkas persyaratan dari mahasiswa
  index.js  .env  package.json
```

- Database: **MySQL/MariaDB** (XAMPP). Detail tabel di `docs/data.md`. Nilai `users.role`:
  `mahasiswa`, `staf`, `kakor` (Kepala Kantor), `wadek1` (Wakil Dekan 1), `dekan`, dan `kasi`
  (Kepala Seksi Umum & Akademik, ditambahkan di migrasi 009), dan `wadek2` (Wakil Dekan II, migrasi 015; disiapkan
  untuk jaga-jaga, baru terpakai bila Dekan membuat akunnya).
- Autentikasi: login dengan NIM/email dan kata sandi; sandi disimpan dalam bentuk hash bcrypt. Token JWT
  (`server/src/utils/token.js`, masa `JWT_EXPIRES_IN`, bawaan 30 menit) disimpan di `localStorage`; selama pengguna
  aktif, client memperpanjangnya lewat `POST /api/auth/refresh` (`client/src/hooks/useSession.js`), dan sesi
  berakhir setelah 30 menit tidak aktif. Logout dan ganti kata sandi mencabut semua token akun lewat
  `users.versi_token` (migrasi 008).
- Library tambahan (CSS framework, pembuat PDF, pembuat QR, dll.): cek `client/package.json` dan
  `server/package.json` sebelum menambah library baru. Jangan menambah dependensi tanpa alasan jelas.
- Semua fitur utama sudah ada dan proyek berada di tahap UAT dan rilis. Lihat isi `client/src` dan
  `server/src` yang sebenarnya sebelum menambah file, karena strukturnya bisa berbeda dari ringkasan di sini.
  Jalankan perintah lewat skrip di `package.json` masing-masing.

## Menjalankan di komputer lokal

1. Di `server/`: salin `.env.example` menjadi `.env`, lalu isi nilainya (nilai rahasia diminta ke ketua
   kelompok lewat chat pribadi, jangan ditulis di kode atau chat publik).
2. Database MySQL berjalan lokal lewat XAMPP (phpMyAdmin); buat database sesuai `DB_NAME` di `.env`.
3. `npm install` di `server/` dan di `client/`, lalu jalankan keduanya sesuai skrip di `package.json`.

## Peran pengguna

Penandatangan surat berbeda per jenis surat (keputusan rancangan 6 Desember 2026, mengikuti lima contoh
surat resmi FTI). Tabel di bawah sudah dijalankan kode (6 Desember 2026). Alur lama (paraf Kepala Kantor,
paraf Wakil Dekan 1, lalu keputusan Dekan untuk semua surat) hanya tersisa sebagai cadangan untuk draf yang
disimpan sebelum migrasi 009 (salinan penanda tangan tanpa peran; lihat `docs/alur-status.md`).

| Peran                                                  | Yang boleh dilakukan (ringkas)                                                                                                                                                                                                                |
| ------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Mahasiswa                                              | Mengajukan layanan, unggah berkas, memantau status, perbaiki dan ajukan ulang, unduh surat miliknya, kelola profil. Juga **penandatangan** dokumennya sendiri: Pernyataan Tidak Menerima Beasiswa (bermeterai) dan formulir permohonan Pengunduran Diri, lewat cetak, tanda tangan basah, pindai, unggah |
| Staf Akademik (juga bertindak sebagai admin)           | Verifikasi berkas, susun draf surat dari template, kelola jenis layanan, template, dan penanda tangan per layanan, arsip, rekap dan laporan                                                                                                  |
| Kepala Seksi Umum & Akademik (peran `kasi`)            | Menandatangani Surat Keterangan Aktif Kuliah Keperluan Orang Tua a.n. Wakil Dekan I (tanpa paraf), atau kembalikan; kelola Pengaturan TTE miliknya; admin Manajemen Akun pejabat (11 Desember 2026, `server/src/config/aksesAkunPejabat.js`): tambah, aktif/nonaktif, reset sandi; tidak untuk akun Dekan dan akun sendiri |
| Kepala Kantor (Kepala Kantor Sekretariat)              | Menandatangani Surat Keterangan Aktif Kuliah Keperluan Pribadi a.n. Wakil Dekan I; memaraf surat yang ditandatangani Wakil Dekan I atau Dekan; kembalikan dengan catatan; kelola Pengaturan TTE miliknya                                   |
| Wakil Dekan (Wakil Dekan 1)                            | Menandatangani surat Pengunduran Diri a.n. Dekan; "Mengetahui" Pernyataan Tidak Menerima Beasiswa; memaraf surat yang ditandatangani Dekan; kembalikan dengan catatan; kelola Pengaturan TTE miliknya                                     |
| Wakil Dekan II (peran `wadek2`, opsional)              | Belum ada surat yang ditandatanganinya; bila Staf Akademik menunjuknya sebagai penanda tangan sebuah layanan: menandatangani setelah paraf Kepala Kantor, atau kembalikan/tolak; tidak memaraf surat Dekan; kelola Pengaturan TTE miliknya |
| Dekan                                                  | Menandatangani langsung surat tertentu (dari contoh resmi: Surat Keterangan Lulus) setelah paraf Kepala Kantor dan Wakil Dekan I, atau kembalikan/tolak; satu-satunya yang membaca Log Aktivitas; kelola Pengaturan TTE miliknya; kelola akun Staf Akademik, kasi, kakor, wadek1, dan wadek2 (tambah, ubah data, aktif/nonaktif, reset sandi, hapus akun yang belum pernah dipakai; peran tetap) |

Delegasi wewenang sementara (11 Desember 2026, migrasi 016, `server/src/services/delegasiService.js`): pejabat yang
dinas luar atau cuti menunjuk bawahannya (termasuk Staf Akademik) sebagai Plh. untuk memproses antrean suratnya tanpa
memberikan akun; aturan lengkap di `docs/alur-status.md`.

Aturan paraf (6 Desember 2026): surat diparaf berurutan oleh pejabat dalam rantai Kepala Kantor -> Wakil
Dekan I -> Dekan yang berada di bawah penandatangannya, lalu ditandatangani penandatangan. Kepala Seksi Umum
& Akademik tidak masuk rantai paraf. Wakil Dekan II (9 Desember 2026) juga di luar rantai: suratnya hanya diparaf
Kepala Kantor. Hanya penandatangan yang boleh menolak; pemaraf hanya
memaraf atau mengembalikan. Penandatangan Permohonan Penyesuaian UKT, Pengembalian UKT, dan Pendaftaran
Wisuda/Kliring Fakultas belum punya contoh surat: `[BELUM FINAL]`, diatur Staf Akademik per layanan. Nama dan
NIP pejabat disimpan sebagai data di aplikasi (tabel `penanda_tangan`), tidak ditulis di kode atau dokumen.

Aturan akses: setiap pengguna hanya melihat dan mengubah data sesuai perannya (RBAC). Mahasiswa A
tidak boleh melihat pengajuan, berkas, atau surat Mahasiswa B, baik lewat menu maupun URL langsung.
Pejabat (kasi, kakor, wadek1, wadek2, dekan) hanya boleh membuka pengajuan yang suratnya ada di rantai
persetujuan mereka: sedang menunggu perannya, atau perannya pernah memaraf, menyetujui, mengembalikan, atau
menolak surat itu (keputusan 7 Desember 2026, `server/src/services/aksesPimpinanService.js`). Staf Akademik
boleh membuka semua pengajuan.
Pengguna tanpa login selalu diarahkan ke halaman login. Penolakan akses memakai HTTP 403.

## Aturan penting yang tidak boleh dilanggar

1. **Berkas unggahan:** hanya PDF, JPG, PNG; maksimal 5 MB per berkas; tolak yang lain dengan pesan
   yang jelas; berkas tidak boleh dieksekusi server. Berkas persyaratan memuat data sensitif
   (misalnya data gaji/tunjangan orang tua, nomor BPJS): jangan disajikan sebagai file statis
   publik; unduhan harus melewati pemeriksaan hak akses, dan pembukaan berkas dicatat di log.
2. **Status pengajuan** hanya boleh berpindah mengikuti aturan di `docs/alur-status.md`. Setiap
   perpindahan wajib mencatat satu baris `Riwayat_Status` dan memicu `Notifikasi` ke mahasiswa.
3. **Kode verifikasi surat:** setelah pejabat penandatangan surat itu menyetujui (bukan selalu Dekan;
   lihat `docs/alur-status.md`), sistem menghitung hash SHA-256 isi surat,
   membuat QR yang memuat nomor surat dan hash, lalu menempelkannya di PDF final. Halaman verifikasi
   publik (tanpa login) memeriksa keaslian surat dan hanya menampilkan nomor, jenis, tanggal, dan
   status, tanpa data pribadi berlebih.
4. **Jangan menyatakan surat "bertanda tangan elektronik tersertifikasi" atau "berkekuatan hukum"**
   di teks mana pun, kecuali FTI/Unand sudah mengonfirmasi mekanismenya. Sebelum itu, tampilkan
   sebagai "persetujuan elektronik beserta kode verifikasi". Ini berlaku juga untuk "Mengetahui"
   Wakil Dekan I pada Pernyataan Tidak Menerima Beasiswa (usulan kalimat: "Diketahui melalui persetujuan
   elektronik beserta kode verifikasi."). QR ditempel di bagian tanda tangan pejabat penandatangan. Ada dua
   jenis TTE: _Internal Engine FTI_ (dibuat sistem ini sendiri: hash, QR, halaman verifikasi; inilah yang
   dipakai setiap surat sekarang) dan _External BSrE API_ (TTE resmi, integrasinya belum dibuat). Keputusan
   pengguna 9 Desember 2026: Internal Engine FTI dipakai sampai pejabat (misalnya Dekan) punya TTE resmi
   BSrE; setelah itu barulah API BSrE diintegrasikan untuk pejabat tersebut. Larangan menyebut surat
   "tersertifikasi" atau "berkekuatan hukum" tetap berlaku selama surat disahkan Internal Engine FTI. Setiap
   pejabat penandatangan (kasi, kakor, wadek1, wadek2, dekan) mengelola Pengaturan TTE miliknya sendiri (migrasi
   010); log penerbitan mencatat pengaturan penandatangan tanpa menolak penerbitan. Kunci rahasia penyedia
   disimpan terenkripsi dan tidak pernah ditampilkan kembali. Tanda tangan dan stempel asli dari surat
   contoh tidak boleh disalin ke repositori.
5. **Log aktivitas tidak bisa diubah atau dihapus** lewat antarmuka pengguna (login, pembukaan
   dokumen, paraf, keputusan, penerbitan, unduhan surat, perubahan pengaturan TTE).
6. **Performa (target):** halaman utama dimuat 3 detik atau kurang pada 95% permintaan (50 pengguna
   bersamaan); pembuatan PDF dan hash surat 10 detik atau kurang; bila gagal, data pengajuan tidak
   hilang dan pengguna mendapat pesan.
7. **Responsif:** fungsi utama (pengajuan, pantau status, unduh surat) harus berfungsi dari lebar
   layar 360 px sampai desktop tanpa gulir horizontal.

## Konvensi

- Nama entitas, tabel, dan istilah domain memakai bahasa Indonesia sesuai ERD (`pengajuan`,
  `jenis_layanan`, `riwayat_status`, dan seterusnya). Teks antarmuka berbahasa Indonesia.
- Respons API lewat `server/src/utils/responseHandler.js`. Autentikasi dan otorisasi lewat
  `middlewares/authMiddleware.js` (perluas untuk pembatasan per peran).
- Pesan kesalahan untuk pengguna harus jelas dan menyebut apa yang kurang (misalnya dokumen
  persyaratan mana yang belum diunggah).

## Peta dokumentasi

- `docs/alur-layar.md`: layar demi layar per peran, tombol, dan tujuan perpindahannya.
- `docs/alur-status.md`: penandatangan per jenis surat, status pengajuan, aturan perpindahan, siapa yang
  boleh, efek samping, alur khusus Pernyataan Beasiswa dan Pengunduran Diri, pola nomor surat.
- `docs/data.md`: tabel database, kolom, dan relasi.
- `docs/persyaratan-layanan.md`: tujuh layanan (delapan jenis layanan di sistem) dan dokumen yang
  diwajibkan untuk tiap layanan.

## Yang belum diputuskan (tanyakan sebelum mengerjakan)

- Syarat sewa baju wisuda (belum ada sumbernya), dan cara menangani pindah mahasiswa.
- Masa retensi arsip. (Mekanisme TTE sudah diputuskan 9 Desember 2026: Internal Engine FTI sampai pejabat
  punya TTE resmi BSrE, lalu API BSrE diintegrasikan; rincian integrasi API menunggu akses resmi BSrE.)
- Status "S1 reguler" untuk Permohonan Penyesuaian UKT belum disimpan di database (saat ini hanya
  jenjang S1 yang diperiksa).
- Penandatangan per jenis surat (rincian di `docs/alur-status.md`). Keputusan 12 Desember 2026: Penyesuaian UKT,
  Pengembalian UKT, dan Kliring/Wisuda dirilis nonaktif; FTI mengatur dan mengaktifkannya sendiri lewat Staf Akademik.
  Masih terbuka: penandatangan layanan
  Penyesuaian UKT, Pengembalian UKT, dan Kliring/Wisuda (belum ada contoh); kalimat "Mengetahui" di surat terbit (usulan); pindah mahasiswa lewat alasan di formulir Pengunduran Diri (usulan); dan arti
  kode pada nomor surat.
  Sudah diputuskan (6 Desember 2026): Kepala Kantor = Kepala Kantor Sekretariat; peran baru `kasi` (Kepala
  Seksi Umum & Akademik, migrasi 009) di luar rantai paraf; hanya penandatangan yang boleh menolak; satu status tunggu per peran
  (tambah `pending_kasi`); paraf berurutan sampai sebelum penandatangan; Log Aktivitas tetap khusus Dekan;
  Pengaturan TTE milik setiap pejabat penandatangan; tanda tangan mahasiswa lewat cetak, tanda tangan basah,
  (meterai), pindai, unggah; QR di bagian tanda tangan pejabat, dan posisinya bisa digeser pejabat
  penandatangan di pratinjau sebelum menyetujui; formulir permohonan Pengunduran Diri disediakan sistem
  (semua kolom diisi mahasiswa, pilihan alasan sama persis dengan formulir resmi) dan digabung ke PDF final
  sebagai lampiran; penutup Pernyataan Beasiswa memakai "surat pernyataan" (bukan "surat rekomendasi");
  pola nomor surat dari contoh resmi dipakai sekarang. Sudah diputuskan (9 Desember 2026): baris "Tanggal" di Surat
  Keterangan Lulus = tanggal lulus ujian sarjana (sidang atau ujian komprehensif), bukan tanggal yudisium.
  Folder `template-resmi/` (contoh surat resmi dan formulir permohonan Pengunduran Diri) sengaja tidak masuk
  Git; jangan menyalin isinya (nama, NIP, tanda tangan, stempel, data mahasiswa) ke file yang dilacak Git.
Sudah diputuskan (24 November 2026): pemetaan status di `docs/alur-status.md` (ENUM database ke label
antarmuka) dan penyimpanan status draf di `surat_resmi.status_draf` (migrasi 002).
Pembuat PDF memakai **PDFKit** (pembuat QR: `qrcode`).
Penomoran surat (25 November 2026): format nomor diatur Staf Akademik per jenis layanan (penanda `{urut}`,
`{tahun}`, `{bulan}`). Nomor urut (7 Desember 2026, migrasi 011, menggantikan satu urutan bersama dari
migrasi 005): setiap jenis layanan punya urutan sendiri, mulai dari 1 setiap tahun; format nomor tiap layanan
harus berbeda. Layanan baru (7 Desember 2026, migrasi 012) dibuat nonaktif dan baru bisa diaktifkan setelah
template suratnya disimpan staf.
Email notifikasi (8 Desember 2026, migrasi 014, `server/src/services/emailService.js`, Nodemailer): status Selesai,
Perlu Perbaikan, dan Ditolak juga dikirim lewat email, hanya ke `users.email_notifikasi` (email pribadi mahasiswa,
wajib diisi dan tidak bisa dikosongkan), tidak pernah ke email resmi Unand. Isi minimal (layanan, nomor referensi,
status, tautan masuk). Antrean `kiriman_email`; gagal kirim tidak membatalkan perubahan status. Pengaturan
`EMAIL_MODE` (kosong/ethereal/smtp) dan `SMTP_*` hanya di `server/.env`; alamat dan App Password akun pengirim
tidak boleh ditulis di kode atau dokumen. Akun uji seed tidak boleh dikirimi email sungguhan.
Status akun mahasiswa (27 November 2026, migrasi 007): akun ditutup otomatis 30 hari setelah lulus
(tanggal lulus terisi saat Surat Keterangan Lulus terbit, atau diisi staf) atau bila masa studi melewati
14 semester tanpa perpanjangan (cuti). Mahasiswa yang masih aktif kuliah tidak boleh dinonaktifkan. NIM S1 FTI 10
digit (8 Desember 2026): digit 1-2 tahun masuk, digit 3 jenjang (1 = S1), digit 4-5 fakultas (15), digit 6 program
studi (1 = Teknik Komputer, 2 = Sistem Informasi, 3 = Informatika); digit 7-10 tidak dipakai (arti digit ke-7
[BELUM FINAL]). Akun mahasiswa hanya untuk NIM `^\d{2}115[123]\d{4}$` dengan email `NIM_nama@student.unand.ac.id`
(NIM sama); email staf dan pejabat wajib berdomain `unand.ac.id` atau subdomainnya (misalnya `it.unand.ac.id`, `fti.unand.ac.id`), kecuali `student.unand.ac.id` (10 Desember 2026: pejabat bisa dari fakultas lain). Semua pintu akun
memakai `server/src/utils/identitasAkun.js`. Kepemilikan email tidak diverifikasi. Rincian di `docs/data.md`.
QR surat berisi tautan ke halaman `/verifikasi` (ALAMAT_VERIFIKASI di `server/.env`).
Sesi dan kata sandi (27 November 2026, migrasi 008): logout dan ganti kata sandi mencabut semua token akun
(`users.versi_token`); lupa kata sandi ditangani Staf Akademik lewat Reset Sandi di Manajemen Akun (kata sandi
sementara wajib diganti saat login). Tidak ada reset kata sandi lewat email (keputusan pengguna 9 Desember 2026):
mahasiswa yang lupa kata sandi datang langsung ke fakultas (Staf Akademik).
Impor akun mahasiswa (1 Desember 2026): Staf Akademik mengunduh dan mengunggah template Excel `.xlsx` dari
Manajemen Akun. Baris tidak valid atau duplikat dilewati; program studi otomatis dipetakan dari digit ke-6
NIM (1 = Teknik Komputer, 2 = Sistem Informasi, 3 = Informatika). Kata sandi awal akun hasil impor = NIM
(8 Desember 2026, migrasi 013; risiko diterima pengguna), berlaku 7 hari, dan wajib diganti saat login pertama
bersama email notifikasi (email pribadi mahasiswa untuk pemberitahuan). Tambah satu-satu dan Reset Sandi tetap acak.
