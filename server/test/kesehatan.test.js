const assert = require('node:assert/strict');
const test = require('node:test');

// Database tiruan: bisa diatur sehat atau gagal.
const dbPath = require.resolve('../src/config/db');
let dbGagal = null;
require.cache[dbPath] = {
  id: dbPath,
  filename: dbPath,
  loaded: true,
  exports: { query: async () => { if (dbGagal) throw dbGagal; return [[{ 1: 1 }]]; } },
};
const { periksaKesehatan } = require('../src/controllers/kesehatanController');

const panggil = async () => {
  const res = {
    statusCode: 200,
    body: null,
    header: {},
    set(isi) { Object.assign(this.header, isi); return this; },
    status(kode) { this.statusCode = kode; return this; },
    json(isi) { this.body = isi; return this; },
  };
  await periksaKesehatan({}, res);
  return res;
};

test('server dan database sehat: 200, tidak di-cache, isi minimal', async () => {
  dbGagal = null;
  const res = await panggil();
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.status, 'sehat');
  assert.equal(res.body.database, 'tersambung');
  assert.deepEqual(Object.keys(res.body).sort(), ['database', 'status', 'waktu']);
  assert.equal(res.header['Cache-Control'], 'no-store');
});

test('database mati: 503 tanpa membocorkan pesan galat database', async () => {
  dbGagal = Object.assign(new Error("Access denied for user 'root'@'localhost'"), { code: 'ER_ACCESS_DENIED_ERROR' });
  const asli = console.error;
  console.error = () => {};
  try {
    const res = await panggil();
    assert.equal(res.statusCode, 503);
    assert.equal(res.body.status, 'bermasalah');
    assert.doesNotMatch(JSON.stringify(res.body), /root|Access denied|ER_/);
  } finally {
    console.error = asli;
  }
});
