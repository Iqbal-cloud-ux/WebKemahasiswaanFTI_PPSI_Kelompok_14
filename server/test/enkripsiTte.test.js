const assert = require('node:assert/strict');
const test = require('node:test');
const { enkripsiRahasia, dekripsiRahasia } = require('../src/utils/enkripsiTte');

const KUNCI = 'a'.repeat(64);

test('kunci provider dienkripsi dan dapat didekripsi hanya di server', () => {
  const lama = process.env.TTE_SECRET_ENCRYPTION_KEY;
  process.env.TTE_SECRET_ENCRYPTION_KEY = KUNCI;
  try {
    const rahasia = 'contoh-kunci-provider';
    const terenkripsi = enkripsiRahasia(rahasia);
    assert.match(terenkripsi, /^v1:/);
    assert.equal(terenkripsi.includes(rahasia), false);
    assert.equal(dekripsiRahasia(terenkripsi), rahasia);
  } finally {
    if (lama === undefined) delete process.env.TTE_SECRET_ENCRYPTION_KEY;
    else process.env.TTE_SECRET_ENCRYPTION_KEY = lama;
  }
});

test('kunci enkripsi yang tidak valid ditolak dengan pesan konfigurasi', () => {
  const lama = process.env.TTE_SECRET_ENCRYPTION_KEY;
  process.env.TTE_SECRET_ENCRYPTION_KEY = 'pendek';
  try {
    assert.throws(() => enkripsiRahasia('rahasia'), {
      status: 503,
      message: /TTE_SECRET_ENCRYPTION_KEY/,
    });
  } finally {
    if (lama === undefined) delete process.env.TTE_SECRET_ENCRYPTION_KEY;
    else process.env.TTE_SECRET_ENCRYPTION_KEY = lama;
  }
});
