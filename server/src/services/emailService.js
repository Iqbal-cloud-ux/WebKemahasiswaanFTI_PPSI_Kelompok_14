// Email notifikasi pengajuan (keputusan pengguna, 8 Desember 2026; tabel kiriman_email, migrasi 014).
// - Hanya untuk status Selesai (disetujui), Perlu Perbaikan, dan Ditolak.
// - Hanya ke users.email_notifikasi (email pribadi mahasiswa), tidak pernah ke email resmi Unand.
// - Isi minimal: nama layanan, nomor referensi, status baru, dan tautan masuk. Catatan staf tidak ikut dikirim.
// - Antrean: statusService menulis satu baris "menunggu" dalam transaksi perubahan status; setelah transaksi
//   tersimpan, prosesAntrean() mengirimnya. Gagal kirim tidak membatalkan perubahan status; dicoba lagi tiap
//   menit (jeda 5 menit) sampai MAKS_PERCOBAAN kali.
// Pengaturan di server/.env (EMAIL_MODE, SMTP_*, EMAIL_PENGIRIM). Kata sandi SMTP hanya di .env.
const nodemailer = require('nodemailer');
const db = require('../config/db');
const { normalEmail, masalahEmailNotifikasi } = require('../utils/identitasAkun');

const STATUS_EMAIL = {
  disetujui: { label: 'Selesai', pesan: 'Surat Anda sudah terbit dan dapat diunduh di SILMA.' },
  perlu_perbaikan: { label: 'Perlu Perbaikan', pesan: 'Berkas pengajuan Anda perlu diperbaiki. Catatan Staf Akademik dapat dilihat di SILMA.' },
  ditolak: { label: 'Ditolak', pesan: 'Pengajuan Anda ditolak. Alasannya dapat dilihat di SILMA.' },
};
const MAKS_PERCOBAAN = 3;
const JEDA_ULANG_MENIT = 5;
const UKURAN_KELOMPOK = 20;
const ALAMAT_APLIKASI_BAWAAN = 'http://localhost:5173';

// Domain contoh/uji (RFC 2606 dan data seed) tidak pernah dikirimi email sungguhan.
const DOMAIN_UJI = /(^|\.)(example\.(com|org|net)|test|example|invalid|localhost)$/;
const alamatUji = (alamat) => DOMAIN_UJI.test(alamat.split('@')[1] || '');

// Akun uji dari seed (database/seed.js) dikenali dari email resminya: NIM_mahasiswauji@student.unand.ac.id dan
// nama.uji@it.unand.ac.id. Email notifikasinya bisa saja alamat sungguhan milik penguji, tetapi akun uji tidak
// pernah dikirimi email sungguhan (AGENTS.md); uji email memakai EMAIL_MODE=ethereal.
const EMAIL_AKUN_UJI = /^(\d{10}_mahasiswauji@student|[a-z0-9.]+\.uji@it)\.unand\.ac\.id$/;
const akunSeedUji = (emailResmi) => EMAIL_AKUN_UJI.test(normalEmail(emailResmi) || '');

// '' atau 'mati' = tidak mengirim; 'ethereal' = kotak surat uji (tidak sampai ke penerima); 'smtp' = sungguhan.
const modeEmail = () => {
  const mode = (process.env.EMAIL_MODE || '').trim().toLowerCase();
  return ['ethereal', 'smtp'].includes(mode) ? mode : 'mati';
};
const emailAktif = () => modeEmail() !== 'mati';

const alamatAplikasi = () => {
  const teks = (process.env.ALAMAT_APLIKASI || process.env.ALAMAT_VERIFIKASI || '').trim();
  if (!teks) return ALAMAT_APLIKASI_BAWAAN;
  try {
    return new URL(teks).origin;
  } catch {
    return ALAMAT_APLIKASI_BAWAAN;
  }
};

const escapeHtml = (teks) => String(teks ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Isi email dari satu baris antrean. Tidak memuat nama, NIM, catatan, atau berkas mahasiswa.
const susunEmail = ({ status_pengajuan: status, nama_layanan: layanan, no_referensi: referensi }) => {
  const info = STATUS_EMAIL[status];
  const tautan = `${alamatAplikasi()}/`;
  const subject = `SILMA: Pengajuan ${layanan} ${info.label}`;
  const text = [
    'Yth. Mahasiswa FTI Unand,',
    '',
    `Status pengajuan ${layanan} (nomor referensi ${referensi}) sekarang: ${info.label}.`,
    info.pesan,
    '',
    `Masuk ke SILMA: ${tautan}`,
    '',
    'Email ini dikirim otomatis oleh SILMA (Sistem Informasi Layanan Mahasiswa FTI Unand). Jangan membalas email ini.',
  ].join('\n');
  const html = `<div style="font-family:Arial,sans-serif;font-size:14px;line-height:1.6;color:#1f2d3a;max-width:560px">
<p>Yth. Mahasiswa FTI Unand,</p>
<p>Status pengajuan <strong>${escapeHtml(layanan)}</strong> (nomor referensi ${escapeHtml(referensi)}) sekarang:
<strong>${escapeHtml(info.label)}</strong>.</p>
<p>${escapeHtml(info.pesan)}</p>
<p><a href="${escapeHtml(tautan)}" style="display:inline-block;padding:9px 16px;background:#0f5f8c;color:#fff;text-decoration:none;border-radius:6px">Masuk ke SILMA</a></p>
<p style="color:#6b7a86;font-size:12px">Email ini dikirim otomatis oleh SILMA (Sistem Informasi Layanan Mahasiswa FTI Unand). Jangan membalas email ini.</p>
</div>`;
  return { subject, text, html };
};

let transporterSiap = null;
const buatTransporter = async () => {
  if (modeEmail() === 'ethereal') {
    const akunUji = await nodemailer.createTestAccount();
    return {
      transporter: nodemailer.createTransport({ host: akunUji.smtp.host, port: akunUji.smtp.port, secure: akunUji.smtp.secure, auth: { user: akunUji.user, pass: akunUji.pass } }),
      pengirim: akunUji.user,
    };
  }
  const user = (process.env.SMTP_USER || '').trim();
  const pass = process.env.SMTP_PASS || '';
  if (!user || !pass) throw new Error('SMTP_USER atau SMTP_PASS belum diisi di server/.env');
  const port = Number(process.env.SMTP_PORT) || 465;
  return {
    transporter: nodemailer.createTransport({
      host: (process.env.SMTP_HOST || 'smtp.gmail.com').trim(),
      port,
      secure: port === 465,
      auth: { user, pass },
    }),
    pengirim: (process.env.EMAIL_PENGIRIM || user).trim(),
  };
};
const ambilTransporter = () => {
  transporterSiap ??= buatTransporter().catch((error) => { transporterSiap = null; throw error; });
  return transporterSiap;
};

// Dipanggil statusService di dalam transaksi perubahan status. Tidak melempar galat bila tabel belum ada,
// agar perubahan status tidak ikut gagal karena fitur email.
let peringatanTabel = false;
const antrekanEmail = async (conn, { pengajuanId, userId, statusBaru }) => {
  if (!STATUS_EMAIL[statusBaru] || !emailAktif()) return;
  try {
    await conn.query(
      'INSERT INTO kiriman_email (pengajuan_id, user_id, status_pengajuan) VALUES (?, ?, ?)',
      [pengajuanId, userId, statusBaru]
    );
  } catch (error) {
    if (error.code !== 'ER_NO_SUCH_TABLE') throw error;
    if (!peringatanTabel) console.warn('PERINGATAN: tabel kiriman_email belum ada. Jalankan migrasi 014_kiriman_email.sql; email notifikasi tidak dikirim.');
    peringatanTabel = true;
    return;
  }
  if (Array.isArray(conn.setelahCommit)) conn.setelahCommit.push(() => prosesAntrean());
};

// Kiriman yang dilewati juga diumumkan di terminal, agar penguji tahu mengapa tidak ada email.
const tandai = (id, { status, alamat = null, keterangan = null, tambahPercobaan = true }) => {
  if (status === 'dilewati') console.log(`Email notifikasi kiriman #${id} dilewati: ${keterangan}.`);
  return simpanTanda(id, { status, alamat, keterangan, tambahPercobaan });
};
const simpanTanda = (id, { status, alamat, keterangan, tambahPercobaan }) => db.query(
  `UPDATE kiriman_email SET status = ?, alamat_tujuan = COALESCE(?, alamat_tujuan), keterangan = ?,
     percobaan = percobaan + ?, diproses_at = NOW() WHERE id = ?`,
  [status, alamat, keterangan ? String(keterangan).slice(0, 255) : null, tambahPercobaan ? 1 : 0, id]
);

const prosesSekali = async () => {
  if (!emailAktif()) return;
  const [baris] = await db.query(
    `SELECT k.id, k.status_pengajuan, k.percobaan, p.no_referensi, jl.nama_layanan, u.email_notifikasi, u.email AS email_resmi
     FROM kiriman_email k
     JOIN pengajuan p ON p.id = k.pengajuan_id
     JOIN jenis_layanan jl ON jl.id = p.jenis_layanan_id
     JOIN users u ON u.id = k.user_id
     WHERE k.status = 'menunggu' AND k.percobaan < ?
       AND (k.diproses_at IS NULL OR k.diproses_at < NOW() - INTERVAL ? MINUTE)
     ORDER BY k.id LIMIT ?`,
    [MAKS_PERCOBAAN, JEDA_ULANG_MENIT, UKURAN_KELOMPOK]
  );
  for (const item of baris) {
    const alamat = normalEmail(item.email_notifikasi);
    if (!STATUS_EMAIL[item.status_pengajuan]) {
      await tandai(item.id, { status: 'dilewati', keterangan: 'Status ini tidak dikirimi email', tambahPercobaan: false });
      continue;
    }
    if (!alamat || masalahEmailNotifikasi(alamat)) {
      await tandai(item.id, { status: 'dilewati', keterangan: 'Mahasiswa belum mengisi email notifikasi', tambahPercobaan: false });
      continue;
    }
    // Mode smtp saja: Ethereal tidak mengirim ke penerima sungguhan, jadi alamat uji boleh dipakai di sana.
    if (modeEmail() === 'smtp' && alamatUji(alamat)) {
      await tandai(item.id, { status: 'dilewati', alamat, keterangan: 'Alamat contoh/uji, tidak dikirim', tambahPercobaan: false });
      continue;
    }
    if (modeEmail() === 'smtp' && akunSeedUji(item.email_resmi)) {
      await tandai(item.id, { status: 'dilewati', alamat, keterangan: 'Akun uji dari seed, tidak dikirim (pakai EMAIL_MODE=ethereal)', tambahPercobaan: false });
      continue;
    }
    try {
      const { transporter, pengirim } = await ambilTransporter();
      const info = await transporter.sendMail({ from: `"SILMA FTI Unand" <${pengirim}>`, to: alamat, ...susunEmail(item) });
      const pratinjau = modeEmail() === 'ethereal' ? nodemailer.getTestMessageUrl(info) : null;
      if (pratinjau) console.log(`Email uji (Ethereal) kiriman #${item.id}: ${pratinjau}`);
      await tandai(item.id, { status: 'terkirim', alamat, keterangan: pratinjau || null });
    } catch (error) {
      const habis = Number(item.percobaan) + 1 >= MAKS_PERCOBAAN;
      // Pesan galat Nodemailer tidak memuat kata sandi SMTP; tetap dipotong agar ringkas.
      const keterangan = `${error.code ? `${error.code}: ` : ''}${error.message || 'Gagal mengirim'}`;
      console.error(`Email notifikasi kiriman #${item.id} gagal (percobaan ${Number(item.percobaan) + 1}/${MAKS_PERCOBAAN}): ${keterangan}`);
      await tandai(item.id, { status: habis ? 'gagal' : 'menunggu', alamat, keterangan });
    }
  }
};

// Satu proses pada satu waktu; panggilan saat proses berjalan diulang sekali setelahnya.
let berjalan = null;
let ulangi = false;
const prosesAntrean = () => {
  if (berjalan) {
    ulangi = true;
    return berjalan;
  }
  berjalan = (async () => {
    do {
      ulangi = false;
      await prosesSekali();
    } while (ulangi);
  })()
    .catch((error) => {
      if (error.code === 'ER_NO_SUCH_TABLE') return;
      console.error('Antrean email notifikasi gagal diproses:', error.message);
    })
    .finally(() => { berjalan = null; });
  return berjalan;
};

// Dipanggil index.js: kirim sisa antrean saat server mulai, lalu periksa ulang setiap menit.
const mulaiPekerjaEmail = () => {
  if (!emailAktif()) {
    console.log('Email notifikasi mati (EMAIL_MODE kosong). Isi EMAIL_MODE=ethereal atau smtp di server/.env untuk menyalakan.');
    return null;
  }
  console.log(`Email notifikasi aktif (mode ${modeEmail()}).`);
  prosesAntrean();
  const pewaktu = setInterval(prosesAntrean, 60 * 1000);
  pewaktu.unref();
  return pewaktu;
};

module.exports = { STATUS_EMAIL, MAKS_PERCOBAAN, alamatUji, akunSeedUji, susunEmail, antrekanEmail, prosesAntrean, mulaiPekerjaEmail, emailAktif };
