const assert = require('node:assert/strict');
const test = require('node:test');

const {
  validasiDataIsian, ISIAN_LAYANAN, KAKI_SURAT, isiBawaan, isiVariabel, nilaiPenandaTangan, memakaiPenandaTangan,
} = require('../src/utils/templateSurat');

// Isian formulir permohonan selain alasan (data palsu).
const FORMULIR = {
  alamat_lengkap: 'Jl. Uji', ipk_terakhir: '3.10', jumlah_sks: '84', semester_berhenti: 'Ganjil',
  tahun_akademik_berhenti: '2026/2027', nama_ortu: 'Orang Tua Uji',
};

test('alasan pengunduran diri hanya menerima pilihan yang sama dengan formulir resmi', () => {
  const pilihan = ISIAN_LAYANAN['UNDUR-DIRI'].find((isian) => isian.nama === 'alasan_pengunduran_diri').pilihan;
  assert.deepEqual(pilihan, ['Pindah ke Universitas/Akademi lain', 'Lain-lain']);

  assert.deepEqual(
    validasiDataIsian('UNDUR-DIRI', { ...FORMULIR, alasan_pengunduran_diri: 'Pindah ke Universitas/Akademi lain', keterangan_alasan: 'Universitas Uji' }),
    { ...FORMULIR, alasan_pengunduran_diri: 'Pindah ke Universitas/Akademi lain', keterangan_alasan: 'Universitas Uji' }
  );
  assert.throws(
    () => validasiDataIsian('UNDUR-DIRI', { ...FORMULIR, alasan_pengunduran_diri: 'Bosan', keterangan_alasan: 'x' }),
    { status: 400, message: /pilih salah satu/ }
  );
});

test('alasan dan keterangannya wajib diisi', () => {
  assert.throws(() => validasiDataIsian('UNDUR-DIRI', {}), { status: 400, message: /Lengkapi isian/ });
  assert.throws(
    () => validasiDataIsian('UNDUR-DIRI', { ...FORMULIR, alasan_pengunduran_diri: 'Lain-lain' }),
    { status: 400, message: /Sebutkan/ }
  );
});

test('isian formulir permohonan diperiksa formatnya', () => {
  assert.throws(() => validasiDataIsian('UNDUR-DIRI', { ...FORMULIR, tahun_akademik_berhenti: '26/27', alasan_pengunduran_diri: 'Lain-lain', keterangan_alasan: 'x' }), { status: 400, message: /2026\/2027/ });
  assert.throws(() => validasiDataIsian('UNDUR-DIRI', { ...FORMULIR, semester_berhenti: 'Pendek', alasan_pengunduran_diri: 'Lain-lain', keterangan_alasan: 'x' }), { status: 400 });
  assert.throws(() => validasiDataIsian('UNDUR-DIRI', { ...FORMULIR, ipk_terakhir: '5', alasan_pengunduran_diri: 'Lain-lain', keterangan_alasan: 'x' }), { status: 400 });
});

test('template bawaan memakai jabatan penanda tangan layanan, bukan "Dekan" tertulis tetap', () => {
  const isi = isiBawaan('Surat Keterangan Kliring Fakultas');
  assert.equal(memakaiPenandaTangan(isi, KAKI_SURAT), true);
  assert.equal(/Dekan/.test(isi + KAKI_SURAT), false);
  assert.ok(KAKI_SURAT.split('\n').includes('[[ttd]]'));

  const nilai = nilaiPenandaTangan({ nama: 'Pejabat Uji', nip: '990000000000000101', jabatan: 'Kepala Kantor Sekretariat', atas_nama: '' });
  const kaki = isiVariabel(KAKI_SURAT, nilai).split('\n');
  // Baris "a.n." yang kosong dihapus; jabatan, ruang QR, nama, dan NIP mengikuti penanda tangan.
  assert.deepEqual(kaki.slice(0, 5), ['Padang, {{tanggal}}', 'Kepala Kantor Sekretariat', '[[ttd]]', '**Pejabat Uji**', 'NIP 990000000000000101']);
  assert.match(isiVariabel(isi, nilai), /Yang bertanda tangan di bawah ini, Kepala Kantor Sekretariat Fakultas Teknologi Informasi/);
});

// Periode wisuda Surat Keterangan Lulus diisi mahasiswa dengan angka Romawi (keputusan pengguna 12 Desember 2026).
const SKL = {
  tempat_lahir: 'Padang', tanggal_lahir: '2000-04-24', alamat: 'Jl. Contoh No. 1', gelar_lulus: 'Sarjana Komputer (S.Kom.)',
  tanggal_lulus: '2026-08-14', sks: '147', ipk: '3.45', predikat: 'Sangat Memuaskan',
};
test('periode wisuda SKL wajib diisi mahasiswa dengan angka Romawi; huruf kecil dijadikan kapital', () => {
  assert.ok(ISIAN_LAYANAN['KET-LULUS'].some((i) => i.nama === 'periode_wisuda'));
  assert.throws(() => validasiDataIsian('KET-LULUS', SKL), { status: 400, message: /Periode wisuda yang akan diikuti/ });
  for (const benar of ['I', 'IV', 'V', 'IX', 'XII', 'XL']) {
    assert.equal(validasiDataIsian('KET-LULUS', { ...SKL, periode_wisuda: benar }).periode_wisuda, benar, benar);
  }
  assert.equal(validasiDataIsian('KET-LULUS', { ...SKL, periode_wisuda: ' v ' }).periode_wisuda, 'V');
  for (const salah of ['5', 'IIII', 'VV', 'IC', 'Lima', 'V-2026']) {
    assert.throws(() => validasiDataIsian('KET-LULUS', { ...SKL, periode_wisuda: salah }), { status: 400, message: /angka Romawi/ }, salah);
  }
});
