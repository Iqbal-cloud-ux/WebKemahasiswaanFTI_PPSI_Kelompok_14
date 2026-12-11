// Menjalankan struktur database dan migrasi secara berurutan (keputusan pengguna 12 Desember 2026).
//
//   npm run migrasi           database kosong: impor schema.sql lalu semua migrasi; database yang sudah ada:
//                             hanya migrasi yang belum tercatat di tabel riwayat_migrasi.
//   npm run migrasi -- cek    tampilkan migrasi yang belum dijalankan tanpa mengubah apa pun.
//
// Database (DB_NAME di server/.env) harus sudah dibuat. Migrasi yang sudah jalan dicatat di tabel riwayat_migrasi
// (dibuat skrip ini). Database lama yang dimigrasi manual lewat phpMyAdmin belum punya catatan, jadi semua migrasi
// dijalankan ulang sekali; itu aman karena setiap migrasi 001-016 sudah diuji bisa dijalankan dua kali.
// Migrasi baru WAJIB tetap aman dijalankan ulang (IF NOT EXISTS, UPDATE yang berpenjaga) dan bernama NNN_nama.sql.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const FOLDER_MIGRASI = path.join(__dirname, 'migrations');
const BERKAS_SKEMA = path.join(__dirname, 'schema.sql');
const POLA_NAMA = /^\d{3}_[a-z0-9_]+\.sql$/;

// Urutkan nama berkas migrasi dan pilih yang belum tercatat. Nama yang tidak mengikuti pola NNN_nama.sql atau
// nomor yang dipakai dua kali ditolak, supaya urutan tidak pernah ambigu.
const migrasiTertunda = (semuaBerkas, sudahJalan) => {
  const sql = semuaBerkas.filter((f) => f.endsWith('.sql'));
  const salah = sql.filter((f) => !POLA_NAMA.test(f));
  if (salah.length) throw new Error(`Nama berkas migrasi tidak sesuai pola NNN_nama.sql: ${salah.join(', ')}`);
  const urut = [...sql].sort();
  const nomor = urut.map((f) => f.slice(0, 3));
  const ganda = nomor.filter((n, i) => nomor.indexOf(n) !== i);
  if (ganda.length) throw new Error(`Nomor migrasi dipakai lebih dari sekali: ${[...new Set(ganda)].join(', ')}`);
  const sudah = new Set(sudahJalan);
  return urut.filter((f) => !sudah.has(f));
};

const sambung = () => mysql.createConnection({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  database: process.env.DB_NAME || 'fti_kemahasiswaan_db',
  multipleStatements: true,
});

const adaTabel = async (conn, nama) => {
  const [baris] = await conn.query(
    'SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?', [nama]
  );
  return baris.length > 0;
};

const jalankan = async ({ cekSaja }) => {
  const conn = await sambung();
  try {
    const kosong = !(await adaTabel(conn, 'users'));
    const adaRiwayat = await adaTabel(conn, 'riwayat_migrasi');
    const sudah = adaRiwayat ? (await conn.query('SELECT nama FROM riwayat_migrasi'))[0].map((b) => b.nama) : [];
    const tertunda = migrasiTertunda(fs.readdirSync(FOLDER_MIGRASI), sudah);

    if (cekSaja) {
      if (kosong) console.log('Database masih kosong: schema.sql akan diimpor lebih dulu.');
      console.log(tertunda.length ? `Belum dijalankan (${tertunda.length}):\n- ${tertunda.join('\n- ')}` : 'Semua migrasi sudah dijalankan.');
      return;
    }

    if (kosong) {
      console.log('Database kosong: mengimpor schema.sql ...');
      await conn.query(fs.readFileSync(BERKAS_SKEMA, 'utf8'));
    }
    await conn.query(
      `CREATE TABLE IF NOT EXISTS riwayat_migrasi (
         nama varchar(100) NOT NULL,
         dijalankan_at timestamp NOT NULL DEFAULT current_timestamp(),
         PRIMARY KEY (nama)
       ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci`
    );
    if (!tertunda.length) {
      console.log('Semua migrasi sudah dijalankan.');
      return;
    }
    // Perubahan struktur (ALTER/CREATE) di MySQL tidak bisa dibatalkan dengan transaksi, jadi setiap berkas dicatat
    // segera setelah berhasil. Bila satu berkas gagal, proses berhenti; perbaiki lalu jalankan lagi.
    for (const berkas of tertunda) {
      process.stdout.write(`Menjalankan ${berkas} ... `);
      try {
        await conn.query(fs.readFileSync(path.join(FOLDER_MIGRASI, berkas), 'utf8'));
      } catch (error) {
        console.log('gagal');
        throw new Error(`Migrasi ${berkas} gagal: ${error.message}. Migrasi sesudahnya tidak dijalankan.`);
      }
      await conn.query('INSERT IGNORE INTO riwayat_migrasi (nama) VALUES (?)', [berkas]);
      console.log('selesai');
    }
    console.log(`${tertunda.length} migrasi dijalankan.`);
  } finally {
    await conn.end();
  }
};

module.exports = { migrasiTertunda };

if (require.main === module) {
  const perintah = process.argv[2];
  if (perintah && perintah !== 'cek') {
    console.error('Pemakaian: node database/migrasi.js [cek]');
    process.exitCode = 1;
  } else {
    jalankan({ cekSaja: perintah === 'cek' }).catch((error) => {
      console.error('Migrasi gagal:', error.code === 'ER_BAD_DB_ERROR'
        ? `database ${process.env.DB_NAME} belum dibuat. Buat dulu lewat phpMyAdmin atau CREATE DATABASE.`
        : error.message);
      process.exitCode = 1;
    });
  }
}
