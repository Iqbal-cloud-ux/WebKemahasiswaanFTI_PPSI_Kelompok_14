# Persyaratan layanan

Sumber: halaman resmi FTI Unand "Syarat Pengurusan Dokumen"
(https://fti.unand.ac.id/en/form-layanan/syarat-pengurusan-dokumen.html), dibaca pada 24 November 2026.
Isinya dirangkum dengan kata-kata sendiri. Bila FTI mengubah aturan, perbarui file ini.

Ada **7 layanan** dalam lingkup proyek saat ini. Layanan 1 dipecah menjadi dua jenis layanan di sistem
(1a dan 1b), sehingga tabel `jenis_layanan` berisi **8 baris**. Layanan lain di halaman itu (Berhenti Studi
Sementara, Legalisir Ijazah dan Transkrip, Transkrip Translate) **tidak dikerjakan**. Nama layanan di bawah
dipakai sebagai nilai `jenis_layanan.nama_layanan`; kode di dalam tanda kurung siku dipakai sebagai
`jenis_layanan.kode_layanan`.

## Keputusan tim (24 November 2026)

- **Semua surat dibuat oleh sistem** dari template, dengan data diambil dari profil mahasiswa dan isian
  pengajuan. Ini berlaku juga untuk formulir dan surat permohonan yang di aturan lama harus diunduh,
  diisi, atau diketik sendiri oleh mahasiswa. Yang diunggah mahasiswa hanya **berkas pendukung**.
- **Berkas pendukung cukup diunggah** dalam bentuk salinan digital (PDF, JPG, PNG; maksimal 5 MB). Aslinya
  tidak perlu diserahkan langsung. Ini juga berlaku untuk dokumen yang di aturan resmi disebut "asli",
  misalnya bukti pembayaran UKT.
- **Sewa baju wisuda tidak dikerjakan sekarang.** Syaratnya tidak ada di halaman resmi, dan tidak boleh
  diisi dengan tebakan. Layanan nomor 7 hanya mencakup pendaftaran wisuda dan kliring fakultas.

## Penandatangan per jenis surat (6 Desember 2026)

Surat tidak selalu ditandatangani Dekan. Penandatangan, tulisan "a.n.", dan jenis tanda tangan
(menandatangani atau "Mengetahui") ditentukan per layanan, mengikuti lima contoh surat resmi FTI. Tabel
lengkap dan alur persetujuannya ada di `docs/alur-status.md` (bagian "Penandatangan per jenis surat").
Ringkasnya: Aktif Kuliah Pribadi oleh Kepala Kantor Sekretariat a.n. Wakil Dekan I; Aktif Kuliah Orang Tua
oleh Kepala Seksi Umum & Akademik a.n. Wakil Dekan I; Surat Keterangan Lulus oleh Dekan langsung; Pernyataan
Tidak Menerima Beasiswa oleh mahasiswa sendiri (bermeterai) dengan Wakil Dekan I "Mengetahui"; Pengunduran
Diri oleh Wakil Dekan I a.n. Dekan. Layanan 4, 5, dan 7 belum punya contoh surat, jadi penandatangannya
`[BELUM FINAL]` dan diatur Staf Akademik. Paraf hanya dilakukan pejabat di bawah penandatangan, dalam rantai
Kepala Kantor, Wakil Dekan I, lalu Dekan (keputusan 6 Desember 2026). Aturan ini sudah dijalankan kode
(6 Desember 2026); alur lama (paraf Kepala Kantor, paraf Wakil Dekan 1, keputusan Dekan untuk semua surat)
tidak dipakai lagi.

## 1. Surat Keterangan Aktif Kuliah

Persyaratan berbeda menurut keperluan. Agar tidak membingungkan mahasiswa, layanan ini dipecah menjadi
dua jenis layanan terpisah (keputusan tim, 24 November 2026). Surat dibuat sistem.

### 1a. Surat Keterangan Aktif Kuliah (Keperluan Pribadi) [AKTIF-PRIBADI]

Untuk keperluan mahasiswa sendiri, misalnya beasiswa.
- KRS semester berjalan yang sudah ditandatangani Pembimbing Akademik (wajib).

Template surat mengikuti contoh surat resmi FTI (25 November 2026): "Surat Keterangan" yang ditandatangani
Kepala Kantor Sekretariat atas nama Wakil Dekan I. Keperluan diisi mahasiswa dan dicetak pada kalimat
"Surat aktif ini sebagai persyaratan ...".

### 1b. Surat Keterangan Aktif Kuliah (Keperluan Orang Tua) [AKTIF-ORTU]

Untuk keperluan orang tua, misalnya tunjangan, Taspen, atau BPJS.
- KRS semester berjalan yang sudah ditandatangani Pembimbing Akademik (wajib).
- SK terbaru orang tua. Di sistem ditandai tidak wajib, karena hanya diperlukan bila orang tua berstatus
  PNS; staf memeriksanya saat verifikasi.

Template surat mengikuti contoh surat resmi FTI (25 November 2026): "Surat Keterangan" yang ditandatangani
Kepala Seksi Umum & Akademik atas nama Wakil Dekan I. Keperluan tetap "Untuk Mendapatkan Tunjangan
Anak/Taspen/BPJS", jadi kolom Keperluan tidak ditampilkan ke mahasiswa. Mahasiswa mengisi data orang tua/wali
(nama, NIP/NRV/NOPEN, pangkat/golongan/jabatan, unit kerja, instansi induk). Semua kolom wajib;
NIP/NRV/NOPEN hanya boleh berisi angka. Staf memeriksa data itu terhadap dokumen pendukung dan mengoreksinya lewat isi draf bila perlu.

## 2. Surat Keterangan Lulus [KET-LULUS]

Dokumen yang diunggah:
- Surat pengantar dari departemen yang menyatakan mahasiswa sudah lulus sidang atau ujian komprehensif.
- Bukti kliring fakultas sudah selesai dan bukti terdaftar di wisuda.unand.ac.id.
- Pas foto 3x4 (hanya JPG/PNG, karena ditempel ke surat; keputusan 25 November 2026).

Template surat mengikuti contoh surat resmi FTI (25 November 2026), ditandatangani **Dekan langsung**
(tanpa "a.n."), dengan nama kementerian terbaru di kop (contoh resmi berasal dari tahun 2024 dan masih memakai
nama kementerian lama). Mahasiswa mengisi tempat dan tanggal lahir, alamat, ujian sarjana yang diluluskan
(gelar), tanggal lulus, jumlah SKS, IPK, predikat lulus, dan periode wisuda yang akan diikuti; staf memeriksanya
terhadap dokumen pendukung. Periode wisuda (wisuda ke berapa, dicetak "Wisuda V Universitas Andalas") diisi
mahasiswa dengan angka Romawi sejak 12 Desember 2026 (keputusan pengguna; dulu diisi staf di isi draf); staf cukup
mencocokkannya dengan bukti terdaftar di wisuda.unand.ac.id dan bisa mengoreksinya di isi draf bila salah. Baris "Tanggal" di contoh resmi berada di bawah
"lulus ujian Sarjana", jadi artinya **tanggal lulus ujian sarjana**, yaitu tanggal lulus sidang atau ujian
komprehensif. Ini bukan tanggal yudisium, karena yudisium hanya pengumuman kelulusan menjelang wisuda (keputusan
pengguna, 9 Desember 2026; menggantikan dugaan sebelumnya bahwa ini tanggal yudisium). Tanggal ini diisi mahasiswa
sendiri dan disimpan sebagai `tanggal_lulus`. Label isiannya "Tanggal lulus ujian sarjana (sidang/ujian
komprehensif)".

Surat dibuat sistem. `[BELUM FINAL]` Apakah sistem memeriksa kliring otomatis (misalnya dari pengajuan
layanan nomor 7 yang berstatus Selesai) atau hanya mengandalkan bukti yang diunggah.

## 3. Surat Keterangan Tidak Menerima Beasiswa [TIDAK-BEASISWA]

- **Koreksi 6 Desember 2026:** surat ini adalah **pernyataan mahasiswa sendiri** ("Surat Pernyataan Tidak
  Sedang Menerima Beasiswa dari Sumber Lain"). Yang menandatangani adalah mahasiswa di kolom kanan ("Yang
  Menyatakan", di atas meterai Rp10.000), dan **Wakil Dekan I "Mengetahui"** di kolom kiri. Surat ini **tidak**
  ditandatangani Dekan dan **tidak** ditandatangani bagian akademik. Keputusan 26 November 2026 di bawah (alur
  paraf Kepala Kantor, Wakil Dekan I, lalu keputusan Dekan) **tidak berlaku lagi**. Alur yang berlaku (sudah
  dijalankan kode, 6 Desember 2026) ada di `docs/alur-status.md` bagian "Alur khusus: Surat Pernyataan Tidak
  Sedang Menerima Beasiswa": paraf Kepala Kantor (aturan paraf berurutan), lalu Wakil Dekan I "Mengetahui",
  dengan QR di bagian "Mengetahui".
- Cara tanda tangan dan meterai mahasiswa (keputusan 6 Desember 2026): **cetak, tempel meterai, tanda tangan
  basah, pindai, unggah PDF** (pilihan A; sama dengan yang sudah berjalan).
- Kalimat penutup (keputusan 6 Desember 2026): contoh resmi memuat kalimat penutup kedua "Demikian surat
  rekomendasi ini dibuat untuk dapat digunakan sebagaimana mestinya." Di formulir sistem, kata "rekomendasi"
  diganti menjadi "pernyataan": "Demikian surat pernyataan ini dibuat untuk dapat digunakan sebagaimana
  mestinya." Bagian lain tetap mengikuti contoh resmi. Template sudah diubah (lihat butir berikut).
- Posisi QR "Mengetahui" diatur Wakil Dekan I di pratinjau pindaian sebelum menyetujui, agar tidak miring atau
  salah tempat (keputusan 6 Desember 2026; sudah dibuat). Kalimat penutup "surat pernyataan" sudah diubah di
  `server/database/templateResmi.js`; database yang sudah berjalan memperbaruinya dengan
  `npm run template:resmi -- TIDAK-BEASISWA`.
- Keputusan 25 November 2026 (mengganti keputusan 24 November untuk layanan ini): surat ini adalah pernyataan
  mahasiswa yang harus bermeterai dan bertanda tangan basah, jadi sistem membuat **formulir** dari template
  (sudah terisi nama, NIM, jurusan, alamat rumah, nomor HP, dan nama beasiswa). Mahasiswa mengunduhnya di
  formulir pengajuan, mencetak, menempel meterai Rp10.000, menandatangani, memindai, lalu mengunggahnya.
- Dokumen yang diunggah: surat pernyataan bermeterai yang sudah ditandatangani (hasil pindai), **wajib PDF**.
  Staf memeriksa isi dan kejelasan pindaian; bila belum sesuai, minta perbaikan. Setelah itu alur berlanjut
  sampai Wakil Dekan I "Mengetahui". PDF hasil akhir mempertahankan pindaian asli, dan QR beserta kalimat
  "Diketahui melalui persetujuan elektronik beserta kode verifikasi." dan sidik jari SHA-256 ditempel di
  kolom "Mengetahui" (memakai library pdf-lib). Halaman verifikasi terpisah di akhir (#95) hanya ada pada surat
  yang terbit sebelum 6 Desember 2026.
- Keperluan tetap "Persyaratan pengajuan beasiswa"; nama beasiswa diisi mahasiswa.
- Keputusan 26 November 2026 (alurnya diganti oleh koreksi 6 Desember 2026 di atas; bagian lain tetap
  berlaku): setelah staf memverifikasi pindaian, alurnya seperti biasa (draf, paraf Kepala
  Kantor dan Wakil Dekan I, keputusan Dekan). PDF draf yang dilihat staf dan pimpinan adalah pindaian unggahan
  mahasiswa; isi draf tidak disunting. Surat **tidak bernomor**, mengikuti contoh resmi. Kalimat penutup
  disalin dari contoh resmi, kecuali kata "rekomendasi" yang diganti "pernyataan" (6 Desember 2026, lihat di atas).
- Catatan: di dokumen A1 sampai A3 layanan ini bernama "Surat Keterangan Beasiswa". Nama di sistem
  mengikuti halaman resmi FTI.

## 4. Permohonan Penyesuaian UKT [PENYESUAIAN-UKT]

(Di dokumen A1 sampai A3 disebut "Penurunan UKT".)

Syarat peserta (sistem memeriksanya sebelum pengajuan dikirim):
- Mahasiswa S1 reguler.
- Aktif kuliah mulai semester 3.
- Hanya boleh sekali selama masa studi.

Cara sistem memeriksa: jenjang dan angkatan diambil dari `users.jenjang` dan `users.angkatan`
(migrasi 003). Semester dihitung dari angkatan: semester ganjil dianggap mulai Agustus. "Hanya sekali"
berarti mahasiswa belum punya pengajuan layanan ini yang statusnya selain `ditolak`. `[BELUM FINAL]`
Status "reguler" belum disimpan di database; saat ini yang diperiksa hanya jenjang S1.

Dokumen yang diunggah:
1. Surat keterangan masih kuliah. `[USULAN]` Dapat diambil dari Surat Keterangan Aktif Kuliah yang
   diterbitkan sistem (layanan nomor 1).
2. Surat keterangan penghasilan orang tua, atau surat keterangan tidak mampu dari lurah.
3. Fotokopi KTP orang tua atau wali.
4. Fotokopi Kartu Keluarga.
5. Fotokopi tagihan listrik 2 bulan terakhir.
6. Foto rumah dari depan, belakang, dan dalam, masing-masing 2 lembar.

Berkas ini berisi data sensitif: unduhannya wajib lewat pemeriksaan hak akses dan pembukaannya dicatat di log.
Cara pengajuan di aturan lama (diserahkan langsung, lewat pos, atau lewat email) digantikan oleh sistem.

## 5. Pengembalian UKT [PENGEMBALIAN-UKT]

- Surat permohonan kepada Wakil Dekan II dibuat sistem dari template. Wakil Dekan II hanya tujuan di teks
  surat. Keputusan tim 24 November 2026 menetapkan alur paraf Kepala Kantor, Wakil Dekan 1, lalu Dekan;
  sejak 6 Desember 2026 penandatangan dan alur persetujuan layanan ini `[BELUM FINAL]` (belum ada contoh
  surat resmi) dan diatur Staf Akademik. Template sekarang hanya contoh: isinya surat dari mahasiswa, tetapi
  kakinya memuat blok tanda tangan pejabat yang ditunjuk staf (sejak 6 Desember 2026 tidak lagi tertulis
  "Dekan"). Isi template perlu disesuaikan setelah ada contoh surat resmi.
- Dokumen yang diunggah: bukti pembayaran UKT (salinan digital cukup), SK Rektor tentang penyesuaian UKT
  yang memuat nama pemohon, dan fotokopi buku tabungan.
- Layanan ini terkait dengan layanan nomor 4: pemohon harus sudah punya SK penyesuaian UKT.

## 6. Pengunduran Diri atau Pindah Mahasiswa [UNDUR-DIRI]

- Keputusan 25 November 2026: surat yang dibuat sistem adalah **surat pengantar fakultas kepada Wakil Rektor I**
  (perihal Permohonan Pengunduran Diri), mengikuti contoh surat resmi FTI, ditandatangani Wakil Dekan I atas
  nama Dekan. Satu surat untuk satu mahasiswa (satu pengajuan); tabel di surat berisi satu baris.
- Surat ini menggantikan keterangan lama "surat permohonan dibuat sistem" dan "hasil akhirnya SK Pengunduran
  Diri" (SK diterbitkan di tingkat universitas, di luar sistem ini).
- Penegasan 6 Desember 2026: ini **surat dinas fakultas kepada Wakil Rektor I** (ada Nomor, Lampiran 1 lembar,
  dan Hal), ditandatangani **Wakil Dekan I a.n. Dekan**, bukan Dekan sendiri dan bukan surat dari mahasiswa.
- Lampirannya adalah **surat permohonan pengunduran diri dari mahasiswa**, mengikuti formulir resmi FTI "Form
  Permohonan Pengunduran Diri Mahasiswa" (ditujukan kepada Dekan). Keputusan 6 Desember 2026: sistem membuat
  formulir itu sudah terisi (seperti Pernyataan Beasiswa), dan pindaian yang sudah ditandatangani digabung ke PDF
  final sebagai lampiran sesudah surat dinas.
- (Sudah dibuat, 6 Desember 2026.) Isian tambahan yang diisi mahasiswa sendiri untuk formulir: alamat lengkap, IPK terakhir, jumlah SKS, semester
  (Ganjil/Genap) dan tahun akademik mulai berhenti, dan alasan. Nama, NIM, program studi, dan nomor HP diambil
  dari profil. Pilihan alasan harus sama persis dengan formulir resmi (keputusan 6 Desember 2026): "Pindah ke
  Universitas/Akademi lain (Sebutkan: ...)" atau "Lain-lain (Sebutkan: ...)"; isian "Sebutkan" wajib untuk
  pilihan yang dipilih, dan formulir mencetak centang pada pilihan itu.
- Tanda tangan basah di formulir: Pemohon (mahasiswa), "Mengetahui" Ketua Departemen, dan Orang Tua/Wali. Tidak
  ada meterai. Ketua Departemen dan Orang Tua/Wali bukan pengguna sistem.
- Dokumen pendukung yang diunggah: "Surat permohonan pengunduran diri yang sudah ditandatangani (hasil pindai)"
  (wajib, PDF). Sudah ada di seed; database yang sudah berjalan mendapatkannya dengan menjalankan ulang
  `npm run seed` (setelah migrasi 009).
- Isian alasan (sudah dibuat, 6 Desember 2026): mahasiswa memilih alasan dari dropdown ("Pindah ke
  Universitas/Akademi lain" atau "Lain-lain") dan mengisi "Sebutkan". Keduanya **harus sama** dengan yang
  dicentang dan ditulis di formulir permohonan yang diunggah; Staf Akademik memeriksanya saat verifikasi dan
  meminta perbaikan bila berbeda.
- Pindah mahasiswa `[USULAN]`: ditangani lewat layanan yang sama, dengan alasan "Pindah ke Universitas/Akademi
  lain" di formulir. Ini menyimpang dari keputusan 24 November "semua surat dibuat sistem" hanya karena
  formulirnya ditandatangani di atas kertas.

## 7. Pendaftaran Wisuda Online atau Kliring Fakultas [KLIRING-WISUDA]

Dokumen yang diunggah:
1. Surat keterangan lunas UKT dari Keuangan Rektorat.
2. Surat keterangan bebas perpustakaan Unand.
3. Surat keterangan bebas ruang baca FTI dan laboratorium program studi.

Sistem membuat surat hasil kliring. Sewa baju wisuda tidak termasuk (lihat Keputusan tim). Belum ada contoh
surat resmi, jadi penandatangan dan format nomornya `[BELUM FINAL]` dan diatur Staf Akademik.

Layanan 4 (Permohonan Penyesuaian UKT) juga belum punya contoh surat resmi: penandatangan dan format nomornya
`[BELUM FINAL]`.

## Ringkasan data yang berguna untuk implementasi

- Tabel `jenis_layanan` memuat 8 baris (layanan 1 dipecah menjadi 1a dan 1b), dan `syarat_layanan` memuat
  dokumen tiap layanan dengan kolom `is_required`. Data awalnya dibuat oleh skrip seed (`npm run seed`
  di folder server).
- Setiap layanan punya satu `template_surat` yang dipakai sistem untuk membuat surat, dan satu penanda tangan
  yang ditunjuk staf (jabatan, tulisan "a.n.", dan jenis tanda tangan). Lihat `docs/alur-status.md`.
- Layanan 4 punya syarat peserta yang harus diperiksa sistem sebelum pengajuan dikirim.
- Layanan 4 dan 5 saling berkaitan, begitu pula layanan 2 dan 7.