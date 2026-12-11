// Data awal untuk server produksi (keputusan pengguna 12 Desember 2026).
//
//   npm run data-awal:ekspor   (di komputer pengembangan) menyalin akun pejabat dan Staf Akademik yang aktif,
//                              penanda tangan, dan penunjukan penanda tangan per layanan ke
//                              server/data-awal/pejabat.json.
//   npm run data-awal          (di server) membuat 8 jenis layanan beserta syarat dan template resmi
//                              (5 aktif, 3 nonaktif), lalu memasang isi pejabat.json bila ada.
//
// Tidak ada akun mahasiswa; akun mahasiswa diisi Staf Akademik lewat Manajemen Akun (impor Excel).
// pejabat.json memuat nama, NIP, email, dan hash kata sandi asli, jadi foldernya diabaikan Git
// (repositori publik). Pindahkan berkas itu ke server secara manual seperti .env, lalu hapus setelah dipasang.
// Hash kata sandi disalin apa adanya, jadi username dan kata sandi di server sama dengan di komputer pengembangan.
// Foto profil tidak ikut (berkasnya ada di uploads/); pejabat bisa mengunggah ulang lewat Profil.
require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const { PENUNJUKAN_TTD, pastikanMigrasi, seedLayanan } = require('./seed');
const { masalahIdentitasAkun } = require('../src/utils/identitasAkun');

const BERKAS_BAWAAN = path.join(__dirname, '..', 'data-awal', 'pejabat.json');
const PERAN_PEJABAT = ['staf', 'kasi', 'kakor', 'wadek1', 'wadek2', 'dekan'];
const POLA_HASH = /^\$2[aby]\$\d{2}\$[./A-Za-z0-9]{53}$/;
const KOLOM_AKUN = ['identifier', 'nama', 'email', 'email_notifikasi', 'password', 'wajib_ganti_sandi',
  'sandi_awal_kedaluwarsa', 'role', 'no_hp', 'is_active'];

// Layanan yang aktif saat rilis: yang sudah punya contoh surat resmi dan penanda tangan (keputusan pengguna
// 12 Desember 2026). Penyesuaian UKT, Pengembalian UKT, dan Kliring/Wisuda dibuat nonaktif; FTI mengaktifkannya
// sendiri lewat Staf Akademik.
const layananAktif = (kode) => Object.hasOwn(PENUNJUKAN_TTD, kode);

// Periksa isi pejabat.json sebelum dipasang. Mengembalikan daftar masalah (kosong = aman).
const masalahDataPejabat = (data) => {
  const masalah = [];
  if (!data || !Array.isArray(data.akun) || !Array.isArray(data.penanda_tangan) || !Array.isArray(data.penunjukan)) {
    return ['Format berkas tidak dikenali (harus berisi akun, penanda_tangan, dan penunjukan).'];
  }
  data.akun.forEach((akun, i) => {
    const label = `akun ke-${i + 1} (${akun.role || 'tanpa peran'})`;
    if (!PERAN_PEJABAT.includes(akun.role)) masalah.push(`${label}: peran harus salah satu dari ${PERAN_PEJABAT.join(', ')}.`);
    if (!POLA_HASH.test(String(akun.password || ''))) masalah.push(`${label}: kata sandi bukan hash bcrypt.`);
    if (!akun.identifier || !akun.nama) masalah.push(`${label}: NIP/username dan nama wajib ada.`);
    for (const m of masalahIdentitasAkun(akun)) masalah.push(`${label}: ${m.pesan}`);
  });
  const dekanAktif = data.akun.filter((a) => a.role === 'dekan' && Number(a.is_active) === 1).length;
  if (dekanAktif > 1) masalah.push('Hanya boleh ada satu akun Dekan aktif.');
  const nipTtd = new Set(data.penanda_tangan.map((p) => p.nip));
  for (const p of data.penunjukan) {
    if (!nipTtd.has(p.nip)) masalah.push(`Penunjukan ${p.kode_layanan} merujuk penanda tangan yang tidak ada di berkas.`);
  }
  return masalah;
};

// Pasang isi pejabat.json. Yang sudah ada tidak ditimpa: akun dicari lewat NIP/username atau email,
// penanda tangan lewat NIP, dan layanan yang sudah punya penanda tangan tidak diubah.
const pasangPejabat = async (conn, data) => {
  let akunBaru = 0;
  let ttdBaru = 0;
  let ditunjuk = 0;
  for (const akun of data.akun) {
    const [[lama]] = await conn.query(
      'SELECT id FROM users WHERE identifier = ? OR email = ? LIMIT 1', [akun.identifier, akun.email]
    );
    if (lama) {
      console.warn(`Akun ${akun.role} dengan NIP/username atau email yang sama sudah ada; dilewati.`);
      continue;
    }
    const nilai = KOLOM_AKUN.map((k) => (akun[k] === undefined ? null : akun[k]));
    await conn.query(`INSERT INTO users (${KOLOM_AKUN.join(', ')}) VALUES (${KOLOM_AKUN.map(() => '?').join(', ')})`, nilai);
    akunBaru += 1;
  }
  for (const p of data.penanda_tangan) {
    const [hasil] = await conn.query(
      'INSERT IGNORE INTO penanda_tangan (nama, nip, pangkat_golongan, jabatan, peran, is_active) VALUES (?, ?, ?, ?, ?, ?)',
      [p.nama, p.nip, p.pangkat_golongan ?? null, p.jabatan, p.peran ?? null, p.is_active ?? 1]
    );
    ttdBaru += hasil.affectedRows;
  }
  for (const p of data.penunjukan) {
    const [hasil] = await conn.query(
      `UPDATE jenis_layanan SET penanda_tangan_id = (SELECT id FROM penanda_tangan WHERE nip = ?), atas_nama = ?
       WHERE kode_layanan = ? AND penanda_tangan_id IS NULL`,
      [p.nip, p.atas_nama ?? null, p.kode_layanan]
    );
    ditunjuk += hasil.affectedRows;
  }
  console.log(`Akun pejabat baru: ${akunBaru} dari ${data.akun.length}, penanda tangan baru: ${ttdBaru}, layanan yang ditunjuk penanda tangannya: ${ditunjuk}`);
};

const ekspor = async (db, berkas) => {
  const [akun] = await db.query(
    `SELECT ${KOLOM_AKUN.join(', ')} FROM users WHERE role <> 'mahasiswa' AND is_active = 1 ORDER BY id`
  );
  // Jangan membawa akun yang masih memakai kata sandi akun uji (SEED_PASSWORD) ke server produksi.
  const sandiSeed = process.env.SEED_PASSWORD || '';
  if (sandiSeed) {
    for (const a of akun) {
      if (await bcrypt.compare(sandiSeed, a.password)) {
        throw new Error(`Akun ${a.role} (${a.email}) masih memakai kata sandi akun uji. Ganti kata sandinya atau nonaktifkan akunnya dulu.`);
      }
    }
  }
  // NIP berawalan 99 = penanda tangan palsu dari seed; tidak ikut.
  const [penandaTangan] = await db.query(
    `SELECT nama, nip, pangkat_golongan, jabatan, peran, is_active FROM penanda_tangan
     WHERE is_active = 1 AND nip IS NOT NULL AND nip NOT LIKE '99%' ORDER BY id`
  );
  const [penunjukan] = await db.query(
    `SELECT jl.kode_layanan, pt.nip, jl.atas_nama FROM jenis_layanan jl
     JOIN penanda_tangan pt ON pt.id = jl.penanda_tangan_id
     WHERE pt.is_active = 1 AND pt.nip NOT LIKE '99%' ORDER BY jl.id`
  );
  const data = { dibuat: new Date().toISOString(), akun, penanda_tangan: penandaTangan, penunjukan };
  const masalah = masalahDataPejabat(data);
  if (masalah.length) throw new Error(`Data pejabat belum layak diekspor:\n- ${masalah.join('\n- ')}`);
  fs.mkdirSync(path.dirname(berkas), { recursive: true });
  fs.writeFileSync(berkas, JSON.stringify(data, null, 2), { mode: 0o600 });
  console.log(`Diekspor ke ${berkas}: ${akun.length} akun (${akun.map((a) => a.role).join(', ')}), ${penandaTangan.length} penanda tangan, ${penunjukan.length} penunjukan layanan.`);
  console.log('Berkas ini memuat data pribadi dan hash kata sandi: jangan di-commit atau dibagikan di chat.');
};

const pasang = async (db, berkas) => {
  let data = null;
  if (fs.existsSync(berkas)) {
    data = JSON.parse(fs.readFileSync(berkas, 'utf8'));
    const masalah = masalahDataPejabat(data);
    if (masalah.length) throw new Error(`Isi ${berkas} tidak valid:\n- ${masalah.join('\n- ')}`);
  }
  const conn = await db.getConnection();
  try {
    await pastikanMigrasi(conn);
    await conn.beginTransaction();
    await seedLayanan(conn, { aktif: layananAktif });
    if (data) await pasangPejabat(conn, data);
    await conn.commit();
  } catch (error) {
    await conn.rollback().catch(() => {});
    throw error;
  } finally {
    conn.release();
  }
  if (!data) {
    console.warn(`Berkas ${berkas} tidak ada: akun pejabat dan penanda tangan belum dibuat. Buat Dekan lewat npm run buat-dekan.`);
  }
  console.log('Data awal selesai.');
};

module.exports = { layananAktif, masalahDataPejabat, pasangPejabat };

if (require.main === module) {
  const [perintah, berkasArg] = process.argv.slice(2);
  const berkas = berkasArg ? path.resolve(berkasArg) : BERKAS_BAWAAN;
  const db = require('../src/config/db');
  const jalan = perintah === 'ekspor' ? ekspor : perintah === 'pasang' ? pasang : null;
  if (!jalan) {
    console.error('Pemakaian: node database/dataAwal.js ekspor|pasang [berkas.json]');
    process.exitCode = 1;
    db.end();
  } else {
    jalan(db, berkas)
      .catch((error) => {
        console.error('Data awal gagal:', error.message);
        process.exitCode = 1;
      })
      .finally(() => db.end());
  }
}
