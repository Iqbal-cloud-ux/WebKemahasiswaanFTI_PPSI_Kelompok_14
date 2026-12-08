const assert = require('node:assert/strict');
const test = require('node:test');
const fs = require('fs');
const os = require('os');
const path = require('path');

// Folder cadangan sementara khusus tes; tidak menyentuh database atau server/cadangan.
const folderUji = fs.mkdtempSync(path.join(os.tmpdir(), 'silma-cadangan-uji-'));
process.env.CADANGAN_DIR = folderUji;
const { hapusCadanganHarianLama, waktuCadanganHarianTerakhir } = require('../database/cadangan');
const { bacaJam, bacaSimpan, jedaBerikutnya } = require('../src/services/cadanganHarianService');

test.after(() => fs.rmSync(folderUji, { recursive: true, force: true }));

test('jam cadangan dibaca dari HH:MM; kosong atau salah berarti mati', () => {
  assert.deepEqual(bacaJam('02:00'), { jam: 2, menit: 0 });
  assert.deepEqual(bacaJam(' 23:59 '), { jam: 23, menit: 59 });
  assert.deepEqual(bacaJam('00.40'), { jam: 0, menit: 40 });
  for (const salah of ['', null, '24:00', '2', '02:60', 'jam dua']) assert.equal(bacaJam(salah), null, String(salah));
  assert.equal(bacaSimpan(''), 7);
  assert.equal(bacaSimpan('0'), 7);
  assert.equal(bacaSimpan('14'), 14);
});

test('jadwal berikutnya: hari ini bila jamnya belum lewat, besok bila sudah', () => {
  const sekarang = new Date(2026, 11, 9, 1, 30, 0);
  assert.equal(jedaBerikutnya({ jam: 2, menit: 0 }, sekarang), 30 * 60 * 1000);
  assert.equal(jedaBerikutnya({ jam: 1, menit: 30 }, sekarang), 24 * 60 * 60 * 1000);
});

test('hanya cadangan harian yang dihapus bila melebihi batas; manual dan sebelum-pulih aman', () => {
  const nama = [
    'cadangan-20261201-020000-harian', 'cadangan-20261202-020000-harian', 'cadangan-20261203-020000-harian',
    'cadangan-20261204-020000-harian', 'cadangan-20261202-101500', 'cadangan-20261201-090000-sebelum-pulih',
  ];
  for (const n of nama) fs.mkdirSync(path.join(folderUji, n));

  const dihapus = hapusCadanganHarianLama(2);
  assert.deepEqual(dihapus, ['cadangan-20261201-020000-harian', 'cadangan-20261202-020000-harian']);
  assert.deepEqual(fs.readdirSync(folderUji).sort(), [
    'cadangan-20261201-090000-sebelum-pulih', 'cadangan-20261202-101500',
    'cadangan-20261203-020000-harian', 'cadangan-20261204-020000-harian',
  ]);
  assert.deepEqual(waktuCadanganHarianTerakhir(), new Date(2026, 11, 4, 2, 0, 0));
});
