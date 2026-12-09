// Temuan uji T3 (9 Desember 2026): nomor telepon/WhatsApp hanya angka, 10 sampai 15 digit.
const test = require('node:test');
const assert = require('node:assert/strict');
const { POLA_NO_HP } = require('../src/utils/noHp');

test('nomor telepon hanya angka 10 sampai 15 digit', () => {
  for (const benar of ['0812345678', '081234567890', '628123456789012']) assert.equal(POLA_NO_HP.test(benar), true, benar);
  for (const salah of ['08123abc890', '0812-3456-7890', '0812 3456 7890', '+6281234567890', '081234567', '0812345678901234', 'nomor saya'])
    assert.equal(POLA_NO_HP.test(salah), false, salah);
});
