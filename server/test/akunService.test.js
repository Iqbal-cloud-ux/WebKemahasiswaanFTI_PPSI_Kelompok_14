const assert = require('node:assert/strict');
const test = require('node:test');

// Database tiruan: setiap kueri dicatat dan dijawab oleh fungsi jawab(sql, parameter).
const dbPath = require.resolve('../src/config/db');
const logPath = require.resolve('../src/models/logModel');
const kueri = [];
let jawab = async () => [[]];
const conn = {
  query: async (sql, parameter) => {
    kueri.push({ sql, parameter });
    // Batas berlaku kata sandi awal impor dihitung database (NOW() + n hari).
    if (sql.includes('AS berlaku_sampai')) return [[{ berlaku_sampai: '2026-12-15 10:00' }]];
    return jawab(sql, parameter);
  },
  beginTransaction: async () => {},
  commit: async () => {},
  rollback: async () => {},
  release: () => {},
};
const db = { query: conn.query, getConnection: async () => conn };
const log = [];
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
require.cache[logPath] = {
  id: logPath,
  filename: logPath,
  loaded: true,
  exports: { LogAktivitas: { create: async (data) => { log.push(data); } } },
};
const {
  validasiData, daftarAkun, ubahDataMahasiswa, tambahMahasiswa, aktifkanAkun, resetKataSandi,
  buatTemplateAkunMahasiswa, imporAkunMahasiswa, buatFileHasilImpor,
} = require('../src/services/akunService');
const bcrypt = require('bcryptjs');
const ExcelJS = require('exceljs');

const STAF = { id: 1, role: 'staf' };
const MAHASISWA_LAMA = {
  id: 7,
  identifier: '2311529007',
  nama: 'Mahasiswa Contoh',
  email: '2311529007_mhs@student.unand.ac.id',
  role: 'mahasiswa',
  prodi: 'Sistem Informasi',
  jenjang: null,
  angkatan: null,
  no_hp: null,
  is_active: 0,
  tgl_lulus: null,
  tambahan_semester: 0,
};
const DATA_BARU = {
  identifier: '2311529007',
  nama: '  Mahasiswa   Contoh ',
  email: '2311529007_MHS@Student.Unand.ac.id',
  no_hp: '',
  prodi: 'Sistem Informasi',
  jenjang: '',
  tgl_lulus: '',
  tambahan_semester: '',
};
const NOV_2026 = new Date(2026, 10, 27);
const HEADER_IMPOR = ['NIM', 'Nama', 'Email', 'No HP (opsional)', 'Jenjang (opsional)'];

const buatFileImpor = async (rows) => {
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('Data Akun');
  worksheet.addRow(HEADER_IMPOR);
  rows.forEach((row) => worksheet.addRow(row));
  return Buffer.from(await workbook.xlsx.writeBuffer());
};

test.beforeEach(() => {
  kueri.length = 0;
  log.length = 0;
  jawab = async () => [[]];
});

test('data dirapikan, dan angkatan serta jenjang diambil dari NIM', () => {
  assert.deepEqual(validasiData(DATA_BARU, NOV_2026), {
    identifier: '2311529007',
    nama: 'Mahasiswa Contoh',
    email: '2311529007_mhs@student.unand.ac.id',
    no_hp: null,
    prodi: 'Sistem Informasi',
    jenjang: 'S1',
    angkatan: 2023,
    tgl_lulus: null,
    tambahan_semester: 0,
  });
});

test('jenjang selalu S1 karena digit ke-3 NIM wajib 1', () => {
  assert.equal(validasiData({ ...DATA_BARU, jenjang: 'S2' }, NOV_2026).jenjang, 'S1');
});

test('program studi dari digit ke-6 NIM hanya saran awal; staf boleh memilih prodi FTI lain', () => {
  assert.equal(validasiData({ ...DATA_BARU, prodi: '' }, NOV_2026).prodi, 'Sistem Informasi');
  assert.equal(validasiData({ ...DATA_BARU, prodi: 'Teknik Komputer' }, NOV_2026).prodi, 'Teknik Komputer');
  assert.throws(() => validasiData({ ...DATA_BARU, prodi: 'Kedokteran' }, NOV_2026), { status: 400, message: /Program studi harus/ });
});

test('data tidak valid ditolak dengan pesan yang menyebut masalahnya', () => {
  const salah = (ubahan, pesan) => assert.throws(() => validasiData({ ...DATA_BARU, ...ubahan }, NOV_2026), { status: 400, message: pesan });
  salah({ identifier: '23115990' }, /10 digit/);
  salah({ identifier: '2310929007' }, /bukan NIM mahasiswa S1 FTI Unand/);
  salah({ identifier: '2311599007' }, /bukan NIM mahasiswa S1 FTI Unand/);
  salah({ identifier: '2911529007' }, /tahun masuk/);
  salah({ email: 'bukan-email' }, /NIM_nama@student\.unand\.ac\.id/);
  salah({ email: 'mhs7@gmail.com' }, /NIM_nama@student\.unand\.ac\.id/);
  salah({ email: '2311529999_mhs@student.unand.ac.id' }, /sama dengan NIM akun/);
  salah({ tgl_lulus: '2026-02-30' }, /Tanggal lulus tidak valid/);
  salah({ tgl_lulus: '2026-12-01' }, /setelah hari ini/);
  salah({ tgl_lulus: '2022-08-01' }, /sebelum tahun masuk/);
  salah({ tambahan_semester: '15' }, /Perpanjangan semester/);
  salah({ tambahan_semester: '-1' }, /Perpanjangan semester/);
});

test('peran selain staf ditolak sebelum kueri dijalankan', async () => {
  await assert.rejects(daftarAkun({ id: 5, role: 'mahasiswa' }), { status: 403 });
  await assert.rejects(ubahDataMahasiswa({ id: 7, data: DATA_BARU, aktor: { id: 2, role: 'kakor' } }), { status: 403 });
  await assert.rejects(aktifkanAkun({ id: 7, aktor: { id: 4, role: 'dekan' } }), { status: 403 });
  assert.equal(kueri.length, 0);
});

test('daftar akun memuat status studi, tanpa kata sandi atau foto profil', async () => {
  jawab = async () => [[
    { ...MAHASISWA_LAMA, password: 'hash-rahasia', foto_profil: 'data:image/png;base64,AAAA' },
    { ...MAHASISWA_LAMA, id: 8, is_active: 1, angkatan: 2018 },
    { ...MAHASISWA_LAMA, id: 9, is_active: 1, angkatan: 2018, tambahan_semester: 6 },
  ]];
  const [nonaktif, lewat, diperpanjang] = await daftarAkun(STAF);

  assert.equal('password' in nonaktif, false);
  assert.equal('foto_profil' in nonaktif, false);
  assert.equal(nonaktif.status_studi.kode, 'nonaktif');
  assert.equal(lewat.status_studi.kode, 'lewat_masa_studi');
  assert.equal(diperpanjang.status_studi.kode, 'aktif');
  assert.doesNotMatch(kueri[0].sql, /password|foto_profil|\*/);
});

test('database tanpa migrasi 007 mendapat pesan yang menyebut migrasinya', async () => {
  jawab = async () => { const galat = new Error('Unknown column'); galat.code = 'ER_BAD_FIELD_ERROR'; throw galat; };
  await assert.rejects(daftarAkun(STAF), { status: 500, message: /migrasi 007/ });
});

test('NIM atau email yang dipakai akun lain ditolak dan tidak ada yang disimpan', async () => {
  jawab = async (sql) => {
    if (sql.includes('FOR UPDATE')) return [[MAHASISWA_LAMA]];
    if (sql.includes('id <> ?')) return [[{ identifier: '2311529008', email: '2311529007_mhs@student.unand.ac.id' }]];
    return [[]];
  };

  await assert.rejects(ubahDataMahasiswa({ id: 7, data: DATA_BARU, aktor: STAF }), { status: 409, message: /Email/ });
  assert.equal(kueri.some(({ sql }) => sql.startsWith('UPDATE')), false);
  assert.equal(log.length, 0);
});

test('akun selain mahasiswa tidak bisa diubah dari halaman ini', async () => {
  jawab = async () => [[{ ...MAHASISWA_LAMA, role: 'dekan' }]];

  await assert.rejects(ubahDataMahasiswa({ id: 7, data: DATA_BARU, aktor: STAF }), { status: 403 });
  await assert.rejects(aktifkanAkun({ id: 7, aktor: STAF }), { status: 403 });
});

test('perubahan disimpan dan dicatat di log beserta kolom yang berubah', async () => {
  jawab = async (sql) => {
    if (sql.includes('FOR UPDATE')) return [[MAHASISWA_LAMA]];
    if (sql.includes('WHERE id = ?') && sql.startsWith('SELECT')) return [[{ ...MAHASISWA_LAMA, jenjang: 'S1', angkatan: 2023, tambahan_semester: 2 }]];
    return [[]];
  };
  const hasil = await ubahDataMahasiswa({
    id: 7, data: { ...DATA_BARU, tambahan_semester: '2' }, aktor: STAF, ipAddress: '127.0.0.1',
  });

  assert.deepEqual(hasil.berubah, ['jenjang', 'angkatan', 'perpanjangan semester']);
  const ubah = kueri.find(({ sql }) => sql.startsWith('UPDATE users SET identifier'));
  assert.deepEqual(ubah.parameter, ['2311529007', 'Mahasiswa Contoh', '2311529007_mhs@student.unand.ac.id', null, 'Sistem Informasi', 'S1', 2023, null, 2, 7]);
  assert.equal(log.length, 1);
  assert.equal(log[0].action, 'ubah_data_akun');
  assert.match(log[0].description, /2311529007: jenjang, angkatan, perpanjangan semester$/);
});

test('aktifkan akun nonaktif berhasil, dan akun yang tidak dinonaktifkan ditolak', async () => {
  jawab = async () => [[MAHASISWA_LAMA]];
  const akun = await aktifkanAkun({ id: 7, aktor: STAF, ipAddress: '127.0.0.1' });
  assert.equal(akun.is_active, true);
  assert.equal(log[0].action, 'aktifkan_akun');

  jawab = async () => [[{ ...MAHASISWA_LAMA, is_active: 1 }]];
  await assert.rejects(aktifkanAkun({ id: 7, aktor: STAF }), { status: 409, message: /tidak dinonaktifkan manual/ });
});

test('reset kata sandi: sandi sementara acak, wajib diganti, semua sesi dicabut, dan tidak masuk log', async () => {
  jawab = async () => [[{ ...MAHASISWA_LAMA, is_active: 1 }]];
  const hasil = await resetKataSandi({ id: 7, aktor: STAF, ipAddress: '127.0.0.1' });

  assert.match(hasil.kata_sandi_sementara, /^[A-HJ-NP-Za-km-z2-9]{12}$/);
  const ubah = kueri.find(({ sql }) => sql.startsWith('UPDATE users SET password'));
  assert.match(ubah.sql, /wajib_ganti_sandi = 1, sandi_awal_kedaluwarsa = NULL, versi_token = versi_token \+ 1/);
  assert.equal(await bcrypt.compare(hasil.kata_sandi_sementara, ubah.parameter[0]), true);
  assert.equal(log[0].action, 'reset_kata_sandi');
  assert.doesNotMatch(log[0].description, new RegExp(hasil.kata_sandi_sementara));

  const lain = await resetKataSandi({ id: 7, aktor: STAF });
  assert.notEqual(lain.kata_sandi_sementara, hasil.kata_sandi_sementara);
});

test('reset kata sandi hanya untuk staf dan akun mahasiswa', async () => {
  await assert.rejects(resetKataSandi({ id: 7, aktor: { id: 4, role: 'dekan' } }), { status: 403 });
  jawab = async () => [[{ ...MAHASISWA_LAMA, role: 'staf' }]];
  await assert.rejects(resetKataSandi({ id: 7, aktor: STAF }), { status: 403 });
});

test('template impor memiliki lembar data dan petunjuk dengan judul kolom yang didukung', async () => {
  const buffer = await buatTemplateAkunMahasiswa();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  assert.deepEqual(workbook.worksheets.map((sheet) => sheet.name), ['Data Akun', 'Petunjuk']);
  // Kolom Jenjang tidak ada lagi di template baru, tetapi masih diterima dari template lama (lihat tes impor).
  assert.deepEqual(workbook.worksheets[0].getRow(1).values.slice(1), HEADER_IMPOR.slice(0, 4));
});

test('impor membuat akun valid, melewati data invalid dan duplikat, serta hanya mengembalikan sandi sementara sekali', async () => {
  const buffer = await buatFileImpor([
    ['2311529101', 'Mahasiswa Uji Satu', '2311529101_satu@student.unand.ac.id', '081234567890', ''],
    ['2311529101', 'Mahasiswa Uji Duplikat', '2311529101_lain@student.unand.ac.id', '', ''],
    ['2411519103', 'Mahasiswa Uji Invalid', 'email-salah', '', ''],
    ['2211519104', 'Mahasiswa Uji Sudah Ada', '2211519104_lama@student.unand.ac.id', '', ''],
    ['2511519105', 'Mahasiswa Uji Dua', '2511519105_dua@student.unand.ac.id', '', 'S2'],
    ['2511599106', 'Mahasiswa Uji Bukan FTI', '2511599106_kode@student.unand.ac.id', '', ''],
    ['2511519107', 'Mahasiswa Uji Email Beda', '2511519999_beda@student.unand.ac.id', '', ''],
    ['2511519108', 'Mahasiswa Uji Gmail', 'mahasiswa.uji@gmail.com', '', ''],
  ]);
  jawab = async (sql, parameter) => {
    if (sql.startsWith('SELECT id FROM users')) {
      return parameter[0] === '2211519104' ? [[{ id: 12 }]] : [[]];
    }
    return [[]];
  };

  const hasil = await imporAkunMahasiswa({ buffer, aktor: STAF, ipAddress: '127.0.0.1' });
  const inserts = kueri.filter(({ sql }) => sql.startsWith('INSERT INTO users'));

  assert.equal(hasil.dibuat.length, 2);
  assert.equal(hasil.dilewati.length, 6);
  const alasan = Object.fromEntries(hasil.dilewati.map((item) => [item.baris, item.alasan]));
  assert.deepEqual(Object.keys(alasan).map(Number), [3, 4, 5, 7, 8, 9]);
  assert.match(alasan[3], /NIM duplikat/);
  assert.match(alasan[4], /NIM_nama@student\.unand\.ac\.id/);
  assert.match(alasan[5], /sudah terdaftar/);
  assert.match(alasan[7], /bukan NIM mahasiswa S1 FTI Unand/);
  assert.match(alasan[8], /sama dengan NIM akun/);
  assert.match(alasan[9], /NIM_nama@student\.unand\.ac\.id/);
  assert.equal(inserts[1].parameter[5], 'S1');
  assert.equal(hasil.dibuat[0].prodi, 'Sistem Informasi');
  assert.equal(hasil.dibuat[1].prodi, 'Teknik Komputer');
  // Kata sandi awal = NIM, berlaku 7 hari, tidak dikirim balik ke tampilan.
  assert.equal(hasil.dibuat.some((item) => 'kata_sandi_sementara' in item), false);
  assert.equal(hasil.sandi_awal_berlaku_sampai, '2026-12-15 10:00');
  assert.match(kueri.find(({ sql }) => sql.includes('AS berlaku_sampai')).sql, /NOW\(\) \+ INTERVAL \? DAY/);
  assert.equal(kueri.find(({ sql }) => sql.includes('AS berlaku_sampai')).parameter[0], 7);
  assert.match(inserts[0].sql, /VALUES \(\?, \?, \?, \?, 'mahasiswa', \?, \?, \?, \?, 1, \?\)/);
  assert.equal(await bcrypt.compare(inserts[0].parameter[0], inserts[0].parameter[3]), true);
  assert.notEqual(inserts[0].parameter[3], inserts[0].parameter[0]);
  assert.equal(inserts[0].parameter[8], '2026-12-15 10:00:00');
  assert.equal(log[0].action, 'impor_akun_mahasiswa');
  assert.doesNotMatch(log[0].description, /sandi|2311529101/);
});

test('impor membatasi hak akses ke staf dan menolak template dengan format kolom yang salah', async () => {
  await assert.rejects(imporAkunMahasiswa({ buffer: Buffer.alloc(0), aktor: { id: 2, role: 'kakor' } }), { status: 403 });
  assert.equal(kueri.length, 0);

  const buffer = await buatFileImpor([['2311529101', 'Mahasiswa Uji', '2311529101_uji@student.unand.ac.id', '', '']]);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  workbook.worksheets[0].getCell('A1').value = 'Nomor Induk';
  const formatSalah = Buffer.from(await workbook.xlsx.writeBuffer());
  await assert.rejects(imporAkunMahasiswa({ buffer: formatSalah, aktor: STAF }), { status: 400, message: /Kolom/ });
  assert.equal(kueri.length, 0);
});

test('unduhan hasil impor tanpa kata sandi (kata sandi awal = NIM), dicatat, dan hanya dapat dibuat staf', async () => {
  const rows = [{
    identifier: '2311529022',
    nama: 'Mahasiswa Uji',
    email: '2311529022_uji@student.unand.ac.id',
    prodi: 'Sistem Informasi',
  }];
  const buffer = await buatFileHasilImpor({ rows, aktor: STAF, ipAddress: '127.0.0.1' });
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  assert.deepEqual(workbook.worksheets[0].getRow(1).values.slice(1), [
    'NIM', 'Nama', 'Email', 'Program Studi', 'Kata Sandi Awal',
  ]);
  assert.match(workbook.worksheets[0].getCell('E2').value, /Sama dengan NIM/);
  assert.equal(log[0].action, 'unduh_hasil_impor_akun');
  assert.doesNotMatch(log[0].description, /2311529022/);
  assert.equal(log[0].ipAddress, '127.0.0.1');
  await assert.rejects(buatFileHasilImpor({ rows, aktor: { id: 2, role: 'mahasiswa' } }), { status: 403 });
  await assert.rejects(
    buatFileHasilImpor({ rows: [{ ...rows[0], prodi: 'Teknik Komputer' }], aktor: STAF }),
    { status: 400, message: /tidak valid/ }
  );
});

test('tambah mahasiswa: akun dibuat dengan sandi sementara acak yang wajib diganti, tanpa sandi di log', async () => {
  jawab = async (sql) => {
    if (sql.startsWith('INSERT INTO users')) return [{ insertId: 21 }];
    if (sql.startsWith('SELECT id, identifier')) {
      return [[{ ...MAHASISWA_LAMA, id: 21, identifier: '2311529021', email: '2311529021_baru@student.unand.ac.id', prodi: 'Sistem Informasi', jenjang: 'S1', angkatan: 2023, is_active: 1 }]];
    }
    return [[]];
  };
  const hasil = await tambahMahasiswa({
    data: { identifier: '2311529021', nama: ' Mahasiswa  Baru ', email: '2311529021_BARU@Student.Unand.ac.id', no_hp: '', jenjang: 'S2', prodi: '', tgl_lulus: '2026-01-01' },
    aktor: STAF,
    ipAddress: '127.0.0.1',
  });

  const insert = kueri.find(({ sql }) => sql.startsWith('INSERT INTO users'));
  assert.match(insert.sql, /'mahasiswa', \?, \?, \?, \?, 1\)/);
  assert.deepEqual(
    [insert.parameter[0], insert.parameter[1], insert.parameter[2], insert.parameter[4], insert.parameter[5], insert.parameter[6]],
    ['2311529021', 'Mahasiswa Baru', '2311529021_baru@student.unand.ac.id', 'Sistem Informasi', 'S1', 2023]
  );
  assert.match(hasil.kata_sandi_sementara, /^[A-HJ-NP-Za-km-z2-9]{12}$/);
  assert.equal(await bcrypt.compare(hasil.kata_sandi_sementara, insert.parameter[3]), true);
  assert.equal(hasil.akun.id, 21);
  assert.equal(hasil.akun.password, undefined);
  assert.equal(log[0].action, 'tambah_akun_mahasiswa');
  assert.doesNotMatch(log[0].description, new RegExp(hasil.kata_sandi_sementara));
});

test('tambah mahasiswa: NIM atau email yang sudah ada (misalnya dari impor) ditolak tanpa menimpa data', async () => {
  jawab = async () => [[{ identifier: '2311529021', nama: 'Mahasiswa Hasil Impor', email: 'lama@contoh.test' }]];
  await assert.rejects(
    tambahMahasiswa({ data: { identifier: '2311529021', nama: 'Mahasiswa Baru', email: '2311529021_baru@student.unand.ac.id' }, aktor: STAF }),
    { status: 409, message: /sudah terdaftar atas nama Mahasiswa Hasil Impor.*Ubah/ }
  );
  jawab = async () => [[{ identifier: '2311529099', nama: 'Lain', email: '2311529021_baru@student.unand.ac.id' }]];
  await assert.rejects(
    tambahMahasiswa({ data: { identifier: '2311529021', nama: 'Mahasiswa Baru', email: '2311529021_baru@student.unand.ac.id' }, aktor: STAF }),
    { status: 409, message: /Email/ }
  );
  assert.equal(kueri.some(({ sql }) => sql.startsWith('INSERT')), false);
  assert.equal(log.length, 0);
});

test('tambah mahasiswa hanya untuk staf; NIM bukan S1 FTI atau email bukan email mahasiswa Unand ditolak sebelum kueri', async () => {
  const data = { identifier: '2311529021', nama: 'Mahasiswa Baru', email: '2311529021_baru@student.unand.ac.id' };
  await assert.rejects(tambahMahasiswa({ data, aktor: { id: 4, role: 'dekan' } }), { status: 403 });
  await assert.rejects(tambahMahasiswa({ data, aktor: { id: 5, role: 'mahasiswa' } }), { status: 403 });
  await assert.rejects(tambahMahasiswa({ data: { ...data, identifier: '2311599021', email: '2311599021_baru@student.unand.ac.id' }, aktor: STAF }), { status: 400, message: /bukan NIM mahasiswa S1 FTI Unand/ });
  await assert.rejects(tambahMahasiswa({ data: { ...data, email: 'mahasiswa.baru@gmail.com' }, aktor: STAF }), { status: 400, message: /student\.unand\.ac\.id/ });
  await assert.rejects(tambahMahasiswa({ data: { ...data, email: '2311529022_baru@student.unand.ac.id' }, aktor: STAF }), { status: 400, message: /sama dengan NIM akun/ });
  await assert.rejects(tambahMahasiswa({ data: { ...data, identifier: '23115' }, aktor: STAF }), { status: 400 });
  await assert.rejects(tambahMahasiswa({ data: undefined, aktor: STAF }), { status: 400 });
  assert.equal(kueri.length, 0);
});
