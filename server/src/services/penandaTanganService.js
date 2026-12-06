// Kelola data pejabat penanda tangan surat oleh Staf Akademik (tabel penanda_tangan, migrasi 004 dan 009).
// Nama dan NIP pejabat sungguhan hanya diisi lewat sini, tidak pernah ditulis di kode, seed, atau dokumen
// (repositori publik). Pejabat tidak bisa dihapus karena datanya disalin ke draf dan surat; cukup dinonaktifkan.
// Pejabat yang masih ditunjuk sebuah layanan tidak boleh dinonaktifkan, agar layanan itu tidak kehilangan
// penanda tangan tanpa disadari (docs/alur-status.md "Penandatangan per jenis surat").
const db = require('../config/db');
const { LogAktivitas } = require('../models/logModel');
const { denganTransaksi } = require('../utils/transaksi');
const { GalatAplikasi } = require('../utils/galat');
const { PERAN_PENANDATANGAN, NAMA_PERAN } = require('../utils/rantaiPersetujuan');

const POLA_NIP = /^\d{8,30}$/;

const pastikanStaf = (aktor) => {
  if (aktor?.role !== 'staf') throw new GalatAplikasi('Hanya Staf Akademik yang dapat mengelola penanda tangan', 403);
};

const teks = (nilai) => (typeof nilai === 'string' ? nilai.replace(/\s+/g, ' ').trim() : '');

const validasi = (input = {}) => {
  const nama = teks(input.nama);
  const nip = teks(input.nip).replace(/\s/g, '');
  const pangkat = teks(input.pangkat_golongan);
  const jabatan = teks(input.jabatan);
  const peran = input.peran;
  if (nama.length < 3 || nama.length > 150) throw new GalatAplikasi('Nama pejabat (beserta gelar) wajib diisi, 3–150 karakter', 400);
  if (!POLA_NIP.test(nip)) throw new GalatAplikasi('NIP wajib diisi dengan 8–30 digit angka', 400);
  if (pangkat.length > 100) throw new GalatAplikasi('Pangkat/golongan maksimal 100 karakter', 400);
  if (jabatan.length < 3 || jabatan.length > 150) throw new GalatAplikasi('Jabatan wajib diisi, 3–150 karakter. Contoh: Kepala Kantor Sekretariat', 400);
  if (!PERAN_PENANDATANGAN.includes(peran)) {
    throw new GalatAplikasi(`Pilih peran persetujuan: ${PERAN_PENANDATANGAN.map((p) => NAMA_PERAN[p]).join(', ')}`, 400);
  }
  return { nama, nip, pangkat: pangkat || null, jabatan, peran };
};

const log = (executor, aktor, action, description) => LogAktivitas.create({
  userId: aktor.id, action, description, ipAddress: aktor.ip,
}, executor);

// Semua pejabat (aktif dan nonaktif) beserta layanan yang menunjuknya.
const daftar = async (aktor) => {
  pastikanStaf(aktor);
  const [rows] = await db.query(
    `SELECT pt.id, pt.nama, pt.nip, pt.pangkat_golongan, pt.jabatan, pt.peran, pt.is_active, pt.updated_at,
       GROUP_CONCAT(j.nama_layanan ORDER BY j.id SEPARATOR '||') AS layanan
     FROM penanda_tangan pt LEFT JOIN jenis_layanan j ON j.penanda_tangan_id = pt.id
     GROUP BY pt.id
     ORDER BY pt.is_active DESC, pt.jabatan, pt.nama`
  );
  return rows.map((row) => ({
    id: row.id,
    nama: row.nama,
    nip: row.nip,
    pangkat_golongan: row.pangkat_golongan,
    jabatan: row.jabatan,
    peran: row.peran,
    is_active: Number(row.is_active) === 1,
    updated_at: row.updated_at,
    layanan: row.layanan ? row.layanan.split('||') : [],
  }));
};

const simpanBaris = async (conn, sql, parameter) => {
  try {
    return await conn.query(sql, parameter);
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') throw new GalatAplikasi('NIP ini sudah dipakai pejabat lain', 409);
    throw error;
  }
};

const tambah = (input, aktor) => {
  pastikanStaf(aktor);
  const data = validasi(input);
  return denganTransaksi(async (conn) => {
    const [hasil] = await simpanBaris(
      conn,
      'INSERT INTO penanda_tangan (nama, nip, pangkat_golongan, jabatan, peran, is_active) VALUES (?, ?, ?, ?, ?, 1)',
      [data.nama, data.nip, data.pangkat, data.jabatan, data.peran]
    );
    await log(conn, aktor, 'tambah_penanda_tangan', `Menambah penanda tangan #${hasil.insertId}: ${data.jabatan} (${NAMA_PERAN[data.peran]})`);
    return { id: hasil.insertId };
  });
};

// Perubahan berlaku untuk draf yang disimpan sesudahnya; draf dan surat yang sudah ada memakai salinannya sendiri.
const ubah = (id, input, aktor) => {
  pastikanStaf(aktor);
  const data = validasi(input);
  return denganTransaksi(async (conn) => {
    const [[lama]] = await conn.query('SELECT id FROM penanda_tangan WHERE id = ? FOR UPDATE', [id]);
    if (!lama) throw new GalatAplikasi('Penanda tangan tidak ditemukan', 404);
    await simpanBaris(
      conn,
      'UPDATE penanda_tangan SET nama = ?, nip = ?, pangkat_golongan = ?, jabatan = ?, peran = ? WHERE id = ?',
      [data.nama, data.nip, data.pangkat, data.jabatan, data.peran, id]
    );
    await log(conn, aktor, 'ubah_penanda_tangan_data', `Mengubah penanda tangan #${id}: ${data.jabatan} (${NAMA_PERAN[data.peran]})`);
    return { id };
  });
};

const ubahStatus = (id, aktif, aktor) => {
  pastikanStaf(aktor);
  return denganTransaksi(async (conn) => {
    const [[pejabat]] = await conn.query('SELECT id, jabatan FROM penanda_tangan WHERE id = ? FOR UPDATE', [id]);
    if (!pejabat) throw new GalatAplikasi('Penanda tangan tidak ditemukan', 404);
    if (!aktif) {
      const [dipakai] = await conn.query('SELECT nama_layanan FROM jenis_layanan WHERE penanda_tangan_id = ?', [id]);
      if (dipakai.length > 0) {
        throw new GalatAplikasi(
          `Penanda tangan ini masih ditunjuk untuk: ${dipakai.map((l) => l.nama_layanan).join(', ')}. Ganti penanda tangan layanan tersebut di tab Template Surat sebelum menonaktifkan`,
          409
        );
      }
    }
    await conn.query('UPDATE penanda_tangan SET is_active = ? WHERE id = ?', [aktif ? 1 : 0, id]);
    await log(conn, aktor, 'ubah_status_penanda_tangan', `Penanda tangan #${id} (${pejabat.jabatan}) ${aktif ? 'diaktifkan' : 'dinonaktifkan'}`);
    return { id, is_active: Boolean(aktif) };
  });
};

module.exports = { daftar, tambah, ubah, ubahStatus };
