const assert = require('node:assert/strict');
const test = require('node:test');
const { masalahNimFti, prodiDariNim, bacaNim } = require('../src/utils/nim');
const { masalahEmailMahasiswa, masalahEmailPegawai, masalahIdentitasAkun } = require('../src/utils/identitasAkun');

// Semua contoh di sini fiktif (nomor urut 9xxx).
const TANGGAL = new Date('2026-12-08T00:00:00+07:00');

test('NIM S1 FTI yang sah', () => {
  for (const nim of ['2311519001', '2311529001', '2311539999', '2611520000']) {
    assert.equal(masalahNimFti(nim, TANGGAL), null, nim);
  }
  assert.equal(prodiDariNim('2311519001'), 'Teknik Komputer');
  assert.equal(prodiDariNim('2311529001'), 'Sistem Informasi');
  assert.equal(prodiDariNim('2311539001'), 'Informatika');
  assert.deepEqual(bacaNim('2311529001'), { angkatan: 2023, jenjang: 'S1', kodeFakultas: '15' });
});

test('NIM yang bukan S1 FTI ditolak dengan pesan ramah', () => {
  const bukanFti = [
    '2321529001', // digit ke-3 bukan 1 (bukan S1)
    '2311429001', // fakultas 14
    '2311549001', // digit ke-6 = 4
    '2311509001', // digit ke-6 = 0
    '2311599001', // digit ke-6 = 9
  ];
  for (const nim of bukanFti) {
    assert.match(masalahNimFti(nim, TANGGAL), /bukan NIM mahasiswa S1 FTI Unand/, nim);
    assert.equal(prodiDariNim(nim), null, nim);
  }
  for (const nim of ['231152900', '23115290011', '23115a9001', '', ' ']) {
    assert.match(masalahNimFti(nim, TANGGAL), /tepat 10 digit/, JSON.stringify(nim));
  }
  assert.match(masalahNimFti('2711529001', TANGGAL), /tahun masuk/);
});

test('digit ke-7 sampai ke-10 tidak memengaruhi keputusan', () => {
  for (const ekor of ['0000', '1234', '9999', '5001']) {
    assert.equal(masalahNimFti(`231152${ekor}`, TANGGAL), null, ekor);
  }
});

test('email mahasiswa harus NIM_nama@student.unand.ac.id dengan NIM yang sama', () => {
  assert.equal(masalahEmailMahasiswa('2311529001_contoh@student.unand.ac.id', '2311529001'), null);
  assert.equal(masalahEmailMahasiswa('2311529001_Contoh.Nama-1@Student.Unand.ac.id', '2311529001'), null);
  assert.match(masalahEmailMahasiswa('2311529002_contoh@student.unand.ac.id', '2311529001'), /sama dengan NIM akun/);
  for (const email of [
    'contoh@student.unand.ac.id', // tanpa NIM
    '2311529001contoh@student.unand.ac.id', // tanpa garis bawah
    '2311529001_contoh@unand.ac.id', // domain salah
    '2311529001_contoh@student.unand.ac.id.contoh.com',
    '2311529001_contoh@evilstudent.unand.ac.id',
    '2311529001_contoh@gmail.com',
    '2311529001_con toh@student.unand.ac.id',
  ]) {
    assert.match(masalahEmailMahasiswa(email, '2311529001'), /format NIM_nama@student\.unand\.ac\.id/, email);
  }
  assert.match(masalahEmailMahasiswa('', '2311529001'), /wajib/);
});

test('email staf dan pejabat harus berdomain unand.ac.id atau subdomainnya, bukan student', () => {
  for (const email of ['staf.contoh@unand.ac.id', 'Kakor.Contoh@IT.unand.ac.id', 'wadek.contoh@fti.unand.ac.id', 'dosen.contoh@eng.unand.ac.id']) {
    assert.equal(masalahEmailPegawai(email), null, email);
  }
  for (const email of [
    'contoh@gmail.com',
    'contoh@evilunand.ac.id',
    'contoh@unand.ac.id.contoh.com',
    'contoh@student.unand.ac.id',
    'contoh@.unand.ac.id',
    'contoh@fti_x.unand.ac.id',
    'contoh@unand.ac.id@gmail.com',
  ]) {
    assert.match(masalahEmailPegawai(email), /email resmi Unand|Format email/, email);
  }
  assert.match(masalahEmailPegawai('a b@unand.ac.id'), /Format email/);
});

test('satu pintu pemeriksaan memilih aturan menurut peran', () => {
  assert.deepEqual(masalahIdentitasAkun({ role: 'mahasiswa', identifier: '2311529001', email: '2311529001_contoh@student.unand.ac.id' }, TANGGAL), []);
  assert.deepEqual(
    masalahIdentitasAkun({ role: 'mahasiswa', identifier: '2311599001', email: '2311599001_contoh@student.unand.ac.id' }, TANGGAL).map((m) => m.kolom),
    ['identifier']
  );
  assert.deepEqual(
    masalahIdentitasAkun({ role: 'mahasiswa', identifier: '2311529001', email: 'contoh@gmail.com' }, TANGGAL).map((m) => m.kolom),
    ['email']
  );
  assert.deepEqual(masalahIdentitasAkun({ role: 'kakor', identifier: '990000000000000012', email: 'kakor.contoh@it.unand.ac.id' }), []);
  assert.equal(masalahIdentitasAkun({ role: 'dekan', identifier: '990000000000000014', email: 'dekan@gmail.com' })[0].kolom, 'email');
});
