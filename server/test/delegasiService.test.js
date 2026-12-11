const assert = require('node:assert/strict');
const test = require('node:test');

// Database tiruan di memori: akun, delegasi, dan satu pengajuan.
const JAM = 60 * 60 * 1000;
const akun = {
  1: { id: 1, nama: 'Dekan Uji', role: 'dekan', is_active: 1 },
  2: { id: 2, nama: 'Wakil Dekan 1 Uji', role: 'wadek1', is_active: 1 },
  3: { id: 3, nama: 'Wakil Dekan 2 Uji', role: 'wadek2', is_active: 1 },
  4: { id: 4, nama: 'Kepala Kantor Uji', role: 'kakor', is_active: 1 },
  5: { id: 5, nama: 'Kepala Seksi Uji', role: 'kasi', is_active: 1 },
  6: { id: 6, nama: 'Staf Akademik Uji', role: 'staf', is_active: 1 },
  7: { id: 7, nama: 'Staf Nonaktif Uji', role: 'staf', is_active: 0 },
  8: { id: 8, nama: 'Mahasiswa Uji', role: 'mahasiswa', is_active: 1 },
};
let delegasi = [];
let pengajuan = { id: 50, status: 'pending_kakor' };
const log = [];
const notifikasi = [];

const query = async (sql, p = []) => {
  if (sql.includes('FROM users WHERE id = ?')) return [[akun[p[0]]].filter(Boolean)];
  if (sql.includes('SELECT status FROM pengajuan WHERE id = ?')) return [[pengajuan].filter(Boolean)];
  if (sql.includes('WHERE penerima_id = ? AND dicabut_at IS NULL')) {
    const kini = new Date();
    return [delegasi.filter((d) => d.penerima_id === p[0] && !d.dicabut_at && d.mulai <= kini && d.selesai > kini)];
  }
  if (sql.includes('FROM delegasi_wewenang d JOIN users u')) {
    const d = delegasi.find((x) => x.id === p[0]);
    return [[d && { ...d, penerima_nama: akun[d.penerima_id].nama }].filter(Boolean)];
  }
  if (sql.includes('FROM delegasi_wewenang WHERE id = ?')) return [[delegasi.find((d) => d.id === p[0])].filter(Boolean)];
  if (sql.startsWith('INSERT INTO delegasi_wewenang')) {
    const [peran, pemberi_id, penerima_id, induk_id, alasan, mulai, selesai, dibuat_oleh] = p;
    const id = delegasi.length + 100;
    delegasi.push({ id, peran, pemberi_id, penerima_id, induk_id, alasan, mulai: new Date(mulai.replace(' ', 'T')), selesai: new Date(selesai.replace(' ', 'T')), dibuat_oleh, dicabut_at: null });
    return [{ insertId: id }];
  }
  if (sql.startsWith('INSERT INTO notifikasi')) {
    const [user_id, pengajuan_id, judul, pesan] = p;
    notifikasi.push({ user_id, pengajuan_id, judul, pesan });
    return [{ insertId: notifikasi.length }];
  }
  if (sql.includes('WHERE induk_id IN (?)')) {
    const kini = new Date();
    return [delegasi.filter((d) => p[0].includes(d.induk_id) && !d.dicabut_at && d.selesai > kini)];
  }
  if (sql.includes('SELECT no_referensi FROM pengajuan')) return [[{ no_referensi: 'PGJ-2026-00050' }]];
  if (sql.startsWith('UPDATE delegasi_wewenang SET dicabut_at')) {
    delegasi.find((d) => d.id === p[1]).dicabut_at = new Date();
    return [{ affectedRows: 1 }];
  }
  return [[]];
};
const conn = { query, beginTransaction: async () => {}, commit: async () => {}, rollback: async () => {}, release: () => {} };
const pasang = (relatif, isi) => {
  const lokasi = require.resolve(relatif);
  require.cache[lokasi] = { id: lokasi, filename: lokasi, loaded: true, exports: isi };
};
pasang('../src/config/db', { query, getConnection: async () => conn });
pasang('../src/models/logModel', { LogAktivitas: { create: async (data) => { log.push(data); } } });

const {
  buatDelegasi, cabutDelegasi, aktorEfektif, delegasiAktif, daftarDelegasi, beriTahuTindakanPengganti,
} = require('../src/services/delegasiService');
const { pastikanAksesPimpinan } = require('../src/services/aksesPimpinanService');

const dua = (n) => String(n).padStart(2, '0');
// Waktu lokal "YYYY-MM-DDTHH:MM" sekian jam dari sekarang (seperti isian datetime-local).
const jam = (selisih) => {
  const w = new Date(Date.now() + selisih * JAM);
  return `${w.getFullYear()}-${dua(w.getMonth() + 1)}-${dua(w.getDate())}T${dua(w.getHours())}:${dua(w.getMinutes())}`;
};
const aktor = (id) => ({ id, role: akun[id].role, nama: akun[id].nama });
const isian = (penerima_id, lain = {}) => ({ penerima_id, alasan: 'Dinas luar ke Jakarta', mulai: jam(1), selesai: jam(24), ...lain });
const ulang = () => { delegasi = []; log.length = 0; notifikasi.length = 0; pengajuan = { id: 50, status: 'pending_kakor' }; };
// Delegasi yang sudah berjalan sejak sejam lalu.
const aktifkan = (data) => {
  const baris = { id: delegasi.length + 100, induk_id: null, alasan: 'Cuti', dibuat_oleh: data.pemberi_id, dicabut_at: null, mulai: new Date(Date.now() - JAM), selesai: new Date(Date.now() + 48 * JAM), ...data };
  delegasi.push(baris);
  return baris;
};

test('pejabat boleh mendelegasikan ke jabatan di bawahnya, termasuk langsung ke Staf Akademik', async () => {
  ulang();
  await buatDelegasi({ data: isian(5), aktor: aktor(4) }); // Kepala Kantor -> Kepala Seksi
  await buatDelegasi({ data: isian(6), aktor: aktor(5) }); // Kepala Seksi -> Staf
  await buatDelegasi({ data: isian(6), aktor: aktor(1) }); // Dekan -> Staf (langsung)
  await buatDelegasi({ data: isian(4), aktor: aktor(2) }); // Wakil Dekan I -> Kepala Kantor
  assert.deepEqual(delegasi.map((d) => `${d.peran}:${d.penerima_id}`), ['kakor:5', 'kasi:6', 'dekan:6', 'wadek1:4']);
  assert.equal(delegasi[0].pemberi_id, 4);
  assert.equal(delegasi[0].dibuat_oleh, 4);
});

test('tidak boleh ke jabatan setingkat, di atasnya, akun nonaktif, mahasiswa, atau diri sendiri', async () => {
  ulang();
  await assert.rejects(buatDelegasi({ data: isian(2), aktor: aktor(4) }), { status: 400, message: /di bawah Kepala Kantor/ }); // ke atas
  await assert.rejects(buatDelegasi({ data: isian(3), aktor: aktor(2) }), { status: 400, message: /setingkat/ }); // WD I -> WD II
  await assert.rejects(buatDelegasi({ data: isian(7), aktor: aktor(5) }), { status: 400, message: /aktif/ });
  await assert.rejects(buatDelegasi({ data: isian(8), aktor: aktor(5) }), { status: 400 });
  await assert.rejects(buatDelegasi({ data: isian(4), aktor: aktor(4) }), { status: 400, message: /pemberi delegasi itu sendiri/ });
  assert.equal(delegasi.length, 0);
  assert.equal(log.length, 0);
});

test('alasan wajib; masa harus benar dan paling lama 30 hari', async () => {
  ulang();
  await assert.rejects(buatDelegasi({ data: isian(5, { alasan: '  ' }), aktor: aktor(4) }), { status: 400, message: /Alasan delegasi wajib/ });
  await assert.rejects(buatDelegasi({ data: isian(5, { selesai: jam(0.5) }), aktor: aktor(4) }), { status: 400, message: /setelah waktu mulai/ });
  await assert.rejects(buatDelegasi({ data: isian(5, { selesai: jam(24 * 31) }), aktor: aktor(4) }), { status: 400, message: /paling lama 30 hari/ });
  await assert.rejects(buatDelegasi({ data: isian(5, { mulai: 'besok' }), aktor: aktor(4) }), { status: 400 });
  assert.equal(delegasi.length, 0);
});

test('pejabat tidak boleh mendelegasikan jabatan orang lain; staf tidak punya jabatan untuk didelegasikan', async () => {
  ulang();
  await assert.rejects(buatDelegasi({ data: isian(5, { peran: 'wadek1' }), aktor: aktor(4) }), { status: 403 });
  await assert.rejects(buatDelegasi({ data: isian(7), aktor: aktor(6) }), { status: 400 });
});

test('Dekan dan admin boleh membuat atas nama pejabat lain; admin tidak boleh untuk dirinya sendiri', async () => {
  ulang();
  await buatDelegasi({ data: isian(5, { peran: 'kakor', pemberi_id: 4 }), aktor: aktor(1) }); // Dekan: kakor -> kasi
  await buatDelegasi({ data: isian(6, { peran: 'kakor', pemberi_id: 4 }), aktor: aktor(5) }); // admin: kakor -> staf
  assert.deepEqual(delegasi.map((d) => [d.pemberi_id, d.penerima_id, d.dibuat_oleh]), [[4, 5, 1], [4, 6, 5]]);
  assert.match(log[0].description, /dibuat oleh Dekan Dekan Uji/);

  await assert.rejects(
    buatDelegasi({ data: isian(5, { peran: 'kakor', pemberi_id: 4 }), aktor: aktor(5) }),
    { status: 403, message: /Admin tidak dapat membuat delegasi yang penerimanya dirinya sendiri/ }
  );
  await assert.rejects(buatDelegasi({ data: isian(5, { peran: 'kakor', pemberi_id: 2 }), aktor: aktor(1) }), { status: 400, message: /akun Kepala Kantor/ });
  assert.equal(delegasi.length, 2);
});

test('penerima boleh meneruskan ke bawahannya di dalam masa delegasi asal', async () => {
  ulang();
  const induk = aktifkan({ peran: 'kakor', pemberi_id: 4, penerima_id: 5 });
  const hasil = await buatDelegasi({ data: isian(6, { induk_id: induk.id }), aktor: aktor(5) });
  assert.equal(hasil.delegasi.peran, 'kakor');
  assert.equal(hasil.delegasi.induk_id, induk.id);
  assert.equal(hasil.delegasi.pemberi_id, 5);
  assert.match(log[0].description, /^Meneruskan wewenang Kepala Kantor/);

  await assert.rejects(buatDelegasi({ data: isian(6, { induk_id: induk.id, selesai: jam(72) }), aktor: aktor(5) }), { status: 400, message: /di dalam masa delegasi asal/ });
  await assert.rejects(buatDelegasi({ data: isian(6, { induk_id: induk.id }), aktor: aktor(3) }), { status: 403 }); // bukan penerima
  await assert.rejects(buatDelegasi({ data: isian(4, { induk_id: induk.id }), aktor: aktor(5) }), { status: 400 }); // ke atas
  induk.dicabut_at = new Date();
  await assert.rejects(buatDelegasi({ data: isian(6, { induk_id: induk.id }), aktor: aktor(5) }), { status: 409 });
});

test('aktor efektif: pengganti bertindak sebagai jabatan yang diwakili hanya selama delegasi berlaku', async () => {
  ulang();
  const kasi = aktor(5);
  assert.deepEqual(await aktorEfektif(conn, 50, kasi), kasi); // belum ada delegasi

  const d = aktifkan({ peran: 'kakor', pemberi_id: 4, penerima_id: 5 });
  const efektif = await aktorEfektif(conn, 50, kasi);
  assert.deepEqual(efektif, { ...kasi, role: 'kakor', peranAsli: 'kasi', delegasiId: d.id });

  pengajuan.status = 'pending_kasi'; // surat untuk jabatannya sendiri: tidak berubah
  assert.deepEqual(await aktorEfektif(conn, 50, kasi), kasi);
  pengajuan.status = 'pending_wadek1'; // jabatan yang tidak didelegasikan
  assert.deepEqual(await aktorEfektif(conn, 50, kasi), kasi);

  pengajuan.status = 'pending_kakor';
  d.dicabut_at = new Date();
  assert.deepEqual(await aktorEfektif(conn, 50, kasi), kasi);
});

test('delegasi lanjutan ikut berhenti bila delegasi asal dicabut; yang belum mulai tidak berlaku', async () => {
  ulang();
  const induk = aktifkan({ peran: 'kakor', pemberi_id: 4, penerima_id: 5 });
  aktifkan({ peran: 'kakor', pemberi_id: 5, penerima_id: 6, induk_id: induk.id });
  assert.deepEqual((await delegasiAktif(6)).map((d) => d.peran), ['kakor']);
  induk.dicabut_at = new Date();
  assert.deepEqual(await delegasiAktif(6), []);

  ulang();
  aktifkan({ peran: 'kakor', pemberi_id: 4, penerima_id: 5, mulai: new Date(Date.now() + 2 * JAM) });
  assert.deepEqual(await delegasiAktif(5), []);
});

test('pengganti boleh membuka surat jabatan yang diwakili; tanpa delegasi tetap 403', async () => {
  ulang();
  // Tiruan kueri akses: pengajuan pending_kakor, belum pernah diproses akun ini.
  const lama = query;
  const aksesQuery = async (sql, p) => (sql.includes('AS pernah') ? [[{ status: 'pending_kakor', pernah: 0 }]] : lama(sql, p));
  const executor = { query: aksesQuery };
  await assert.rejects(pastikanAksesPimpinan(50, aktor(5), executor), { status: 403 });
  aktifkan({ peran: 'kakor', pemberi_id: 4, penerima_id: 5 });
  await pastikanAksesPimpinan(50, aktor(5), executor);
});

test('cabut: pejabat asli, pembuat, Dekan, dan admin boleh; penerima dan pejabat lain tidak; tercatat di log', async () => {
  ulang();
  const d = aktifkan({ peran: 'kakor', pemberi_id: 4, penerima_id: 5 });
  await assert.rejects(cabutDelegasi({ id: d.id, aktor: aktor(3) }), { status: 403 });
  await assert.rejects(cabutDelegasi({ id: d.id, aktor: aktor(6) }), { status: 403 });
  await cabutDelegasi({ id: d.id, aktor: aktor(4) });
  assert.ok(d.dicabut_at);
  assert.equal(log.at(-1).action, 'cabut_delegasi');
  assert.equal(log.at(-1).userId, 4);
  await assert.rejects(cabutDelegasi({ id: d.id, aktor: aktor(1) }), { status: 409, message: /sudah dicabut/ });

  const d2 = aktifkan({ peran: 'wadek1', pemberi_id: 2, penerima_id: 4 });
  await cabutDelegasi({ id: d2.id, aktor: aktor(1) }); // Dekan
});

test('admin bukan Dekan tidak boleh membuat atau mencabut delegasi wewenang Dekan (temuan uji keamanan 12 Desember 2026)', async () => {
  ulang();
  await assert.rejects(
    buatDelegasi({ data: isian(6, { peran: 'dekan', pemberi_id: 1 }), aktor: aktor(5) }), // admin Kasi: Dekan -> staf
    { status: 403, message: /Hanya Dekan yang dapat mendelegasikan wewenang Dekan/ }
  );
  assert.equal(delegasi.length, 0);

  const d = aktifkan({ peran: 'dekan', pemberi_id: 1, penerima_id: 2 }); // dibuat Dekan sendiri
  await assert.rejects(cabutDelegasi({ id: d.id, aktor: aktor(5) }), { status: 403 });
  assert.ok(!d.dicabut_at);
  await cabutDelegasi({ id: d.id, aktor: aktor(1) });
  assert.ok(d.dicabut_at);
});

test('log pembuatan delegasi menyebut jabatan, pemberi, pengganti, masa, dan alasan tanpa NIP', async () => {
  ulang();
  await buatDelegasi({ data: isian(5), aktor: aktor(4) });
  assert.equal(log[0].action, 'buat_delegasi');
  assert.equal(log[0].userId, 4);
  assert.match(log[0].description, /^Mendelegasikan wewenang Kepala Kantor dari Kepala Kantor Kepala Kantor Uji kepada Kepala Seksi Umum & Akademik Kepala Seksi Uji \(ID delegasi \d+\), .* s\.d\. .*; alasan: Dinas luar ke Jakarta$/);
});

test('daftar: status aktif, terjadwal, dicabut, dan tidak berlaku; hak teruskan untuk penerima', async () => {
  ulang();
  const induk = aktifkan({ peran: 'kakor', pemberi_id: 4, penerima_id: 5 });
  const anak = aktifkan({ peran: 'kakor', pemberi_id: 5, penerima_id: 6, induk_id: induk.id });
  const nanti = aktifkan({ peran: 'kasi', pemberi_id: 5, penerima_id: 6, mulai: new Date(Date.now() + 2 * JAM) });
  const rows = delegasi.map((d) => ({ ...d }));
  // daftarDelegasi membaca lewat db.query dengan JOIN; tiruan sederhana mengembalikan semua baris.
  const db = require('../src/config/db');
  const asli = db.query;
  db.query = async (sql, p) => (sql.includes('JOIN users pb') ? [rows] : asli(sql, p));
  try {
    let hasil = await daftarDelegasi(aktor(5));
    const status = Object.fromEntries(hasil.delegasi.map((d) => [d.id, d.status]));
    assert.equal(status[induk.id], 'aktif');
    assert.equal(status[anak.id], 'aktif');
    assert.equal(status[nanti.id], 'terjadwal');
    assert.equal(hasil.delegasi.find((d) => d.id === induk.id).bisa_diteruskan, true);
    assert.equal(hasil.hak.jabatan_sendiri, 'kasi');

    induk.dicabut_at = new Date();
    rows[0].dicabut_at = induk.dicabut_at;
    hasil = await daftarDelegasi(aktor(6));
    assert.equal(hasil.delegasi.find((d) => d.id === induk.id).status, 'dicabut');
    assert.equal(hasil.delegasi.find((d) => d.id === anak.id).status, 'tidak_berlaku');
    assert.equal(hasil.delegasi.find((d) => d.id === anak.id).bisa_diteruskan, false); // staf tidak punya bawahan
  } finally {
    db.query = asli;
  }
});

// ---- Notifikasi lonceng (keputusan pengguna 12 Desember 2026) ----
test('notifikasi: pengganti saat ditunjuk; pejabat asli hanya bila dibuatkan orang lain', async () => {
  ulang();
  await buatDelegasi({ data: isian(5), aktor: aktor(4) }); // Kepala Kantor sendiri
  assert.deepEqual(notifikasi.map((n) => n.user_id), [5]);
  assert.match(notifikasi[0].judul, /Anda ditunjuk sebagai Plh\. Kepala Kantor/);
  assert.match(notifikasi[0].pesan, /Alasan: Dinas luar ke Jakarta/);

  notifikasi.length = 0;
  await buatDelegasi({ data: isian(5, { peran: 'kakor', pemberi_id: 4 }), aktor: aktor(1) }); // dibuatkan Dekan
  assert.deepEqual(notifikasi.map((n) => n.user_id), [5, 4]);
  assert.match(notifikasi[1].judul, /Wewenang Kepala Kantor didelegasikan/);
  assert.match(notifikasi[1].pesan, /^Dekan Dekan Uji mendelegasikan/);
});

test('notifikasi: delegasi lanjutan memberi tahu pengganti baru dan pejabat asli', async () => {
  ulang();
  const induk = aktifkan({ peran: 'kakor', pemberi_id: 4, penerima_id: 5 });
  await buatDelegasi({ data: isian(6, { induk_id: induk.id }), aktor: aktor(5) });
  assert.deepEqual(notifikasi.map((n) => n.user_id), [6, 4]);
  assert.match(notifikasi[1].pesan, /meneruskan wewenang Kepala Kantor kepada Staf Akademik Staf Akademik Uji/);
});

test('notifikasi: pencabutan memberi tahu pengganti dan pengganti delegasi lanjutan', async () => {
  ulang();
  const induk = aktifkan({ peran: 'kakor', pemberi_id: 4, penerima_id: 5 });
  aktifkan({ peran: 'kakor', pemberi_id: 5, penerima_id: 6, induk_id: induk.id });
  await cabutDelegasi({ id: induk.id, aktor: aktor(4) });
  assert.deepEqual(notifikasi.map((n) => [n.user_id, n.judul]), [
    [5, 'Delegasi Plh. Kepala Kantor dicabut'],
    [6, 'Delegasi Plh. Kepala Kantor berhenti'],
  ]);
});

test('notifikasi: pejabat asli diberi tahu setiap kali pengganti memproses surat', async () => {
  ulang();
  const induk = aktifkan({ peran: 'kakor', pemberi_id: 4, penerima_id: 5 });
  const anak = aktifkan({ peran: 'kakor', pemberi_id: 5, penerima_id: 6, induk_id: induk.id });
  const plh = { id: 6, role: 'kakor', peranAsli: 'staf', nama: 'Staf Akademik Uji', delegasiId: anak.id };
  await beriTahuTindakanPengganti(conn, { aktor: plh, pengajuanId: 50, status: 'returned' });
  assert.equal(notifikasi.length, 1);
  assert.equal(notifikasi[0].user_id, 4); // pejabat asli di awal rantai, bukan pemberi perantara
  assert.equal(notifikasi[0].pengajuan_id, 50);
  assert.equal(notifikasi[0].pesan, 'Staf Akademik Staf Akademik Uji sebagai Plh. Kepala Kantor mengembalikan surat pengajuan PGJ-2026-00050.');

  await beriTahuTindakanPengganti(conn, { aktor: aktor(4), pengajuanId: 50, status: 'approved' }); // bukan pengganti
  assert.equal(notifikasi.length, 1);
});
