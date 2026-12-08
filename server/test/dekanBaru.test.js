const assert = require('node:assert/strict');
const test = require('node:test');

// Database tiruan untuk modul yang di-require oleh service (koneksi tidak dipakai langsung).
const dbPath = require.resolve('../src/config/db');
const logPath = require.resolve('../src/models/logModel');
const log = [];
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { query: async () => [[]] } };
require.cache[logPath] = {
  id: logPath,
  filename: logPath,
  loaded: true,
  exports: { LogAktivitas: { create: async (data) => { log.push(data); } } },
};
const bcrypt = require('bcryptjs');
const { siapkanAkunDekan } = require('../src/services/dekanBaruService');

// conn tiruan: jawab(sql, parameter) menentukan hasil, setiap kueri dicatat.
const buatConn = (jawab) => {
  const kueri = [];
  return {
    kueri,
    query: async (sql, parameter) => { kueri.push({ sql, parameter }); return jawab(sql, parameter); },
  };
};

const MASUKAN = { identifier: '197001012000031001', nama: 'Prof. Dekan Contoh, Ph.D.', email: 'Dekan.Baru@unand.ac.id' };

test('NIP dan email baru membuat akun Dekan dan menonaktifkan Dekan lama', async () => {
  log.length = 0;
  const conn = buatConn(async (sql) => {
    if (sql.includes('identifier = ? OR email = ?')) return [[]];
    if (sql.startsWith('INSERT INTO users')) return [{ insertId: 20 }];
    if (sql.includes("role = 'dekan' AND is_active = 1")) return [[{ id: 4, nama: 'Dekan Lama' }]];
    return [{ affectedRows: 1 }];
  });
  const hasil = await siapkanAkunDekan(conn, MASUKAN);

  assert.equal(hasil.dipulihkan, false);
  assert.equal(hasil.akun.id, 20);
  assert.equal(hasil.akun.email, 'dekan.baru@unand.ac.id');
  assert.deepEqual(hasil.dinonaktifkan, ['Dekan Lama']);
  assert.match(hasil.kata_sandi_sementara, /^[A-Za-z0-9]{12}$/);

  const insert = conn.kueri.find((k) => k.sql.startsWith('INSERT INTO users'));
  assert.match(insert.sql, /'dekan', 1, 1/);
  assert.notEqual(insert.parameter[3], hasil.kata_sandi_sementara);
  assert.ok(await bcrypt.compare(hasil.kata_sandi_sementara, insert.parameter[3]));

  const nonaktif = conn.kueri.find((k) => k.sql.includes('is_active = 0'));
  assert.match(nonaktif.sql, /versi_token = versi_token \+ 1/);
  assert.deepEqual(nonaktif.parameter, [[4]]);

  assert.equal(log.length, 1);
  assert.equal(log[0].action, 'buat_akun_dekan');
  assert.ok(!log[0].description.includes(hasil.kata_sandi_sementara));
  assert.ok(!log[0].description.includes(MASUKAN.identifier));
});

test('NIP milik Dekan yang ada mengatur ulang kata sandi akun itu (lupa kata sandi)', async () => {
  log.length = 0;
  const conn = buatConn(async (sql) => {
    if (sql.includes('identifier = ? OR email = ?')) {
      return [[{ id: 4, identifier: MASUKAN.identifier, email: 'dekan.baru@unand.ac.id', nama: 'Dekan Lama', role: 'dekan' }]];
    }
    if (sql.includes("role = 'dekan' AND is_active = 1")) return [[]];
    return [{ affectedRows: 1 }];
  });
  const hasil = await siapkanAkunDekan(conn, MASUKAN);

  assert.equal(hasil.dipulihkan, true);
  assert.equal(hasil.akun.id, 4);
  assert.deepEqual(hasil.dinonaktifkan, []);
  assert.ok(!conn.kueri.some((k) => k.sql.startsWith('INSERT')));
  assert.ok(!conn.kueri.some((k) => k.sql.includes('is_active = 0')));
  const ubah = conn.kueri.find((k) => k.sql.startsWith('UPDATE users SET identifier'));
  assert.match(ubah.sql, /wajib_ganti_sandi = 1/);
  assert.match(ubah.sql, /versi_token = versi_token \+ 1/);
  assert.match(ubah.sql, /is_active = 1/);
  assert.equal(log[0].action, 'pulihkan_akun_dekan');
});

test('NIP atau email milik akun peran lain ditolak tanpa perubahan', async () => {
  const conn = buatConn(async (sql) => {
    if (sql.includes('identifier = ? OR email = ?')) {
      return [[{ id: 9, identifier: MASUKAN.identifier, email: 'lain@contoh.test', nama: 'Kakor', role: 'kakor' }]];
    }
    return [{ affectedRows: 1 }];
  });
  await assert.rejects(siapkanAkunDekan(conn, MASUKAN), { status: 409, message: /NIP itu sudah dipakai akun lain dengan peran kakor/ });
  assert.equal(conn.kueri.length, 1);
});

test('NIP dan email milik dua akun Dekan berbeda ditolak', async () => {
  const conn = buatConn(async () => [[
    { id: 4, identifier: MASUKAN.identifier, email: 'a@contoh.test', nama: 'A', role: 'dekan' },
    { id: 5, identifier: '198001012000031002', email: 'dekan.baru@unand.ac.id', nama: 'B', role: 'dekan' },
  ]]);
  await assert.rejects(siapkanAkunDekan(conn, MASUKAN), { status: 409 });
});

test('data tidak valid ditolak sebelum menyentuh database', async () => {
  const conn = buatConn(async () => [[]]);
  await assert.rejects(
    siapkanAkunDekan(conn, { identifier: '12ab', nama: 'X', email: 'bukan-email' }),
    { status: 400, message: /NIP harus 8 sampai 30 digit.*nama harus 3 sampai 100.*Format email belum benar/ }
  );
  assert.equal(conn.kueri.length, 0);
});

test('email pribadi atau domain mirip Unand ditolak untuk akun Dekan', async () => {
  for (const email of ['dekan.contoh@gmail.com', 'dekan.contoh@evilunand.ac.id', 'dekan.contoh@unand.ac.id.contoh.com']) {
    const conn = buatConn(async () => [[]]);
    await assert.rejects(siapkanAkunDekan(conn, { ...MASUKAN, email }), { status: 400, message: /email resmi Unand/ }, email);
    assert.equal(conn.kueri.length, 0);
  }
});
