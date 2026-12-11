const assert = require('node:assert/strict');
const test = require('node:test');
const { migrasiTertunda } = require('../database/migrasi');

test('migrasi diurutkan menurut nomor dan yang sudah tercatat dilewati', () => {
  const berkas = ['010_b.sql', '002_a.sql', '001_awal.sql', 'BACA.md'];
  assert.deepEqual(migrasiTertunda(berkas, []), ['001_awal.sql', '002_a.sql', '010_b.sql']);
  assert.deepEqual(migrasiTertunda(berkas, ['001_awal.sql', '002_a.sql']), ['010_b.sql']);
  assert.deepEqual(migrasiTertunda(berkas, ['001_awal.sql', '002_a.sql', '010_b.sql']), []);
});

test('nama berkas yang tidak sesuai pola ditolak', () => {
  assert.throws(() => migrasiTertunda(['1_salah.sql'], []), /NNN_nama\.sql/);
});

test('nomor migrasi ganda ditolak', () => {
  assert.throws(() => migrasiTertunda(['017_a.sql', '017_b.sql'], []), /017/);
});

test('folder migrasi proyek lolos pemeriksaan nama dan nomor', () => {
  const fs = require('fs');
  const path = require('path');
  const daftar = migrasiTertunda(fs.readdirSync(path.join(__dirname, '..', 'database', 'migrations')), []);
  assert.ok(daftar.length >= 16);
});
