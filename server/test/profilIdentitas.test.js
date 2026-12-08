const assert = require('node:assert/strict');
const test = require('node:test');
const jwt = require('jsonwebtoken');

// Rahasia khusus tes (bukan rahasia sungguhan); token hanya dibuat dan dibaca di dalam tes ini.
process.env.JWT_SECRET = 'rahasia-tes-identitas-dekan-minimal-32-karakter';

// Model pengguna dan log tiruan: tidak ada database sungguhan.
const userPath = require.resolve('../src/models/userModel');
const logPath = require.resolve('../src/models/logModel');
const akun = new Map();
const log = [];
const nipLain = new Set();
require.cache[userPath] = {
  id: userPath,
  filename: userPath,
  loaded: true,
  exports: {
    findById: async (id) => (akun.has(id) ? { ...akun.get(id) } : undefined),
    identifierDipakaiAkunLain: async (identifier) => nipLain.has(identifier),
    ubahIdentitas: async (id, { nama, identifier }) => { akun.set(id, { ...akun.get(id), nama, identifier }); },
  },
};
require.cache[logPath] = {
  id: logPath,
  filename: logPath,
  loaded: true,
  exports: { catatAktivitas: async (data) => { log.push(data); }, LogAktivitas: { create: async () => {} } },
};
const { ubahIdentitas } = require('../src/controllers/profilController');

const DEKAN_LAMA = { id: 4, identifier: '990000000000000004', nama: 'Dekan Uji Lama', email: 'dekan@contoh.test', role: 'dekan', versi_token: 3 };

const panggil = async ({ user = { id: 4, role: 'dekan' }, body }) => {
  const res = {
    statusCode: 200,
    body: null,
    status(kode) { this.statusCode = kode; return this; },
    json(isi) { this.body = isi; return this; },
  };
  await ubahIdentitas({ user, body, ip: '127.0.0.1' }, res);
  return res;
};

test.beforeEach(() => {
  akun.clear();
  akun.set(4, { ...DEKAN_LAMA });
  log.length = 0;
  nipLain.clear();
});

test('Dekan mengubah nama dan NIP: tersimpan, token baru memuat identitas baru, NIP tidak masuk log', async () => {
  const res = await panggil({ body: { nama: '  Dekan   Uji Baru ', identifier: '990000000000000044' } });

  assert.equal(res.statusCode, 200);
  assert.equal(akun.get(4).nama, 'Dekan Uji Baru');
  assert.equal(akun.get(4).identifier, '990000000000000044');
  const isiToken = jwt.verify(res.body.data.token, process.env.JWT_SECRET);
  assert.equal(isiToken.nama, 'Dekan Uji Baru');
  assert.equal(isiToken.identifier, '990000000000000044');
  assert.equal(isiToken.v, 3, 'versi token tidak naik, jadi sesi lain tidak dicabut');
  assert.equal(res.body.data.profil.password, undefined);
  assert.equal(log[0].action, 'ubah_identitas_akun');
  assert.match(log[0].description, /Dekan Uji Lama.*Dekan Uji Baru/);
  assert.doesNotMatch(log[0].description, /9900000000000000/);
});

test('peran selain Dekan ditolak, walau rute sudah dijaga checkRole', async () => {
  for (const role of ['staf', 'kakor', 'wadek1', 'kasi', 'mahasiswa']) {
    const res = await panggil({ user: { id: 4, role }, body: { nama: 'Siapa Saja', identifier: '12345678' } });
    assert.equal(res.statusCode, 403);
  }
  assert.equal(akun.get(4).nama, 'Dekan Uji Lama');
  assert.equal(log.length, 0);
});

test('nama kosong, NIP bukan angka 8-30 digit, dan NIP milik akun lain ditolak', async () => {
  assert.equal((await panggil({ body: { nama: '   ', identifier: '12345678' } })).statusCode, 400);
  assert.equal((await panggil({ body: { nama: 'Dekan Baru', identifier: '1234567' } })).statusCode, 400);
  assert.equal((await panggil({ body: { nama: 'Dekan Baru', identifier: '12345678A' } })).statusCode, 400);
  assert.equal((await panggil({ body: { nama: 'Dekan Baru', identifier: '1'.repeat(31) } })).statusCode, 400);
  nipLain.add('990000000000000002');
  const kembar = await panggil({ body: { nama: 'Dekan Baru', identifier: '990000000000000002' } });
  assert.equal(kembar.statusCode, 409);
  assert.deepEqual(akun.get(4), DEKAN_LAMA);
  assert.equal(log.length, 0);
});

test('data yang sama tidak dicatat sebagai perubahan', async () => {
  const res = await panggil({ body: { nama: DEKAN_LAMA.nama, identifier: DEKAN_LAMA.identifier } });
  assert.equal(res.statusCode, 200);
  assert.match(res.body.message, /Tidak ada/);
  assert.equal(log.length, 0);
});
