const assert = require('node:assert/strict');
const test = require('node:test');
const bcrypt = require('bcryptjs');

// Kata sandi awal akun hasil impor (= NIM, migrasi 013): berlaku terbatas, lalu wajib diganti
// bersama email notifikasi. Rahasia di bawah hanya untuk tes, bukan rahasia sungguhan.
process.env.JWT_SECRET = 'rahasia-tes-sandi-awal-minimal-32-karakter-ok';

const userPath = require.resolve('../src/models/userModel');
const logPath = require.resolve('../src/models/logModel');
const akun = new Map();
const log = [];
const gantiSandi = [];
require.cache[userPath] = {
  id: userPath,
  filename: userPath,
  loaded: true,
  exports: {
    findById: async (id) => (akun.has(id) ? { ...akun.get(id) } : undefined),
    findByIdentifierOrEmail: async (teks) => {
      const cocok = [...akun.values()].find((a) => a.identifier === teks || a.email === teks);
      return cocok ? { ...cocok } : undefined;
    },
    ubahPassword: async (id, hash, emailNotifikasi) => {
      gantiSandi.push({ id, hash, emailNotifikasi });
      akun.set(id, { ...akun.get(id), password: hash, wajib_ganti_sandi: 0, sandi_awal_kedaluwarsa: null,
        versi_token: akun.get(id).versi_token + 1, ...(emailNotifikasi !== undefined ? { email_notifikasi: emailNotifikasi } : {}) });
    },
  },
};
require.cache[logPath] = {
  id: logPath,
  filename: logPath,
  loaded: true,
  exports: { catatAktivitas: async (data) => { log.push(data); }, LogAktivitas: { create: async () => {} } },
};
const { login } = require('../src/controllers/authController');
const { ubahKataSandi } = require('../src/controllers/profilController');

const NIM = '2511529031';
const jam = (selisih) => new Date(Date.now() + selisih * 3600 * 1000);

const panggil = async (fungsi, req) => {
  const res = {
    statusCode: 200,
    body: null,
    status(kode) { this.statusCode = kode; return this; },
    json(isi) { this.body = isi; return this; },
  };
  await fungsi({ ip: '127.0.0.1', ...req }, res);
  return res;
};

test.beforeEach(async () => {
  akun.clear();
  log.length = 0;
  gantiSandi.length = 0;
  akun.set(31, {
    id: 31, identifier: NIM, nama: 'Mahasiswa Uji Impor', email: `${NIM}_uji@student.unand.ac.id`, role: 'mahasiswa',
    jenjang: 'S1', angkatan: 2025, is_active: 1, password: await bcrypt.hash(NIM, 4), wajib_ganti_sandi: 1,
    sandi_awal_kedaluwarsa: jam(24), email_notifikasi: null, versi_token: 0,
  });
});

test('login dengan kata sandi awal (NIM) berhasil selama belum kedaluwarsa dan tetap wajib ganti sandi', async () => {
  const res = await panggil(login, { body: { identifier: NIM, password: NIM } });
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.data.wajib_ganti_sandi, true);
});

test('login dengan kata sandi awal yang sudah kedaluwarsa ditolak 403 dan dicatat tanpa kata sandi', async () => {
  akun.set(31, { ...akun.get(31), sandi_awal_kedaluwarsa: jam(-1) });
  const res = await panggil(login, { body: { identifier: NIM, password: NIM } });
  assert.equal(res.statusCode, 403);
  assert.match(res.body.message, /kedaluwarsa.*Reset Sandi/);
  assert.equal(log.at(-1).action, 'login_ditolak');
  assert.doesNotMatch(log.at(-1).description, new RegExp(NIM));
});

test('kata sandi salah tetap dijawab 401 umum walau kata sandi awal kedaluwarsa (status akun tidak bocor)', async () => {
  akun.set(31, { ...akun.get(31), sandi_awal_kedaluwarsa: jam(-1) });
  const res = await panggil(login, { body: { identifier: NIM, password: 'SalahSekali123' } });
  assert.equal(res.statusCode, 401);
});

test('setelah kata sandi diganti, batas berlaku tidak lagi menghalangi login', async () => {
  akun.set(31, { ...akun.get(31), wajib_ganti_sandi: 0, sandi_awal_kedaluwarsa: jam(-1) });
  const res = await panggil(login, { body: { identifier: NIM, password: NIM } });
  assert.equal(res.statusCode, 200);
});

test('mahasiswa yang mengganti kata sandi awal wajib mengisi email notifikasi yang benar', async () => {
  const user = { id: 31, role: 'mahasiswa' };
  const dasar = { kata_sandi_lama: NIM, kata_sandi_baru: 'SandiBaru#Uji123' };
  for (const email of [undefined, '', 'bukan-email', `${'a'.repeat(95)}@gmail.com`]) {
    const res = await panggil(ubahKataSandi, { user, body: { ...dasar, email_notifikasi: email } });
    assert.equal(res.statusCode, 400, String(email));
    assert.match(res.body.message, /email notifikasi/i);
  }
  assert.equal(gantiSandi.length, 0);

  const res = await panggil(ubahKataSandi, { user, body: { ...dasar, email_notifikasi: '  Mahasiswa.Uji@Gmail.com ' } });
  assert.equal(res.statusCode, 200);
  assert.equal(gantiSandi[0].emailNotifikasi, 'mahasiswa.uji@gmail.com');
  assert.equal(akun.get(31).wajib_ganti_sandi, 0);
  assert.equal(await bcrypt.compare('SandiBaru#Uji123', gantiSandi[0].hash), true);
});

test('pegawai dan mahasiswa yang sudah mengganti sandi awal tidak diminta email notifikasi', async () => {
  akun.set(40, { id: 40, identifier: '990000000000000040', role: 'staf', password: await bcrypt.hash('SandiLama#Uji1', 4), wajib_ganti_sandi: 1, versi_token: 0 });
  const staf = await panggil(ubahKataSandi, { user: { id: 40, role: 'staf' }, body: { kata_sandi_lama: 'SandiLama#Uji1', kata_sandi_baru: 'SandiBaru#Uji123' } });
  assert.equal(staf.statusCode, 200);
  assert.equal(gantiSandi[0].emailNotifikasi, undefined);

  akun.set(31, { ...akun.get(31), wajib_ganti_sandi: 0 });
  const mhs = await panggil(ubahKataSandi, { user: { id: 31, role: 'mahasiswa' }, body: { kata_sandi_lama: NIM, kata_sandi_baru: 'SandiBaru#Uji456' } });
  assert.equal(mhs.statusCode, 200);
  assert.equal(gantiSandi[1].emailNotifikasi, undefined);
});
