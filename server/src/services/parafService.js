// Portal pimpinan (#88, #89): Kepala Seksi Umum & Akademik, Kepala Kantor, dan Wakil Dekan I.
// Setiap surat punya rantai persetujuan sendiri (keputusan 6 Desember 2026, docs/alur-status.md):
// - pemaraf: Setujui dan Paraf (draf pindah ke pejabat berikutnya dalam rantai) atau Kembalikan;
// - penandatangan: Setujui atau Mengetahui (surat terbit, lewat penerbitanService), Kembalikan, atau Tolak.
// Setiap tindakan dicatat satu baris di tabel persetujuan. Halaman Dekan memakai penerbitanService yang sama.
const db = require('../config/db');
const Pengajuan = require('../models/pengajuanModel');
const { LogAktivitas } = require('../models/logModel');
const { ubahStatus } = require('./statusService');
const penerbitan = require('./penerbitanService');
const { denganTransaksi } = require('../utils/transaksi');
const { GalatAplikasi } = require('../utils/galat');
const { STATUS_TUNGGU, PERAN_DARI_STATUS, NAMA_PERAN, rantaiDariSalinan, tindakanPeran } = require('../utils/rantaiPersetujuan');
const { FORMULIR_MAHASISWA } = require('../utils/templateSurat');
const { delegasiAktif, aktorEfektif, labelPelaku } = require('./delegasiService');

// Peran yang memakai portal pimpinan (Dekan punya halaman sendiri).
const PERAN_PORTAL = ['kasi', 'kakor', 'wadek1', 'wadek2'];
const { teksCatatan, catatPersetujuan } = penerbitan;

// Antrean surat yang sedang dipegang peran ini (untuk diparaf atau ditandatangani), yang paling lama
// menunggu lebih dulu. tindakan = 'paraf', 'tanda_tangan', atau 'mengetahui' menurut rantai surat.
// Ditambah surat jabatan yang sedang didelegasikan kepada akun ini (migrasi 016); baris itu memuat
// sebagai = { peran, label, delegasi_id }. aktor = { id, role } (string peran untuk pemanggil lama).
const antrean = async (aktor) => {
  const { id: userId = null, role } = typeof aktor === 'string' ? { role: aktor } : aktor;
  const delegasi = userId ? await delegasiAktif(userId) : [];
  const peranDiwakili = delegasi.filter((d) => d.peran !== role);
  const daftarStatus = [STATUS_TUNGGU[role], ...peranDiwakili.map((d) => STATUS_TUNGGU[d.peran])].filter(Boolean);
  if (daftarStatus.length === 0) return [];
  const [rows] = await db.query(
    `SELECT p.id, p.no_referensi, p.status, p.created_at, p.updated_at, j.nama_layanan,
       u.nama AS mahasiswa_nama, u.identifier AS mahasiswa_nim, s.updated_at AS draf_updated_at, s.penanda_tangan
     FROM pengajuan p
     JOIN jenis_layanan j ON j.id = p.jenis_layanan_id
     JOIN users u ON u.id = p.mahasiswa_id
     LEFT JOIN surat_resmi s ON s.pengajuan_id = p.id
     WHERE p.status IN (?)
     ORDER BY p.updated_at, p.id`,
    [daftarStatus]
  );
  return rows.map((row) => {
    const salinan = typeof row.penanda_tangan === 'string' ? JSON.parse(row.penanda_tangan) : row.penanda_tangan;
    const peranBaris = PERAN_DARI_STATUS[row.status] || role;
    const wakil = peranBaris !== role ? peranDiwakili.find((d) => d.peran === peranBaris) : null;
    return {
      pengajuan_id: row.id,
      no_referensi: row.no_referensi,
      status: row.status,
      nama_layanan: row.nama_layanan,
      mahasiswa: { nama: row.mahasiswa_nama, nim: row.mahasiswa_nim },
      created_at: row.created_at,
      masuk_tahap_at: row.updated_at,
      tindakan: tindakanPeran(rantaiDariSalinan(row.penanda_tangan), peranBaris, salinan?.jenis_ttd),
      sebagai: wakil ? { peran: wakil.peran, label: NAMA_PERAN[wakil.peran], delegasi_id: wakil.id } : null,
    };
  });
};

const daftarPersetujuan = async (pengajuanId, executor = db) => {
  const [rows] = await executor.query(
    `SELECT ps.id, ps.role_pimpinan, ps.delegasi_id, ps.status, ps.catatan, ps.created_at, u.nama AS pimpinan_nama,
       u.role AS pimpinan_role
     FROM persetujuan ps JOIN users u ON u.id = ps.pimpinan_id
     WHERE ps.pengajuan_id = ? ORDER BY ps.created_at, ps.id`,
    [pengajuanId]
  );
  return rows;
};

// Detail untuk halaman Detail Pemeriksaan Surat: ringkasan pengajuan, berkas, riwayat paraf, dan isi draf.
// aktor (opsional): bila surat menunggu jabatan yang didelegasikan kepada aktor, sebagai = { peran, label, delegasi_id }.
const detail = async (pengajuanId, aktor = null) => {
  const pengajuan = await Pengajuan.cariDetail(pengajuanId);
  if (!pengajuan) throw new GalatAplikasi('Pengajuan tidak ditemukan', 404);
  const [[surat]] = await db.query('SELECT status_draf, isi_draf, file_draf_path, updated_at FROM surat_resmi WHERE pengajuan_id = ?', [pengajuanId]);
  if (!surat?.isi_draf) throw new GalatAplikasi('Pengajuan ini belum memiliki draf surat', 404);
  const { rantai, salinan } = await penerbitan.rantaiSurat(db, pengajuanId);
  const [berkas, persetujuan] = await Promise.all([Pengajuan.daftarBerkas(pengajuanId), daftarPersetujuan(pengajuanId)]);
  const efektif = aktor ? await aktorEfektif(db, pengajuanId, aktor) : null;
  return {
    pengajuan,
    berkas,
    persetujuan,
    sebagai: efektif?.delegasiId ? { peran: efektif.role, label: NAMA_PERAN[efektif.role], delegasi_id: efektif.delegasiId } : null,
    draf: { status_draf: surat.status_draf, ada_pdf: Boolean(surat.file_draf_path), updated_at: surat.updated_at },
    // rantai: peran berurutan; elemen terakhir penandatangan. jenis_ttd: 'menandatangani' atau 'mengetahui'.
    // formulir: surat berupa pindaian unggahan mahasiswa; posisi QR wajib diatur penandatangan.
    persetujuan_surat: {
      rantai, penandatangan: rantai[rantai.length - 1], jenis_ttd: salinan?.jenis_ttd || 'menandatangani',
      formulir: Boolean(FORMULIR_MAHASISWA[pengajuan.layanan.kode_layanan]),
    },
  };
};

// Pengganti (aktor.delegasiId dari aktorEfektif) boleh memakai portal ini untuk jabatan apa pun yang diwakilinya,
// termasuk Plh. Dekan dan Staf Akademik sebagai Plh.
const pastikanPeranPortal = (aktor) => {
  if (!PERAN_PORTAL.includes(aktor?.role) && !aktor?.delegasiId) throw new GalatAplikasi('Peran ini tidak memproses surat di portal pimpinan', 403);
};

// Setujui: bila peran ini penandatangan surat, surat terbit; bila pemaraf, draf diteruskan ke pejabat berikutnya.
// Catatan paraf bersifat internal: disimpan di persetujuan saja, tidak di riwayat_status yang dibaca mahasiswa.
// posisiQr = posisi QR pilihan penandatangan (hanya dipakai bila peran ini penandatangan).
const setujui = async ({ pengajuanId, aktor, catatan, ipAddress, posisiQr = null }) => {
  pastikanPeranPortal(aktor);
  const teks = teksCatatan(catatan);
  const { rantai } = await penerbitan.rantaiSurat(db, pengajuanId);
  if (rantai[rantai.length - 1] === aktor.role) {
    return { ...(await penerbitan.terbitkan({ pengajuanId, aktor, catatan: teks, ipAddress, posisiQr })), tindakan: 'terbit' };
  }
  return denganTransaksi(async (conn) => {
    // Rantai dibaca ulang di dalam transaksi (terkunci) agar sama dengan yang dipakai ubahStatus.
    const { rantai: rantaiTerkunci } = await penerbitan.rantaiSurat(conn, pengajuanId, true);
    const posisi = rantaiTerkunci.indexOf(aktor.role);
    if (posisi === -1 || posisi === rantaiTerkunci.length - 1) {
      throw new GalatAplikasi('Anda tidak memaraf surat ini', 403);
    }
    const hasil = await ubahStatus(conn, {
      pengajuanId, statusBaru: STATUS_TUNGGU[rantaiTerkunci[posisi + 1]], aktor, ipAddress, rantai: rantaiTerkunci,
    });
    await catatPersetujuan(conn, { pengajuanId, aktor, status: 'approved', catatan: teks });
    await LogAktivitas.create({ userId: aktor.id, action: 'paraf', description: `${labelPelaku(aktor)} memaraf draf pengajuan ${hasil.no_referensi}`, ipAddress }, conn);
    return { pengajuan_id: hasil.id, no_referensi: hasil.no_referensi, status: hasil.status, tindakan: 'paraf' };
  });
};

// Kembalikan dengan catatan: pengajuan kembali ke diverifikasi dan draf ditandai "dikembalikan".
const kembalikan = async (data) => {
  pastikanPeranPortal(data.aktor);
  return penerbitan.kembalikan(data);
};

// Pratinjau posisi QR (hanya penandatangan surat; diperiksa penerbitanService).
const pratinjauQr = async (data) => {
  pastikanPeranPortal(data.aktor);
  return penerbitan.pratinjauQr(data);
};

// Tolak: hanya bila peran ini penandatangan surat (diperiksa penerbitanService dan statusService).
const tolak = async (data) => {
  pastikanPeranPortal(data.aktor);
  return penerbitan.tolak(data);
};

// Riwayat Pengesahan: keputusan yang pernah diambil pimpinan ini, beserta statistiknya.
const riwayat = async (pimpinanId) => {
  const [rows] = await db.query(
    `SELECT ps.id, ps.pengajuan_id, ps.status AS keputusan, ps.catatan, ps.created_at, ps.role_pimpinan, ps.delegasi_id,
       p.no_referensi, p.status AS status_pengajuan, j.nama_layanan, u.nama AS mahasiswa_nama, u.identifier AS mahasiswa_nim
     FROM persetujuan ps
     JOIN pengajuan p ON p.id = ps.pengajuan_id
     JOIN jenis_layanan j ON j.id = p.jenis_layanan_id
     JOIN users u ON u.id = p.mahasiswa_id
     WHERE ps.pimpinan_id = ?
     ORDER BY ps.created_at DESC, ps.id DESC`,
    [pimpinanId]
  );
  const data = rows.map((row) => ({
    id: row.id,
    pengajuan_id: row.pengajuan_id,
    no_referensi: row.no_referensi,
    keputusan: row.keputusan,
    catatan: row.catatan,
    created_at: row.created_at,
    status_pengajuan: row.status_pengajuan,
    nama_layanan: row.nama_layanan,
    sebagai: row.delegasi_id ? { peran: row.role_pimpinan, label: NAMA_PERAN[row.role_pimpinan] } : null,
    mahasiswa: { nama: row.mahasiswa_nama, nim: row.mahasiswa_nim },
  }));
  return {
    statistik: {
      total: data.length,
      diparaf: data.filter((d) => d.keputusan === 'approved').length,
      dikembalikan: data.filter((d) => d.keputusan === 'returned').length,
      ditolak: data.filter((d) => d.keputusan === 'rejected').length,
    },
    riwayat: data,
  };
};

module.exports = { antrean, detail, setujui, pratinjauQr, kembalikan, tolak, riwayat };
