const assert = require('node:assert/strict');
const test = require('node:test');

// Database tiruan: setiap kueri dicatat dan dijawab oleh fungsi jawab(sql, parameter).
const dbPath = require.resolve('../src/config/db');
const logPath = require.resolve('../src/models/logModel');
const kueri = [];
let jawab = async () => [[]];
const conn = {
  query: async (sql, parameter) => { kueri.push({ sql, parameter }); return jawab(sql, parameter); },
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
  identifier: '2311599007',
  nama: 'Mahasiswa Contoh',
  email: 'mhs7@contoh.test',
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
  identifier: '2311599007',
  nama: '  Mahasiswa   Contoh ',
  email: 'MHS7@contoh.test',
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
    identifier: '2311599007',
    nama: 'Mahasiswa Contoh',
    email: 'mhs7@contoh.test',
    no_hp: null,
    prodi: 'Sistem Informasi',
    jenjang: 'S1',
    angkatan: 2023,
    tgl_lulus: null,
    tambahan_semester: 0,
  });
});

test('jenjang dari isian staf hanya dipakai bila kode jenjang di NIM belum dikenal', () => {
  assert.equal(validasiData({ ...DATA_BARU, jenjang: 'S2' }, NOV_2026).jenjang, 'S1');
  assert.equal(validasiData({ ...DATA_BARU, identifier: '2321599007', jenjang: 's2' }, NOV_2026).jenjang, 'S2');
  assert.equal(validasiData({ ...DATA_BARU, identifier: '2321599007' }, NOV_2026).jenjang, null);
});

test('program studi dari kode NIM dikenal menggantikan isian manual', () => {
  assert.equal(validasiData({ ...DATA_BARU, identifier: '2311523022', prodi: 'Teknik Komputer' }, NOV_2026).prodi, 'Sistem Informasi');
  assert.equal(validasiData({ ...DATA_BARU, identifier: '2311599007', prodi: '' }, NOV_2026).prodi, null);
});

test('data tidak valid ditolak dengan pesan yang menyebut masalahnya', () => {
  const salah = (ubahan, pesan) => assert.throws(() => validasiData({ ...DATA_BARU, ...ubahan }, NOV_2026), { status: 400, message: pesan });
  salah({ identifier: '23115990' }, /10 digit/);
  salah({ identifier: '2310999007' }, /bukan NIM Fakultas Teknologi Informasi/);
  salah({ identifier: '2911599007' }, /tahun masuk/);
  salah({ email: 'bukan-email' }, /Email/);
  salah({ identifier: '2321599007', jenjang: 'S9' }, /Jenjang/);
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
    if (sql.includes('id <> ?')) return [[{ identifier: '2311599008', email: 'mhs7@contoh.test' }]];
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
  assert.deepEqual(ubah.parameter, ['2311599007', 'Mahasiswa Contoh', 'mhs7@contoh.test', null, 'Sistem Informasi', 'S1', 2023, null, 2, 7]);
  assert.equal(log.length, 1);
  assert.equal(log[0].action, 'ubah_data_akun');
  assert.match(log[0].description, /2311599007: jenjang, angkatan, perpanjangan semester$/);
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
  assert.match(ubah.sql, /wajib_ganti_sandi = 1, versi_token = versi_token \+ 1/);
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
  assert.deepEqual(workbook.worksheets[0].getRow(1).values.slice(1), HEADER_IMPOR);
});

test('impor membuat akun valid, melewati data invalid dan duplikat, serta hanya mengembalikan sandi sementara sekali', async () => {
  const buffer = await buatFileImpor([
    ['2311520007', 'Mahasiswa Uji Satu', 'satu@contoh.test', '081234567890', ''],
    ['2411530008', 'Mahasiswa Uji Duplikat', 'satu@contoh.test', '', ''],
    ['2411510009', 'Mahasiswa Uji Invalid', 'email-salah', '', ''],
    ['2211510010', 'Mahasiswa Uji Sudah Ada', 'lama@contoh.test', '', ''],
    ['2511510011', 'Mahasiswa Uji Dua', 'dua@contoh.test', '', ''],
    ['2511590012', 'Mahasiswa Uji Kode Prodi Tak Dikenal', 'kode@contoh.test', '', ''],
  ]);
  jawab = async (sql, parameter) => {
    if (sql.startsWith('SELECT id FROM users')) {
      return parameter[0] === '2211510010' ? [[{ id: 12 }]] : [[]];
    }
    return [[]];
  };

  const hasil = await imporAkunMahasiswa({ buffer, aktor: STAF, ipAddress: '127.0.0.1' });
  const inserts = kueri.filter(({ sql }) => sql.startsWith('INSERT INTO users'));

  assert.equal(hasil.dibuat.length, 2);
  assert.equal(hasil.dilewati.length, 4);
  assert.deepEqual(hasil.dilewati.map((item) => item.baris), [3, 4, 5, 7]);
  assert.match(hasil.dilewati[1].alasan, /Email/);
  assert.match(hasil.dilewati[2].alasan, /sudah terdaftar/);
  assert.match(hasil.dilewati[3].alasan, /kode program studi/i);
  assert.equal(hasil.dibuat[0].prodi, 'Sistem Informasi');
  assert.equal(hasil.dibuat[1].prodi, 'Teknik Komputer');
  assert.match(hasil.dibuat[0].kata_sandi_sementara, /^[A-HJ-NP-Za-km-z2-9]{12}$/);
  assert.match(inserts[0].sql, /VALUES \(\?, \?, \?, \?, 'mahasiswa', \?, \?, \?, \?, 1\)/);
  assert.equal(await bcrypt.compare(hasil.dibuat[0].kata_sandi_sementara, inserts[0].parameter[3]), true);
  assert.equal(log[0].action, 'impor_akun_mahasiswa');
  assert.doesNotMatch(log[0].description, /sandi|2311520007/);
  assert.equal(hasil.dibuat.some((item) => log[0].description.includes(item.kata_sandi_sementara)), false);
});

test('impor membatasi hak akses ke staf dan menolak template dengan format kolom yang salah', async () => {
  await assert.rejects(imporAkunMahasiswa({ buffer: Buffer.alloc(0), aktor: { id: 2, role: 'kakor' } }), { status: 403 });
  assert.equal(kueri.length, 0);

  const buffer = await buatFileImpor([['2311520007', 'Mahasiswa Uji', 'uji@contoh.test', '', '']]);
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  workbook.worksheets[0].getCell('A1').value = 'Nomor Induk';
  const formatSalah = Buffer.from(await workbook.xlsx.writeBuffer());
  await assert.rejects(imporAkunMahasiswa({ buffer: formatSalah, aktor: STAF }), { status: 400, message: /Kolom/ });
  assert.equal(kueri.length, 0);
});

test('unduhan hasil impor menyertakan sandi sementara, dicatat tanpa rahasia, dan hanya dapat dibuat staf', async () => {
  const rows = [{
    identifier: '2311523022',
    nama: 'Mahasiswa Uji',
    email: 'uji@contoh.test',
    prodi: 'Sistem Informasi',
    kata_sandi_sementara: 'Abcdefgh2345',
  }];
  const buffer = await buatFileHasilImpor({ rows, aktor: STAF, ipAddress: '127.0.0.1' });
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);

  assert.deepEqual(workbook.worksheets[0].getRow(1).values.slice(1), [
    'NIM', 'Nama', 'Email', 'Program Studi', 'Sandi Sementara',
  ]);
  assert.equal(workbook.worksheets[0].getCell('E2').value, rows[0].kata_sandi_sementara);
  assert.equal(log[0].action, 'unduh_hasil_impor_akun');
  assert.doesNotMatch(log[0].description, /Abcdefgh2345|2311523022/);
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
      return [[{ ...MAHASISWA_LAMA, id: 21, identifier: '2311520021', email: 'baru@contoh.test', prodi: 'Sistem Informasi', jenjang: 'S1', angkatan: 2023, is_active: 1 }]];
    }
    return [[]];
  };
  const hasil = await tambahMahasiswa({
    data: { identifier: '2311520021', nama: ' Mahasiswa  Baru ', email: 'BARU@contoh.test', no_hp: '', jenjang: '', prodi: 'Diabaikan', tgl_lulus: '2026-01-01' },
    aktor: STAF,
    ipAddress: '127.0.0.1',
  });

  const insert = kueri.find(({ sql }) => sql.startsWith('INSERT INTO users'));
  assert.match(insert.sql, /'mahasiswa', \?, \?, \?, \?, 1\)/);
  assert.deepEqual(
    [insert.parameter[0], insert.parameter[1], insert.parameter[2], insert.parameter[4], insert.parameter[5], insert.parameter[6]],
    ['2311520021', 'Mahasiswa Baru', 'baru@contoh.test', 'Sistem Informasi', 'S1', 2023]
  );
  assert.match(hasil.kata_sandi_sementara, /^[A-HJ-NP-Za-km-z2-9]{12}$/);
  assert.equal(await bcrypt.compare(hasil.kata_sandi_sementara, insert.parameter[3]), true);
  assert.equal(hasil.akun.id, 21);
  assert.equal(hasil.akun.password, undefined);
  assert.equal(log[0].action, 'tambah_akun_mahasiswa');
  assert.doesNotMatch(log[0].description, new RegExp(hasil.kata_sandi_sementara));
});

test('tambah mahasiswa: NIM atau email yang sudah ada (misalnya dari impor) ditolak tanpa menimpa data', async () => {
  jawab = async () => [[{ identifier: '2311520021', nama: 'Mahasiswa Hasil Impor', email: 'lama@contoh.test' }]];
  await assert.rejects(
    tambahMahasiswa({ data: { identifier: '2311520021', nama: 'Mahasiswa Baru', email: 'baru@contoh.test' }, aktor: STAF }),
    { status: 409, message: /sudah terdaftar atas nama Mahasiswa Hasil Impor.*Ubah/ }
  );
  jawab = async () => [[{ identifier: '2311520099', nama: 'Lain', email: 'baru@contoh.test' }]];
  await assert.rejects(
    tambahMahasiswa({ data: { identifier: '2311520021', nama: 'Mahasiswa Baru', email: 'baru@contoh.test' }, aktor: STAF }),
    { status: 409, message: /Email/ }
  );
  assert.equal(kueri.some(({ sql }) => sql.startsWith('INSERT')), false);
  assert.equal(log.length, 0);
});

test('tambah mahasiswa hanya untuk staf, dan NIM dengan kode prodi tak dikenal ditolak sebelum kueri', async () => {
  const data = { identifier: '2311520021', nama: 'Mahasiswa Baru', email: 'baru@contoh.test' };
  await assert.rejects(tambahMahasiswa({ data, aktor: { id: 4, role: 'dekan' } }), { status: 403 });
  await assert.rejects(tambahMahasiswa({ data, aktor: { id: 5, role: 'mahasiswa' } }), { status: 403 });
  await assert.rejects(tambahMahasiswa({ data: { ...data, identifier: '2311590021' }, aktor: STAF }), { status: 400, message: /kode program studi/i });
  await assert.rejects(tambahMahasiswa({ data: { ...data, identifier: '23115' }, aktor: STAF }), { status: 400 });
  await assert.rejects(tambahMahasiswa({ data: undefined, aktor: STAF }), { status: 400 });
  assert.equal(kueri.length, 0);
});
