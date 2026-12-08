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
    emailDipakaiAkunLain: async () => false,
    ubahKontak: async (id, { email, noHp, emailNotifikasi }) => {
      akun.set(id, { ...akun.get(id), email, no_hp: noHp, ...(emailNotifikasi !== undefined ? { email_notifikasi: emailNotifikasi } : {}) });
    },
  },
};
require.cache[logPath] = {
  id: logPath,
  filename: logPath,
  loaded: true,
  exports: { catatAktivitas: async (data) => { log.push(data); }, LogAktivitas: { create: async () => {} } },
};
const { ubahIdentitas, ubahKontak } = require('../src/controllers/profilController');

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

// Ubah kontak di Profil memakai aturan email resmi yang sama dengan pintu pembuatan akun.
const ubahKontakSebagai = async (id, body) => {
  const res = {
    statusCode: 200,
    body: null,
    status(kode) { this.statusCode = kode; return this; },
    json(isi) { this.body = isi; return this; },
  };
  await ubahKontak({ user: { id }, body, ip: '127.0.0.1' }, res);
  return res;
};

test('ubah kontak: mahasiswa wajib email NIM_nama@student.unand.ac.id dengan NIM sendiri', async () => {
  akun.set(7, { id: 7, identifier: '2311529007', nama: 'Mahasiswa Uji', email: '2311529007_lama@student.unand.ac.id', role: 'mahasiswa' });
  assert.equal((await ubahKontakSebagai(7, { email: 'pribadi.uji@gmail.com', no_hp: '' })).statusCode, 400);
  assert.equal((await ubahKontakSebagai(7, { email: '2311529008_uji@student.unand.ac.id', no_hp: '' })).statusCode, 400);
  const res = await ubahKontakSebagai(7, { email: '2311529007_Baru@Student.Unand.ac.id', no_hp: '' });
  assert.equal(res.statusCode, 200);
  assert.equal(akun.get(7).email, '2311529007_baru@student.unand.ac.id');
});

test('ubah kontak: staf dan pejabat wajib domain persis unand.ac.id atau it.unand.ac.id', async () => {
  for (const email of ['dekan.uji@gmail.com', 'dekan.uji@evilunand.ac.id', 'dekan.uji@unand.ac.id.contoh.com']) {
    assert.equal((await ubahKontakSebagai(4, { email, no_hp: '' })).statusCode, 400, email);
  }
  assert.equal((await ubahKontakSebagai(4, { email: 'dekan.uji@it.unand.ac.id', no_hp: '' })).statusCode, 200);
});

test('ubah kontak: email lama yang belum sesuai aturan boleh dipertahankan saat hanya nomor telepon diubah', async () => {
  const res = await ubahKontakSebagai(4, { email: 'dekan@contoh.test', no_hp: '081234567890' });
  assert.equal(res.statusCode, 200);
  assert.equal(akun.get(4).no_hp, '081234567890');
});

test('ubah kontak: email notifikasi mahasiswa boleh diganti tetapi tidak boleh dikosongkan', async () => {
  akun.set(8, { id: 8, identifier: '2311529008', nama: 'Mahasiswa Uji', email: '2311529008_uji@student.unand.ac.id', role: 'mahasiswa', email_notifikasi: 'lama.uji@gmail.com' });
  const email = '2311529008_uji@student.unand.ac.id';
  for (const notif of ['', '   ', 'bukan-email']) {
    const res = await ubahKontakSebagai(8, { email, no_hp: '', email_notifikasi: notif });
    assert.equal(res.statusCode, 400, notif);
    assert.match(res.body.message, /email notifikasi/i);
  }
  assert.equal(akun.get(8).email_notifikasi, 'lama.uji@gmail.com');
  const res = await ubahKontakSebagai(8, { email, no_hp: '', email_notifikasi: 'Baru.Uji@Gmail.com' });
  assert.equal(res.statusCode, 200);
  assert.equal(akun.get(8).email_notifikasi, 'baru.uji@gmail.com');
});
