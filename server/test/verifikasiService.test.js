const assert = require('node:assert/strict');
const test = require('node:test');
const { verifikasiSurat } = require('../src/services/verifikasiService');

const HASH = 'a'.repeat(64);

const dbUji = (surat) => {
  const calls = [];
  return {
    calls,
    query: async (sql, params) => {
      calls.push({ sql, params });
      if (sql.includes('SELECT')) return [surat ? [surat] : [], []];
      return [{ affectedRows: 1 }, []];
    },
  };
};

test('mengembalikan metadata minimal saat nomor dan hash cocok', async () => {
  const db = dbUji({
    surat_id: 7,
    no_surat: 'B/1/2026',
    no_referensi: 'PGJ-2026-00001',
    hash_sha256: HASH,
    tgl_terbit: '2026-11-26',
    nama_layanan: 'Surat Keterangan Aktif Kuliah',
  });
  const hasil = await verifikasiSurat({
    nomor: ' B/1/2026 ',
    hash: HASH,
    userAgent: 'Browser uji',
    ipAddress: '127.0.0.1',
  }, db);

  assert.deepEqual(hasil, {
    valid: true,
    surat: {
      nomor: 'B/1/2026',
      jenis: 'Surat Keterangan Aktif Kuliah',
      tanggal_terbit: '2026-11-26',
      status: 'Selesai',
    },
  });
  assert.equal(db.calls.length, 2);
  assert.match(db.calls[1].sql, /INSERT INTO public_verification/);
});

test('hash tidak cocok menghasilkan invalid dan tetap mencatat pemeriksaan', async () => {
  const db = dbUji({
    surat_id: 7,
    no_surat: null,
    no_referensi: 'PGJ-2026-00001',
    hash_sha256: HASH,
    tgl_terbit: '2026-11-26',
    nama_layanan: 'Surat Keterangan Aktif Kuliah',
  });
  const hasil = await verifikasiSurat({
    nomor: 'PGJ-2026-00001',
    hash: 'b'.repeat(64),
  }, db);

  assert.deepEqual(hasil, { valid: false });
  assert.equal(db.calls.length, 2);
});

test('nomor yang tidak ditemukan tidak membocorkan metadata atau membuat log FK yatim', async () => {
  const db = dbUji(null);
  const hasil = await verifikasiSurat({ nomor: 'tidak-ada', hash: HASH }, db);

  assert.deepEqual(hasil, { valid: false });
  assert.equal(db.calls.length, 1);
});

test('menolak payload dengan hash yang bukan SHA-256 heksadesimal', async () => {
  const db = dbUji(null);

  await assert.rejects(
    verifikasiSurat({ nomor: 'B/1/2026', hash: 'bukan-hash' }, db),
    { status: 400, message: /64 karakter heksadesimal/ }
  );
  assert.equal(db.calls.length, 0);
});

// KNF-03.a: pemeriksaan berkas PDF lewat sidik jari SHA-256.
const crypto = require('node:crypto');
const PDF_ARSIP = Buffer.from('%PDF-1.4 isi surat uji');
const HASH_PDF = crypto.createHash('sha256').update(PDF_ARSIP).digest('hex');
const suratUji = () => ({
  surat_id: 7,
  no_surat: 'B/1/2026',
  no_referensi: 'PGJ-2026-00001',
  hash_sha256: HASH,
  tgl_terbit: '2026-11-26',
  nama_layanan: 'Surat Keterangan Aktif Kuliah',
  file_pdf_path: 'letters/surat-uji.pdf',
});

test('berkas PDF sama persis dengan arsip dinyatakan cocok', async () => {
  const dibaca = [];
  const baca = async (filePath, ekstensi) => { dibaca.push([filePath, ekstensi]); return PDF_ARSIP; };
  const hasil = await verifikasiSurat({ nomor: 'B/1/2026', hash: HASH, hashBerkas: HASH_PDF.toUpperCase() }, dbUji(suratUji()), baca);
  assert.equal(hasil.valid, true);
  assert.equal(hasil.berkas, 'cocok');
  assert.deepEqual(dibaca, [['letters/surat-uji.pdf', '.pdf']]);
});

test('berkas PDF yang diubah satu bagian dinyatakan berbeda', async () => {
  const diubah = Buffer.from(PDF_ARSIP);
  diubah[diubah.length - 1] ^= 1;
  const hashDiubah = crypto.createHash('sha256').update(diubah).digest('hex');
  const hasil = await verifikasiSurat({ nomor: 'B/1/2026', hash: HASH, hashBerkas: hashDiubah }, dbUji(suratUji()), async () => PDF_ARSIP);
  assert.equal(hasil.valid, true);
  assert.equal(hasil.berkas, 'berbeda');
});

test('arsip PDF tidak terbaca menghasilkan berkas tidak_tersedia', async () => {
  const galatAsli = console.error;
  console.error = () => {};
  try {
    const hasil = await verifikasiSurat({ nomor: 'B/1/2026', hash: HASH, hashBerkas: HASH_PDF }, dbUji(suratUji()), async () => { throw new Error('hilang'); });
    assert.equal(hasil.berkas, 'tidak_tersedia');
  } finally {
    console.error = galatAsli;
  }
});

test('hash QR salah tidak membaca berkas arsip', async () => {
  let dibaca = false;
  const hasil = await verifikasiSurat({ nomor: 'B/1/2026', hash: 'b'.repeat(64), hashBerkas: HASH_PDF }, dbUji(suratUji()), async () => { dibaca = true; return PDF_ARSIP; });
  assert.deepEqual(hasil, { valid: false });
  assert.equal(dibaca, false);
});

test('sidik jari berkas yang bukan SHA-256 ditolak', async () => {
  await assert.rejects(
    verifikasiSurat({ nomor: 'B/1/2026', hash: HASH, hashBerkas: 'bukan-hash' }, dbUji(suratUji())),
    { status: 400 }
  );
});
