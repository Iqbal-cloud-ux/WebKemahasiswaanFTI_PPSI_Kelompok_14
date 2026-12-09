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
const bcrypt = require('bcryptjs');
const {
  daftarAkunPejabat, tambahAkunPejabat, ubahAkunPejabat, aturStatusAkunPejabat, resetSandiAkunPejabat, hapusAkunPejabat,
} = require('../src/services/akunPejabatService');

const DEKAN = { id: 1, role: 'dekan' };
const KAKOR = { id: 9, identifier: '990000000000000002', nama: 'Kepala Kantor Uji', email: 'kakor@contoh.test', role: 'kakor', no_hp: null, is_active: 1, wajib_ganti_sandi: 0 };
const ISIAN = { identifier: '199001012020121009', nama: 'Kepala Kantor Baru', email: 'Kakor.Baru@IT.unand.ac.id', no_hp: '' };

const mulai = (fn) => { kueri.length = 0; log.length = 0; jawab = fn; };

test('selain Dekan ditolak 403 tanpa menyentuh database', async () => {
  mulai(async () => [[]]);
  for (const aktor of [{ id: 2, role: 'staf' }, { id: 3, role: 'wadek1' }]) {
    await assert.rejects(daftarAkunPejabat(aktor), { status: 403 });
    await assert.rejects(tambahAkunPejabat({ data: { ...ISIAN, role: 'staf' }, aktor }), { status: 403 });
    await assert.rejects(resetSandiAkunPejabat({ id: 9, aktor }), { status: 403 });
  }
  assert.equal(kueri.length, 0);
});

test('daftar memberi peringatan peran kosong dan pejabat ganda', async () => {
  mulai(async () => [[
    { ...KAKOR }, { ...KAKOR, id: 10, nama: 'Kakor Dua' },
    { id: 11, role: 'staf', nama: 'Staf', is_active: 1 }, { id: 12, role: 'wadek1', nama: 'WD', is_active: 1 },
    { id: 1, role: 'dekan', nama: 'Dekan', is_active: 1 },
  ]]);
  const hasil = await daftarAkunPejabat(DEKAN);
  assert.match(kueri[0].sql, /role <> 'mahasiswa'/);
  assert.equal(hasil.akun.find((a) => a.role === 'dekan').dikelola, false);
  // Wakil Dekan II (migrasi 015) bersifat opsional: tanpa akun aktif tidak diberi peringatan.
  assert.deepEqual(hasil.peringatan.map((p) => `${p.peran}:${p.jenis}`), ['kasi:kosong', 'kakor:ganda']);
});

test('Wakil Dekan II dikelola Dekan dan tetap diberi peringatan bila akun aktifnya lebih dari satu', async () => {
  mulai(async () => [[
    { id: 20, role: 'wadek2', nama: 'WD2 Satu', is_active: 1 }, { id: 21, role: 'wadek2', nama: 'WD2 Dua', is_active: 1 },
  ]]);
  const hasil = await daftarAkunPejabat(DEKAN);
  assert.equal(hasil.akun.find((a) => a.id === 20).dikelola, true);
  assert.ok(hasil.peringatan.some((p) => p.peran === 'wadek2' && p.jenis === 'ganda'));
  assert.ok(!hasil.peringatan.some((p) => p.peran === 'wadek2' && p.jenis === 'kosong'));
});

test('tambah akun pejabat: kata sandi sementara di-hash, wajib ganti, tanpa sandi di log', async () => {
  mulai(async (sql) => {
    if (sql.startsWith('INSERT INTO users')) return [{ insertId: 30 }];
    if (sql.includes('COUNT(*)')) return [[{ jumlah: 2 }]];
    return [[]];
  });
  const hasil = await tambahAkunPejabat({ data: { ...ISIAN, role: 'kakor' }, aktor: DEKAN });
  const insert = kueri.find((k) => k.sql.startsWith('INSERT INTO users'));
  assert.equal(insert.parameter[4], 'kakor');
  assert.equal(insert.parameter[2], 'kakor.baru@it.unand.ac.id');
  assert.match(insert.sql, /1, 1\)/);
  assert.ok(await bcrypt.compare(hasil.kata_sandi_sementara, insert.parameter[3]));
  assert.match(hasil.peringatan, /2 akun Kepala Kantor aktif/);
  assert.equal(log[0].action, 'tambah_akun_pejabat');
  assert.ok(!log[0].description.includes(hasil.kata_sandi_sementara));
});

test('tambah akun Dekan, mahasiswa, atau peran tak dikenal ditolak', async () => {
  mulai(async () => [[]]);
  for (const role of ['dekan', 'mahasiswa', 'admin', undefined]) {
    await assert.rejects(tambahAkunPejabat({ data: { ...ISIAN, role }, aktor: DEKAN }), { status: 400 });
  }
  assert.equal(kueri.length, 0);
});

test('tambah dengan NIP kembar ditolak 409 tanpa INSERT', async () => {
  mulai(async (sql) => (sql.includes('identifier = ? OR email = ?') ? [[{ identifier: ISIAN.identifier, email: 'x@contoh.test', nama: 'Orang Lain' }]] : [[]]));
  await assert.rejects(tambahAkunPejabat({ data: { ...ISIAN, role: 'staf' }, aktor: DEKAN }), { status: 409, message: /NIP .* sudah dipakai akun Orang Lain/ });
  assert.ok(!kueri.some((k) => k.sql.startsWith('INSERT')));
});

test('ubah akun tidak mengubah peran dan menolak akun Dekan atau mahasiswa', async () => {
  mulai(async (sql) => (sql.includes('FOR UPDATE') ? [[{ ...KAKOR }]] : [[]]));
  const hasil = await ubahAkunPejabat({ id: 9, data: { ...ISIAN, role: 'dekan' }, aktor: DEKAN });
  const update = kueri.find((k) => k.sql.startsWith('UPDATE users'));
  assert.doesNotMatch(update.sql, /role/);
  assert.equal(hasil.akun.role, 'kakor');
  assert.deepEqual(hasil.berubah, ['NIP', 'nama', 'email']);

  for (const role of ['dekan', 'mahasiswa']) {
    mulai(async (sql) => (sql.includes('FOR UPDATE') ? [[{ ...KAKOR, role }]] : [[]]));
    await assert.rejects(ubahAkunPejabat({ id: 9, data: ISIAN, aktor: DEKAN }), { status: 403 });
    await assert.rejects(resetSandiAkunPejabat({ id: 9, aktor: DEKAN }), { status: 403 });
    await assert.rejects(aturStatusAkunPejabat({ id: 9, aktif: false, aktor: DEKAN }), { status: 403 });
  }
});

test('nonaktifkan mencabut sesi; akun aktif terakhir dengan surat menunggu ditolak', async () => {
  mulai(async (sql) => {
    if (sql.includes('FROM users WHERE id = ?')) return [[{ ...KAKOR }]];
    if (sql.includes('COUNT(*) AS jumlah')) return [[{ jumlah: 1 }]];
    return [{ affectedRows: 1 }];
  });
  const hasil = await aturStatusAkunPejabat({ id: 9, aktif: false, aktor: DEKAN });
  assert.equal(hasil.akun.is_active, false);
  assert.ok(kueri.some((k) => /is_active = 0, versi_token = versi_token \+ 1/.test(k.sql)));
  assert.equal(log[0].action, 'nonaktifkan_akun_pejabat');

  mulai(async (sql) => {
    if (sql.includes('FROM users WHERE id = ?')) return [[{ ...KAKOR }]];
    if (sql.includes('COUNT(*) AS jumlah')) return [[{ jumlah: 0 }]];
    if (sql.includes('FROM pengajuan')) return [[{ menunggu: 3 }]];
    return [{ affectedRows: 1 }];
  });
  await assert.rejects(aturStatusAkunPejabat({ id: 9, aktif: false, aktor: DEKAN }), { status: 409, message: /3 surat yang menunggu Kepala Kantor/ });
  assert.equal(kueri.find((k) => k.sql.includes('FROM pengajuan')).parameter[0], 'pending_kakor');
  assert.ok(!kueri.some((k) => k.sql.includes('is_active = 0')));
});

test('akun Staf Akademik aktif terakhir tidak bisa dinonaktifkan', async () => {
  mulai(async (sql) => {
    if (sql.includes('FROM users WHERE id = ?')) return [[{ ...KAKOR, role: 'staf' }]];
    if (sql.includes('COUNT(*) AS jumlah')) return [[{ jumlah: 0 }]];
    return [{ affectedRows: 1 }];
  });
  await assert.rejects(aturStatusAkunPejabat({ id: 9, aktif: false, aktor: DEKAN }), { status: 409, message: /Staf Akademik aktif terakhir/ });
});

test('reset sandi pejabat mencabut sesi dan wajib ganti sandi', async () => {
  mulai(async (sql) => (sql.includes('FOR UPDATE') ? [[{ ...KAKOR }]] : [{ affectedRows: 1 }]));
  const hasil = await resetSandiAkunPejabat({ id: 9, aktor: DEKAN });
  const update = kueri.find((k) => k.sql.startsWith('UPDATE users'));
  assert.match(update.sql, /wajib_ganti_sandi = 1, sandi_awal_kedaluwarsa = NULL, versi_token = versi_token \+ 1/);
  assert.ok(await bcrypt.compare(hasil.kata_sandi_sementara, update.parameter[0]));
  assert.ok(!log[0].description.includes(hasil.kata_sandi_sementara));
});

test('email pejabat dan staf wajib email resmi Unand, baik saat tambah maupun ubah', async () => {
  mulai(async (sql) => (sql.includes('FOR UPDATE') ? [[{ ...KAKOR }]] : [[]]));
  for (const email of ['kakor.contoh@gmail.com', 'kakor.contoh@evilunand.ac.id', 'kakor.contoh@student.unand.ac.id']) {
    await assert.rejects(tambahAkunPejabat({ data: { ...ISIAN, email, role: 'kakor' }, aktor: DEKAN }), { status: 400, message: /email resmi Unand/ }, email);
    await assert.rejects(ubahAkunPejabat({ id: 9, data: { ...ISIAN, email }, aktor: DEKAN }), { status: 400, message: /email resmi Unand/ }, email);
  }
  assert.equal(kueri.length, 0);
});

test('hapus akun tanpa jejak berhasil dan dicatat; akun dengan jejak ditolak tanpa DELETE', async () => {
  mulai(async (sql) => {
    if (sql.includes('FROM users WHERE id = ?')) return [[{ ...KAKOR }]];
    if (sql.includes('AS persetujuan')) return [[{ persetujuan: 0, riwayat: 0, log: 0 }]];
    if (sql.includes('COUNT(*) AS jumlah')) return [[{ jumlah: 1 }]];
    return [{ affectedRows: 1 }];
  });
  const hasil = await hapusAkunPejabat({ id: 9, aktor: DEKAN });
  assert.equal(hasil.akun.id, 9);
  assert.ok(kueri.some((k) => k.sql.startsWith('DELETE FROM users')));
  assert.equal(log[0].action, 'hapus_akun_pejabat');

  mulai(async (sql) => {
    if (sql.includes('FROM users WHERE id = ?')) return [[{ ...KAKOR }]];
    if (sql.includes('AS persetujuan')) return [[{ persetujuan: 2, riwayat: 0, log: 5 }]];
    return [{ affectedRows: 1 }];
  });
  await assert.rejects(hapusAkunPejabat({ id: 9, aktor: DEKAN }), { status: 409, message: /2 paraf\/persetujuan surat, 5 catatan log/ });
  assert.ok(!kueri.some((k) => k.sql.startsWith('DELETE')));
  assert.equal(log.length, 0);
});

test('hapus ditolak untuk akun Dekan, mahasiswa, peran lain, dan akun aktif terakhir dengan surat menunggu', async () => {
  await assert.rejects(hapusAkunPejabat({ id: 9, aktor: { id: 2, role: 'staf' } }), { status: 403 });
  for (const role of ['dekan', 'mahasiswa']) {
    mulai(async (sql) => (sql.includes('FROM users WHERE id = ?') ? [[{ ...KAKOR, role }]] : [[]]));
    await assert.rejects(hapusAkunPejabat({ id: 9, aktor: DEKAN }), { status: 403 });
  }
  mulai(async (sql) => {
    if (sql.includes('FROM users WHERE id = ?')) return [[{ ...KAKOR }]];
    if (sql.includes('AS persetujuan')) return [[{ persetujuan: 0, riwayat: 0, log: 0 }]];
    if (sql.includes('COUNT(*) AS jumlah')) return [[{ jumlah: 0 }]];
    if (sql.includes('FROM pengajuan')) return [[{ menunggu: 1 }]];
    return [{ affectedRows: 1 }];
  });
  await assert.rejects(hapusAkunPejabat({ id: 9, aktor: DEKAN }), { status: 409, message: /akun aktif terakhir/ });
  assert.ok(!kueri.some((k) => k.sql.startsWith('DELETE')));
});

test('daftar menaruh akun aktif di atas dan menandai akun yang boleh dihapus', async () => {
  mulai(async () => [[{ ...KAKOR, punya_jejak: 0 }, { ...KAKOR, id: 10, punya_jejak: 1 }, { id: 1, role: 'dekan', nama: 'Dekan', is_active: 1, punya_jejak: 0 }]]);
  const hasil = await daftarAkunPejabat(DEKAN);
  assert.match(kueri[0].sql, /ORDER BY is_active DESC/);
  assert.deepEqual(hasil.akun.map((a) => a.bisa_dihapus), [true, false, false]);
});
