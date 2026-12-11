// Manajemen akun Staf Akademik dan pejabat oleh Dekan (keputusan pengguna, 8 Desember 2026) dan, sejak masukan
// UAT 11 Desember 2026, juga oleh admin (peran di config/aksesAkunPejabat.js; saat ini Kepala Seksi Umum &
// Akademik). Admin boleh melihat daftar, menambah, menonaktifkan/mengaktifkan, dan mereset kata sandi;
// Ubah data dan Hapus tetap khusus Dekan. Tidak seorang pun mengelola akun Dekan
// atau akunnya sendiri di sini.
// Dekan boleh membuat, mengubah data, menonaktifkan/mengaktifkan, dan mereset kata sandi akun staf, kasi,
// kakor, wadek1, dan wadek2. Peran akun tidak bisa diubah, akun Dekan tidak dikelola di sini (pakai Profil untuk
// akun sendiri dan npm run buat-dekan untuk Dekan baru), dan akun mahasiswa tetap dikelola Staf Akademik.
// Staf boleh banyak akun. Kasi, kakor, dan wadek1 boleh lebih dari satu akun aktif (misalnya pejabat
// pelaksana harian), tetapi Dekan diberi peringatan karena siapa pun di peran itu bisa memutuskan antreannya.
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { LogAktivitas } = require('../models/logModel');
const { GalatAplikasi } = require('../utils/galat');
const { denganTransaksi } = require('../utils/transaksi');
const { STATUS_TUNGGU } = require('../utils/rantaiPersetujuan');
const { buatSandiSementara } = require('./akunService');
const { masalahEmailPegawai } = require('../utils/identitasAkun');
const { bolehKelolaAkunPejabat } = require('../config/aksesAkunPejabat');

const PERAN_DIKELOLA = ['staf', 'kasi', 'kakor', 'wadek1', 'wadek2'];
const PERAN_PEJABAT = ['kasi', 'kakor', 'wadek1', 'wadek2'];
// Peran yang disiapkan untuk jaga-jaga (migrasi 015): tidak diberi peringatan bila belum punya akun aktif.
const PERAN_OPSIONAL = ['wadek2'];
const NAMA_PERAN = {
  staf: 'Staf Akademik',
  kasi: 'Kepala Seksi Umum & Akademik',
  kakor: 'Kepala Kantor',
  wadek1: 'Wakil Dekan I',
  wadek2: 'Wakil Dekan II',
  dekan: 'Dekan',
};
const POLA_NIP = /^\d{8,30}$/;
const { POLA_NO_HP } = require('../utils/noHp');

// Rute sudah memeriksa peran (routes/akunPejabatRoutes.js); layanan memeriksa ulang agar tidak bergantung pada rute.
const pastikanPengelola = (aktor) => {
  if (!bolehKelolaAkunPejabat(aktor?.role)) throw new GalatAplikasi('Anda tidak berhak mengelola akun pejabat dan staf', 403);
};
// Ubah data (bisa mengganti NIP tanpa mencabut kata sandi) dan Hapus permanen tetap khusus Dekan.
const pastikanDekan = (aktor) => {
  if (aktor?.role !== 'dekan') throw new GalatAplikasi('Hanya Dekan yang dapat mengubah data atau menghapus akun pejabat dan staf', 403);
};

// Akun yang dikenai tindakan, untuk log: jabatan, nama, dan id akun (tanpa NIP).
const labelAkun = (akun) => `${NAMA_PERAN[akun.role]} ${akun.nama} (ID akun ${akun.id})`;

const bersihkan = (teks) => String(teks ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();

// aktor (opsional): akun sendiri tidak bisa dikelola, dan tombol Hapus hanya untuk Dekan.
const bentuk = (row, aktor = null) => ({
  id: row.id,
  identifier: row.identifier,
  nama: row.nama,
  email: row.email,
  role: row.role,
  no_hp: row.no_hp ?? null,
  is_active: Number(row.is_active ?? 1) === 1,
  wajib_ganti_sandi: Number(row.wajib_ganti_sandi ?? 0) === 1,
  dikelola: PERAN_DIKELOLA.includes(row.role) && row.id !== aktor?.id,
  diri_sendiri: Boolean(aktor) && row.id === aktor.id,
  // Hapus permanen hanya untuk akun tanpa jejak (lihat hapusAkunPejabat), dan hanya oleh Dekan.
  bisa_dihapus: PERAN_DIKELOLA.includes(row.role) && Number(row.punya_jejak ?? 1) === 0
    && (!aktor || (aktor.role === 'dekan' && row.id !== aktor.id)),
});

// Jejak akun: paraf/tanda tangan (persetujuan), perubahan status pengajuan, dan catatan log (termasuk login).
// Menghapus akun yang punya jejak akan menghapus catatan persetujuannya (ON DELETE CASCADE) dan mengosongkan
// pelaku di riwayat status dan log, sehingga jejak audit rusak. Akun seperti itu cukup dinonaktifkan.
const SQL_JEJAK = `(EXISTS (SELECT 1 FROM persetujuan p WHERE p.pimpinan_id = users.id)
    OR EXISTS (SELECT 1 FROM riwayat_status rs WHERE rs.user_id = users.id)
    OR EXISTS (SELECT 1 FROM log_aktivitas la WHERE la.user_id = users.id)
    OR EXISTS (SELECT 1 FROM delegasi_wewenang dw WHERE users.id IN (dw.pemberi_id, dw.penerima_id, dw.dibuat_oleh, dw.dicabut_oleh)))`;

// Isian formulir tambah/ubah: identifier (NIP), nama, email wajib; no_hp opsional.
const periksaIsian = (data = {}) => {
  const hasil = {
    identifier: bersihkan(data.identifier),
    nama: bersihkan(data.nama),
    email: bersihkan(data.email).toLowerCase(),
    no_hp: bersihkan(data.no_hp) || null,
  };
  const kurang = [];
  if (!POLA_NIP.test(hasil.identifier)) kurang.push('NIP harus 8 sampai 30 digit angka');
  if (hasil.nama.length < 3 || hasil.nama.length > 100) kurang.push('nama harus 3 sampai 100 karakter');
  const masalahEmail = masalahEmailPegawai(hasil.email); // email resmi @unand.ac.id atau @it.unand.ac.id
  if (masalahEmail) kurang.push(masalahEmail.replace(/\.$/, '').replace(/^./, (h) => h.toLowerCase()));
  if (hasil.no_hp && !POLA_NO_HP.test(hasil.no_hp)) kurang.push('nomor telepon hanya boleh angka, 10 sampai 15 digit');
  if (kurang.length) throw new GalatAplikasi(`Periksa isian: ${kurang.join('; ')}.`, 400);
  return hasil;
};

const pastikanTidakKembar = async (conn, { identifier, email }, kecualiId = 0) => {
  const [kembar] = await conn.query(
    'SELECT identifier, email, nama FROM users WHERE (identifier = ? OR email = ?) AND id <> ? LIMIT 1',
    [identifier, email, kecualiId]
  );
  if (kembar.length) {
    const kolom = kembar[0].identifier === identifier ? `NIP ${identifier}` : `Email ${email}`;
    throw new GalatAplikasi(`${kolom} sudah dipakai akun ${kembar[0].nama}.`, 409);
  }
};

// Mengubah galat unik dari database (balapan dua permintaan) menjadi pesan yang jelas.
const tanganiKembar = (error) => {
  if (error.code === 'ER_DUP_ENTRY') throw new GalatAplikasi('NIP atau email sudah dipakai akun lain.', 409);
  throw error;
};

// Mengunci akun yang dikelola. Akun Dekan hanya dikelola Dekan sendiri (lewat Profil atau npm run buat-dekan),
// dan pelaku tidak boleh mengubah, menonaktifkan, atau mereset akunnya sendiri lewat fitur ini.
const ambilTerkunci = async (conn, id, aktor) => {
  const [[akun]] = await conn.query(
    'SELECT id, identifier, nama, email, role, no_hp, is_active, wajib_ganti_sandi FROM users WHERE id = ? FOR UPDATE',
    [id]
  );
  if (!akun) throw new GalatAplikasi('Akun tidak ditemukan', 404);
  if (!PERAN_DIKELOLA.includes(akun.role)) {
    throw new GalatAplikasi(akun.role === 'mahasiswa'
      ? 'Akun mahasiswa dikelola Staf Akademik di Manajemen Akun.'
      : aktor?.role === 'dekan'
        ? 'Akun Dekan tidak dikelola di sini. Ubah lewat Profil, atau buat Dekan baru dengan npm run buat-dekan di server.'
        : 'Hanya Dekan yang dapat mengelola akun Dekan.', 403);
  }
  if (Number(akun.id) === Number(aktor?.id)) {
    throw new GalatAplikasi('Anda tidak dapat mengubah, menonaktifkan, atau mereset akun Anda sendiri lewat Manajemen Akun. Gunakan Profil untuk akun sendiri.', 403);
  }
  return akun;
};

// Peringatan untuk Dekan: peran pejabat tanpa akun aktif (antreannya tidak ada yang memproses) atau
// dengan lebih dari satu akun aktif (siapa pun di antaranya bisa memaraf atau memutuskan).
const hitungPeringatan = (daftar) => {
  const peringatan = [];
  for (const peran of PERAN_DIKELOLA) {
    const aktif = daftar.filter((akun) => akun.role === peran && akun.is_active).length;
    if (aktif === 0 && !PERAN_OPSIONAL.includes(peran)) peringatan.push({ peran, jenis: 'kosong', pesan: `Belum ada akun ${NAMA_PERAN[peran]} yang aktif.` });
    if (aktif > 1 && PERAN_PEJABAT.includes(peran)) {
      peringatan.push({ peran, jenis: 'ganda', pesan: `Ada ${aktif} akun ${NAMA_PERAN[peran]} aktif; setiap akun itu dapat memaraf atau memutuskan surat di antrean ${NAMA_PERAN[peran]}.` });
    }
  }
  return peringatan;
};

const daftarAkunPejabat = async (aktor) => {
  pastikanPengelola(aktor);
  const [rows] = await db.query(
    // Akun aktif di atas, akun nonaktif di bawah (keputusan pengguna 8 Desember 2026); lalu urut jabatan dan nama.
    `SELECT id, identifier, nama, email, role, no_hp, is_active, wajib_ganti_sandi, ${SQL_JEJAK} AS punya_jejak FROM users
     WHERE role <> 'mahasiswa'
     ORDER BY is_active DESC, FIELD(role, 'dekan', 'wadek1', 'wadek2', 'kakor', 'kasi', 'staf'), nama, id`
  );
  const akun = rows.map((row) => bentuk(row, aktor));
  const dekan = aktor.role === 'dekan';
  return { akun, peringatan: hitungPeringatan(akun), hak: { ubah: dekan, hapus: dekan } };
};

const tambahAkunPejabat = async ({ data, aktor, ipAddress }) => {
  pastikanPengelola(aktor);
  const peran = String(data?.role || '');
  if (!PERAN_DIKELOLA.includes(peran)) {
    throw new GalatAplikasi('Pilih peran: Staf Akademik, Kepala Seksi Umum & Akademik, Kepala Kantor, Wakil Dekan I, atau Wakil Dekan II. Akun Dekan tidak dibuat di sini.', 400);
  }
  const isian = periksaIsian(data);
  const kataSandi = buatSandiSementara();
  const hash = await bcrypt.hash(kataSandi, 10);

  return denganTransaksi(async (conn) => {
    await pastikanTidakKembar(conn, isian);
    const [hasil] = await conn.query(
      `INSERT INTO users (identifier, nama, email, password, role, no_hp, wajib_ganti_sandi, is_active)
       VALUES (?, ?, ?, ?, ?, ?, 1, 1)`,
      [isian.identifier, isian.nama, isian.email, hash, peran, isian.no_hp]
    ).catch(tanganiKembar);
    await LogAktivitas.create({
      userId: aktor.id,
      action: 'tambah_akun_pejabat',
      description: `Menambah akun ${labelAkun({ id: hasil.insertId, role: peran, nama: isian.nama })}`,
      ipAddress,
    }, conn);
    const [[{ jumlah }]] = await conn.query(
      'SELECT COUNT(*) AS jumlah FROM users WHERE role = ? AND is_active = 1',
      [peran]
    );
    return {
      akun: bentuk({ id: hasil.insertId, ...isian, role: peran, is_active: 1, wajib_ganti_sandi: 1 }),
      kata_sandi_sementara: kataSandi,
      peringatan: PERAN_PEJABAT.includes(peran) && Number(jumlah) > 1
        ? `Sekarang ada ${jumlah} akun ${NAMA_PERAN[peran]} aktif. Nonaktifkan akun lama bila tidak lagi dipakai.`
        : null,
    };
  });
};

// Peran tidak bisa diubah; hanya NIP, nama, email, dan nomor telepon.
const ubahAkunPejabat = async ({ id, data, aktor, ipAddress }) => {
  pastikanDekan(aktor);
  const isian = periksaIsian(data);
  return denganTransaksi(async (conn) => {
    const akun = await ambilTerkunci(conn, id, aktor);
    const label = { identifier: 'NIP', nama: 'nama', email: 'email', no_hp: 'nomor telepon' };
    const berubah = Object.keys(label).filter((kolom) => (akun[kolom] ?? null) !== isian[kolom]);
    if (!berubah.length) return { akun: bentuk(akun), berubah: [] };
    await pastikanTidakKembar(conn, isian, id);
    await conn.query(
      'UPDATE users SET identifier = ?, nama = ?, email = ?, no_hp = ? WHERE id = ?',
      [isian.identifier, isian.nama, isian.email, isian.no_hp, id]
    ).catch(tanganiKembar);
    await LogAktivitas.create({
      userId: aktor.id,
      action: 'ubah_akun_pejabat',
      description: `Mengubah ${berubah.map((kolom) => label[kolom]).join(', ')} akun ${labelAkun(akun)}${isian.nama !== akun.nama ? ` (sekarang ${isian.nama})` : ''}`,
      ipAddress,
    }, conn);
    return { akun: bentuk({ ...akun, ...isian }), berubah: berubah.map((kolom) => label[kolom]) };
  });
};

// Akun aktif terakhir sebuah peran tidak boleh hilang bila masih ada surat yang menunggu peran itu
// (staf: selalu, karena tidak ada yang memverifikasi berkas). Mengembalikan peringatan atau null.
const periksaAktifTerakhir = async (conn, akun) => {
  if (Number(akun.is_active) !== 1) return null;
  const [[{ jumlah }]] = await conn.query(
    'SELECT COUNT(*) AS jumlah FROM users WHERE role = ? AND is_active = 1 AND id <> ? FOR UPDATE',
    [akun.role, akun.id]
  );
  if (Number(jumlah) > 0) return null;
  if (akun.role === 'staf') {
    throw new GalatAplikasi('Ini akun Staf Akademik aktif terakhir. Tambahkan atau aktifkan akun staf lain lebih dulu.', 409);
  }
  const [[{ menunggu }]] = await conn.query(
    'SELECT COUNT(*) AS menunggu FROM pengajuan WHERE status = ?',
    [STATUS_TUNGGU[akun.role]]
  );
  if (Number(menunggu) > 0) {
    throw new GalatAplikasi(`Masih ada ${menunggu} surat yang menunggu ${NAMA_PERAN[akun.role]}, dan ini akun aktif terakhir untuk peran itu. Tambahkan atau aktifkan akun pengganti lebih dulu.`, 409);
  }
  return `Tidak ada lagi akun ${NAMA_PERAN[akun.role]} yang aktif. Surat baru untuk peran ini tidak akan diproses sampai ada akun aktif.`;
};

// Menonaktifkan mencabut semua sesi akun itu. Akun aktif terakhir sebuah peran tidak boleh dinonaktifkan
// bila masih ada surat yang menunggu peran itu (staf: selalu, karena tidak ada yang memverifikasi berkas).
const aturStatusAkunPejabat = async ({ id, aktif, aktor, ipAddress }) => {
  pastikanPengelola(aktor);
  if (typeof aktif !== 'boolean') throw new GalatAplikasi('Status akun harus aktif atau nonaktif', 400);
  return denganTransaksi(async (conn) => {
    const akun = await ambilTerkunci(conn, id, aktor);
    if (Number(akun.is_active) === (aktif ? 1 : 0)) {
      return { akun: bentuk(akun), berubah: false, peringatan: null };
    }

    let peringatan = null;
    if (!aktif) {
      peringatan = await periksaAktifTerakhir(conn, akun);
      await conn.query('UPDATE users SET is_active = 0, versi_token = versi_token + 1 WHERE id = ?', [id]);
    } else {
      await conn.query('UPDATE users SET is_active = 1 WHERE id = ?', [id]);
      if (PERAN_PEJABAT.includes(akun.role)) {
        const [[{ jumlah }]] = await conn.query(
          'SELECT COUNT(*) AS jumlah FROM users WHERE role = ? AND is_active = 1',
          [akun.role]
        );
        if (Number(jumlah) > 1) peringatan = `Sekarang ada ${jumlah} akun ${NAMA_PERAN[akun.role]} aktif.`;
      }
    }

    await LogAktivitas.create({
      userId: aktor.id,
      action: aktif ? 'aktifkan_akun_pejabat' : 'nonaktifkan_akun_pejabat',
      description: `${aktif ? 'Mengaktifkan' : 'Menonaktifkan'} akun ${labelAkun(akun)}`,
      ipAddress,
    }, conn);
    return { akun: bentuk({ ...akun, is_active: aktif ? 1 : 0 }), berubah: true, peringatan };
  });
};

// Hapus permanen (keputusan pengguna 8 Desember 2026): hanya akun staf/pejabat TANPA jejak, misalnya akun yang
// salah dibuat dan belum pernah dipakai. Akun yang punya jejak ditolak dan cukup dinonaktifkan (tampil di bawah daftar).
const hapusAkunPejabat = async ({ id, aktor, ipAddress }) => {
  pastikanDekan(aktor);
  return denganTransaksi(async (conn) => {
    const akun = await ambilTerkunci(conn, id, aktor);
    const [[jejak]] = await conn.query(
      `SELECT (SELECT COUNT(*) FROM persetujuan WHERE pimpinan_id = ?) AS persetujuan,
              (SELECT COUNT(*) FROM riwayat_status WHERE user_id = ?) AS riwayat,
              (SELECT COUNT(*) FROM log_aktivitas WHERE user_id = ?) AS log,
              (SELECT COUNT(*) FROM delegasi_wewenang WHERE ? IN (pemberi_id, penerima_id, dibuat_oleh, dicabut_oleh)) AS delegasi`,
      [id, id, id, id]
    );
    const rincian = [
      Number(jejak.persetujuan) && `${jejak.persetujuan} paraf/persetujuan surat`,
      Number(jejak.riwayat) && `${jejak.riwayat} perubahan status pengajuan`,
      Number(jejak.log) && `${jejak.log} catatan log aktivitas`,
      Number(jejak.delegasi) && `${jejak.delegasi} delegasi wewenang`,
    ].filter(Boolean);
    if (rincian.length) {
      throw new GalatAplikasi(`Akun ${akun.nama} tidak bisa dihapus karena punya jejak (${rincian.join(', ')}). Menghapusnya akan merusak riwayat audit. Nonaktifkan saja; akun nonaktif ditaruh di bawah daftar.`, 409);
    }
    const peringatan = await periksaAktifTerakhir(conn, akun);
    await conn.query('DELETE FROM users WHERE id = ?', [id]);
    await LogAktivitas.create({
      userId: aktor.id,
      action: 'hapus_akun_pejabat',
      description: `Menghapus akun ${labelAkun(akun)} (belum pernah dipakai)`,
      ipAddress,
    }, conn);
    return { akun: bentuk({ ...akun, punya_jejak: 0 }), peringatan };
  });
};

// Kata sandi sementara dikembalikan SEKALI ke pengelola; tidak disimpan teks biasa dan tidak ditulis ke log.
const resetSandiAkunPejabat = async ({ id, aktor, ipAddress }) => {
  pastikanPengelola(aktor);
  const kataSandi = buatSandiSementara();
  const hash = await bcrypt.hash(kataSandi, 10);
  return denganTransaksi(async (conn) => {
    const akun = await ambilTerkunci(conn, id, aktor);
    await conn.query(
      'UPDATE users SET password = ?, wajib_ganti_sandi = 1, sandi_awal_kedaluwarsa = NULL, versi_token = versi_token + 1 WHERE id = ?',
      [hash, id]
    );
    await LogAktivitas.create({
      userId: aktor.id,
      action: 'reset_kata_sandi',
      description: `Mereset kata sandi akun ${labelAkun(akun)}`,
      ipAddress,
    }, conn);
    return { akun: bentuk({ ...akun, wajib_ganti_sandi: 1 }), kata_sandi_sementara: kataSandi };
  });
};

module.exports = {
  PERAN_DIKELOLA,
  daftarAkunPejabat,
  tambahAkunPejabat,
  ubahAkunPejabat,
  aturStatusAkunPejabat,
  resetSandiAkunPejabat,
  hapusAkunPejabat,
};
