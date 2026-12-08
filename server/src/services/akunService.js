// Manajemen Data dan Akun (#131): Staf Akademik melihat daftar akun beserta status studinya,
// memperbaiki data identitas mahasiswa, menandai lulus, memberi perpanjangan masa studi (cuti),
// dan mengaktifkan kembali akun mahasiswa yang dinonaktifkan manual.
// Status akun mahasiswa dihitung otomatis (utils/statusStudi.js, migrasi 007).
// Di luar cakupan: menghapus akun, mengubah kata sandi orang lain, dan menetapkan peran.
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const ExcelJS = require('exceljs');
const db = require('../config/db');
const { LogAktivitas } = require('../models/logModel');
const { GalatAplikasi } = require('../utils/galat');
const { denganTransaksi } = require('../utils/transaksi');
const { PROGRAM_STUDI, bacaNim, masalahNimFti, prodiDariNim } = require('../utils/nim');
const { masalahEmailMahasiswa, masalahIdentitasAkun } = require('../utils/identitasAkun');
const { MAKS_SEMESTER, keTanggal, teksTanggal, statusStudi } = require('../utils/statusStudi');

// Pola nomor telepon sama dengan halaman Profil (controllers/profilController.js).
const POLA_NO_HP = /^\+?[0-9][0-9 -]{7,18}$/;
const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/;
const JENJANG = ['D3', 'D4', 'S1', 'S2', 'S3'];
const MAKS_BARIS_IMPOR = 100;
// Kata sandi awal akun hasil impor = NIM masing-masing (keputusan pengguna 8 Desember 2026, risiko diterima:
// NIM bukan rahasia). Pengaman: hanya berlaku sekian hari dan wajib diganti saat login pertama (migrasi 013).
const MASA_SANDI_AWAL_HARI = 7;
const KOLOM_IMPOR = [
  { judul: 'NIM', kunci: 'identifier', wajib: true },
  { judul: 'Nama', kunci: 'nama', wajib: true },
  { judul: 'Email', kunci: 'email', wajib: true },
  { judul: 'No HP (opsional)', kunci: 'no_hp' },
  // Kolom lama: masih diterima agar template lama bisa diunggah, tetapi tidak dipakai (jenjang selalu S1 dari NIM).
  { judul: 'Jenjang (opsional)', kunci: 'jenjang', usang: true },
];

// Kolom yang boleh diperbaiki staf, beserta labelnya untuk pesan dan log aktivitas.
// Angkatan, jenjang yang dikenal, dan program studi dari kode NIM yang dikenal diisi otomatis.
const KOLOM = {
  identifier: 'NIM',
  nama: 'nama',
  email: 'email',
  no_hp: 'nomor telepon',
  prodi: 'program studi',
  jenjang: 'jenjang',
  angkatan: 'angkatan',
  tgl_lulus: 'tanggal lulus',
  tambahan_semester: 'perpanjangan semester',
};

const KOLOM_AKUN = `id, identifier, nama, email, role, prodi, jenjang, angkatan, no_hp, is_active, wajib_ganti_sandi,
  DATE_FORMAT(sandi_awal_kedaluwarsa, '%Y-%m-%d %H:%i') AS sandi_awal_kedaluwarsa,
  DATE_FORMAT(tgl_lulus, '%Y-%m-%d') AS tgl_lulus, tambahan_semester, created_at, updated_at`;

const pastikanStaf = (aktor) => {
  if (aktor?.role !== 'staf') throw new GalatAplikasi('Hanya Staf Akademik yang dapat mengelola akun', 403);
};

// Kolom dari migrasi belum ada: beri pesan yang menyebut migrasinya, bukan galat server umum.
const periksaMigrasi = (berkas = '007_status_studi_mahasiswa.sql sampai 013_email_notifikasi_sandi_awal.sql') => (error) => {
  if (error.code === 'ER_BAD_FIELD_ERROR') {
    throw new GalatAplikasi(`Database belum diperbarui. Jalankan migrasi ${berkas} lebih dulu.`, 500);
  }
  throw error;
};

// Kata sandi sementara: 12 karakter acak tanpa huruf/angka yang mirip (0/O, 1/l/I).
const HURUF_SANDI = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
const buatSandiSementara = () => Array.from({ length: 12 }, () => HURUF_SANDI[crypto.randomInt(HURUF_SANDI.length)]).join('');

const buatTemplateAkunMahasiswa = async () => {
  const workbook = new ExcelJS.Workbook();
  const data = workbook.addWorksheet('Data Akun');
  const kolomTemplate = KOLOM_IMPOR.filter(({ usang }) => !usang);
  data.columns = kolomTemplate.map(({ judul }) => ({ header: judul, width: Math.max(judul.length + 4, 20) }));
  data.views = [{ state: 'frozen', ySplit: 1 }];
  data.autoFilter = { from: 'A1', to: `${String.fromCharCode(64 + kolomTemplate.length)}1` };
  data.getRow(1).font = { bold: true };

  const petunjuk = workbook.addWorksheet('Petunjuk');
  petunjuk.addRows([
    ['Impor akun mahasiswa'],
    ['Isi satu mahasiswa per baris pada lembar Data Akun. Jangan ubah nama kolom.'],
    ['Kolom wajib: NIM, Nama, Email. Kolom lain boleh dikosongkan.'],
    ['Hanya NIM mahasiswa S1 FTI: 10 digit, digit ke-3 sampai ke-5 "115", digit ke-6 1 (Teknik Komputer), 2 (Sistem Informasi), atau 3 (Informatika).'],
    ['Email wajib email mahasiswa Unand: NIM_nama@student.unand.ac.id, dengan NIM yang sama seperti kolom NIM.'],
    ['Angkatan, program studi, dan jenjang S1 dibaca dari NIM. Kolom Jenjang tidak dipakai lagi.'],
    ['Baris dengan data tidak valid atau NIM/email duplikat akan dilewati dan dilaporkan.'],
    [`Maksimal 100 baris data per file. Kata sandi awal setiap akun = NIM-nya, berlaku ${MASA_SANDI_AWAL_HARI} hari, dan wajib diganti saat login pertama.`],
  ]);
  petunjuk.getColumn(1).width = 110;
  petunjuk.getRow(1).font = { bold: true };

  return Buffer.from(await workbook.xlsx.writeBuffer());
};

const bacaBarisImpor = async (buffer) => {
  const workbook = new ExcelJS.Workbook();
  try {
    await workbook.xlsx.load(buffer);
  } catch {
    throw new GalatAplikasi('File Excel tidak dapat dibaca. Gunakan template .xlsx yang diunduh dari halaman ini.', 400);
  }

  const lembar = workbook.worksheets[0];
  if (!lembar) throw new GalatAplikasi('Template Excel tidak memiliki lembar data.', 400);

  const judulKeKolom = new Map(KOLOM_IMPOR.map(({ judul, kunci, wajib }) => [
    judul.toLowerCase(),
    { kunci, wajib, judul },
  ]));
  const indeksKolom = new Map();
  lembar.getRow(1).eachCell({ includeEmpty: false }, (sel, nomorKolom) => {
    const judul = String(sel.text || '').trim().toLowerCase();
    if (!judul) return;
    const kolom = judulKeKolom.get(judul);
    if (!kolom) throw new GalatAplikasi(`Kolom "${sel.text}" tidak dikenal. Unduh template terbaru dan jangan ubah nama kolom.`, 400);
    if (indeksKolom.has(kolom.kunci)) throw new GalatAplikasi(`Kolom ${kolom.judul} muncul lebih dari sekali.`, 400);
    indeksKolom.set(kolom.kunci, nomorKolom);
  });

  for (const kolom of KOLOM_IMPOR.filter(({ wajib }) => wajib)) {
    if (!indeksKolom.has(kolom.kunci)) {
      throw new GalatAplikasi(`Kolom wajib "${kolom.judul}" tidak ditemukan. Unduh template terbaru.`, 400);
    }
  }

  const baris = [];
  lembar.eachRow({ includeEmpty: false }, (row, nomorBaris) => {
    if (nomorBaris === 1) return;
    const data = {};
    let adaIsi = false;
    let alasan = null;
    for (const kolom of KOLOM_IMPOR) {
      const nomorKolom = indeksKolom.get(kolom.kunci);
      if (!nomorKolom) continue;
      const sel = row.getCell(nomorKolom);
      const nilai = sel.value;
      if (nilai && typeof nilai === 'object' && ('formula' in nilai || 'sharedFormula' in nilai)) {
        alasan = 'Rumus tidak didukung. Isi sel dengan nilai langsung.';
      }
      const teksSel = sel.text.trim();
      data[kolom.kunci] = teksSel;
      if (teksSel || nilai) adaIsi = true;
    }
    if (!adaIsi) return;
    if (baris.length >= MAKS_BARIS_IMPOR) {
      throw new GalatAplikasi(`File berisi lebih dari ${MAKS_BARIS_IMPOR} baris data. Bagi file menjadi beberapa bagian.`, 400);
    }
    baris.push({ nomor: nomorBaris, data, alasan });
  });

  if (baris.length === 0) throw new GalatAplikasi('Template belum berisi baris data mahasiswa.', 400);
  return baris;
};

// Data akun yang dikirim ke client: tanpa kata sandi dan tanpa foto profil.
const bentukAkun = (row, sekarang = new Date()) => {
  const status = statusStudi(row, sekarang);
  return {
    id: row.id,
    identifier: row.identifier,
    nama: row.nama,
    email: row.email,
    role: row.role,
    prodi: row.prodi ?? null,
    jenjang: row.jenjang ?? null,
    angkatan: row.angkatan ?? null,
    no_hp: row.no_hp ?? null,
    is_active: Number(row.is_active ?? 1) === 1,
    wajib_ganti_sandi: Number(row.wajib_ganti_sandi ?? 0) === 1,
    sandi_awal_kedaluwarsa: row.sandi_awal_kedaluwarsa ?? null,
    tgl_lulus: row.tgl_lulus ?? null,
    tambahan_semester: Number(row.tambahan_semester || 0),
    status_studi: {
      kode: status.kode,
      label: status.label,
      semester: status.semester ?? null,
      batas_semester: status.batasSemester ?? null,
      tutup_pada: status.tutupPada ?? null,
    },
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
};

// Teks satu baris: spasi berlebih dan karakter kendali (baris baru, tab) dibuang.
const teks = (nilai) => (typeof nilai === 'string' || typeof nilai === 'number'
  ? String(nilai).replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim()
  : '');

// Memeriksa data kiriman staf. Melempar GalatAplikasi 400 berisi masalah pertama yang ditemukan.
const validasiData = (masukan = {}, sekarang = new Date()) => {
  const identifier = teks(masukan.identifier);
  const nama = teks(masukan.nama);
  const email = teks(masukan.email).toLowerCase();
  const noHp = teks(masukan.no_hp);
  const prodi = teks(masukan.prodi);
  const tglLulus = teks(masukan.tgl_lulus);
  const tambahanTeks = teks(masukan.tambahan_semester);

  // Aturan NIM S1 FTI dan email mahasiswa Unand bersama semua pintu akun (utils/identitasAkun.js).
  const [masalah] = masalahIdentitasAkun({ role: 'mahasiswa', identifier, email }, sekarang);
  if (masalah) throw new GalatAplikasi(masalah.pesan, 400);
  const dariNim = bacaNim(identifier);

  if (!nama || nama.length > 100) throw new GalatAplikasi('Nama wajib diisi dan maksimal 100 karakter', 400);
  if (noHp && !POLA_NO_HP.test(noHp)) {
    throw new GalatAplikasi('Nomor telepon tidak valid. Gunakan angka, contoh: 081234567890', 400);
  }
  // Program studi dari digit ke-6 NIM hanya saran awal; staf boleh memilih prodi FTI lain.
  if (prodi && !PROGRAM_STUDI.includes(prodi)) {
    throw new GalatAplikasi(`Program studi harus salah satu dari: ${PROGRAM_STUDI.join(', ')}`, 400);
  }

  if (tglLulus) {
    const tanggal = keTanggal(tglLulus);
    if (!POLA_TANGGAL.test(tglLulus) || !tanggal || teksTanggal(tanggal) !== tglLulus) {
      throw new GalatAplikasi('Tanggal lulus tidak valid', 400);
    }
    if (tanggal > sekarang) throw new GalatAplikasi('Tanggal lulus tidak boleh setelah hari ini', 400);
    if (tanggal.getFullYear() < dariNim.angkatan) throw new GalatAplikasi('Tanggal lulus tidak boleh sebelum tahun masuk', 400);
  }

  let tambahanSemester = 0;
  if (tambahanTeks) {
    tambahanSemester = Number(tambahanTeks);
    if (!/^\d{1,2}$/.test(tambahanTeks) || tambahanSemester > MAKS_SEMESTER) {
      throw new GalatAplikasi(`Perpanjangan semester harus angka 0 sampai ${MAKS_SEMESTER}`, 400);
    }
  }

  return {
    identifier,
    nama,
    email,
    no_hp: noHp || null,
    prodi: prodi || prodiDariNim(identifier),
    jenjang: 'S1', // digit ke-3 NIM wajib 1
    angkatan: dariNim.angkatan,
    tgl_lulus: tglLulus || null,
    tambahan_semester: tambahanSemester,
  };
};

const ambilMahasiswaTerkunci = async (conn, id) => {
  const [[akun]] = await conn.query(`SELECT ${KOLOM_AKUN} FROM users WHERE id = ? FOR UPDATE`, [id]).catch(periksaMigrasi());
  if (!akun) throw new GalatAplikasi('Akun tidak ditemukan', 404);
  if (akun.role !== 'mahasiswa') {
    throw new GalatAplikasi('Hanya akun mahasiswa yang dapat diubah atau diaktifkan dari halaman ini', 403);
  }
  return akun;
};

// GET: semua akun (semua peran), mahasiswa lebih dulu lalu urut nama. Pencarian dan filter di client.
const daftarAkun = async (aktor) => {
  pastikanStaf(aktor);
  const [rows] = await db.query(
    `SELECT ${KOLOM_AKUN} FROM users ORDER BY role = 'mahasiswa' DESC, nama, id`
  ).catch(periksaMigrasi());
  const sekarang = new Date();
  return rows.map((row) => bentukAkun(row, sekarang));
};

const ubahDataMahasiswa = async ({ id, data, aktor, ipAddress }) => {
  pastikanStaf(aktor);
  const baru = validasiData(data);

  return denganTransaksi(async (conn) => {
    const lama = await ambilMahasiswaTerkunci(conn, id);

    const [kembar] = await conn.query(
      'SELECT identifier, email FROM users WHERE (identifier = ? OR email = ?) AND id <> ?',
      [baru.identifier, baru.email, id]
    );
    if (kembar.some((akun) => akun.identifier === baru.identifier)) {
      throw new GalatAplikasi('NIM ini sudah dipakai akun lain', 409);
    }
    if (kembar.some((akun) => String(akun.email).toLowerCase() === baru.email)) {
      throw new GalatAplikasi('Email ini sudah dipakai akun lain', 409);
    }

    const berubah = Object.keys(KOLOM).filter((kolom) => String(lama[kolom] ?? '') !== String(baru[kolom] ?? ''));
    if (berubah.length === 0) return { akun: bentukAkun(lama), berubah: [] };

    try {
      await conn.query(
        `UPDATE users SET identifier = ?, nama = ?, email = ?, no_hp = ?, prodi = ?, jenjang = ?, angkatan = ?,
           tgl_lulus = ?, tambahan_semester = ?
         WHERE id = ?`,
        [baru.identifier, baru.nama, baru.email, baru.no_hp, baru.prodi, baru.jenjang, baru.angkatan,
          baru.tgl_lulus, baru.tambahan_semester, id]
      );
    } catch (error) {
      // Cadangan bila dua staf menyimpan NIM/email yang sama pada saat bersamaan.
      if (error.code === 'ER_DUP_ENTRY') throw new GalatAplikasi('NIM atau email ini sudah dipakai akun lain', 409);
      throw error;
    }

    const nimLama = berubah.includes('identifier') ? ` (NIM lama ${lama.identifier})` : '';
    await LogAktivitas.create({
      userId: aktor.id,
      action: 'ubah_data_akun',
      description: `Mengubah data akun mahasiswa ${baru.identifier}${nimLama}: ${berubah.map((kolom) => KOLOM[kolom]).join(', ')}`,
      ipAddress,
    }, conn);

    const [[akun]] = await conn.query(`SELECT ${KOLOM_AKUN} FROM users WHERE id = ?`, [id]);
    return { akun: bentukAkun(akun), berubah: berubah.map((kolom) => KOLOM[kolom]) };
  });
};

// Menambah satu akun mahasiswa (pelengkap impor Excel). Aturannya sama dengan impor: NIM FTI dengan
// NIM S1 FTI dan email mahasiswa Unand (utils/identitasAkun.js), NIM dan email unik, kata sandi sementara acak yang
// wajib diganti saat login pertama. Akun yang sudah ada (misalnya dari impor) tidak pernah ditimpa;
// staf diarahkan ke tombol Ubah. Kata sandi sementara dikembalikan SEKALI dan tidak ditulis ke log.
const tambahMahasiswa = async ({ data, aktor, ipAddress }) => {
  pastikanStaf(aktor);
  const isian = data || {};
  const baru = validasiData({
    identifier: isian.identifier,
    nama: isian.nama,
    email: isian.email,
    no_hp: isian.no_hp,
    prodi: isian.prodi,
  });

  const kataSandiSementara = buatSandiSementara();
  const hash = await bcrypt.hash(kataSandiSementara, 10);

  return denganTransaksi(async (conn) => {
    const [kembar] = await conn.query(
      'SELECT identifier, nama, email FROM users WHERE identifier = ? OR email = ?',
      [baru.identifier, baru.email]
    );
    const nimKembar = kembar.find((akun) => akun.identifier === baru.identifier);
    if (nimKembar) {
      throw new GalatAplikasi(
        `NIM ${baru.identifier} sudah terdaftar atas nama ${nimKembar.nama}. Gunakan tombol Ubah pada akun tersebut bila datanya perlu diperbaiki.`,
        409
      );
    }
    if (kembar.length > 0) throw new GalatAplikasi('Email ini sudah dipakai akun lain', 409);

    let hasil;
    try {
      [hasil] = await conn.query(
        `INSERT INTO users (identifier, nama, email, password, role, prodi, jenjang, angkatan, no_hp, wajib_ganti_sandi)
         VALUES (?, ?, ?, ?, 'mahasiswa', ?, ?, ?, ?, 1)`,
        [baru.identifier, baru.nama, baru.email, hash, baru.prodi, baru.jenjang, baru.angkatan, baru.no_hp]
      );
    } catch (error) {
      // Cadangan bila NIM/email yang sama didaftarkan bersamaan (misalnya lewat impor).
      if (error.code === 'ER_DUP_ENTRY') throw new GalatAplikasi('NIM atau email ini baru saja terdaftar oleh proses lain', 409);
      throw error;
    }

    await LogAktivitas.create({
      userId: aktor.id,
      action: 'tambah_akun_mahasiswa',
      description: `Menambah akun mahasiswa ${baru.identifier}`,
      ipAddress,
    }, conn);

    const [[akun]] = await conn.query(`SELECT ${KOLOM_AKUN} FROM users WHERE id = ?`, [hasil.insertId]);
    return { akun: bentukAkun(akun), kata_sandi_sementara: kataSandiSementara };
  });
};

// Membatalkan penonaktifan manual (is_active). Akun yang tertutup karena lulus atau lewat masa studi
// dibuka lewat Ubah: hapus tanggal lulus atau beri perpanjangan semester.
const aktifkanAkun = async ({ id, aktor, ipAddress }) => {
  pastikanStaf(aktor);

  return denganTransaksi(async (conn) => {
    const akun = await ambilMahasiswaTerkunci(conn, id);
    if (Number(akun.is_active ?? 1) === 1) throw new GalatAplikasi('Akun ini tidak dinonaktifkan manual', 409);

    await conn.query('UPDATE users SET is_active = 1 WHERE id = ?', [id]);
    await LogAktivitas.create({
      userId: aktor.id,
      action: 'aktifkan_akun',
      description: `Mengaktifkan kembali akun mahasiswa ${akun.identifier}`,
      ipAddress,
    }, conn);
    return bentukAkun({ ...akun, is_active: 1 });
  });
};

// Reset kata sandi mahasiswa yang lupa (migrasi 008). Kata sandi sementara dikembalikan SEKALI ke staf
// untuk disampaikan langsung ke mahasiswa; tidak disimpan teks biasa dan tidak ditulis ke log.
// Semua sesi mahasiswa itu langsung berakhir, dan ia wajib mengganti kata sandi saat login berikutnya.
const resetKataSandi = async ({ id, aktor, ipAddress }) => {
  pastikanStaf(aktor);
  const kataSandiSementara = buatSandiSementara();
  const hash = await bcrypt.hash(kataSandiSementara, 10);

  return denganTransaksi(async (conn) => {
    const akun = await ambilMahasiswaTerkunci(conn, id);
    await conn.query(
      'UPDATE users SET password = ?, wajib_ganti_sandi = 1, sandi_awal_kedaluwarsa = NULL, versi_token = versi_token + 1 WHERE id = ?',
      [hash, id]
    ).catch(periksaMigrasi('008_keamanan_sesi.sql dan 013_email_notifikasi_sandi_awal.sql'));
    await LogAktivitas.create({
      userId: aktor.id,
      action: 'reset_kata_sandi',
      description: `Mereset kata sandi akun mahasiswa ${akun.identifier}`,
      ipAddress,
    }, conn);
    return { akun: bentukAkun(akun), kata_sandi_sementara: kataSandiSementara };
  });
};

const imporAkunMahasiswa = async ({ buffer, aktor, ipAddress }) => {
  pastikanStaf(aktor);
  const baris = await bacaBarisImpor(buffer);
  const dilewati = [];
  const siap = [];
  const nimTerlihat = new Set();
  const emailTerlihat = new Set();

  for (const item of baris) {
    if (item.alasan) {
      dilewati.push({ baris: item.nomor, alasan: item.alasan });
      continue;
    }
    let data;
    try {
      data = validasiData({
        identifier: item.data.identifier,
        nama: item.data.nama,
        email: item.data.email,
        no_hp: item.data.no_hp,
      });
    } catch (error) {
      if (!(error instanceof GalatAplikasi)) throw error;
      dilewati.push({ baris: item.nomor, alasan: error.message });
      continue;
    }

    if (nimTerlihat.has(data.identifier)) {
      dilewati.push({ baris: item.nomor, alasan: 'NIM duplikat di dalam file.' });
      continue;
    }
    if (emailTerlihat.has(data.email)) {
      dilewati.push({ baris: item.nomor, alasan: 'Email duplikat di dalam file.' });
      continue;
    }
    nimTerlihat.add(data.identifier);
    emailTerlihat.add(data.email);
    siap.push({ baris: item.nomor, data });
  }

  return denganTransaksi(async (conn) => {
    const dibuat = [];
    const [[{ berlaku_sampai: berlakuSampai }]] = await conn.query(
      `SELECT DATE_FORMAT(NOW() + INTERVAL ? DAY, '%Y-%m-%d %H:%i') AS berlaku_sampai`,
      [MASA_SANDI_AWAL_HARI]
    );
    for (const item of siap) {
      const [[duplikat]] = await conn.query(
        'SELECT id FROM users WHERE identifier = ? OR email = ? LIMIT 1',
        [item.data.identifier, item.data.email]
      );
      if (duplikat) {
        dilewati.push({ baris: item.baris, alasan: 'NIM atau email sudah terdaftar.' });
        continue;
      }

      // Kata sandi awal = NIM; hanya hash-nya yang disimpan.
      const hash = await bcrypt.hash(item.data.identifier, 10);
      try {
        await conn.query(
          `INSERT INTO users (identifier, nama, email, password, role, prodi, jenjang, angkatan, no_hp, wajib_ganti_sandi,
             sandi_awal_kedaluwarsa)
           VALUES (?, ?, ?, ?, 'mahasiswa', ?, ?, ?, ?, 1, ?)`,
          [item.data.identifier, item.data.nama, item.data.email, hash, item.data.prodi, item.data.jenjang,
            item.data.angkatan, item.data.no_hp, `${berlakuSampai}:00`]
        );
      } catch (error) {
        if (error.code === 'ER_BAD_FIELD_ERROR') periksaMigrasi('013_email_notifikasi_sandi_awal.sql')(error);
        if (error.code !== 'ER_DUP_ENTRY') throw error;
        dilewati.push({ baris: item.baris, alasan: 'NIM atau email baru saja terdaftar oleh proses lain.' });
        continue;
      }

      dibuat.push({
        baris: item.baris,
        identifier: item.data.identifier,
        nama: item.data.nama,
        email: item.data.email,
        prodi: item.data.prodi,
      });
    }

    await LogAktivitas.create({
      userId: aktor.id,
      action: 'impor_akun_mahasiswa',
      description: `Mengimpor akun mahasiswa: ${dibuat.length} dibuat, ${dilewati.length} baris dilewati`,
      ipAddress,
    }, conn);

    dilewati.sort((a, b) => a.baris - b.baris);
    return { dibuat, dilewati, sandi_awal_berlaku_sampai: berlakuSampai };
  });
};

const buatFileHasilImpor = async ({ rows, aktor, ipAddress }) => {
  pastikanStaf(aktor);
  if (!Array.isArray(rows) || rows.length === 0 || rows.length > MAKS_BARIS_IMPOR) {
    throw new GalatAplikasi(`Hasil impor harus berisi 1 sampai ${MAKS_BARIS_IMPOR} akun.`, 400);
  }

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Akun Mahasiswa');
  worksheet.columns = [
    { header: 'NIM', key: 'identifier', width: 18 },
    { header: 'Nama', key: 'nama', width: 32 },
    { header: 'Email', key: 'email', width: 36 },
    { header: 'Program Studi', key: 'prodi', width: 24 },
    { header: 'Kata Sandi Awal', key: 'sandi_awal', width: 30 },
  ];
  worksheet.getRow(1).font = { bold: true };

  for (const [index, row] of rows.entries()) {
    if (
      typeof row?.identifier !== 'string'
      || typeof row?.nama !== 'string'
      || typeof row?.email !== 'string'
      || typeof row?.prodi !== 'string'
      || masalahNimFti(row.identifier)
      || !prodiDariNim(row.identifier)
      || prodiDariNim(row.identifier) !== row.prodi
      || row.nama.length > 100
      || row.email.length > 100
      || masalahEmailMahasiswa(row.email, row.identifier)
    ) {
      throw new GalatAplikasi(`Data hasil impor pada baris ${index + 1} tidak valid.`, 400);
    }
    worksheet.addRow({
      identifier: row.identifier,
      nama: row.nama,
      email: row.email,
      prodi: row.prodi,
      sandi_awal: 'Sama dengan NIM; wajib diganti saat login pertama',
    });
  }

  await LogAktivitas.create({
    userId: aktor.id,
    action: 'unduh_hasil_impor_akun',
    description: `Mengunduh hasil impor akun mahasiswa: ${rows.length} akun`,
    ipAddress,
  });

  return Buffer.from(await workbook.xlsx.writeBuffer());
};

module.exports = {
  JENJANG,
  validasiData,
  daftarAkun,
  ubahDataMahasiswa,
  tambahMahasiswa,
  aktifkanAkun,
  resetKataSandi,
  buatTemplateAkunMahasiswa,
  imporAkunMahasiswa,
  buatFileHasilImpor,
  buatSandiSementara,
};
