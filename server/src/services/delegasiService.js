// Delegasi wewenang sementara (masukan UAT 11 Desember 2026; migrasi 016; docs/alur-status.md, "Delegasi wewenang").
// Pejabat yang dinas luar atau cuti menunjuk bawahannya untuk sementara memproses antrean surat jabatannya, TANPA
// memberikan akunnya. Pengganti login dengan akunnya sendiri; saat ia bertindak pada surat yang menunggu jabatan
// yang diwakili, server memakai "aktor efektif" { id: akun pengganti, role: jabatan yang diwakili, delegasiId },
// sehingga rantai paraf, perpindahan status, dan penerbitan berjalan tanpa perubahan. Surat terbit tetap mencetak
// nama penanda tangan biasa (data Penanda Tangan). Keputusan pengguna 11 Desember 2026:
// - penerima harus berjabatan di bawah pemberi (TINGKAT); tidak ke jabatan setingkat atau di atasnya;
// - Kepala Seksi boleh ke Staf Akademik, dan semua jabatan boleh langsung ke Staf Akademik;
// - alasan wajib; satu jabatan boleh punya lebih dari satu delegasi aktif;
// - penerima yang juga berhalangan boleh meneruskan ke bawahannya; masa delegasi lanjutan harus di dalam masa
//   delegasi asal, dan ikut berakhir bila delegasi asal dicabut atau habis;
// - satu orang boleh memegang dua tahap pada surat yang sama (misalnya paraf sendiri lalu sebagai Plh.);
// - dibuat oleh pejabat itu sendiri, Dekan, atau admin akun (config/aksesAkunPejabat.js); admin tidak boleh
//   membuat delegasi yang penerimanya dirinya sendiri.
const db = require('../config/db');
const { LogAktivitas } = require('../models/logModel');
const { GalatAplikasi } = require('../utils/galat');
const { denganTransaksi } = require('../utils/transaksi');
const { STATUS_TUNGGU, PERAN_DARI_STATUS, NAMA_PERAN } = require('../utils/rantaiPersetujuan');
const { bolehKelolaAkunPejabat } = require('../config/aksesAkunPejabat');

// Urutan jabatan: angka lebih besar = lebih tinggi. Wakil Dekan I dan II setingkat.
const TINGKAT = { staf: 1, kasi: 2, kakor: 3, wadek1: 4, wadek2: 4, dekan: 5 };
// Jabatan yang wewenang persetujuannya bisa didelegasikan (punya status tunggu sendiri).
const PERAN_DELEGASI = Object.keys(STATUS_TUNGGU);
const NAMA_JABATAN = { staf: 'Staf Akademik', ...NAMA_PERAN };
const MASA_MAKS_HARI = 30;
const BATAS_RANTAI = 10;
const POLA_WAKTU = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?$/;

const bersihkan = (teks) => String(teks ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim();

// "2026-12-12T08:00" (waktu lokal) -> Date, atau null bila formatnya salah.
const keWaktu = (nilai) => {
  if (nilai instanceof Date) return Number.isNaN(nilai.getTime()) ? null : nilai;
  const teks = String(nilai ?? '').trim();
  if (!POLA_WAKTU.test(teks)) return null;
  const waktu = new Date(teks.replace(' ', 'T'));
  return Number.isNaN(waktu.getTime()) ? null : waktu;
};
const dua = (angka) => String(angka).padStart(2, '0');
const teksDb = (waktu) => `${waktu.getFullYear()}-${dua(waktu.getMonth() + 1)}-${dua(waktu.getDate())} ${dua(waktu.getHours())}:${dua(waktu.getMinutes())}:00`;
const teksTampil = (waktu) => `${dua(waktu.getDate())}/${dua(waktu.getMonth() + 1)}/${waktu.getFullYear()} ${dua(waktu.getHours())}:${dua(waktu.getMinutes())}`;

// Nama pelaku untuk log: "Kepala Kantor" atau "Kepala Seksi Umum & Akademik Budi sebagai Plh. Kepala Kantor".
const labelPelaku = (aktor) => (aktor?.delegasiId
  ? `${NAMA_JABATAN[aktor.peranAsli] || aktor.peranAsli}${aktor.nama ? ` ${aktor.nama}` : ''} sebagai Plh. ${NAMA_PERAN[aktor.role]}`
  : NAMA_PERAN[aktor?.role] || aktor?.role);

// Satu baris delegasi masih "berjalan" (belum dicabut dan belum lewat masa selesai), beserta seluruh delegasi asalnya.
// sekarang = true: juga harus sudah mulai (berlaku saat ini).
const SQL_BARIS = 'SELECT id, peran, pemberi_id, penerima_id, induk_id, mulai, selesai, dicabut_at FROM delegasi_wewenang WHERE id = ?';
const masihBerjalan = (baris, waktu, sekarang) => Boolean(baris) && !baris.dicabut_at
  && new Date(baris.selesai) > waktu && (!sekarang || new Date(baris.mulai) <= waktu);

// Notifikasi lonceng untuk pejabat dan staf (keputusan pengguna 12 Desember 2026), di tabel notifikasi yang sama
// dengan mahasiswa. pengajuanId diisi bila notifikasi tentang surat tertentu.
const beriTahu = (executor, userId, judul, pesan, pengajuanId = null) => executor.query(
  'INSERT INTO notifikasi (user_id, pengajuan_id, judul, pesan) VALUES (?, ?, ?, ?)',
  [userId, pengajuanId, judul, pesan]
);

// Baris delegasi paling awal dalam rantai (pejabat asli = pemberi_id-nya).
const delegasiAsal = async (executor, id) => {
  let [[baris]] = await executor.query(SQL_BARIS, [id]);
  for (let langkah = 0; baris?.induk_id && langkah < BATAS_RANTAI; langkah += 1) {
    [[baris]] = await executor.query(SQL_BARIS, [baris.induk_id]);
  }
  return baris || null;
};

const rantaiBerjalan = async (executor, baris, { sekarang = true, waktu = new Date() } = {}) => {
  let saatIni = baris;
  for (let langkah = 0; langkah < BATAS_RANTAI; langkah += 1) {
    if (!masihBerjalan(saatIni, waktu, sekarang)) return false;
    if (!saatIni.induk_id) return true;
    const [[induk]] = await executor.query(SQL_BARIS, [saatIni.induk_id]);
    saatIni = induk;
  }
  return false;
};

// Delegasi yang berlaku SAAT INI untuk akun penerima: [{ id, peran }]. Satu baris per jabatan.
const delegasiAktif = async (userId, executor = db) => {
  const [rows] = await executor.query(
    `SELECT id, peran, pemberi_id, penerima_id, induk_id, mulai, selesai, dicabut_at FROM delegasi_wewenang
     WHERE penerima_id = ? AND dicabut_at IS NULL AND mulai <= NOW() AND selesai > NOW()
     ORDER BY id`,
    [userId]
  );
  const hasil = [];
  for (const baris of rows || []) {
    if (!PERAN_DELEGASI.includes(baris?.peran) || hasil.some((d) => d.peran === baris.peran)) continue;
    if (await rantaiBerjalan(executor, baris)) hasil.push({ id: baris.id, peran: baris.peran });
  }
  return hasil;
};

// Aktor efektif untuk tindakan pada satu pengajuan. Bila surat menunggu jabatan akun ini sendiri, aktor tidak
// berubah. Bila surat menunggu jabatan yang sedang didelegasikan kepada akun ini, aktor bertindak sebagai jabatan
// itu: role = jabatan yang diwakili, peranAsli = jabatan akun, delegasiId = delegasi yang dipakai.
// Selain itu aktor dikembalikan apa adanya, dan pemeriksaan lama yang menolaknya.
const aktorEfektif = async (executor, pengajuanId, aktor) => {
  const [[pengajuan]] = await executor.query('SELECT status FROM pengajuan WHERE id = ?', [pengajuanId]);
  if (!pengajuan || STATUS_TUNGGU[aktor.role] === pengajuan.status) return aktor;
  const peran = PERAN_DARI_STATUS[pengajuan.status];
  if (!peran) return aktor;
  const delegasi = (await delegasiAktif(aktor.id, executor)).find((d) => d.peran === peran);
  if (!delegasi) return aktor;
  return { ...aktor, role: peran, peranAsli: aktor.role, delegasiId: delegasi.id };
};

const muatAkun = async (executor, id) => {
  const [[akun]] = await executor.query('SELECT id, nama, role, is_active FROM users WHERE id = ?', [id]);
  return akun || null;
};

const pastikanBawahan = (penerima, tingkatPemberi, labelPemberi) => {
  if (!penerima || Number(penerima.is_active) !== 1 || !TINGKAT[penerima.role]) {
    throw new GalatAplikasi('Pilih pengganti dari akun pejabat atau Staf Akademik yang aktif.', 400);
  }
  if (TINGKAT[penerima.role] >= tingkatPemberi) {
    throw new GalatAplikasi(`Pengganti harus berjabatan di bawah ${labelPemberi}. Wewenang tidak boleh didelegasikan ke jabatan setingkat atau di atasnya.`, 400);
  }
};

// Membuat delegasi. data = { peran?, pemberi_id?, induk_id?, penerima_id, alasan, mulai, selesai }.
// - induk_id: meneruskan delegasi yang diterima akun ini (delegasi lanjutan);
// - tanpa induk_id: peran = jabatan akun ini sendiri, atau (Dekan/admin) jabatan lain dengan pemberi_id pejabatnya.
const buatDelegasi = async ({ data = {}, aktor, ipAddress }) => {
  const alasan = bersihkan(data.alasan);
  if (alasan.length < 5 || alasan.length > 255) {
    throw new GalatAplikasi('Alasan delegasi wajib diisi (5 sampai 255 karakter), misalnya dinas luar atau cuti.', 400);
  }
  const mulai = keWaktu(data.mulai);
  const selesai = keWaktu(data.selesai);
  const sekarang = new Date();
  const awalHariIni = new Date(sekarang.getFullYear(), sekarang.getMonth(), sekarang.getDate());
  if (!mulai || !selesai) throw new GalatAplikasi('Isi tanggal dan jam mulai serta selesai delegasi.', 400);
  if (selesai <= mulai) throw new GalatAplikasi('Waktu selesai harus setelah waktu mulai.', 400);
  if (mulai < awalHariIni) throw new GalatAplikasi('Waktu mulai tidak boleh sebelum hari ini.', 400);
  if (selesai <= sekarang) throw new GalatAplikasi('Waktu selesai sudah lewat.', 400);
  if (selesai - mulai > MASA_MAKS_HARI * 24 * 60 * 60 * 1000) {
    throw new GalatAplikasi(`Masa delegasi paling lama ${MASA_MAKS_HARI} hari. Bila perlu lebih, buat delegasi baru setelahnya.`, 400);
  }
  const penerimaId = Number(data.penerima_id);
  if (!Number.isInteger(penerimaId) || penerimaId <= 0) throw new GalatAplikasi('Pilih pengganti.', 400);

  return denganTransaksi(async (conn) => {
    let peran;
    let pemberi;
    let indukId = null;
    let tingkatPemberi;
    let labelPemberi;

    if (data.induk_id) {
      const [[induk]] = await conn.query(`${SQL_BARIS} FOR UPDATE`, [Number(data.induk_id)]);
      if (!induk || Number(induk.penerima_id) !== Number(aktor.id)) {
        throw new GalatAplikasi('Anda hanya dapat meneruskan delegasi yang Anda terima.', 403);
      }
      if (!(await rantaiBerjalan(conn, induk, { sekarang: false, waktu: sekarang }))) {
        throw new GalatAplikasi('Delegasi asal sudah berakhir atau dicabut, sehingga tidak bisa diteruskan.', 409);
      }
      if (mulai < new Date(induk.mulai) || selesai > new Date(induk.selesai)) {
        throw new GalatAplikasi(`Masa delegasi lanjutan harus di dalam masa delegasi asal (${teksTampil(new Date(induk.mulai))} s.d. ${teksTampil(new Date(induk.selesai))}).`, 400);
      }
      peran = induk.peran;
      indukId = induk.id;
      pemberi = await muatAkun(conn, aktor.id);
      tingkatPemberi = TINGKAT[pemberi?.role] || 0;
      labelPemberi = `jabatan Anda (${NAMA_JABATAN[pemberi?.role] || '-'})`;
    } else {
      peran = String(data.peran || aktor.role);
      if (!PERAN_DELEGASI.includes(peran)) throw new GalatAplikasi('Pilih jabatan yang wewenangnya didelegasikan.', 400);
      if (peran === aktor.role) {
        pemberi = await muatAkun(conn, aktor.id);
      } else if (bolehKelolaAkunPejabat(aktor.role)) {
        // Admin bukan Dekan tidak menyentuh apa pun milik Dekan (batasan UAT 11 Desember 2026; temuan uji keamanan
        // 12 Desember 2026: tanpa ini admin bisa memberi orang lain wewenang tanda tangan Dekan).
        if (peran === 'dekan' && aktor.role !== 'dekan') {
          throw new GalatAplikasi('Hanya Dekan yang dapat mendelegasikan wewenang Dekan.', 403);
        }
        pemberi = await muatAkun(conn, Number(data.pemberi_id));
        if (!pemberi || pemberi.role !== peran || Number(pemberi.is_active) !== 1) {
          throw new GalatAplikasi(`Pilih akun ${NAMA_PERAN[peran]} yang aktif sebagai pemberi delegasi.`, 400);
        }
        if (aktor.role !== 'dekan' && penerimaId === Number(aktor.id)) {
          throw new GalatAplikasi('Admin tidak dapat membuat delegasi yang penerimanya dirinya sendiri. Minta pejabat yang bersangkutan atau Dekan membuatnya.', 403);
        }
      } else {
        throw new GalatAplikasi('Anda hanya dapat mendelegasikan wewenang jabatan Anda sendiri.', 403);
      }
      tingkatPemberi = TINGKAT[peran];
      labelPemberi = NAMA_PERAN[peran];
    }

    const penerima = await muatAkun(conn, penerimaId);
    if (penerima && Number(penerima.id) === Number(pemberi?.id)) throw new GalatAplikasi('Pengganti tidak boleh pemberi delegasi itu sendiri.', 400);
    pastikanBawahan(penerima, tingkatPemberi, labelPemberi);

    const [hasil] = await conn.query(
      `INSERT INTO delegasi_wewenang (peran, pemberi_id, penerima_id, induk_id, alasan, mulai, selesai, dibuat_oleh)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [peran, pemberi.id, penerima.id, indukId, alasan, teksDb(mulai), teksDb(selesai), aktor.id]
    );
    const masa = `${teksTampil(mulai)} s.d. ${teksTampil(selesai)}`;
    const pembuat = `${NAMA_JABATAN[aktor.role] || aktor.role}${aktor.nama ? ` ${aktor.nama}` : ''}`;
    await beriTahu(conn, penerima.id, `Anda ditunjuk sebagai Plh. ${NAMA_PERAN[peran]}`,
      `${NAMA_JABATAN[pemberi.role]} ${pemberi.nama} mendelegasikan wewenang ${NAMA_PERAN[peran]} kepada Anda, ${masa}. Alasan: ${alasan}. Selama masa itu surat jabatan tersebut tampil di antrean Anda.`);
    // Pejabat asli diberi tahu bila delegasi dibuatkan orang lain (Dekan/admin) atau diteruskan pengganti.
    const asal = indukId ? await delegasiAsal(conn, indukId) : { pemberi_id: pemberi.id };
    const pejabatAsli = Number(asal?.pemberi_id) || null;
    if (pejabatAsli && pejabatAsli !== Number(aktor.id)) {
      await beriTahu(conn, pejabatAsli, `Wewenang ${NAMA_PERAN[peran]} didelegasikan`,
        `${pembuat} ${indukId ? 'meneruskan' : 'mendelegasikan'} wewenang ${NAMA_PERAN[peran]} kepada ${NAMA_JABATAN[penerima.role]} ${penerima.nama}, ${masa}. Alasan: ${alasan}.`);
    }
    const oleh = Number(aktor.id) === Number(pemberi.id) ? '' : `; dibuat oleh ${NAMA_JABATAN[aktor.role] || aktor.role}${aktor.nama ? ` ${aktor.nama}` : ''}`;
    await LogAktivitas.create({
      userId: aktor.id,
      action: 'buat_delegasi',
      description: `${indukId ? 'Meneruskan' : 'Mendelegasikan'} wewenang ${NAMA_PERAN[peran]} dari ${NAMA_JABATAN[pemberi.role]} ${pemberi.nama} kepada ${NAMA_JABATAN[penerima.role]} ${penerima.nama} (ID delegasi ${hasil.insertId}), ${teksTampil(mulai)} s.d. ${teksTampil(selesai)}; alasan: ${alasan}${oleh}`,
      ipAddress,
    }, conn);
    return {
      delegasi: {
        id: hasil.insertId, peran, pemberi_id: pemberi.id, penerima_id: penerima.id, induk_id: indukId, alasan,
        mulai: teksDb(mulai), selesai: teksDb(selesai),
      },
    };
  });
};

// Boleh mencabut: pemberi, pembuat, pejabat asli jabatan itu, Dekan, atau admin akun.
const bolehCabut = (baris, aktor) => Number(baris.pemberi_id) === Number(aktor.id)
  || Number(baris.dibuat_oleh) === Number(aktor.id)
  || baris.peran === aktor.role
  || (bolehKelolaAkunPejabat(aktor.role) && baris.peran !== 'dekan'); // delegasi Dekan: hanya Dekan atau pemberi/pembuatnya

// Mencabut lebih awal. Delegasi lanjutan dari delegasi ini ikut tidak berlaku (rantaiBerjalan).
const cabutDelegasi = async ({ id, aktor, ipAddress }) => denganTransaksi(async (conn) => {
  const [[baris]] = await conn.query(
    `SELECT d.id, d.peran, d.pemberi_id, d.penerima_id, d.dibuat_oleh, d.selesai, d.dicabut_at, u.nama AS penerima_nama
     FROM delegasi_wewenang d JOIN users u ON u.id = d.penerima_id WHERE d.id = ? FOR UPDATE`,
    [id]
  );
  if (!baris) throw new GalatAplikasi('Delegasi tidak ditemukan', 404);
  if (!bolehCabut(baris, aktor)) throw new GalatAplikasi('Anda tidak berhak mencabut delegasi ini', 403);
  if (baris.dicabut_at) throw new GalatAplikasi('Delegasi ini sudah dicabut', 409);
  if (new Date(baris.selesai) <= new Date()) throw new GalatAplikasi('Delegasi ini sudah berakhir', 409);
  await conn.query('UPDATE delegasi_wewenang SET dicabut_at = NOW(), dicabut_oleh = ? WHERE id = ?', [aktor.id, id]);
  await beriTahu(conn, baris.penerima_id, `Delegasi Plh. ${NAMA_PERAN[baris.peran]} dicabut`,
    `Wewenang ${NAMA_PERAN[baris.peran]} yang didelegasikan kepada Anda dicabut oleh ${NAMA_JABATAN[aktor.role] || aktor.role}${aktor.nama ? ` ${aktor.nama}` : ''}. Surat jabatan itu tidak lagi tampil di antrean Anda.`);
  // Delegasi lanjutan yang masih berjalan ikut berhenti; penerimanya diberi tahu.
  let induk = [baris.id];
  for (let langkah = 0; induk.length && langkah < BATAS_RANTAI; langkah += 1) {
    const [anak] = await conn.query(
      'SELECT id, penerima_id FROM delegasi_wewenang WHERE induk_id IN (?) AND dicabut_at IS NULL AND selesai > NOW()',
      [induk]
    );
    for (const d of anak) {
      await beriTahu(conn, d.penerima_id, `Delegasi Plh. ${NAMA_PERAN[baris.peran]} berhenti`,
        `Delegasi asal wewenang ${NAMA_PERAN[baris.peran]} dicabut, sehingga delegasi lanjutan kepada Anda ikut berhenti.`);
    }
    induk = anak.map((d) => d.id);
  }
  await LogAktivitas.create({
    userId: aktor.id,
    action: 'cabut_delegasi',
    description: `Mencabut delegasi wewenang ${NAMA_PERAN[baris.peran]} kepada ${baris.penerima_nama} (ID delegasi ${baris.id})`,
    ipAddress,
  }, conn);
  return { id: baris.id, dicabut: true };
});

// Dipanggil penerbitanService.catatPersetujuan saat pengganti memaraf, menyetujui, mengembalikan, atau menolak:
// pejabat asli jabatan itu diberi tahu suratnya diproses Plh.
const KATA_TINDAKAN = { approved: 'menyetujui', returned: 'mengembalikan', rejected: 'menolak' };
const beriTahuTindakanPengganti = async (conn, { aktor, pengajuanId, status }) => {
  if (!aktor?.delegasiId) return;
  const asal = await delegasiAsal(conn, aktor.delegasiId);
  const pejabatAsli = Number(asal?.pemberi_id) || null;
  if (!pejabatAsli || pejabatAsli === Number(aktor.id)) return;
  const [[pengajuan]] = await conn.query('SELECT no_referensi FROM pengajuan WHERE id = ?', [pengajuanId]);
  await beriTahu(conn, pejabatAsli, `Surat diproses Plh. ${NAMA_PERAN[aktor.role]}`,
    `${labelPelaku(aktor)} ${KATA_TINDAKAN[status] || 'memproses'} surat pengajuan ${pengajuan?.no_referensi || pengajuanId}.`, pengajuanId);
};

// Daftar delegasi untuk halaman Delegasi Wewenang. Dekan dan admin melihat semua (200 terbaru); akun lain melihat
// delegasi yang ia berikan, terima, buat, atau yang menyangkut jabatannya sendiri.
const daftarDelegasi = async (aktor) => {
  const semua = bolehKelolaAkunPejabat(aktor.role);
  const [rows] = await db.query(
    `SELECT d.id, d.peran, d.pemberi_id, d.penerima_id, d.induk_id, d.alasan, d.mulai, d.selesai, d.dibuat_oleh,
       d.dicabut_at, d.created_at,
       pb.nama AS pemberi_nama, pb.role AS pemberi_role, pn.nama AS penerima_nama, pn.role AS penerima_role,
       bo.nama AS pembuat_nama
     FROM delegasi_wewenang d
     JOIN users pb ON pb.id = d.pemberi_id
     JOIN users pn ON pn.id = d.penerima_id
     JOIN users bo ON bo.id = d.dibuat_oleh
     ${semua ? '' : 'WHERE d.pemberi_id = ? OR d.penerima_id = ? OR d.dibuat_oleh = ? OR d.peran = ?'}
     ORDER BY d.created_at DESC, d.id DESC
     LIMIT 200`,
    semua ? [] : [aktor.id, aktor.id, aktor.id, aktor.role]
  );
  const waktu = new Date();
  const delegasi = [];
  for (const baris of rows) {
    let status = 'aktif';
    if (baris.dicabut_at) status = 'dicabut';
    else if (new Date(baris.selesai) <= waktu) status = 'berakhir';
    else if (baris.induk_id && !(await rantaiBerjalan(db, baris, { sekarang: false, waktu }))) status = 'tidak_berlaku';
    else if (new Date(baris.mulai) > waktu) status = 'terjadwal';
    const berjalan = status === 'aktif' || status === 'terjadwal';
    delegasi.push({
      ...baris,
      status,
      bisa_dicabut: berjalan && bolehCabut(baris, aktor),
      bisa_diteruskan: berjalan && Number(baris.penerima_id) === Number(aktor.id) && (TINGKAT[aktor.role] || 0) > 1,
    });
  }
  return {
    delegasi,
    tingkat: TINGKAT,
    masa_maks_hari: MASA_MAKS_HARI,
    hak: {
      jabatan_sendiri: PERAN_DELEGASI.includes(aktor.role) ? aktor.role : null,
      atas_nama_pejabat_lain: semua,
      admin_bukan_dekan: semua && aktor.role !== 'dekan',
    },
  };
};

// Akun aktif yang bisa dipilih sebagai pemberi atau pengganti (tanpa NIP dan email). Server tetap memeriksa
// aturan jabatan saat delegasi dibuat.
const daftarPengguna = async () => {
  const [rows] = await db.query(
    `SELECT id, nama, role FROM users WHERE is_active = 1 AND role IN (?)
     ORDER BY FIELD(role, 'dekan', 'wadek1', 'wadek2', 'kakor', 'kasi', 'staf'), nama`,
    [Object.keys(TINGKAT)]
  );
  return rows;
};

module.exports = {
  TINGKAT, PERAN_DELEGASI, MASA_MAKS_HARI,
  labelPelaku, delegasiAktif, aktorEfektif, buatDelegasi, cabutDelegasi, daftarDelegasi, daftarPengguna, beriTahuTindakanPengganti,
};
