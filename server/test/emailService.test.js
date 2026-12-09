const assert = require('node:assert/strict');
const test = require('node:test');

// Database dan Nodemailer tiruan: tidak ada email yang benar-benar dikirim.
const dbPath = require.resolve('../src/config/db');
const nodemailerPath = require.resolve('nodemailer');
const kueri = [];
let antrean = [];
const db = {
  query: async (sql, parameter) => {
    kueri.push({ sql, parameter });
    if (sql.includes('FROM kiriman_email k')) return [antrean];
    return [{ affectedRows: 1 }];
  },
};
const terkirim = [];
let gagalKirim = null;
require.cache[dbPath] = { id: dbPath, filename: dbPath, loaded: true, exports: db };
require.cache[nodemailerPath] = {
  id: nodemailerPath,
  filename: nodemailerPath,
  loaded: true,
  exports: {
    createTransport: () => ({
      sendMail: async (pesan) => {
        if (gagalKirim) throw gagalKirim;
        terkirim.push(pesan);
        return { messageId: 'uji' };
      },
    }),
    createTestAccount: async () => ({ user: 'pengirim@ethereal.contoh', pass: 'x', smtp: { host: 'h', port: 587, secure: false } }),
    getTestMessageUrl: () => 'https://ethereal.contoh/pratinjau',
  },
};
const { susunEmail, antrekanEmail, prosesAntrean, alamatUji, akunSeedUji } = require('../src/services/emailService');

const BARIS = { id: 1, status_pengajuan: 'perlu_perbaikan', percobaan: 0, no_referensi: 'REF-UJI-001', nama_layanan: 'Surat Keterangan Lulus', email_notifikasi: 'mahasiswa.uji@gmail.com' };
const pembaruan = () => kueri.filter(({ sql }) => sql.startsWith('UPDATE kiriman_email'));

test.beforeEach(() => {
  kueri.length = 0;
  terkirim.length = 0;
  antrean = [];
  gagalKirim = null;
  process.env.EMAIL_MODE = 'smtp';
  process.env.SMTP_USER = 'pengirim.uji@gmail.com';
  process.env.SMTP_PASS = 'bukan-sandi-sungguhan';
  process.env.ALAMAT_APLIKASI = 'http://silma.contoh.test:5173/apa/saja';
});

test('isi email minimal: layanan, referensi, status, dan tautan masuk; tanpa catatan staf', () => {
  for (const [status, label] of [['disetujui', 'Selesai'], ['perlu_perbaikan', 'Perlu Perbaikan'], ['ditolak', 'Ditolak']]) {
    const email = susunEmail({ ...BARIS, status_pengajuan: status });
    assert.match(email.subject, new RegExp(`Surat Keterangan Lulus ${label}`));
    assert.match(email.text, /REF-UJI-001/);
    assert.match(email.text, /http:\/\/silma\.contoh\.test:5173\//);
    assert.doesNotMatch(email.text, /apa\/saja/);
    assert.match(email.html, new RegExp(label));
  }
  const html = susunEmail({ ...BARIS, nama_layanan: '<script>x</script>' }).html;
  assert.doesNotMatch(html, /<script>/);
});

test('antrean hanya untuk Selesai, Perlu Perbaikan, Ditolak, dan hanya bila email dinyalakan', async () => {
  const tugas = [];
  const conn = { query: db.query, setelahCommit: tugas };
  await antrekanEmail(conn, { pengajuanId: 5, userId: 9, statusBaru: 'diverifikasi' });
  assert.equal(kueri.length, 0);
  await antrekanEmail(conn, { pengajuanId: 5, userId: 9, statusBaru: 'ditolak' });
  assert.match(kueri[0].sql, /INSERT INTO kiriman_email/);
  assert.deepEqual(kueri[0].parameter, [5, 9, 'ditolak']);
  assert.equal(tugas.length, 1, 'pengiriman dijadwalkan setelah transaksi tersimpan');

  process.env.EMAIL_MODE = '';
  await antrekanEmail(conn, { pengajuanId: 5, userId: 9, statusBaru: 'disetujui' });
  assert.equal(kueri.length, 1);
});

test('tabel kiriman_email belum ada: perubahan status tidak ikut gagal', async () => {
  const conn = { query: async () => { throw Object.assign(new Error('tidak ada'), { code: 'ER_NO_SUCH_TABLE' }); } };
  await antrekanEmail(conn, { pengajuanId: 5, userId: 9, statusBaru: 'disetujui' });
});

test('email terkirim ke email notifikasi, bukan email resmi, dan ditandai terkirim', async () => {
  antrean = [BARIS];
  await prosesAntrean();
  assert.equal(terkirim.length, 1);
  assert.equal(terkirim[0].to, 'mahasiswa.uji@gmail.com');
  assert.match(terkirim[0].from, /SILMA FTI Unand.*pengirim\.uji@gmail\.com/);
  assert.equal(pembaruan()[0].parameter[0], 'terkirim');
});

test('tanpa email notifikasi atau alamat uji: dilewati tanpa mengirim', async () => {
  antrean = [{ ...BARIS, email_notifikasi: null }, { ...BARIS, id: 2, email_notifikasi: 'mhs@contoh.test' }];
  await prosesAntrean();
  assert.equal(terkirim.length, 0);
  assert.deepEqual(pembaruan().map(({ parameter }) => parameter[0]), ['dilewati', 'dilewati']);
  assert.equal(alamatUji('a@example.com'), true);
  assert.equal(alamatUji('a@gmail.com'), false);
});

test('akun uji dari seed tidak dikirimi email sungguhan walau email notifikasinya alamat asli', async () => {
  antrean = [
    { ...BARIS, email_resmi: '2311529001_mahasiswauji@student.unand.ac.id' },
    { ...BARIS, id: 2, email_resmi: '2311529002_budi@student.unand.ac.id' },
  ];
  await prosesAntrean();
  assert.equal(terkirim.length, 1, 'hanya akun bukan uji yang dikirimi');
  assert.deepEqual(pembaruan().map(({ parameter }) => parameter[0]), ['dilewati', 'terkirim']);
  assert.equal(akunSeedUji('Kakor.Uji@it.unand.ac.id'), true);
  assert.equal(akunSeedUji('2311529001_mahasiswauji@student.unand.ac.id'), true);
  assert.equal(akunSeedUji('2311529001_fauji@student.unand.ac.id'), false);
  assert.equal(akunSeedUji('staf@it.unand.ac.id'), false);
  assert.equal(akunSeedUji(null), false);

  // Ethereal tidak sampai ke penerima sungguhan, jadi akun uji tetap boleh dicoba di sana.
  process.env.EMAIL_MODE = 'ethereal';
  terkirim.length = 0;
  antrean = [{ ...BARIS, id: 3, email_resmi: '2311529001_mahasiswauji@student.unand.ac.id' }];
  await prosesAntrean();
  assert.equal(terkirim.length, 1);
});

test('gagal kirim: dicoba lagi, lalu ditandai gagal pada percobaan ketiga', async () => {
  gagalKirim = Object.assign(new Error('Koneksi ditolak'), { code: 'ECONNECTION' });
  antrean = [BARIS, { ...BARIS, id: 2, percobaan: 2 }];
  await prosesAntrean();
  const [pertama, ketiga] = pembaruan();
  assert.equal(pertama.parameter[0], 'menunggu');
  assert.match(pertama.parameter[2], /ECONNECTION/);
  assert.equal(ketiga.parameter[0], 'gagal');
  assert.doesNotMatch(pertama.parameter[2], /bukan-sandi-sungguhan/);
});
