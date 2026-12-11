// Seed data awal untuk pengembangan dan pengujian: 8 jenis layanan, syaratnya, satu template per
// layanan, penanda tangan uji, dan akun uji untuk 6 peran. Jalankan dari folder server: npm run seed
//
// - Semua data akun PALSU (nama, NIM/NIP, email). Jangan ganti dengan data asli mahasiswa.
// - Kata sandi akun uji diambil dari SEED_PASSWORD di server/.env, tidak pernah ditulis di repo.
// - Aman dijalankan berulang: data yang sudah ada tidak ditimpa (termasuk template yang sudah disunting
//   staf dan kata sandi akun). Tidak ada baris yang dihapus.
// - Sumber daftar layanan dan syarat: docs/persyaratan-layanan.md. Bila dokumen itu berubah, ubah juga di sini.
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('../src/config/db');
const { KEPALA_SURAT, KAKI_SURAT } = require('../src/utils/templateSurat');
const { TEMPLATE_RESMI } = require('./templateResmi');
const { masalahIdentitasAkun } = require('../src/utils/identitasAkun');

const TIPE_FILE = 'pdf,jpg,png';

// Kepala dan kaki surat bawaan dipakai bersama dengan server (src/utils/templateSurat.js).
// Pembuka isi bawaan layanan tanpa contoh surat resmi; jabatan dari penanda tangan layanan (templateSurat.js KAKI_SURAT).
const pembuka = (judul) => `${judul}\nNomor: {{no_surat}}\n\nYang bertanda tangan di bawah ini, {{ttd_jabatan}} Fakultas Teknologi Informasi Universitas Andalas, menerangkan bahwa:\n\nNama: {{nama}}\nNIM: {{nim}}\nProgram Studi: {{prodi}}\n\n`;

const LAYANAN = [
  {
    kode: 'AKTIF-PRIBADI',
    nama: 'Surat Keterangan Aktif Kuliah (Keperluan Pribadi)',
    deskripsi: 'Keterangan status aktif kuliah untuk keperluan mahasiswa sendiri, misalnya beasiswa.',
    syarat: [
      ['KRS semester berjalan yang sudah ditandatangani Pembimbing Akademik', 1],
    ],
    // Template: database/templateResmi.js
  },
  {
    kode: 'AKTIF-ORTU',
    nama: 'Surat Keterangan Aktif Kuliah (Keperluan Orang Tua)',
    deskripsi: 'Keterangan status aktif kuliah untuk keperluan orang tua, misalnya tunjangan, Taspen, atau BPJS.',
    syarat: [
      ['KRS semester berjalan yang sudah ditandatangani Pembimbing Akademik', 1],
      ['SK terbaru orang tua (wajib bila orang tua berstatus PNS)', 0],
    ],
    // Template: database/templateResmi.js
  },
  {
    kode: 'KET-LULUS',
    nama: 'Surat Keterangan Lulus',
    deskripsi: 'Keterangan telah lulus sidang atau ujian komprehensif, sebelum ijazah terbit.',
    syarat: [
      ['Surat pengantar departemen yang menyatakan sudah lulus sidang atau ujian komprehensif', 1],
      ['Bukti kliring fakultas sudah selesai', 1],
      ['Bukti terdaftar di wisuda.unand.ac.id', 1],
      // Ditempel ke surat ([[foto]] di template); hanya gambar agar bisa dicetak di PDF.
      ['Pas foto 3x4', 1, 'jpg,png'],
    ],
    // Template: database/templateResmi.js
  },
  {
    kode: 'TIDAK-BEASISWA',
    nama: 'Surat Keterangan Tidak Menerima Beasiswa',
    deskripsi: 'Pernyataan bahwa mahasiswa tidak sedang menerima beasiswa dari sumber lain.',
    // Formulir pernyataan diunduh dari sistem (sudah terisi data), ditandatangani di atas meterai, lalu
    // diunggah sebagai PDF. Nama syarat harus sama dengan FORMULIR_MAHASISWA di src/utils/templateSurat.js.
    syarat: [
      ['Surat pernyataan bermeterai yang sudah ditandatangani (hasil pindai)', 1, 'pdf'],
    ],
    // Mahasiswa yang menandatangani; Wakil Dekan I hanya "Mengetahui" (migrasi 009, docs/alur-status.md).
    jenisTtd: 'mengetahui',
    // Template: database/templateResmi.js
  },
  {
    kode: 'PENYESUAIAN-UKT',
    nama: 'Permohonan Penyesuaian UKT',
    deskripsi: 'Permohonan penyesuaian Uang Kuliah Tunggal. Khusus mahasiswa S1 mulai semester 3, hanya sekali selama masa studi.',
    syarat: [
      ['Surat keterangan masih kuliah', 1],
      ['Surat keterangan penghasilan orang tua atau surat keterangan tidak mampu dari lurah', 1],
      ['KTP orang tua atau wali', 1],
      ['Kartu Keluarga', 1],
      ['Tagihan listrik 2 bulan terakhir', 1],
      ['Foto rumah tampak depan, belakang, dan dalam (masing-masing 2 foto, digabung dalam satu berkas)', 1],
    ],
    isi: pembuka('SURAT PERMOHONAN PENYESUAIAN UANG KULIAH TUNGGAL') + 'mengajukan permohonan penyesuaian Uang Kuliah Tunggal dengan alasan: {{keperluan}}.\n\nBerkas pendukung telah dilampirkan melalui sistem layanan kemahasiswaan.',
  },
  {
    kode: 'PENGEMBALIAN-UKT',
    nama: 'Pengembalian UKT',
    deskripsi: 'Permohonan pengembalian pembayaran UKT setelah ada SK penyesuaian UKT.',
    syarat: [
      ['Bukti pembayaran UKT', 1],
      ['SK Rektor tentang penyesuaian UKT yang memuat nama pemohon', 1],
      ['Buku tabungan (halaman yang memuat nama dan nomor rekening)', 1],
    ],
    isi: 'SURAT PERMOHONAN PENGEMBALIAN UANG KULIAH TUNGGAL\nNomor: {{no_surat}}\n\nKepada Yth. Wakil Dekan II Fakultas Teknologi Informasi Universitas Andalas\n\nYang bertanda tangan di bawah ini:\n\nNama: {{nama}}\nNIM: {{nim}}\nProgram Studi: {{prodi}}\n\nmengajukan permohonan pengembalian Uang Kuliah Tunggal dengan alasan: {{keperluan}}.\n\nBerkas pendukung telah dilampirkan melalui sistem layanan kemahasiswaan.',
  },
  {
    kode: 'UNDUR-DIRI',
    nama: 'Pengunduran Diri atau Pindah Mahasiswa',
    deskripsi: 'Permohonan pengunduran diri sebagai mahasiswa Fakultas Teknologi Informasi.',
    // Lampiran surat dinas: formulir permohonan resmi FTI yang ditandatangani mahasiswa, Ketua Departemen
    // (Mengetahui), dan Orang Tua/Wali, lalu dipindai (keputusan 6 Desember 2026, docs/persyaratan-layanan.md).
    syarat: [
      ['Surat permohonan pengunduran diri yang sudah ditandatangani (hasil pindai)', 1, 'pdf'],
    ],
    // Template: database/templateResmi.js (surat pengantar fakultas kepada Wakil Rektor I)
  },
  {
    kode: 'KLIRING-WISUDA',
    nama: 'Pendaftaran Wisuda Online atau Kliring Fakultas',
    deskripsi: 'Kliring fakultas sebagai syarat pendaftaran wisuda.',
    syarat: [
      ['Surat keterangan lunas UKT dari Keuangan Rektorat', 1],
      ['Surat keterangan bebas perpustakaan Universitas Andalas', 1],
      ['Surat keterangan bebas ruang baca FTI dan laboratorium program studi', 1],
    ],
    isi: pembuka('SURAT KETERANGAN KLIRING FAKULTAS') + 'telah menyelesaikan seluruh kewajiban administrasi di Fakultas Teknologi Informasi Universitas Andalas dan dapat mendaftar wisuda.\n\nSurat keterangan ini dibuat untuk keperluan: {{keperluan}}.',
  },
];

// Penanda tangan uji (PALSU, migrasi 004). Nama dan NIP bukan pejabat sungguhan; staf mengganti dengan
// data pejabat yang berlaku lewat aplikasi. NIP berawalan 99 agar tidak sama dengan nomor asli.
// Kunci objek = peran akun yang menyetujui surat atas jabatan itu (penanda_tangan.peran, migrasi 009).
const PENANDA_TANGAN = {
  kakor: { nama: 'Pejabat Uji Kepala Kantor, S.Kom', nip: '990000000000000101', pangkat_golongan: 'Penata Tk. I / III/d', jabatan: 'Kepala Kantor Sekretariat' },
  kasi: { nama: 'Pejabat Uji Kepala Seksi, S.E., M.M.', nip: '990000000000000102', pangkat_golongan: 'Penata Tk. I / III/d', jabatan: 'Kepala Seksi Umum & Akademik' },
  wadek1: { nama: 'Pejabat Uji Wakil Dekan I, M.T.', nip: '990000000000000103', pangkat_golongan: null, jabatan: 'Wakil Dekan I' },
  // Wakil Dekan II (migrasi 015) disiapkan untuk jaga-jaga; tidak ditunjuk untuk layanan mana pun.
  wadek2: { nama: 'Pejabat Uji Wakil Dekan II, M.T.', nip: '990000000000000105', pangkat_golongan: null, jabatan: 'Wakil Dekan II' },
  dekan: { nama: 'Pejabat Uji Dekan, M.T.', nip: '990000000000000104', pangkat_golongan: null, jabatan: 'Dekan' },
};

// Penanda tangan per layanan, mengikuti contoh surat resmi FTI: [kunci PENANDA_TANGAN, baris "atas nama"].
// Layanan yang belum punya template resmi (Penyesuaian UKT, Pengembalian UKT, Kliring/Wisuda) belum ditunjuk.
const PENUNJUKAN_TTD = {
  'AKTIF-PRIBADI': ['kakor', 'a.n. Wakil Dekan I'],
  'AKTIF-ORTU': ['kasi', 'a.n. Wakil Dekan I'],
  'KET-LULUS': ['dekan', null],
  'TIDAK-BEASISWA': ['wadek1', null],
  'UNDUR-DIRI': ['wadek1', 'a.n. Dekan'],
};

// Akun uji (palsu), mengikuti aturan identitas akun (utils/identitasAkun.js, keputusan pengguna 8 Desember 2026):
// NIM S1 FTI (digit 3-5 "115", digit 6 = prodi) dengan nomor urut 9xxx, email NIM_nama@student.unand.ac.id,
// dan email staf/pejabat @it.unand.ac.id. NIP berawalan 99 agar tidak sama dengan nomor asli.
// PERHATIAN: alamat ini berada di domain Unand sungguhan. Jangan pernah mengirim email sungguhan ke akun uji;
// fitur email harus memakai kotak surat uji (misalnya Ethereal) selama pengembangan.
// emailService.js melewati akun dengan email resmi berpola NIM_mahasiswauji@student... atau nama.uji@it...
// pada mode smtp; akun uji baru wajib mengikuti pola itu.
// Angkatan harus sama dengan dua digit pertama NIM.
const AKUN = [
  { identifier: '2311529001', nama: 'Mahasiswa Uji Satu', email: '2311529001_mahasiswauji@student.unand.ac.id', role: 'mahasiswa', prodi: 'Sistem Informasi', jenjang: 'S1', angkatan: 2023, no_hp: '080000000001', is_active: 1 },
  { identifier: '2611519002', nama: 'Mahasiswa Uji Dua', email: '2611519002_mahasiswauji@student.unand.ac.id', role: 'mahasiswa', prodi: 'Teknik Komputer', jenjang: 'S1', angkatan: 2026, no_hp: '080000000002', is_active: 1 },
  { identifier: '2211539003', nama: 'Mahasiswa Uji Nonaktif', email: '2211539003_mahasiswauji@student.unand.ac.id', role: 'mahasiswa', prodi: 'Informatika', jenjang: 'S1', angkatan: 2022, no_hp: '080000000003', is_active: 0 },
  // Angkatan 2018 sudah melewati 14 semester: login ditolak sampai staf memberi perpanjangan (migrasi 007).
  { identifier: '1811529004', nama: 'Mahasiswa Uji Lewat Masa Studi', email: '1811529004_mahasiswauji@student.unand.ac.id', role: 'mahasiswa', prodi: 'Sistem Informasi', jenjang: 'S1', angkatan: 2018, no_hp: '080000000004', is_active: 1 },
  { identifier: '990000000000000011', nama: 'Staf Akademik Uji', email: 'staf.uji@it.unand.ac.id', role: 'staf', is_active: 1 },
  { identifier: '990000000000000016', nama: 'Kepala Seksi Umum dan Akademik Uji', email: 'kasi.uji@it.unand.ac.id', role: 'kasi', is_active: 1 },
  { identifier: '990000000000000012', nama: 'Kepala Kantor Uji', email: 'kakor.uji@it.unand.ac.id', role: 'kakor', is_active: 1 },
  { identifier: '990000000000000013', nama: 'Wakil Dekan 1 Uji', email: 'wadek1.uji@it.unand.ac.id', role: 'wadek1', is_active: 1 },
  { identifier: '990000000000000017', nama: 'Wakil Dekan 2 Uji', email: 'wadek2.uji@it.unand.ac.id', role: 'wadek2', is_active: 1 },
  { identifier: '990000000000000014', nama: 'Dekan Uji', email: 'dekan.uji@it.unand.ac.id', role: 'dekan', is_active: 1 },
];

// Seed butuh kolom dari migrasi 002 sampai 005 dan 009, serta peran wadek2 dari migrasi 015; beri pesan jelas
// bila belum dijalankan (INSERT IGNORE dengan nilai ENUM yang belum ada akan menyimpan peran kosong).
const pastikanMigrasi = async (conn) => {
  const [[kolomPeran]] = await conn.query(
    `SELECT COLUMN_TYPE AS tipe FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'role'`
  );
  if (!String(kolomPeran?.tipe || '').includes("'wadek2'")) {
    throw new Error('Peran wadek2 (Wakil Dekan II) belum ada di users.role. Jalankan migrasi 015 lebih dulu.');
  }
  const [kolom009] = await conn.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND ((TABLE_NAME = 'penanda_tangan' AND COLUMN_NAME = 'peran')
         OR (TABLE_NAME = 'jenis_layanan' AND COLUMN_NAME = 'jenis_ttd'))`
  );
  if (kolom009.length < 2) {
    throw new Error('Kolom penanda_tangan.peran dan jenis_layanan.jenis_ttd belum ada. Jalankan migrasi 009 lebih dulu.');
  }
  const [kolomNomor] = await conn.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'template_surat' AND COLUMN_NAME = 'format_nomor'`
  );
  if (!kolomNomor.length) throw new Error('Kolom template_surat.format_nomor belum ada. Jalankan migrasi 005 lebih dulu.');
  const [kolomTtd] = await conn.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'jenis_layanan' AND COLUMN_NAME IN ('penanda_tangan_id', 'atas_nama')`
  );
  if (kolomTtd.length < 2) {
    throw new Error('Tabel penanda_tangan dan kolom jenis_layanan.penanda_tangan_id belum ada. Jalankan migrasi 004 lebih dulu.');
  }
  const [kolom] = await conn.query(
    `SELECT COLUMN_NAME FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME IN ('is_active', 'jenjang', 'angkatan')`
  );
  if (kolom.length < 3) {
    throw new Error('Kolom users.is_active/jenjang/angkatan belum ada. Jalankan migrasi 002 dan 003 lebih dulu.');
  }
};

// aktif(kode) menentukan is_active layanan yang baru dibuat (seed: semua aktif; data awal produksi:
// hanya layanan yang sudah punya penanda tangan dari contoh resmi). Layanan yang sudah ada tidak diubah.
const seedLayanan = async (conn, { aktif = () => 1 } = {}) => {
  let layananBaru = 0;
  let syaratBaru = 0;
  let templateBaru = 0;

  for (const layanan of LAYANAN) {
    const [hasil] = await conn.query(
      'INSERT IGNORE INTO jenis_layanan (kode_layanan, nama_layanan, deskripsi, is_active, jenis_ttd) VALUES (?, ?, ?, ?, ?)',
      [layanan.kode, layanan.nama, layanan.deskripsi, aktif(layanan.kode) ? 1 : 0, layanan.jenisTtd || 'menandatangani']
    );
    layananBaru += hasil.affectedRows;
    const [[{ id }]] = await conn.query('SELECT id FROM jenis_layanan WHERE kode_layanan = ?', [layanan.kode]);

    // syarat_layanan tidak punya kunci unik; cek berdasarkan nama agar tidak dobel saat dijalankan ulang.
    // [nama syarat, wajib, tipe file (opsional, bawaan TIPE_FILE)]
    for (const [namaSyarat, wajib, tipeFile = TIPE_FILE] of layanan.syarat) {
      const [hasilSyarat] = await conn.query(
        `INSERT INTO syarat_layanan (jenis_layanan_id, nama_syarat, tipe_file, is_required)
         SELECT ?, ?, ?, ? FROM DUAL
         WHERE NOT EXISTS (SELECT 1 FROM syarat_layanan WHERE jenis_layanan_id = ? AND nama_syarat = ?)`,
        [id, namaSyarat, tipeFile, wajib, id, namaSyarat]
      );
      syaratBaru += hasilSyarat.affectedRows;
    }

    // Satu template per layanan (kunci unik jenis_layanan_id); template yang sudah ada tidak ditimpa.
    // Layanan yang punya contoh surat resmi memakai database/templateResmi.js. Untuk database yang sudah
    // berjalan, perbarui lewat: npm run template:resmi
    const resmi = TEMPLATE_RESMI[layanan.kode];
    const [hasilTemplate] = await conn.query(
      'INSERT IGNORE INTO template_surat (jenis_layanan_id, header_surat, body_template, footer_surat, format_nomor) VALUES (?, ?, ?, ?, ?)',
      resmi ? [id, resmi.header, resmi.isi, resmi.footer, resmi.formatNomor || null] : [id, KEPALA_SURAT, layanan.isi, KAKI_SURAT, null]
    );
    templateBaru += hasilTemplate.affectedRows;
  }

  console.log(`Jenis layanan baru: ${layananBaru}, syarat baru: ${syaratBaru}, template baru: ${templateBaru}`);
};

// Penanda tangan uji dan penunjukannya. Yang sudah ada tidak ditimpa: penanda tangan dicari lewat NIP,
// dan layanan yang sudah punya penanda tangan (mungkin diatur staf) tidak diubah.
const seedPenandaTangan = async (conn) => {
  let baru = 0;
  let ditunjuk = 0;
  const idTtd = {};
  for (const [kunci, pt] of Object.entries(PENANDA_TANGAN)) {
    const [hasil] = await conn.query(
      'INSERT IGNORE INTO penanda_tangan (nama, nip, pangkat_golongan, jabatan, peran) VALUES (?, ?, ?, ?, ?)',
      [pt.nama, pt.nip, pt.pangkat_golongan, pt.jabatan, kunci]
    );
    baru += hasil.affectedRows;
    // Penanda tangan uji dari seed lama belum punya peran; isi hanya bila masih kosong.
    await conn.query('UPDATE penanda_tangan SET peran = ? WHERE nip = ? AND peran IS NULL', [kunci, pt.nip]);
    const [[{ id }]] = await conn.query('SELECT id FROM penanda_tangan WHERE nip = ?', [pt.nip]);
    idTtd[kunci] = id;
  }
  for (const [kode, [kunci, atasNama]] of Object.entries(PENUNJUKAN_TTD)) {
    const [hasil] = await conn.query(
      'UPDATE jenis_layanan SET penanda_tangan_id = ?, atas_nama = ? WHERE kode_layanan = ? AND penanda_tangan_id IS NULL',
      [idTtd[kunci], atasNama, kode]
    );
    ditunjuk += hasil.affectedRows;
  }
  console.log(`Penanda tangan uji baru: ${baru}, layanan yang baru ditunjuk penanda tangannya: ${ditunjuk}`);
};

const seedAkun = async (conn, kataSandi) => {
  // Akun uji ikut aturan identitas akun yang sama dengan pintu lain.
  for (const akun of AKUN) {
    const [masalah] = masalahIdentitasAkun(akun);
    if (masalah) throw new Error(`Akun uji ${akun.email} melanggar aturan identitas: ${masalah.pesan}`);
  }
  const hash = await bcrypt.hash(kataSandi, 10);
  let akunBaru = 0;
  for (const akun of AKUN) {
    // Akun dengan NIM/NIP atau email yang sama tidak ditimpa. Bila yang ada ternyata akun lain
    // (misalnya akun uji lama buatan manual), beri tahu agar tidak dikira gagal login.
    const [[lama]] = await conn.query(
      'SELECT identifier, email, role FROM users WHERE identifier = ? OR email = ? LIMIT 1',
      [akun.identifier, akun.email]
    );
    if (lama) {
      if (lama.identifier !== akun.identifier || lama.email !== akun.email || lama.role !== akun.role) {
        console.warn(`PERINGATAN: akun uji ${akun.email} (${akun.role}) dilewati karena NIM/NIP atau email-nya sudah dipakai akun lain. Akun yang sudah ada tidak diubah.`);
      }
      continue;
    }
    const [hasil] = await conn.query(
      `INSERT IGNORE INTO users (identifier, nama, email, password, role, prodi, jenjang, angkatan, no_hp, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [akun.identifier, akun.nama, akun.email, hash, akun.role, akun.prodi || null, akun.jenjang || null,
        akun.angkatan || null, akun.no_hp || null, akun.is_active]
    );
    akunBaru += hasil.affectedRows;
  }
  console.log(`Akun uji baru: ${akunBaru} dari ${AKUN.length} (akun yang sudah ada tidak diubah)`);
};

const main = async () => {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Seed data uji tidak boleh dijalankan saat NODE_ENV=production.');
  }
  const kataSandi = process.env.SEED_PASSWORD || '';
  if (kataSandi.length < 8) {
    throw new Error('Isi SEED_PASSWORD di server/.env (minimal 8 karakter) untuk kata sandi akun uji.');
  }

  const conn = await db.getConnection();
  try {
    await pastikanMigrasi(conn);
    await conn.beginTransaction();
    await seedLayanan(conn);
    await seedPenandaTangan(conn);
    await seedAkun(conn, kataSandi);
    await conn.commit();
    console.log('Seed selesai.');
  } catch (error) {
    await conn.rollback().catch(() => {});
    throw error;
  } finally {
    conn.release();
  }
};

// Dipakai ulang oleh database/dataAwal.js (data awal produksi tanpa akun uji).
module.exports = { LAYANAN, PENUNJUKAN_TTD, pastikanMigrasi, seedLayanan };

if (require.main === module) {
  main()
    .catch((error) => {
      console.error('Seed gagal:', error.message);
      process.exitCode = 1;
    })
    .finally(() => db.end());
}
