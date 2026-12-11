// Penerbitan surat oleh penandatangan surat itu (docs/alur-status.md, "Penerbitan surat").
// Penandatangan ditentukan per jenis surat (keputusan 6 Desember 2026): bisa Kepala Seksi Umum & Akademik,
// Kepala Kantor, Wakil Dekan I, atau Dekan. Rantai persetujuan dibaca dari salinan penanda tangan di draf.
// Sebelumnya proses ini hanya ada di dekanService (#91, #94, #95).
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const db = require('../config/db');
const { LogAktivitas } = require('../models/logModel');
const { ubahStatus } = require('./statusService');
const { siapkanPdfPenerbitan, lokasiPdfDraf } = require('./drafService');
const { buatNomorSurat } = require('../utils/nomorSurat');
const { denganTransaksi } = require('../utils/transaksi');
const { pastikanAksesPimpinan } = require('./aksesPimpinanService');
const { GalatAplikasi } = require('../utils/galat');
const QRCode = require('qrcode');
const {
  buatKodeVerifikasi, tempelQrDiPosisi, keteranganQr, jumlahHalamanPdf, POSISI_BAWAAN,
} = require('./pengesahanPdfService');
const { FORMULIR_MAHASISWA } = require('../utils/templateSurat');
const { keTanggal, statusStudi, tanggalIndonesia } = require('../utils/statusStudi');
const { STATUS_TUNGGU, NAMA_PERAN, rantaiDariSalinan } = require('../utils/rantaiPersetujuan');
const { keteranganTtePenerbitan } = require('./pengaturanTteService');
const { labelPelaku, beriTahuTindakanPengganti } = require('./delegasiService');

const FOLDER_UPLOADS = path.resolve(__dirname, '../../uploads');
const FOLDER_SURAT = path.join(FOLDER_UPLOADS, 'letters');
const CATATAN_MAKS = 1000;

const teksCatatan = (catatan) => {
  const teks = typeof catatan === 'string' ? catatan.trim() : '';
  if (teks.length > CATATAN_MAKS) throw new GalatAplikasi(`Catatan maksimal ${CATATAN_MAKS} karakter`, 400);
  return teks;
};

// aktor.delegasiId terisi bila tindakan dilakukan pengganti (Plh., migrasi 016): pimpinan_id = akun pengganti,
// role_pimpinan = jabatan yang diwakili. Pejabat asli jabatan itu lalu diberi notifikasi lonceng.
const catatPersetujuan = async (conn, { pengajuanId, aktor, status, catatan }) => {
  await conn.query(
    'INSERT INTO persetujuan (pengajuan_id, pimpinan_id, role_pimpinan, status, catatan, delegasi_id) VALUES (?, ?, ?, ?, ?, ?)',
    [pengajuanId, aktor.id, aktor.role, status, catatan || null, aktor.delegasiId || null]
  );
  await beriTahuTindakanPengganti(conn, { aktor, pengajuanId, status });
};

const bacaSalinan = (nilai) => (typeof nilai === 'string' ? JSON.parse(nilai) : nilai) || null;

// Rantai persetujuan dan salinan penanda tangan satu surat. kunci = true untuk FOR UPDATE di transaksi.
const rantaiSurat = async (executor, pengajuanId, kunci = false) => {
  const [[surat]] = await executor.query(
    `SELECT status_draf, penanda_tangan FROM surat_resmi WHERE pengajuan_id = ?${kunci ? ' FOR UPDATE' : ''}`,
    [pengajuanId]
  );
  if (!surat) throw new GalatAplikasi('Pengajuan ini belum memiliki draf surat', 404);
  return { surat, salinan: bacaSalinan(surat.penanda_tangan), rantai: rantaiDariSalinan(surat.penanda_tangan) };
};

const hapusFileSementara = async (lokasiFile) => {
  for (const lokasi of lokasiFile) {
    try {
      await fs.promises.unlink(lokasi);
    } catch (error) {
      if (error.code !== 'ENOENT') console.error('Gagal membersihkan file surat sementara:', error.message);
    }
  }
};

const tulisFileBaru = async (lokasi, isi, fileDibuat) => {
  const file = await fs.promises.open(lokasi, 'wx');
  fileDibuat.push(lokasi);
  try {
    await file.writeFile(isi);
  } finally {
    await file.close();
  }
};

// Surat Keterangan Lulus yang terbit menandai mahasiswa lulus (migrasi 007, utils/statusStudi.js):
// akun masih bisa dipakai selama masa tenggang untuk mengunduh surat, lalu tertutup.
// Tanggal lulus yang sudah diisi staf tidak ditimpa. Terikat pada terbitnya surat, bukan pada peran Dekan.
const LAYANAN_PENANDA_LULUS = 'KET-LULUS';

const tandaiLulusOtomatis = async (conn, { pengajuan, tglTerbit, aktor, ipAddress }) => {
  let perubahan;
  try {
    [perubahan] = await conn.query(
      'UPDATE users SET tgl_lulus = ? WHERE id = ? AND role = \'mahasiswa\' AND tgl_lulus IS NULL',
      [tglTerbit, pengajuan.mahasiswa_id]
    );
  } catch (error) {
    // Database yang belum menjalankan migrasi 007 tetap bisa menerbitkan surat.
    if (error.code !== 'ER_BAD_FIELD_ERROR') throw error;
    console.warn('Kolom users.tgl_lulus belum ada. Jalankan migrasi 007_status_studi_mahasiswa.sql.');
    return;
  }
  if (perubahan.affectedRows !== 1) return;

  const tutup = tanggalIndonesia(keTanggal(statusStudi({ role: 'mahasiswa', tgl_lulus: tglTerbit }).tutupPada));
  await conn.query(
    'INSERT INTO notifikasi (user_id, pengajuan_id, judul, pesan) VALUES (?, ?, ?, ?)',
    [pengajuan.mahasiswa_id, pengajuan.id, 'Akun Anda akan ditutup',
      `Selamat atas kelulusan Anda. Akun ini masih bisa dipakai untuk melihat dan mengunduh surat sampai ${tutup}, lalu akan ditutup. Unduh semua surat yang Anda perlukan sebelum tanggal itu.`]
  );
  await LogAktivitas.create({
    userId: aktor.id,
    action: 'tandai_lulus',
    description: `Mahasiswa pengajuan ${pengajuan.no_referensi} ditandai lulus otomatis (Surat Keterangan Lulus terbit)`,
    ipAddress,
  }, conn);
};

// Setujui (atau Mengetahui) oleh penandatangan: nomor surat, PDF, hash, QR, lalu status disetujui.
// posisiQr (opsional) = { halaman, x, y, ukuran } pilihan penandatangan (pengesahanPdfService.validasiPosisiQr).
// Formulir mahasiswa (Pernyataan Beasiswa) selalu memakai posisi: pilihan pejabat, atau posisi bawaan kolom
// "Mengetahui". Surat template tanpa posisi memakai ruang [[ttd]] seperti sebelumnya.
// Bila gagal, semua dibatalkan, file sementara dihapus, dan status tetap di tahap tunggu penandatangan.
const terbitkan = ({ pengajuanId, aktor, catatan, ipAddress, posisiQr = null }) => {
  const teks = teksCatatan(catatan);
  const fileDibuat = [];

  return denganTransaksi(async (conn) => {
    try {
      const [[pengajuan]] = await conn.query(
        `SELECT p.id, p.no_referensi, p.mahasiswa_id, p.status, p.jenis_layanan_id, j.kode_layanan, t.format_nomor
         FROM pengajuan p
         JOIN jenis_layanan j ON j.id = p.jenis_layanan_id
         LEFT JOIN template_surat t ON t.jenis_layanan_id = p.jenis_layanan_id
         WHERE p.id = ? FOR UPDATE`,
        [pengajuanId]
      );
      if (!pengajuan) throw new GalatAplikasi('Pengajuan tidak ditemukan', 404);

      const { surat, salinan, rantai } = await rantaiSurat(conn, pengajuanId, true);
      const penandatangan = rantai[rantai.length - 1];
      if (aktor.role !== penandatangan) {
        throw new GalatAplikasi(`Surat ini ditandatangani ${NAMA_PERAN[penandatangan]}; Anda tidak dapat menerbitkannya`, 403);
      }
      if (pengajuan.status !== STATUS_TUNGGU[penandatangan]) {
        throw new GalatAplikasi('Pengajuan ini tidak sedang menunggu persetujuan Anda', 409);
      }
      if (surat.status_draf !== 'diteruskan') {
        throw new GalatAplikasi('Draf surat belum diteruskan kepada Anda', 409);
      }

      const pemaraf = rantai.slice(0, -1);
      if (pemaraf.length > 0) {
        const [paraf] = await conn.query(
          `SELECT role_pimpinan FROM persetujuan
           WHERE pengajuan_id = ? AND status = 'approved' AND role_pimpinan IN (?)`,
          [pengajuanId, pemaraf]
        );
        const sudahParaf = new Set(paraf.map((baris) => baris.role_pimpinan));
        const belum = pemaraf.filter((peran) => !sudahParaf.has(peran));
        if (belum.length > 0) {
          throw new GalatAplikasi(`Surat belum menerima paraf ${belum.map((peran) => NAMA_PERAN[peran]).join(' dan ')}`, 409);
        }
      }

      const tanggal = new Date();
      const noSurat = await buatNomorSurat(conn, pengajuan.format_nomor, tanggal, pengajuan.kode_layanan, pengajuan.jenis_layanan_id);
      const nomorVerifikasi = noSurat || pengajuan.no_referensi;
      const penerbitan = await siapkanPdfPenerbitan({ pengajuanId, noSurat, tanggal, executor: conn });
      const { hashSha256, qrPng } = await buatKodeVerifikasi(penerbitan.pdfSumber, nomorVerifikasi);
      const sidikJari = `SHA-256: ${hashSha256}`;
      // Pada QR berposisi, hash 64 karakter dipecah dua agar keterangan di samping QR terbungkus rapi.
      const sidikJariTerbagi = `SHA-256: ${hashSha256.slice(0, 32)} ${hashSha256.slice(32)}`;
      let posisiDipakai = null;
      let pdfFinal;
      if (penerbitan.formulir) {
        posisiDipakai = posisiQr || POSISI_BAWAAN.formulir;
        pdfFinal = await tempelQrDiPosisi({
          pdfSumber: penerbitan.pdfSumber, qrPng, posisi: posisiDipakai, keterangan: `${keteranganQr(salinan?.jenis_ttd)} ${sidikJariTerbagi}`,
        });
      } else if (posisiQr) {
        posisiDipakai = posisiQr;
        pdfFinal = await tempelQrDiPosisi({ pdfSumber: penerbitan.pdfSumber, qrPng, posisi: posisiDipakai, keterangan: sidikJariTerbagi });
      } else {
        pdfFinal = await penerbitan.buatPdfDenganQr({ png: qrPng, keterangan: sidikJari });
      }

      await fs.promises.mkdir(FOLDER_SURAT, { recursive: true });
      const idFile = crypto.randomUUID();
      const qrPathRelatif = `letters/qr-${idFile}.png`;
      const pdfPathRelatif = `letters/terbit-${idFile}.pdf`;
      await tulisFileBaru(path.join(FOLDER_UPLOADS, qrPathRelatif), qrPng, fileDibuat);
      await tulisFileBaru(path.join(FOLDER_UPLOADS, pdfPathRelatif), pdfFinal, fileDibuat);

      const status = await ubahStatus(conn, { pengajuanId, statusBaru: 'disetujui', aktor, ipAddress, rantai });
      await catatPersetujuan(conn, { pengajuanId, aktor, status: 'approved', catatan: teks });
      const tglTerbit = `${tanggal.getFullYear()}-${String(tanggal.getMonth() + 1).padStart(2, '0')}-${String(tanggal.getDate()).padStart(2, '0')}`;
      const [perubahan] = await conn.query(
        `UPDATE surat_resmi
         SET status_draf = 'terbit', no_surat = ?, file_pdf_path = ?, hash_sha256 = ?, qr_code_path = ?, tgl_terbit = ?, posisi_qr = ?
         WHERE pengajuan_id = ?`,
        [noSurat, pdfPathRelatif, hashSha256, qrPathRelatif, tglTerbit, posisiDipakai ? JSON.stringify(posisiDipakai) : null, pengajuanId]
      );
      if (perubahan.affectedRows !== 1) throw new GalatAplikasi('Data surat tidak dapat diperbarui', 409);
      const tindakan = salinan?.jenis_ttd === 'mengetahui' ? 'mengetahui' : 'menyetujui';
      const keteranganTte = await keteranganTtePenerbitan(conn, aktor.id);
      await LogAktivitas.create({
        userId: aktor.id,
        action: 'terbitkan_surat',
        description: `${labelPelaku(aktor)} ${tindakan} dan menerbitkan surat pengajuan ${pengajuan.no_referensi} (${keteranganTte})`,
        ipAddress,
      }, conn);
      if (pengajuan.kode_layanan === LAYANAN_PENANDA_LULUS) {
        await tandaiLulusOtomatis(conn, { pengajuan, tglTerbit, aktor, ipAddress });
      }

      return {
        pengajuan_id: pengajuanId,
        no_referensi: pengajuan.no_referensi,
        no_surat: noSurat,
        status: status.status,
        hash_sha256: hashSha256,
      };
    } catch (error) {
      await hapusFileSementara(fileDibuat);
      throw error;
    }
  }).catch(async (error) => {
    await hapusFileSementara(fileDibuat);
    throw error;
  });
};

// Pratinjau posisi QR untuk penandatangan: PDF draf dengan QR contoh (bukan QR asli; nomor dan hash baru
// dibuat saat terbit) di posisi yang sedang dipilih. Tidak menyimpan apa pun.
// Mengembalikan { pdf, jumlahHalaman, formulir, posisi } (posisi = yang dipakai, termasuk bawaan).
const pratinjauQr = async ({ pengajuanId, aktor, posisi = null }) => {
  await pastikanAksesPimpinan(pengajuanId, aktor);
  const { salinan, rantai } = await rantaiSurat(db, pengajuanId);
  if (aktor.role !== rantai[rantai.length - 1]) {
    throw new GalatAplikasi('Hanya penandatangan surat ini yang mengatur posisi kode QR', 403);
  }
  const [[pengajuan]] = await db.query(
    'SELECT j.kode_layanan FROM pengajuan p JOIN jenis_layanan j ON j.id = p.jenis_layanan_id WHERE p.id = ?',
    [pengajuanId]
  );
  const formulir = Boolean(FORMULIR_MAHASISWA[pengajuan?.kode_layanan]);
  const { lokasi } = await lokasiPdfDraf(pengajuanId);
  const pdfDraf = await fs.promises.readFile(lokasi);
  const posisiDipakai = posisi || (formulir ? POSISI_BAWAAN.formulir : POSISI_BAWAAN.template);
  const qrContoh = await QRCode.toBuffer('PRATINJAU POSISI KODE QR', { type: 'png', errorCorrectionLevel: 'M', margin: 2 });
  const keterangan = `${formulir ? `${keteranganQr(salinan?.jenis_ttd)} ` : ''}SHA-256: (diisi saat surat terbit)`;
  const pdf = await tempelQrDiPosisi({ pdfSumber: pdfDraf, qrPng: qrContoh, posisi: posisiDipakai, keterangan });
  return { pdf, jumlahHalaman: await jumlahHalamanPdf(pdfDraf), formulir, posisi: posisiDipakai };
};

// Kembalikan dengan catatan oleh pejabat yang sedang memegang draf (pemaraf atau penandatangan).
const kembalikan = ({ pengajuanId, aktor, catatan, ipAddress }) => {
  const teks = teksCatatan(catatan);
  if (!teks) throw new GalatAplikasi('Tuliskan catatan revisi untuk Staf Akademik', 400);
  return denganTransaksi(async (conn) => {
    const { rantai } = await rantaiSurat(conn, pengajuanId, true);
    const hasil = await ubahStatus(conn, { pengajuanId, statusBaru: 'diverifikasi', aktor, catatan: teks, ipAddress, rantai });
    await catatPersetujuan(conn, { pengajuanId, aktor, status: 'returned', catatan: teks });
    await conn.query("UPDATE surat_resmi SET status_draf = 'dikembalikan' WHERE pengajuan_id = ?", [pengajuanId]);
    await LogAktivitas.create({ userId: aktor.id, action: 'kembalikan_draf', description: `${labelPelaku(aktor)} mengembalikan draf pengajuan ${hasil.no_referensi}`, ipAddress }, conn);
    return { pengajuan_id: hasil.id, no_referensi: hasil.no_referensi, status: hasil.status };
  });
};

// Tolak (wajib alasan): hanya penandatangan; statusService menolak pemaraf (keputusan 6 Desember 2026).
const tolak = ({ pengajuanId, aktor, catatan, ipAddress }) => {
  const teks = teksCatatan(catatan);
  if (!teks) throw new GalatAplikasi('Alasan penolakan wajib diisi', 400);
  return denganTransaksi(async (conn) => {
    const { rantai } = await rantaiSurat(conn, pengajuanId, true);
    if (aktor.role !== rantai[rantai.length - 1]) {
      throw new GalatAplikasi('Hanya penandatangan surat yang dapat menolak. Gunakan Kembalikan bila draf perlu direvisi', 403);
    }
    const hasil = await ubahStatus(conn, { pengajuanId, statusBaru: 'ditolak', aktor, catatan: teks, ipAddress, rantai });
    await catatPersetujuan(conn, { pengajuanId, aktor, status: 'rejected', catatan: teks });
    await LogAktivitas.create({ userId: aktor.id, action: 'tolak_pengajuan', description: `${labelPelaku(aktor)} menolak pengajuan ${hasil.no_referensi}`, ipAddress }, conn);
    return { pengajuan_id: hasil.id, no_referensi: hasil.no_referensi, status: hasil.status };
  });
};

module.exports = { rantaiSurat, terbitkan, pratinjauQr, kembalikan, tolak, teksCatatan, catatPersetujuan };
