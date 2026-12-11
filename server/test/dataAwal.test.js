const assert = require('node:assert/strict');
const test = require('node:test');

// Database tiruan: modul data awal tidak boleh tersambung ke database sungguhan saat diuji.
const dbPath = require.resolve('../src/config/db');
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: { query: async () => [[]] } };
const { layananAktif, masalahDataPejabat, pasangPejabat } = require('../database/dataAwal');

// Data palsu; hash berbentuk bcrypt tapi bukan kata sandi siapa pun.
const HASH = '$2b$10$' + 'a'.repeat(53);
const dataContoh = () => ({
  akun: [
    { identifier: '990000000000000014', nama: 'Dekan Contoh', email: 'dekan.contoh@unand.ac.id', password: HASH, role: 'dekan', is_active: 1, wajib_ganti_sandi: 0 },
    { identifier: '990000000000000011', nama: 'Staf Contoh', email: 'staf.contoh@it.unand.ac.id', password: HASH, role: 'staf', is_active: 1, wajib_ganti_sandi: 0 },
  ],
  penanda_tangan: [{ nama: 'Dekan Contoh', nip: '990000000000000014', jabatan: 'Dekan', peran: 'dekan', is_active: 1 }],
  penunjukan: [{ kode_layanan: 'KET-LULUS', nip: '990000000000000014', atas_nama: null }],
});

const buatConn = (jawab = () => [[]]) => {
  const kueri = [];
  return { kueri, query: async (sql, parameter) => { kueri.push({ sql, parameter }); return jawab(sql, parameter); } };
};

test('hanya lima layanan yang punya penanda tangan resmi yang aktif saat rilis', () => {
  for (const kode of ['AKTIF-PRIBADI', 'AKTIF-ORTU', 'KET-LULUS', 'TIDAK-BEASISWA', 'UNDUR-DIRI']) assert.ok(layananAktif(kode), kode);
  for (const kode of ['PENYESUAIAN-UKT', 'PENGEMBALIAN-UKT', 'KLIRING-WISUDA']) assert.ok(!layananAktif(kode), kode);
});

test('data pejabat yang benar lolos pemeriksaan', () => {
  assert.deepEqual(masalahDataPejabat(dataContoh()), []);
});

test('akun mahasiswa, sandi bukan hash, dan dua Dekan aktif ditolak', () => {
  const data = dataContoh();
  data.akun.push({ identifier: '2311529001', nama: 'Mahasiswa Contoh', email: '2311529001_contoh@student.unand.ac.id', password: HASH, role: 'mahasiswa', is_active: 1 });
  data.akun.push({ identifier: '990000000000000099', nama: 'Dekan Dua', email: 'dekan.dua@unand.ac.id', password: 'rahasia123', role: 'dekan', is_active: 1 });
  const masalah = masalahDataPejabat(data).join('\n');
  assert.match(masalah, /peran harus salah satu/);
  assert.match(masalah, /bukan hash bcrypt/);
  assert.match(masalah, /satu akun Dekan aktif/);
});

test('penunjukan ke penanda tangan yang tidak ada di berkas ditolak', () => {
  const data = dataContoh();
  data.penunjukan.push({ kode_layanan: 'UNDUR-DIRI', nip: '123', atas_nama: 'a.n. Dekan' });
  assert.match(masalahDataPejabat(data).join(), /UNDUR-DIRI/);
});

test('pasang menyalin hash apa adanya dan melewati akun yang sudah ada', async () => {
  const conn = buatConn((sql, p) => {
    if (sql.startsWith('SELECT id FROM users')) return [p[0] === '990000000000000011' ? [{ id: 6 }] : []];
    return [{ affectedRows: 1 }];
  });
  await pasangPejabat(conn, dataContoh());
  const sisip = conn.kueri.filter((k) => k.sql.startsWith('INSERT INTO users'));
  assert.equal(sisip.length, 1);
  assert.ok(sisip[0].parameter.includes(HASH));
  assert.ok(sisip[0].parameter.includes('dekan'));
  const tunjuk = conn.kueri.find((k) => k.sql.includes('UPDATE jenis_layanan'));
  assert.match(tunjuk.sql, /penanda_tangan_id IS NULL/);
  assert.deepEqual(tunjuk.parameter, ['990000000000000014', null, 'KET-LULUS']);
});
