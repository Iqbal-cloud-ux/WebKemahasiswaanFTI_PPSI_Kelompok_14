// Cadangan dan pemulihan data SILMA (database + folder uploads/). Alat untuk uji KNF-02 (#113).
//
//   npm run cadangan                      buat cadangan baru
//   npm run cadangan:daftar               daftar cadangan yang ada
//   npm run pulihkan -- <nama-cadangan>   lihat apa yang akan dipulihkan (belum mengubah apa pun)
//   npm run pulihkan -- <nama-cadangan> --ya   pulihkan sungguhan
//
// Satu cadangan = satu folder di server/cadangan/ (atau CADANGAN_DIR di .env) berisi:
//   data.sql        struktur dan isi semua tabel (bisa juga diimpor lewat phpMyAdmin)
//   uploads/        salinan server/uploads (surat terbit dan berkas persyaratan)
//   manifest.json   waktu, jumlah baris per tabel, jumlah berkas, dan SHA-256 data.sql untuk pemeriksaan
// Cadangan memuat data pribadi mahasiswa dan hash kata sandi: jangan di-commit atau dibagikan. Folder
// server/cadangan/ sudah diabaikan Git. Masa simpan cadangan [BELUM FINAL]; skrip ini tidak menghapus cadangan lama.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const readline = require('readline');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });
const mysql = require('mysql2/promise');

const FOLDER_SERVER = path.join(__dirname, '..');
const FOLDER_UPLOADS = path.join(FOLDER_SERVER, 'uploads');
const FOLDER_CADANGAN = path.resolve(FOLDER_SERVER, process.env.CADANGAN_DIR || 'cadangan');
// Batas ukuran satu perintah INSERT, di bawah max_allowed_packet bawaan MySQL/MariaDB (1 MB).
const MAKS_BYTE_PERINTAH = 800 * 1024;

const koneksi = () => mysql.createConnection({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASS || '',
  database: process.env.DB_NAME || 'fti_kemahasiswaan_db',
  dateStrings: true, // tanggal disalin apa adanya, tanpa pergeseran zona waktu
  charset: 'utf8mb4',
});

const stempelWaktu = () => {
  const d = new Date();
  const dua = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${dua(d.getMonth() + 1)}${dua(d.getDate())}-${dua(d.getHours())}${dua(d.getMinutes())}${dua(d.getSeconds())}`;
};

const sha256Berkas = (berkas) => new Promise((selesai, gagal) => {
  const hash = crypto.createHash('sha256');
  fs.createReadStream(berkas).on('data', (b) => hash.update(b)).on('end', () => selesai(hash.digest('hex'))).on('error', gagal);
});

// Daftar berkas di folder (rekursif), tanpa .gitkeep.
const daftarBerkas = (folder, dasar = folder) => {
  if (!fs.existsSync(folder)) return [];
  return fs.readdirSync(folder, { withFileTypes: true }).flatMap((isi) => {
    const lengkap = path.join(folder, isi.name);
    if (isi.isDirectory()) return daftarBerkas(lengkap, dasar);
    return isi.name === '.gitkeep' ? [] : [path.relative(dasar, lengkap)];
  });
};

const daftarTabel = async (conn) => {
  const [baris] = await conn.query("SHOW FULL TABLES WHERE Table_type = 'BASE TABLE'");
  return baris.map((b) => Object.values(b)[0]);
};

const hitungBaris = async (conn, tabel) => {
  const hasil = {};
  for (const nama of tabel) {
    const [[{ n }]] = await conn.query('SELECT COUNT(*) AS n FROM ??', [nama]);
    hasil[nama] = Number(n);
  }
  return hasil;
};

// Setiap perintah SQL ditulis dalam satu baris (nilai teks sudah di-escape, jadi tidak memuat baris baru),
// sehingga pemulihan bisa menjalankannya satu per satu.
const buatCadangan = async ({ label = '' } = {}) => {
  const nama = `cadangan-${stempelWaktu()}${label ? `-${label}` : ''}`;
  const folder = path.join(FOLDER_CADANGAN, nama);
  fs.mkdirSync(folder, { recursive: true });
  const conn = await koneksi();
  try {
    // Satu potret data yang konsisten walau server sedang dipakai (cadangan harian berjalan saat server hidup).
    await conn.query('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT');
    const tabel = await daftarTabel(conn);
    const keluaran = fs.createWriteStream(path.join(folder, 'data.sql'), { encoding: 'utf8' });
    const tulis = (teks) => new Promise((ok) => (keluaran.write(`${teks}\n`) ? ok() : keluaran.once('drain', ok)));
    await tulis(`-- Cadangan SILMA ${nama}. Memuat data pribadi: jangan di-commit atau dibagikan.`);
    await tulis('SET NAMES utf8mb4;');
    await tulis('SET FOREIGN_KEY_CHECKS = 0;');
    const jumlahBaris = {};
    for (const nama_tabel of tabel) {
      const [[buat]] = await conn.query('SHOW CREATE TABLE ??', [nama_tabel]);
      await tulis(`DROP TABLE IF EXISTS ${mysql.escapeId(nama_tabel)};`);
      await tulis(`${buat['Create Table'].replace(/\s*\n\s*/g, ' ')};`);
      const [baris] = await conn.query({ sql: 'SELECT * FROM ??', values: [nama_tabel], rowsAsArray: true });
      jumlahBaris[nama_tabel] = baris.length;
      let kelompok = [];
      let ukuran = 0;
      const kirim = async () => {
        if (!kelompok.length) return;
        await tulis(`${mysql.format('INSERT INTO ?? VALUES ?', [nama_tabel, kelompok])};`);
        kelompok = [];
        ukuran = 0;
      };
      for (const b of baris) {
        const perkiraan = mysql.format('(?)', [b]).length;
        if (kelompok.length && ukuran + perkiraan > MAKS_BYTE_PERINTAH) await kirim();
        kelompok.push(b);
        ukuran += perkiraan;
      }
      await kirim();
    }
    await tulis('SET FOREIGN_KEY_CHECKS = 1;');
    await new Promise((ok) => keluaran.end(ok));

    const berkas = daftarBerkas(FOLDER_UPLOADS);
    for (const relatif of berkas) {
      const tujuan = path.join(folder, 'uploads', relatif);
      fs.mkdirSync(path.dirname(tujuan), { recursive: true });
      fs.copyFileSync(path.join(FOLDER_UPLOADS, relatif), tujuan);
    }
    const manifest = {
      nama,
      dibuat: new Date().toISOString(),
      database: process.env.DB_NAME || 'fti_kemahasiswaan_db',
      jumlah_baris: jumlahBaris,
      jumlah_berkas_uploads: berkas.length,
      sha256_data_sql: await sha256Berkas(path.join(folder, 'data.sql')),
    };
    fs.writeFileSync(path.join(folder, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    return { folder, manifest };
  } finally {
    await conn.end();
  }
};

const bacaManifest = (folder) => {
  const berkas = path.join(folder, 'manifest.json');
  if (!fs.existsSync(berkas)) throw new Error(`Cadangan tidak ditemukan atau tidak lengkap: ${folder}`);
  return JSON.parse(fs.readFileSync(berkas, 'utf8'));
};

const pulihkan = async (namaCadangan, { ya }) => {
  if (!namaCadangan || /[\\/]|\.\./.test(namaCadangan)) throw new Error('Sebutkan nama cadangan, misalnya: npm run pulihkan -- cadangan-20261209-101500');
  const folder = path.join(FOLDER_CADANGAN, namaCadangan);
  const manifest = bacaManifest(folder);
  const sqlBerkas = path.join(folder, 'data.sql');
  if (await sha256Berkas(sqlBerkas) !== manifest.sha256_data_sql) {
    throw new Error('data.sql tidak cocok dengan manifest.json (berkas rusak atau diubah). Pemulihan dibatalkan.');
  }
  const totalBaris = Object.values(manifest.jumlah_baris).reduce((a, b) => a + b, 0);
  console.log(`Cadangan ${manifest.nama} (dibuat ${manifest.dibuat}): ${Object.keys(manifest.jumlah_baris).length} tabel, ${totalBaris} baris, ${manifest.jumlah_berkas_uploads} berkas. Pemeriksaan SHA-256: cocok.`);
  if (!ya) {
    console.log(`\nPemulihan akan MENGGANTI isi database "${process.env.DB_NAME || 'fti_kemahasiswaan_db'}" dan folder server/uploads dengan isi cadangan ini.`);
    console.log('Keadaan sekarang dicadangkan otomatis lebih dulu. Hentikan server (npm run dev) sebelum melanjutkan.');
    console.log(`Untuk melanjutkan: npm run pulihkan -- ${namaCadangan} --ya`);
    return;
  }

  const pengaman = await buatCadangan({ label: 'sebelum-pulih' });
  console.log(`Keadaan sebelum pemulihan dicadangkan di: ${path.relative(FOLDER_SERVER, pengaman.folder)}`);

  const conn = await koneksi();
  try {
    const baris = readline.createInterface({ input: fs.createReadStream(sqlBerkas, { encoding: 'utf8' }), crlfDelay: Infinity });
    let perintah = 0;
    for await (const teks of baris) {
      const sql = teks.trim();
      if (!sql || sql.startsWith('--')) continue;
      await conn.query(sql);
      perintah += 1;
    }
    await conn.query('SET FOREIGN_KEY_CHECKS = 1');
    console.log(`Database dipulihkan (${perintah} perintah SQL).`);

    for (const relatif of daftarBerkas(FOLDER_UPLOADS)) fs.rmSync(path.join(FOLDER_UPLOADS, relatif));
    const berkas = daftarBerkas(path.join(folder, 'uploads'));
    for (const relatif of berkas) {
      const tujuan = path.join(FOLDER_UPLOADS, relatif);
      fs.mkdirSync(path.dirname(tujuan), { recursive: true });
      fs.copyFileSync(path.join(folder, 'uploads', relatif), tujuan);
    }
    console.log(`Folder uploads dipulihkan (${berkas.length} berkas).`);

    // Pemeriksaan: jumlah baris dan berkas harus sama dengan saat cadangan dibuat.
    const sekarang = await hitungBaris(conn, Object.keys(manifest.jumlah_baris));
    const selisih = Object.entries(manifest.jumlah_baris).filter(([tabel, n]) => sekarang[tabel] !== n);
    const berkasSekarang = daftarBerkas(FOLDER_UPLOADS).length;
    if (selisih.length || berkasSekarang !== manifest.jumlah_berkas_uploads) {
      selisih.forEach(([tabel, n]) => console.log(`  SELISIH ${tabel}: cadangan ${n}, sekarang ${sekarang[tabel]}`));
      if (berkasSekarang !== manifest.jumlah_berkas_uploads) console.log(`  SELISIH berkas: cadangan ${manifest.jumlah_berkas_uploads}, sekarang ${berkasSekarang}`);
      process.exitCode = 1;
      console.log('Pemulihan selesai DENGAN SELISIH. Periksa pesan di atas.');
    } else {
      console.log('Pemeriksaan: semua jumlah baris dan berkas sama dengan cadangan. Pemulihan berhasil.');
    }
  } finally {
    await conn.end();
  }
};

const daftar = () => {
  if (!fs.existsSync(FOLDER_CADANGAN)) return console.log('Belum ada cadangan.');
  const isi = fs.readdirSync(FOLDER_CADANGAN).filter((n) => fs.existsSync(path.join(FOLDER_CADANGAN, n, 'manifest.json'))).sort();
  if (!isi.length) return console.log('Belum ada cadangan.');
  for (const nama of isi) {
    const m = bacaManifest(path.join(FOLDER_CADANGAN, nama));
    const total = Object.values(m.jumlah_baris).reduce((a, b) => a + b, 0);
    console.log(`${nama}  ${total} baris, ${m.jumlah_berkas_uploads} berkas`);
  }
  return null;
};

const main = async () => {
  const [perintah, ...sisa] = process.argv.slice(2);
  if (perintah === 'buat') {
    const { folder, manifest } = await buatCadangan();
    const total = Object.values(manifest.jumlah_baris).reduce((a, b) => a + b, 0);
    console.log(`Cadangan dibuat: ${path.relative(FOLDER_SERVER, folder)} (${Object.keys(manifest.jumlah_baris).length} tabel, ${total} baris, ${manifest.jumlah_berkas_uploads} berkas).`);
    console.log('Isinya memuat data pribadi: simpan di tempat aman, jangan di-commit atau dibagikan.');
  } else if (perintah === 'daftar') {
    daftar();
  } else if (perintah === 'pulihkan') {
    await pulihkan(sisa.find((a) => !a.startsWith('--')), { ya: sisa.includes('--ya') });
  } else {
    console.log('Pemakaian: npm run cadangan | npm run cadangan:daftar | npm run pulihkan -- <nama-cadangan> [--ya]');
    process.exitCode = 1;
  }
};

if (require.main === module) {
  main().catch((error) => {
    console.error(`Gagal: ${error.message}`);
    process.exitCode = 1;
  });
}

// Cadangan harian otomatis (label "harian"): hanya cadangan berlabel ini yang dihapus bila melebihi batas simpan.
// Cadangan manual dan "sebelum-pulih" tidak pernah dihapus otomatis.
const POLA_HARIAN = /^cadangan-\d{8}-\d{6}-harian$/;
const daftarCadanganHarian = () => (fs.existsSync(FOLDER_CADANGAN)
  ? fs.readdirSync(FOLDER_CADANGAN).filter((nama) => POLA_HARIAN.test(nama)).sort()
  : []);
const hapusCadanganHarianLama = (simpan) => {
  const semua = daftarCadanganHarian();
  const dihapus = semua.slice(0, Math.max(0, semua.length - simpan));
  for (const nama of dihapus) fs.rmSync(path.join(FOLDER_CADANGAN, nama), { recursive: true, force: true });
  return dihapus;
};
// Waktu cadangan harian terakhir (dari nama folder), atau null.
const waktuCadanganHarianTerakhir = () => {
  const terakhir = daftarCadanganHarian().at(-1);
  if (!terakhir) return null;
  const [, t, j] = terakhir.match(/^cadangan-(\d{8})-(\d{6})/);
  return new Date(Number(t.slice(0, 4)), Number(t.slice(4, 6)) - 1, Number(t.slice(6, 8)), Number(j.slice(0, 2)), Number(j.slice(2, 4)), Number(j.slice(4, 6)));
};

module.exports = { buatCadangan, pulihkan, daftarBerkas, hapusCadanganHarianLama, waktuCadanganHarianTerakhir, FOLDER_CADANGAN };
