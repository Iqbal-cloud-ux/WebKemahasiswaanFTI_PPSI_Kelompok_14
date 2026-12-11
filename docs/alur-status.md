Alur status pengajuan

Sumber: A1 (FSM), A2 (kebutuhan dan BPMN To-Be), A3 (use case dan sequence diagram), disesuaikan dengan ENUM pengajuan.status di database (server/database/schema.sql). Kode dan database memakai nilai teknis di kolom pertama; antarmuka menampilkan label di kolom kedua. Pemetaan ini sudah disetujui tim (24 November 2026); bila ternyata perlu diubah, perbaiki di sini dan di docs/data.md.

PERUBAHAN RANCANGAN (6 Desember 2026): surat tidak lagi selalu berakhir dengan persetujuan Dekan. Penandatangan ditentukan per jenis surat, mengikuti contoh surat resmi FTI, dan paraf hanya dilakukan pejabat di bawah penandatangan (lihat bawah). Status implementasi: rancangan ini sudah dijalankan kode (6 Desember 2026). Bagian bertanda [BERLAKU] adalah aturan yang sekarang berjalan. Bagian bertanda [ALUR LAMA] menjelaskan alur sebelum 6 Desember 2026; di kode alur itu hanya tersisa sebagai cadangan (RANTAI_LAMA di server/src/utils/rantaiPersetujuan.js) untuk draf yang disimpan sebelum migrasi 009, yang salinan penanda tangannya belum memuat peran. Bagian bertanda [USULAN] masih menunggu konfirmasi.

Penandatangan per jenis surat [BERLAKU]

Penandatangan bukan peran tetap Dekan. Ia adalah data per layanan (jenis_layanan) yang diatur Staf Akademik: jabatan penandatangan (dari tabel penanda_tangan), tulisan "a.n." (jenis_layanan.atas_nama; kosong bila menandatangani langsung), dan jenis tanda tangannya: "menandatangani" atau hanya "Mengetahui". Nama dan NIP pejabat disimpan sebagai data di aplikasi, tidak ditulis di kode atau dokumen ini.

Layanan (kode)	Penandatangan (jabatan)	Tulisan a.n.	Jenis	Peran akun penandatangan	Sumber
Surat Keterangan Aktif Kuliah, Keperluan Pribadi (AKTIF-PRIBADI)	Kepala Kantor Sekretariat	a.n. Wakil Dekan I	menandatangani	kakor	contoh resmi
Surat Keterangan Aktif Kuliah, Keperluan Orang Tua (AKTIF-ORTU)	Kepala Seksi Umum & Akademik	a.n. Wakil Dekan I	menandatangani	kasi (peran baru, migrasi 009)	contoh resmi
Surat Keterangan Lulus (KET-LULUS)	Dekan	(kosong)	menandatangani	dekan	contoh resmi
Surat Pernyataan Tidak Sedang Menerima Beasiswa (TIDAK-BEASISWA)	Mahasiswa ("Yang Menyatakan", bermeterai, tanda tangan basah) dan Wakil Dekan I ("Mengetahui", kolom kiri)	(kosong)	Wakil Dekan I mengetahui	wadek1	contoh resmi
Pengunduran Diri atau Pindah Mahasiswa (UNDUR-DIRI)	Wakil Dekan I	a.n. Dekan	menandatangani	wadek1	contoh resmi
Permohonan Penyesuaian UKT (PENYESUAIAN-UKT)	[BELUM FINAL]	[BELUM FINAL]	[BELUM FINAL]	diatur staf	belum ada contoh
Pengembalian UKT (PENGEMBALIAN-UKT)	[BELUM FINAL]	[BELUM FINAL]	[BELUM FINAL]	diatur staf	belum ada contoh
Pendaftaran Wisuda Online atau Kliring Fakultas (KLIRING-WISUDA)	[BELUM FINAL]	[BELUM FINAL]	[BELUM FINAL]	diatur staf	belum ada contoh

Catatan:
- Keputusan pengguna 12 Desember 2026: tiga layanan di atas yang belum punya contoh surat (Penyesuaian UKT, Pengembalian UKT, Kliring/Wisuda) dirilis dalam keadaan NONAKTIF. FTI (lewat Staf Akademik di menu Jenis Layanan & Template) sendiri yang mengatur template, penanda tangan, dan format nomornya lalu mengaktifkannya bila diperlukan; tidak perlu perubahan kode.
- "Kepala Kantor" (peran kakor) sama dengan jabatan "Kepala Kantor Sekretariat" di surat (dikonfirmasi pengguna, 6 Desember 2026).
- Jabatan di surat Aktif Kuliah Orang Tua tertulis "Kepala Seksi Umum Akademik" di badan surat dan "Kepala Seksi Umum & Akademik" di blok tanda tangan. Sistem memakai "Kepala Seksi Umum & Akademik".
- Untuk tiga layanan tanpa contoh, staf menunjuk penanda tangan, tulisan a.n., dan jenis tanda tangan di menu Jenis Layanan. Selama penanda tangan belum ditunjuk, draf tidak bisa diteruskan. Jangan mengisi penanda tangan bawaan untuk ketiga layanan ini di seed.
- Peran akun penandatangan ditentukan dari penanda tangan yang ditunjuk: setiap baris penanda_tangan menyimpan peran akun di sistem (lihat docs/data.md).

Alur persetujuan per jenis surat [BERLAKU]

Aturan paraf (keputusan pengguna, 6 Desember 2026): surat diparaf berurutan oleh pejabat dalam rantai Kepala Kantor -> Wakil Dekan I -> Dekan, sampai tepat sebelum penandatangannya, lalu ditandatangani penandatangan. Pejabat di atas penandatangan tidak ikut. Kepala Seksi Umum & Akademik tidak masuk rantai paraf (keputusan pengguna, 6 Desember 2026); ia hanya menandatangani surat yang ditunjuk untuknya. Aturan ini masih bisa diubah bila tim mendapat informasi lain tentang paraf.
Wakil Dekan II (peran `wadek2`, migrasi 015, keputusan pengguna 9 Desember 2026) disiapkan untuk jaga-jaga: belum ada surat yang ditandatanganinya, dan peran ini baru dipakai bila Dekan membuat akunnya dan Staf Akademik menunjuknya sebagai penanda tangan sebuah layanan. Alurnya setara Wakil Dekan I: diparaf Kepala Kantor, lalu ditandatangani Wakil Dekan II. Ia tidak ikut memaraf surat yang ditandatangani Dekan (PEMARAF_KHUSUS di server/src/utils/rantaiPersetujuan.js).

Hasilnya untuk lima surat yang punya contoh:
- AKTIF-ORTU: tanpa paraf; Kepala Seksi Umum & Akademik menandatangani.
- AKTIF-PRIBADI: tanpa paraf; Kepala Kantor menandatangani.
- TIDAK-BEASISWA: paraf Kepala Kantor; Wakil Dekan I "Mengetahui".
- UNDUR-DIRI: paraf Kepala Kantor; Wakil Dekan I menandatangani.
- KET-LULUS: paraf Kepala Kantor, paraf Wakil Dekan I; Dekan menandatangani (sama dengan alur lama).
- Layanan 4, 5, dan 7: mengikuti penandatangan yang ditunjuk staf dengan aturan yang sama.

Rantai dihitung server dari peran penandatangan saat staf meneruskan draf, bukan dipilih staf. Tidak perlu tabel paraf per layanan.
Kode: rantaiPersetujuan(peran penandatangan) di server/src/utils/rantaiPersetujuan.js, dan aturan perpindahan per rantai di transisiDari (server/src/services/statusService.js). Rantai surat dikirim ke ubahStatus saat staf meneruskan draf (drafService), saat pemaraf memaraf (parafService), dan saat penandatangan menerbitkan, mengembalikan, atau menolak (penerbitanService). Pemeriksaan berkas dan pengajuan ulang tidak memakai rantai; bila rantai tidak dikirim, ubahStatus memakai alur lama.

Urutan umum:
1. Mahasiswa mengajukan; Staf Akademik memeriksa berkas (diajukan, perlu_perbaikan, diverifikasi, ditolak; tidak berubah).
2. Staf menyusun draf dan menekan Teruskan. Pengajuan pindah ke status tunggu pejabat pertama dalam rantai (pemaraf pertama, atau langsung penandatangan bila tanpa paraf).
3. Pemaraf memilih Setujui dan Paraf (draf pindah ke pejabat berikutnya) atau Kembalikan (wajib catatan). Pemaraf tidak bisa menolak.
4. Penandatangan memilih Setujui (atau Mengetahui untuk jenis "mengetahui"), Kembalikan (wajib catatan), atau Tolak (wajib alasan). Hanya penandatangan yang boleh menolak, siapa pun jabatannya.
5. Setujui oleh penandatangan memicu penerbitan surat (nomor, hash, QR, PDF final) lalu status menjadi disetujui (Selesai).

Status (pengajuan.status)
Nilai database	Label di antarmuka	Arti
diajukan	Diajukan	Mahasiswa sudah mengirim; menunggu pemeriksaan berkas oleh Staf Akademik
perlu_perbaikan	Perlu Perbaikan	Staf meminta mahasiswa memperbaiki berkas
diverifikasi	Diverifikasi / Diproses	Berkas lengkap dan sah; staf menyusun draf surat. Disebut "Diproses" bila draf sudah dibuat atau dikembalikan untuk revisi
pending_kasi	Menunggu Persetujuan	Menunggu tanda tangan Kepala Seksi Umum & Akademik
pending_kakor	Menunggu Persetujuan	Menunggu paraf atau tanda tangan Kepala Kantor (tergantung penandatangan surat)
pending_wadek1	Menunggu Persetujuan	Menunggu paraf, tanda tangan, atau "Mengetahui" Wakil Dekan I
pending_wadek2	Menunggu Persetujuan	Menunggu tanda tangan atau "Mengetahui" Wakil Dekan II (migrasi 015; hanya bila Wakil Dekan II ditunjuk sebagai penanda tangan)
pending_dekan	Menunggu Persetujuan	Menunggu tanda tangan Dekan
disetujui	Selesai	Penandatangan menyetujui; surat terbit, ber-QR, dan sudah diarsipkan (status akhir)
ditolak	Ditolak	Berkas terindikasi tidak sah, atau penandatangan menolak (status akhir)

Catatan pemetaan:
- Docs lama memakai status "Diproses" terpisah. Di database, tahap menyusun draf tetap berstatus diverifikasi; kemajuan draf dilacak lewat status draf (lihat bawah).
- Status tunggu dipecah per pejabat pemegang draf (keputusan pengguna, 6 Desember 2026: satu status tunggu per peran, menambah pending_kasi). Mahasiswa cukup melihat label "Menunggu Persetujuan"; staf dan pimpinan melihat tahapnya, misalnya "Menunggu Paraf Kepala Kantor" atau "Menunggu Tanda Tangan Wakil Dekan I".
- A1 menyebut "Disetujui" dan "Selesai" sebagai dua status. Di sini keduanya satu: disetujui hanya diset setelah surat berhasil terbit, dan ditampilkan sebagai "Selesai".

Perpindahan yang diizinkan [BERLAKU]

Aktor menunjukkan siapa yang boleh memicu. Semua perpindahan lain harus ditolak server (misalnya diajukan langsung ke disetujui).

diajukan -> diverifikasi: Staf Akademik (berkas lengkap dan sesuai).
diajukan -> perlu_perbaikan: Staf Akademik (wajib catatan; disimpan di pengajuan.catatan_revisi).
diajukan -> ditolak: Staf Akademik (berkas terindikasi tidak sah; wajib alasan).
perlu_perbaikan -> diajukan: Mahasiswa pemilik pengajuan (mengajukan ulang setelah memperbaiki berkas).
diverifikasi -> pending_<pejabat pertama dalam rantai>: Staf Akademik (menekan Teruskan pada draf yang sudah dibuat).
diverifikasi -> perlu_perbaikan: Staf Akademik (Minta Perbaikan di editor draf, selama draf belum diteruskan; wajib catatan; 9 Desember 2026, temuan uji). Berkas yang dipilih staf ditandai Tidak Sesuai sehingga wajib diganti mahasiswa, dan draf yang sudah disimpan (baris surat_resmi beserta PDF drafnya) dihapus. Setelah mahasiswa mengajukan ulang, berkas diperiksa lagi lalu draf disusun dari awal. Contoh pemakaian: pas foto ternyata rusak, atau data isian salah baru terlihat saat menyusun draf. Endpoint: POST /api/draf/:pengajuanId/minta-perbaikan.
pending_<pemaraf> -> pending_<pejabat berikutnya dalam rantai>: pemaraf itu (Setujui dan Paraf).
pending_<penandatangan> -> disetujui: penandatangan (Setujui atau Mengetahui). Memicu penerbitan surat otomatis (lihat bawah).
pending_<penandatangan> -> ditolak: penandatangan (Tolak; wajib alasan). Pemaraf tidak bisa menolak (keputusan pengguna, 6 Desember 2026).
pending_<peran mana pun dalam rantai> -> diverifikasi: pejabat pada tahap itu (Kembalikan dengan catatan). Draf berstatus "Dikembalikan untuk Revisi"; staf merevisi lalu meneruskan lagi dari awal rantai.
Server wajib memastikan akun yang bertindak memang pejabat yang sedang memegang draf, dan bahwa langkah berikutnya sesuai rantai surat itu.

[ALUR LAMA] (sebelum 6 Desember 2026; di kode hanya cadangan RANTAI_LAMA untuk draf yang disimpan sebelum migrasi 009): diverifikasi -> pending_kakor (staf); pending_kakor -> pending_wadek1 (Kepala Kantor, Setujui dan Paraf); pending_wadek1 -> pending_dekan (Wakil Dekan 1, Setujui dan Paraf); pending_dekan -> disetujui atau ditolak (Dekan); setiap tahap pending -> diverifikasi (Kembalikan). Dulu alur ini berlaku untuk semua surat; sekarang hasilnya sama dengan rantai Surat Keterangan Lulus.

Catatan: A1 menggambarkan "Perlu Perbaikan" dari status Diverifikasi, sedangkan A2/A3 menempatkan pemeriksaan berkas langsung dari Diajukan. Alur di atas mengikuti A2/A3 [BELUM FINAL].

Delegasi wewenang sementara [BERLAKU] (masukan UAT 11 Desember 2026, keputusan pengguna 11 Desember 2026; migrasi 016; server/src/services/delegasiService.js)

Pejabat yang dinas luar atau cuti menunjuk bawahannya untuk sementara memproses antrean surat jabatannya, TANPA memberikan akun atau kata sandinya. Pengganti login dengan akunnya sendiri.
- Urutan jabatan: Dekan > Wakil Dekan I = Wakil Dekan II > Kepala Kantor > Kepala Seksi Umum & Akademik > Staf Akademik. Pengganti harus berjabatan di bawah pemberi; tidak boleh ke jabatan setingkat (misalnya Wakil Dekan I ke Wakil Dekan II) atau di atasnya. Semua jabatan boleh langsung menunjuk Staf Akademik.
- Alasan wajib. Masa berlaku mulai..selesai (paling lama 30 hari), bisa dicabut lebih awal. Satu jabatan boleh punya lebih dari satu delegasi aktif.
- Pengganti yang juga berhalangan boleh meneruskan ke bawahannya (delegasi lanjutan). Masanya harus di dalam masa delegasi asal, dan ikut berhenti bila delegasi asal dicabut atau habis.
- Dibuat oleh pejabat itu sendiri, Dekan, atau admin akun (server/src/config/aksesAkunPejabat.js) atas nama pejabat; admin tidak boleh menunjuk dirinya sendiri, dan admin yang bukan Dekan tidak boleh mendelegasikan atau mencabut wewenang Dekan (temuan uji keamanan 12 Desember 2026, sejalan dengan larangan admin menyentuh akun Dekan). Dicabut oleh pemberi, pembuat, pejabat jabatan itu, Dekan, atau admin (kecuali delegasi wewenang Dekan).
- Wewenang yang didelegasikan hanya memproses antrean surat: paraf, tanda tangan, Mengetahui, kembalikan, dan tolak (bila jabatan itu penandatangan). Pengaturan TTE, Manajemen Akun, dan Log Aktivitas tidak ikut.
- Saat pengganti bertindak pada surat yang menunggu jabatan yang diwakili, server memakai aktor efektif (akun pengganti dengan jabatan yang diwakili), sehingga rantai paraf, perpindahan status, dan penerbitan sama persis dengan bila pejabatnya sendiri yang bertindak. Pejabat asli tetap bisa bertindak; yang lebih dulu tercatat.
- Satu orang boleh memegang dua tahap pada surat yang sama (misalnya Kepala Kantor memaraf sebagai dirinya, lalu memaraf lagi sebagai Plh. Wakil Dekan I).
- Surat terbit tetap mencetak nama dan NIP penanda tangan dari data Penanda Tangan, bukan nama pengganti.
- Jejak: persetujuan mencatat pimpinan_id = akun pengganti, role_pimpinan = jabatan yang diwakili, delegasi_id = delegasi yang dipakai; riwayat_status mencatat akun pengganti; log_aktivitas menulis "<jabatan> <nama> sebagai Plh. <jabatan yang diwakili> ...". Pembuatan dan pencabutan delegasi dicatat (buat_delegasi, cabut_delegasi).
- Akses: selama delegasi berlaku, pengganti boleh membuka surat yang menunggu jabatan yang diwakili; setelahnya ia tetap boleh membuka surat yang pernah ia proses.
- Notifikasi (keputusan pengguna 12 Desember 2026): lewat lonceng di aplikasi (tabel notifikasi), tanpa email. Pengganti diberi tahu saat ditunjuk dan saat delegasinya dicabut; pengganti di delegasi lanjutan diberi tahu bahwa delegasinya ikut berhenti. Pejabat asli (pemberi di awal rantai) diberi tahu bila delegasi jabatannya dibuat orang lain (Dekan, admin, atau pengganti yang meneruskan), dan setiap kali pengganti menyetujui, mengembalikan, atau menolak surat (notifikasi menautkan pengajuannya).

Catatan persetujuan
Setiap tindakan pejabat dicatat satu baris di tabel persetujuan (pimpinan_id, role_pimpinan, status, catatan, created_at).
Nilai persetujuan.status: approved (Setujui dan Paraf, Setujui, atau Mengetahui), rejected (Tolak), returned (Kembalikan dengan catatan; ditambahkan di migrasi 002). Paraf dan tanda tangan dibedakan dari peran pejabat dibanding penandatangan pada salinan penanda tangan di surat_resmi; "Mengetahui" dibedakan dari jenis_ttd. Tidak perlu nilai status baru.

Akses pejabat ke pengajuan (keputusan pengguna, 7 Desember 2026)
Kepala Seksi, Kepala Kantor, Wakil Dekan I, dan Dekan hanya boleh membuka pengajuan yang suratnya ada di rantai persetujuan mereka: (a) pengajuan.status = pending_<peran> (surat sedang menunggu peran itu), atau (b) ada baris persetujuan dengan role_pimpinan = peran itu (pernah memaraf, menyetujui, mengembalikan, atau menolak), sehingga Riwayat Pengesahan dan surat terbit tetap bisa dibuka. Pengajuan yang masih di staf, surat yang belum sampai ke peran itu, dan surat di luar rantainya ditolak 403. Berlaku untuk detail pengajuan, berkas persyaratan, PDF draf, PDF surat terbit, halaman pemeriksaan pejabat dan Dekan, serta pratinjau posisi QR (server/src/services/aksesPimpinanService.js). Staf Akademik tetap boleh membuka semua pengajuan.

Efek samping setiap perpindahan (wajib)
Mengubah pengajuan.status (dan pengajuan.catatan_revisi bila ada catatan).
Menambah satu baris riwayat_status (pengajuan_id, user_id pelaku, status_sebelumnya, status_baru, catatan).
Membuat notifikasi untuk mahasiswa pemilik pengajuan (judul, pesan, is_read = 0). Teks notifikasi tidak menyebut "Dekan" kecuali penandatangannya memang Dekan; pakai "pimpinan" atau jabatan pejabat.
Menulis log_aktivitas untuk tindakan penting.
Khusus perpindahan ke disetujui (Selesai), perlu_perbaikan, dan ditolak: menambah satu baris antrean kiriman_email (migrasi 014, 8 Desember 2026) dalam transaksi yang sama. Setelah transaksi tersimpan, server mengirim email ke users.email_notifikasi mahasiswa (tidak pernah ke email resmi Unand) berisi nama layanan, nomor referensi, status baru, dan tautan masuk; catatan staf tidak ikut dikirim. Gagal kirim tidak membatalkan perubahan status: dicoba ulang sampai 3 kali, lalu ditandai gagal. Mahasiswa tanpa email notifikasi dilewati.
Ketiga langkah pertama dijalankan dalam satu transaksi database, agar tidak ada status yang berubah tanpa riwayat atau notifikasi.

Alur khusus: Surat Pernyataan Tidak Sedang Menerima Beasiswa (TIDAK-BEASISWA)

Surat ini adalah pernyataan MAHASISWA, bukan surat keterangan fakultas. Di contoh resmi: mahasiswa menandatangani di kolom kanan ("Yang Menyatakan") di atas meterai Rp10.000; Wakil Dekan I di kolom kiri dengan tulisan "Mengetahui,". Surat tidak bernomor. Tidak ada tanda tangan Dekan dan tidak ada tanda tangan bagian akademik.

[ALUR LAMA] (sebelum 6 Desember 2026): mahasiswa mengunduh formulir terisi (kolom "Mengetahui, Wakil Dekan I" kosong), mencetak, menempel meterai, menandatangani, memindai, lalu mengunggah PDF. Staf memeriksa pindaian; pindaian itu menjadi PDF draf; draf melewati paraf Kepala Kantor, paraf Wakil Dekan 1, dan keputusan Dekan; setelah Dekan menyetujui, satu halaman verifikasi ditambahkan di akhir dengan kalimat "disahkan melalui persetujuan elektronik". Yang salah: Dekan menyetujui, "Mengetahui" Wakil Dekan I hanya tercatat sebagai paraf, QR tidak berada di bagian "Mengetahui", dan kalimatnya menyebut "disahkan".

[BERLAKU] (keputusan pengguna, 6 Desember 2026):
1. Cara tanda tangan dan meterai mahasiswa: pilihan A. Sistem membuat formulir pernyataan dari data profil dan isian pengajuan (nama, NIM, jurusan, fakultas, alamat rumah, nomor HP, nama beasiswa); mahasiswa mencetak, menempel meterai Rp10.000, menandatangani, memindai, lalu mengunggah PDF. Ini sama dengan yang sudah berjalan.
2. Staf Akademik memeriksa tanda tangan, meterai, dan kejelasan pindaian; bila belum sesuai, minta perbaikan.
3. Staf meneruskan. Sesuai aturan paraf, Kepala Kantor memaraf lebih dulu, lalu Wakil Dekan I memilih Mengetahui (atau Kembalikan, atau Tolak sebagai penandatangan). Dekan tidak terlibat.
4. Mengetahui memicu penerbitan: surat tetap tanpa nomor; PDF final mempertahankan pindaian mahasiswa, dan QR beserta keterangan persetujuan elektronik ditempel di bagian "Mengetahui, Wakil Dekan I" (kolom kiri), sesuai keputusan pengguna bahwa QR diletakkan di bagian tempat pejabat itu bertanda tangan. Halaman verifikasi terpisah di akhir tidak dipakai lagi.
   Posisi QR diatur sendiri oleh pejabat penandatangan (keputusan pengguna, 6 Desember 2026): sebelum menekan Mengetahui, Wakil Dekan I melihat pratinjau pindaian dan menggeser kotak QR ke tempat yang tepat (halaman, posisi, dan bila perlu ukuran), agar QR tidak miring atau salah tempat walaupun pindaian bergeser. Posisi awal kotak dihitung dari tata letak formulir yang dibuat sistem. Posisi yang dipilih disimpan bersama surat (docs/data.md). Posisi QR tidak memengaruhi hash, karena hash dihitung dari PDF sumber sebelum QR ditempel.
   Kalimat di samping QR (dipakai sejak 6 Desember 2026; bisa diubah bila FTI meminta): "Diketahui melalui persetujuan elektronik beserta kode verifikasi." diikuti sidik jari SHA-256. Surat template berposisi khusus memakai "Disahkan melalui persetujuan elektronik beserta kode verifikasi." di kaki surat seperti sebelumnya. Kalimat ini tidak menyebut tanda tangan tersertifikasi atau kekuatan hukum (AGENTS.md aturan 4).
5. Kalimat penutup kedua di contoh resmi ("Demikian surat rekomendasi ini dibuat ...") diganti menjadi "Demikian surat pernyataan ini dibuat untuk dapat digunakan sebagaimana mestinya." (keputusan pengguna, 6 Desember 2026). Sudah diubah di server/database/templateResmi.js; database yang sudah berjalan memperbaruinya dengan `npm run template:resmi -- TIDAK-BEASISWA`.

Alur khusus: Pengunduran Diri (UNDUR-DIRI) (sudah dibuat, 6 Desember 2026; formulir di server/src/utils/formulirLampiran.js, penggabungan lampiran di drafService)

Surat yang terbit adalah surat dinas fakultas kepada Wakil Rektor I (Nomor, Lampiran 1 lembar, Hal: Permohonan Pengunduran Diri), ditandatangani Wakil Dekan I a.n. Dekan, setelah paraf Kepala Kantor.

Lampirannya adalah surat permohonan pengunduran diri dari mahasiswa, mengikuti formulir resmi FTI "Form Permohonan Pengunduran Diri Mahasiswa" (ditujukan kepada Dekan). Keputusan pengguna, 6 Desember 2026: sistem menyediakan formulir itu, dan lampiran digabung ke PDF final.
1. Di formulir pengajuan, mahasiswa sendiri mengisi semua kolom yang ada di formulir resmi lewat isian tambahan layanan: alamat lengkap, IPK terakhir, jumlah SKS, semester (Ganjil/Genap) dan tahun akademik mulai berhenti, serta alasan. Nama, NIM, program studi, dan nomor HP diambil dari profil. Pilihan alasan harus sama persis dengan formulir resmi (keputusan pengguna, 6 Desember 2026): "Pindah ke Universitas/Akademi lain" dengan isian "Sebutkan" (nama perguruan tinggi tujuan), atau "Lain-lain" dengan isian "Sebutkan". Mahasiswa memilih satu; isian "Sebutkan" untuk pilihan itu wajib. Formulir yang dibuat sistem mencetak tanda centang pada pilihan yang dipilih dan teks yang diisi mahasiswa di tempatnya.
2. Mahasiswa mengunduh formulir permohonan yang sudah terisi, mencetaknya, lalu meminta tanda tangan basah: Pemohon (mahasiswa), "Mengetahui" Ketua Departemen, dan Orang Tua/Wali. Formulir resmi tidak memakai meterai. Ketua Departemen dan Orang Tua/Wali bukan pengguna sistem; tanda tangan mereka hanya ada di kertas.
3. Mahasiswa memindai dan mengunggah formulir bertanda tangan sebagai PDF (cara yang sama dengan pilihan A Pernyataan Beasiswa).
4. Staf memeriksa formulir; menyusun draf surat dinas; Teruskan. Kepala Kantor memaraf, lalu Wakil Dekan I menyetujui.
5. Saat terbit: surat dinas bernomor dengan QR di bagian tanda tangan Wakil Dekan I (posisi bisa diatur pejabat seperti di atas), lalu halaman pindaian permohonan mahasiswa digabung di belakangnya sebagai lampiran. Hash SHA-256 dihitung dari gabungan surat dinas dan lampiran sebelum QR ditempel [USULAN].
Pindah mahasiswa ditangani lewat layanan yang sama, dengan alasan "Pindah ke Universitas/Akademi lain" pada formulir [USULAN; dulu tercatat BELUM FINAL].

Penerbitan surat (saat penandatangan menyetujui)
Buat nomor surat otomatis dari format nomor layanan (template_surat.format_nomor, diatur staf) dan nomor urut berikutnya layanan itu (urutan sendiri per jenis layanan per tahun, tabel nomor_urut_layanan, migrasi 011; menggantikan satu urutan bersama dari migrasi 005), lewat buatNomorSurat di server/src/utils/nomorSurat.js di dalam transaksi penerbitan. Nomor tidak boleh kembar (surat_resmi.no_surat unik). Surat tanpa nomor (keputusan pengguna, 7 Desember 2026; dulu penerbitan gagal bila format belum diatur): bila format nomor layanan kosong, atau layanan ada di LAYANAN_TANPA_NOMOR (server/src/utils/templateSurat.js; saat ini Tidak Menerima Beasiswa), penandatangan siapa pun tetap bisa menyetujui dan surat terbit tanpa nomor; buatNomorSurat mengembalikan null, no_surat dibiarkan kosong, dan QR memuat nomor pengajuan (no_referensi) beserta hash.
Layanan berformulir (FORMULIR_MAHASISWA; saat ini Tidak Menerima Beasiswa): PDF final mempertahankan pindaian unggahan mahasiswa (PDF draf), dan QR beserta kalimat "Diketahui melalui persetujuan elektronik beserta kode verifikasi." dan sidik jari SHA-256 ditempel di bagian "Mengetahui" (sudah dibuat, 6 Desember 2026; pengesahanPdfService.tempelQrDiPosisi). Halaman verifikasi terpisah di akhir (#95, alur lama) tidak dipakai lagi; surat lama yang sudah terbit tidak berubah.
QR diletakkan di bagian tanda tangan penandatangan surat itu, bukan di tempat tetap (keputusan pengguna, 6 Desember 2026). Posisi awal: ruang [[ttd]] pada template, atau kolom pejabat pada formulir pindaian. Sudah dibuat (6 Desember 2026): di halaman detail, penandatangan mengatur posisi QR lewat penggeser kiri-kanan, atas-bawah, ukuran (6–30% lebar halaman), dan pilihan halaman, lalu menekan Perbarui pratinjau (POST /api/paraf/:id/pratinjau-qr atau /api/dekan/:id/pratinjau-qr; PDF draf dengan QR contoh). Surat memakai posisi pada pratinjau terakhir. Untuk dokumen pindaian (Pernyataan Beasiswa) editor selalu tampil, dengan posisi bawaan di kolom "Mengetahui"; untuk surat template editor opsional ("Atur posisi kode QR sendiri"), dan tanpa itu QR tetap di ruang [[ttd]]. Keterangan dan sidik jari dicetak di samping kanan QR.
Hitung hash SHA-256 PDF sumber sebelum QR ditambahkan; untuk surat template, sumbernya PDF yang dirender tanpa QR, sedangkan untuk TIDAK-BEASISWA sumbernya pindaian yang diunggah. Simpan di surat_resmi.hash_sha256.
Buat QR berisi tautan verifikasi `<ALAMAT_VERIFIKASI>/verifikasi?nomor=<no_surat atau no_referensi>&hash=<hash_sha256>` (simpan PNG di surat_resmi.qr_code_path), lalu tempelkan pada PDF final. ALAMAT_VERIFIKASI diatur di server/.env (bawaan http://localhost:5173 saat pengembangan; wajib diisi di server sungguhan), dan alamat itu terkunci di surat yang sudah terbit. Surat yang terbit sebelum 27 November 2026 memuat payload JSON `{"nomor":"...","hash":"..."}`; halaman verifikasi tetap menerimanya. Hash tidak menghitung QR yang ditambahkan agar tidak terjadi hash melingkar.
Simpan PDF final di server/uploads/letters/ dan path-nya di surat_resmi.file_pdf_path; isi tgl_terbit.
Pengaturan TTE penandatangan (migrasi 010): pengesahan di atas adalah Internal Engine FTI, TTE yang dibuat sistem ini sendiri. TTE resmi (External BSrE API) belum terintegrasi. Keputusan pengguna (9 Desember 2026): Internal Engine FTI tetap dipakai sampai pejabat penandatangan (misalnya Dekan) memiliki TTE resmi BSrE; setelah itu API BSrE diintegrasikan untuk pejabat tersebut, sedangkan pejabat yang belum punya tetap memakai Internal Engine FTI. Pengaturan TTE milik tiap pejabat (migrasi 010) sudah disiapkan untuk peralihan itu. Log penerbitan mencatat pengaturan TTE milik penandatangan (penyedia dan aktif/nonaktif, atau "belum diatur"); penerbitan tidak ditolak karena pengaturan itu (keputusan pengguna, 6 Desember 2026).
Baru setelah semua langkah berhasil: ubah status pengajuan menjadi disetujui, kirim notifikasi ke mahasiswa.
Khusus Surat Keterangan Lulus (KET-LULUS): dalam transaksi yang sama, users.tgl_lulus mahasiswa diisi tanggal terbit (bila belum diisi staf), mahasiswa mendapat notifikasi bahwa akunnya akan ditutup 30 hari lagi, dan tindakan ini dicatat di log_aktivitas (lihat status studi di docs/data.md). Aturan ini terikat pada terbitnya surat, bukan pada peran Dekan.
Bila langkah gagal, status tetap pada tahap tunggu dan data tidak hilang; tampilkan pesan kesalahan.

Status draf surat (terpisah dari status pengajuan)

Dipakai di halaman Draf Surat staf untuk pengajuan berstatus diverifikasi. Disimpan di surat_resmi.status_draf (migrasi 002, lihat docs/data.md).

Nilai database	Label di antarmuka	Kapan
(belum ada baris surat_resmi)	Belum Dibuat	Pengajuan baru diverifikasi; staf belum menyimpan draf
dibuat	Draf Dibuat	Staf menyimpan draf; belum diteruskan
diteruskan	(mengikuti status pengajuan)	Staf menekan Teruskan; pengajuan pindah ke pejabat pertama dalam rantai
dikembalikan	Dikembalikan untuk Revisi	Pejabat menekan Kembalikan; pengajuan kembali ke diverifikasi
terbit	(mengikuti status pengajuan: Selesai)	Penandatangan menyetujui dan surat berhasil terbit

Perubahan status_draf terjadi dalam transaksi yang sama dengan perpindahan pengajuan.status terkait.

Pola nomor surat di contoh resmi

Keputusan pengguna (6 Desember 2026): pola di bawah dipakai sekarang sebagai format nomor tiap layanan, dan boleh disesuaikan lagi nanti lewat menu Jenis Layanan (template_surat.format_nomor).
- AKTIF-PRIBADI: B/{urut}/UN.16.15/KM.00.00/{tahun}
- AKTIF-ORTU: B/{urut}/UN.16.15.WD1/KM.00.00/{tahun}
- KET-LULUS: T/{urut}/UN16.15.D/PK.05.00/{tahun}
- UNDUR-DIRI: T/{urut}/UN16.15.D/KM.00.06/{tahun}
- TIDAK-BEASISWA: tanpa nomor
- Layanan 4, 5, dan 7: belum ada contoh; diatur staf.
Pengamatan (arti kode belum dipastikan): awalan B atau T; kode instansi tertulis "UN.16.15" (dengan titik) pada kedua Surat Aktif dan "UN16.15" (tanpa titik) pada Surat Lulus dan Pengunduran Diri; akhiran WD1 atau D tampaknya menunjuk pejabat yang atas namanya surat dibuat, tetapi Surat Aktif Pribadi yang juga a.n. Wakil Dekan I tidak memuat WD1; kode klasifikasi KM.00.00, KM.00.06, atau PK.05.00 berbeda per jenis surat; tahun empat digit di akhir.

Banding atas penolakan (opsional) [BELUM FINAL]

A1 menyebut jalur banding: mahasiswa meminta klarifikasi ke pimpinan untuk ditinjau manual. Belum ada di A2/A3. Pengajuan Ditolak bersifat akhir; mahasiswa melanjutkan dengan pengajuan baru.
