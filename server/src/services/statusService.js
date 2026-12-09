// Satu-satunya tempat yang boleh mengubah pengajuan.status (AGENTS.md aturan 2, docs/alur-status.md).
// Setiap perpindahan: ubah status, tulis riwayat_status, kirim notifikasi ke mahasiswa, tulis log, dan untuk
// Selesai/Perlu Perbaikan/Ditolak antrekan email notifikasi (services/emailService.js, migrasi 014).
// Fungsi di sini menerima koneksi transaksi (conn) dari pemanggil agar semuanya ikut satu transaksi
// bersama perubahan lain (misalnya simpan berkas atau terbitkan surat). Lihat utils/transaksi.js.
const { GalatAplikasi } = require('../utils/galat');
const { LogAktivitas } = require('../models/logModel');
const { antrekanEmail } = require('./emailService');
const { STATUS_TUNGGU, PERAN_DARI_STATUS, PERAN_PENANDATANGAN, RANTAI_LAMA } = require('../utils/rantaiPersetujuan');

// Perpindahan sebelum draf diteruskan ke pejabat: sama untuk semua surat.
const TRANSISI_TETAP = {
  diajukan: { diverifikasi: ['staf'], perlu_perbaikan: ['staf'], ditolak: ['staf'] },
  perlu_perbaikan: { diajukan: ['mahasiswa'] },
};

// Perpindahan yang diizinkan dari status `dari`, sebagai { ke: [peran yang boleh] }, atau null.
// Sesudah diverifikasi, perpindahan mengikuti rantai persetujuan surat (utils/rantaiPersetujuan.js):
// - staf meneruskan ke pejabat pertama dalam rantai;
// - pemaraf meneruskan ke pejabat berikutnya atau mengembalikan; pemaraf tidak bisa menolak;
// - penandatangan (akhir rantai) menyetujui, menolak, atau mengembalikan.
// rantai bawaan = alur lama (Kepala Kantor, Wakil Dekan 1, Dekan) untuk pemanggil yang belum mengirim rantai.
const transisiDari = (dari, rantai = RANTAI_LAMA) => {
  if (TRANSISI_TETAP[dari]) return TRANSISI_TETAP[dari];
  // Selama draf belum diteruskan, staf boleh mengembalikan pengajuan ke mahasiswa (misalnya pas foto rusak atau data
  // isian salah yang baru terlihat saat menyusun draf; temuan uji T2, 9 Desember 2026).
  if (dari === 'diverifikasi') return { [STATUS_TUNGGU[rantai[0]]]: ['staf'], perlu_perbaikan: ['staf'] };
  const peran = PERAN_DARI_STATUS[dari];
  const posisi = rantai.indexOf(peran);
  if (!peran || posisi === -1) return null;
  if (posisi === rantai.length - 1) return { disetujui: [peran], ditolak: [peran], diverifikasi: [peran] };
  return { [STATUS_TUNGGU[rantai[posisi + 1]]]: [peran], diverifikasi: [peran] };
};

const pastikanRantai = (rantai) => {
  if (!Array.isArray(rantai) || rantai.length === 0 || !rantai.every((peran) => PERAN_PENANDATANGAN.includes(peran))) {
    throw new Error('Rantai persetujuan tidak valid');
  }
};

// Label antarmuka untuk mahasiswa (docs/alur-status.md).
const LABEL_STATUS = {
  diajukan: 'Diajukan',
  perlu_perbaikan: 'Perlu Perbaikan',
  diverifikasi: 'Diverifikasi',
  pending_kasi: 'Menunggu Persetujuan',
  pending_kakor: 'Menunggu Persetujuan',
  pending_wadek1: 'Menunggu Persetujuan',
  pending_wadek2: 'Menunggu Persetujuan',
  pending_dekan: 'Menunggu Persetujuan',
  disetujui: 'Selesai',
  ditolak: 'Ditolak',
};

// Label rinci untuk staf dan pimpinan: pejabat yang sedang memegang draf. Paraf atau tanda tangan
// tergantung rantai surat (utils/rantaiPersetujuan.js), jadi labelnya tidak menyebut jenis tindakan.
const LABEL_TAHAP = {
  ...LABEL_STATUS,
  pending_kasi: 'Menunggu Kepala Seksi Umum & Akademik',
  pending_kakor: 'Menunggu Kepala Kantor',
  pending_wadek1: 'Menunggu Wakil Dekan I',
  pending_wadek2: 'Menunggu Wakil Dekan II',
  pending_dekan: 'Menunggu Dekan',
};

// Semua status tunggu pejabat (urutan tidak bermakna; urutan rantai ada di utils/rantaiPersetujuan.js).
const TAHAP_PIMPINAN = Object.values(STATUS_TUNGGU);

// Catatan wajib untuk: minta perbaikan, tolak, dan kembalikan draf dari pimpinan ke staf.
const butuhCatatan = (dari, ke) => ke === 'perlu_perbaikan' || ke === 'ditolak'
  || (TAHAP_PIMPINAN.includes(dari) && ke === 'diverifikasi');

// Catatan pimpinan saat mengembalikan draf ditujukan untuk staf, bukan mahasiswa.
const pesanNotifikasi = (dari, ke, catatan) => {
  if (ke === 'diajukan') {
    return dari === 'perlu_perbaikan'
      ? 'Perbaikan berkas Anda sudah diterima dan menunggu pemeriksaan ulang oleh Staf Akademik.'
      : 'Pengajuan Anda sudah diterima dan menunggu pemeriksaan berkas oleh Staf Akademik.';
  }
  if (ke === 'perlu_perbaikan') return `Berkas pengajuan Anda perlu diperbaiki. Catatan Staf Akademik: ${catatan}`;
  if (ke === 'diverifikasi') {
    return TAHAP_PIMPINAN.includes(dari)
      ? 'Surat Anda sedang direvisi oleh Staf Akademik sebelum diajukan kembali ke pimpinan.'
      : 'Berkas Anda sudah diverifikasi. Surat sedang disusun oleh Staf Akademik.';
  }
  if (TAHAP_PIMPINAN.includes(ke)) return 'Surat Anda sedang menunggu persetujuan pimpinan.';
  if (ke === 'disetujui') return 'Surat Anda sudah terbit dan dapat diunduh.';
  if (ke === 'ditolak') return `Pengajuan Anda ditolak. Alasan: ${catatan}`;
  return `Status pengajuan Anda berubah menjadi ${LABEL_STATUS[ke] || ke}.`;
};

const bolehPindah = (dari, ke, role, rantai = RANTAI_LAMA) => Boolean(transisiDari(dari, rantai)?.[ke]?.includes(role));

const tulisRiwayatDanNotifikasi = async (conn, { pengajuan, dari, ke, aktorId, catatan, ipAddress }) => {
  await conn.query(
    `INSERT INTO riwayat_status (pengajuan_id, user_id, status_sebelumnya, status_baru, catatan)
     VALUES (?, ?, ?, ?, ?)`,
    [pengajuan.id, aktorId, dari, ke, catatan || null]
  );
  await conn.query(
    `INSERT INTO notifikasi (user_id, pengajuan_id, judul, pesan) VALUES (?, ?, ?, ?)`,
    [pengajuan.mahasiswa_id, pengajuan.id, `Pengajuan ${pengajuan.no_referensi}: ${LABEL_STATUS[ke] || ke}`,
      pesanNotifikasi(dari, ke, catatan)]
  );
  // Email ke email_notifikasi mahasiswa untuk Selesai, Perlu Perbaikan, Ditolak (dikirim setelah transaksi tersimpan).
  await antrekanEmail(conn, { pengajuanId: pengajuan.id, userId: pengajuan.mahasiswa_id, statusBaru: ke });
  await LogAktivitas.create({
    userId: aktorId,
    action: 'ubah_status',
    description: `Pengajuan ${pengajuan.no_referensi}: ${dari || '-'} -> ${ke}`,
    ipAddress,
  }, conn);
};

// Dipanggil sekali saat pengajuan baru disimpan (status awal 'diajukan', tanpa status sebelumnya).
const catatPengajuanBaru = (conn, { pengajuan, aktorId, ipAddress }) => tulisRiwayatDanNotifikasi(conn, {
  pengajuan, dari: null, ke: 'diajukan', aktorId, catatan: null, ipAddress,
});

// Memindahkan status satu pengajuan. aktor = { id, role } dari token.
// rantai = rantai persetujuan surat ini (rantaiPersetujuan(peran penandatangan)); bawaan alur lama.
// Mengunci baris pengajuan (FOR UPDATE) agar dua orang tidak memindahkan status yang sama bersamaan.
const ubahStatus = async (conn, { pengajuanId, statusBaru, aktor, catatan = '', ipAddress = null, rantai = RANTAI_LAMA }) => {
  pastikanRantai(rantai);
  const [[pengajuan]] = await conn.query(
    'SELECT id, no_referensi, mahasiswa_id, status FROM pengajuan WHERE id = ? FOR UPDATE',
    [pengajuanId]
  );
  if (!pengajuan) throw new GalatAplikasi('Pengajuan tidak ditemukan', 404);
  // Kepemilikan diperiksa lebih dulu: pesan galat status di bawah menyebut status pengajuan, dan itu tidak
  // boleh terlihat oleh mahasiswa lain.
  if (aktor.role === 'mahasiswa' && Number(pengajuan.mahasiswa_id) !== Number(aktor.id)) {
    throw new GalatAplikasi('Anda tidak berwenang mengubah status pengajuan ini', 403);
  }

  const dari = pengajuan.status;
  const ke = statusBaru;
  if (!transisiDari(dari, rantai)?.[ke]) {
    throw new GalatAplikasi(
      `Status pengajuan tidak bisa diubah dari "${LABEL_TAHAP[dari] || dari}" menjadi "${LABEL_TAHAP[ke] || ke}"`,
      409
    );
  }
  if (!bolehPindah(dari, ke, aktor.role, rantai)) {
    throw new GalatAplikasi('Anda tidak berwenang mengubah status pengajuan ini', 403);
  }

  const teksCatatan = typeof catatan === 'string' ? catatan.trim() : '';
  if (butuhCatatan(dari, ke) && !teksCatatan) {
    throw new GalatAplikasi(ke === 'ditolak' ? 'Alasan penolakan wajib diisi' : 'Catatan wajib diisi', 400);
  }

  // catatan_revisi hanya untuk catatan yang ditujukan ke mahasiswa (perbaikan atau penolakan);
  // dikosongkan lagi saat mahasiswa mengajukan ulang.
  const catatanRevisi = ke === 'perlu_perbaikan' || ke === 'ditolak' ? teksCatatan : null;
  if (ke === 'perlu_perbaikan' || ke === 'ditolak' || ke === 'diajukan') {
    await conn.query('UPDATE pengajuan SET status = ?, catatan_revisi = ? WHERE id = ?', [ke, catatanRevisi, pengajuan.id]);
  } else {
    await conn.query('UPDATE pengajuan SET status = ? WHERE id = ?', [ke, pengajuan.id]);
  }

  await tulisRiwayatDanNotifikasi(conn, { pengajuan, dari, ke, aktorId: aktor.id, catatan: teksCatatan, ipAddress });
  return { ...pengajuan, status: ke, statusSebelumnya: dari };
};

module.exports = { transisiDari, LABEL_STATUS, LABEL_TAHAP, TAHAP_PIMPINAN, bolehPindah, catatPengajuanBaru, ubahStatus };
