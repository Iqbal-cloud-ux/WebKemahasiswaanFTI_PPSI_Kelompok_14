const assert = require('node:assert/strict');
const test = require('node:test');

const { validasiDataIsian, ISIAN_LAYANAN } = require('../src/utils/templateSurat');

test('alasan pengunduran diri hanya menerima pilihan yang sama dengan formulir resmi', () => {
  const pilihan = ISIAN_LAYANAN['UNDUR-DIRI'].find((isian) => isian.nama === 'alasan_pengunduran_diri').pilihan;
  assert.deepEqual(pilihan, ['Pindah ke Universitas/Akademi lain', 'Lain-lain']);

  assert.deepEqual(
    validasiDataIsian('UNDUR-DIRI', { alasan_pengunduran_diri: 'Pindah ke Universitas/Akademi lain', keterangan_alasan: 'Universitas Uji' }),
    { alasan_pengunduran_diri: 'Pindah ke Universitas/Akademi lain', keterangan_alasan: 'Universitas Uji' }
  );
  assert.throws(
    () => validasiDataIsian('UNDUR-DIRI', { alasan_pengunduran_diri: 'Bosan', keterangan_alasan: 'x' }),
    { status: 400, message: /pilih salah satu/ }
  );
});

test('alasan dan keterangannya wajib diisi', () => {
  assert.throws(() => validasiDataIsian('UNDUR-DIRI', {}), { status: 400, message: /Lengkapi isian/ });
  assert.throws(
    () => validasiDataIsian('UNDUR-DIRI', { alasan_pengunduran_diri: 'Lain-lain' }),
    { status: 400, message: /Sebutkan/ }
  );
});
