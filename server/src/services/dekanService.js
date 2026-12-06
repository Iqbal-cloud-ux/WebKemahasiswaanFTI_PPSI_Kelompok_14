// Halaman Dekan (#91): antrean, detail, riwayat, dan keputusan atas surat yang penandatangannya Dekan.
// Sejak penandatangan per surat (6 Desember 2026), proses setujui/kembalikan/tolak ada di
// penerbitanService dan dipakai bersama pejabat penandatangan lain; di sini hanya dibatasi untuk Dekan.
const db = require('../config/db');
const { detail: detailParaf } = require('./parafService');
const penerbitan = require('./penerbitanService');
const { GalatAplikasi } = require('../utils/galat');

const periksaAktor = (aktor) => {
  if (aktor?.role !== 'dekan') throw new GalatAplikasi('Hanya Dekan yang dapat mengambil keputusan di halaman ini', 403);
};

const antrean = async () => {
  const [rows] = await db.query(
    `SELECT p.id, p.no_referensi, p.status, p.created_at, p.updated_at, j.nama_layanan,
       u.nama AS mahasiswa_nama, u.identifier AS mahasiswa_nim, s.updated_at AS draf_updated_at
     FROM pengajuan p
     JOIN jenis_layanan j ON j.id = p.jenis_layanan_id
     JOIN users u ON u.id = p.mahasiswa_id
     LEFT JOIN surat_resmi s ON s.pengajuan_id = p.id
     WHERE p.status = 'pending_dekan'
     ORDER BY p.updated_at, p.id`
  );
  return rows.map((row) => ({
    pengajuan_id: row.id,
    no_referensi: row.no_referensi,
    status: row.status,
    nama_layanan: row.nama_layanan,
    mahasiswa: { nama: row.mahasiswa_nama, nim: row.mahasiswa_nim },
    created_at: row.created_at,
    masuk_tahap_at: row.updated_at,
    draf_updated_at: row.draf_updated_at,
  }));
};

const detail = async (pengajuanId) => detailParaf(pengajuanId);

const riwayat = async (pimpinanId) => {
  const [rows] = await db.query(
    `SELECT ps.id, ps.pengajuan_id, ps.status AS keputusan, ps.catatan, ps.created_at,
       p.no_referensi, p.status AS status_pengajuan, j.nama_layanan,
       u.nama AS mahasiswa_nama, u.identifier AS mahasiswa_nim
     FROM persetujuan ps
     JOIN pengajuan p ON p.id = ps.pengajuan_id
     JOIN jenis_layanan j ON j.id = p.jenis_layanan_id
     JOIN users u ON u.id = p.mahasiswa_id
     WHERE ps.pimpinan_id = ? AND ps.role_pimpinan = 'dekan'
     ORDER BY ps.created_at DESC, ps.id DESC`,
    [pimpinanId]
  );
  const keputusan = rows.map((row) => ({
    id: row.id,
    pengajuan_id: row.pengajuan_id,
    no_referensi: row.no_referensi,
    keputusan: row.keputusan,
    catatan: row.catatan,
    created_at: row.created_at,
    status_pengajuan: row.status_pengajuan,
    nama_layanan: row.nama_layanan,
    mahasiswa: { nama: row.mahasiswa_nama, nim: row.mahasiswa_nim },
  }));
  return {
    statistik: {
      total: keputusan.length,
      disetujui: keputusan.filter((item) => item.keputusan === 'approved').length,
      ditolak: keputusan.filter((item) => item.keputusan === 'rejected').length,
      dikembalikan: keputusan.filter((item) => item.keputusan === 'returned').length,
    },
    riwayat: keputusan,
  };
};

// Setujui: penerbitan oleh penandatangan (di sini Dekan), setelah paraf yang dibutuhkan rantai surat.
const setujui = async (data) => {
  periksaAktor(data.aktor);
  return penerbitan.terbitkan(data);
};

const pratinjauQr = async (data) => {
  periksaAktor(data.aktor);
  return penerbitan.pratinjauQr(data);
};

const kembalikan = async (data) => {
  periksaAktor(data.aktor);
  return penerbitan.kembalikan(data);
};

const tolak = async (data) => {
  periksaAktor(data.aktor);
  return penerbitan.tolak(data);
};

module.exports = { antrean, detail, riwayat, setujui, pratinjauQr, kembalikan, tolak };
