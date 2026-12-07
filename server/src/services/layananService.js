// Kelola jenis layanan, syarat dokumen, dan template surat oleh Staf Akademik (#79).
// Aturan penting:
// - Layanan yang sudah punya pengajuan tidak boleh dihapus (pengajuan ikut terhapus karena ON DELETE CASCADE);
//   nonaktifkan saja.
// - Syarat yang sudah dipakai berkas pengajuan tidak boleh dihapus (berkas mahasiswa ikut terhapus).
const db = require('../config/db');
const { LogAktivitas } = require('../models/logModel');
const { denganTransaksi } = require('../utils/transaksi');
const { GalatAplikasi } = require('../utils/galat');
const {
  KEPALA_SURAT, KAKI_SURAT, isiBawaan, variabelTidakDikenal, variabelLayananLain, contohIsianLayanan, isiVariabel,
  nilaiPenandaTangan, penandaIsiStaf, LAYANAN_TANPA_NOMOR, formatTanggalIndonesia,
} = require('../utils/templateSurat');
const { validasiFormatNomor, bentukNomor } = require('../utils/nomorSurat');
const { semesterAkademik } = require('../utils/semester');
const { buatPdfSurat } = require('./pdfService');

const POLA_KODE = /^[A-Z0-9-]{2,20}$/;
const TIPE_FILE = 'pdf,jpg,png';
const SYARAT_MAKS = 15;

const teks = (nilai) => (typeof nilai === 'string' ? nilai.trim() : '');

const validasiLayanan = (input) => {
  const kode = teks(input.kode_layanan).toUpperCase();
  const nama = teks(input.nama_layanan);
  const deskripsi = teks(input.deskripsi);
  if (!POLA_KODE.test(kode)) {
    throw new GalatAplikasi('Kode layanan 2–20 karakter, hanya huruf besar, angka, dan tanda hubung. Contoh: AKTIF-PRIBADI', 400);
  }
  if (nama.length < 3 || nama.length > 100) throw new GalatAplikasi('Nama layanan wajib diisi (3–100 karakter)', 400);
  if (deskripsi.length > 1000) throw new GalatAplikasi('Deskripsi maksimal 1000 karakter', 400);

  if (!Array.isArray(input.syarat)) throw new GalatAplikasi('Format daftar syarat tidak valid', 400);
  if (input.syarat.length > SYARAT_MAKS) throw new GalatAplikasi(`Syarat dokumen maksimal ${SYARAT_MAKS}`, 400);
  const syarat = input.syarat.map((item) => ({
    id: item?.id ? Number(item.id) : null,
    nama_syarat: teks(item?.nama_syarat),
    is_required: item?.is_required ? 1 : 0,
  }));
  const kosong = syarat.find((s) => s.nama_syarat.length < 3 || s.nama_syarat.length > 150);
  if (kosong) throw new GalatAplikasi('Nama setiap dokumen persyaratan wajib diisi (3–150 karakter)', 400);
  const nama2 = syarat.map((s) => s.nama_syarat.toLowerCase());
  if (new Set(nama2).size !== nama2.length) throw new GalatAplikasi('Ada nama dokumen persyaratan yang sama. Gunakan nama yang berbeda', 400);

  return { kode, nama, deskripsi, syarat };
};

const pastikanKodeUnik = async (conn, kode, kecualiId = 0) => {
  const [rows] = await conn.query('SELECT id FROM jenis_layanan WHERE kode_layanan = ? AND id <> ?', [kode, kecualiId]);
  if (rows.length > 0) throw new GalatAplikasi(`Kode layanan ${kode} sudah dipakai layanan lain`, 409);
};

const log = (conn, aktor, action, description) => LogAktivitas.create({
  userId: aktor.id, action, description, ipAddress: aktor.ip,
}, conn);

// Membuat layanan baru beserta syarat dan template bawaan. Layanan baru dibuat NONAKTIF dan template-nya
// ditandai belum diatur (migrasi 012); layanan baru bisa diaktifkan setelah staf menyimpan template-nya.
const buatLayanan = (input, aktor) => {
  const data = validasiLayanan(input);
  return denganTransaksi(async (conn) => {
    await pastikanKodeUnik(conn, data.kode);
    const [hasil] = await conn.query(
      'INSERT INTO jenis_layanan (kode_layanan, nama_layanan, deskripsi, is_active) VALUES (?, ?, ?, 0)',
      [data.kode, data.nama, data.deskripsi || null]
    );
    const id = hasil.insertId;
    for (const s of data.syarat) {
      await conn.query(
        'INSERT INTO syarat_layanan (jenis_layanan_id, nama_syarat, tipe_file, is_required) VALUES (?, ?, ?, ?)',
        [id, s.nama_syarat, TIPE_FILE, s.is_required]
      );
    }
    await conn.query(
      'INSERT INTO template_surat (jenis_layanan_id, header_surat, body_template, footer_surat, is_diatur) VALUES (?, ?, ?, ?, 0)',
      [id, KEPALA_SURAT, isiBawaan(data.nama), KAKI_SURAT]
    );
    await log(conn, aktor, 'tambah_layanan', `Menambah layanan ${data.kode} (${data.nama}); nonaktif sampai template diatur`);
    return { id, is_active: false };
  });
};

// Mengubah layanan dan menyamakan daftar syarat: syarat dengan id diubah, tanpa id ditambah,
// yang tidak dikirim lagi dihapus (bila belum dipakai berkas pengajuan).
const ubahLayanan = (id, input, aktor) => {
  const data = validasiLayanan(input);
  return denganTransaksi(async (conn) => {
    const [[lama]] = await conn.query('SELECT id FROM jenis_layanan WHERE id = ? FOR UPDATE', [id]);
    if (!lama) throw new GalatAplikasi('Layanan tidak ditemukan', 404);
    await pastikanKodeUnik(conn, data.kode, id);
    await conn.query(
      'UPDATE jenis_layanan SET kode_layanan = ?, nama_layanan = ?, deskripsi = ? WHERE id = ?',
      [data.kode, data.nama, data.deskripsi || null, id]
    );

    const [syaratAda] = await conn.query(
      `SELECT s.id, s.nama_syarat, (SELECT COUNT(*) FROM berkas_pengajuan b WHERE b.syarat_layanan_id = s.id) AS dipakai
       FROM syarat_layanan s WHERE s.jenis_layanan_id = ?`,
      [id]
    );
    const idAda = new Map(syaratAda.map((s) => [s.id, s]));
    const idDikirim = new Set(data.syarat.filter((s) => s.id).map((s) => s.id));
    if ([...idDikirim].some((sid) => !idAda.has(sid))) throw new GalatAplikasi('Ada syarat yang bukan milik layanan ini', 400);

    const dihapus = syaratAda.filter((s) => !idDikirim.has(s.id));
    const terpakai = dihapus.filter((s) => s.dipakai > 0);
    if (terpakai.length > 0) {
      throw new GalatAplikasi(
        `Syarat berikut sudah dipakai berkas pengajuan dan tidak bisa dihapus: ${terpakai.map((s) => s.nama_syarat).join(', ')}. Ubah namanya atau jadikan tidak wajib.`,
        409
      );
    }
    for (const s of dihapus) await conn.query('DELETE FROM syarat_layanan WHERE id = ?', [s.id]);
    for (const s of data.syarat) {
      if (s.id) {
        await conn.query('UPDATE syarat_layanan SET nama_syarat = ?, is_required = ? WHERE id = ?', [s.nama_syarat, s.is_required, s.id]);
      } else {
        await conn.query(
          'INSERT INTO syarat_layanan (jenis_layanan_id, nama_syarat, tipe_file, is_required) VALUES (?, ?, ?, ?)',
          [id, s.nama_syarat, TIPE_FILE, s.is_required]
        );
      }
    }
    await log(conn, aktor, 'ubah_layanan', `Mengubah layanan ${data.kode} (${data.nama})`);
    return { id };
  });
};

const ubahStatusLayanan = (id, aktif, aktor) => denganTransaksi(async (conn) => {
  const [[layanan]] = await conn.query(
    `SELECT j.id, t.is_diatur FROM jenis_layanan j LEFT JOIN template_surat t ON t.jenis_layanan_id = j.id
     WHERE j.id = ? FOR UPDATE`,
    [id]
  );
  if (!layanan) throw new GalatAplikasi('Layanan tidak ditemukan', 404);
  // Layanan tanpa template, atau dengan template bawaan yang belum disimpan staf, tidak boleh menerima pengajuan.
  if (aktif && Number(layanan.is_diatur ?? 0) !== 1) {
    throw new GalatAplikasi('Atur dan simpan template surat layanan ini lebih dulu di tab Template Surat, baru layanan bisa diaktifkan', 409);
  }
  await conn.query('UPDATE jenis_layanan SET is_active = ? WHERE id = ?', [aktif ? 1 : 0, id]);
  await log(conn, aktor, 'ubah_status_layanan', `Layanan #${id} ${aktif ? 'diaktifkan' : 'dinonaktifkan'}`);
  return { id, is_active: Boolean(aktif) };
});

const hapusLayanan = (id, aktor) => denganTransaksi(async (conn) => {
  const [[layanan]] = await conn.query('SELECT id, kode_layanan FROM jenis_layanan WHERE id = ? FOR UPDATE', [id]);
  if (!layanan) throw new GalatAplikasi('Layanan tidak ditemukan', 404);
  const [[{ jumlah }]] = await conn.query('SELECT COUNT(*) AS jumlah FROM pengajuan WHERE jenis_layanan_id = ?', [id]);
  if (jumlah > 0) {
    throw new GalatAplikasi(`Layanan ini sudah punya ${jumlah} pengajuan dan tidak bisa dihapus. Nonaktifkan saja agar tidak menerima pengajuan baru.`, 409);
  }
  await conn.query('DELETE FROM jenis_layanan WHERE id = ?', [id]);
  await log(conn, aktor, 'hapus_layanan', `Menghapus layanan ${layanan.kode_layanan}`);
  return { id };
});

// Pemeriksaan teks template yang sama untuk simpan dan pratinjau: panjang dan variabel yang dikenal.
const validasiTeksTemplate = (header, body, footer) => {
  if (body.length > 20000 || header.length > 2000 || footer.length > 2000) {
    throw new GalatAplikasi('Template terlalu panjang (isi maks. 20.000 karakter, kepala dan kaki maks. 2.000)', 400);
  }
  const asing = variabelTidakDikenal(`${header}\n${body}\n${footer}`);
  if (asing.length > 0) {
    throw new GalatAplikasi(`Variabel tidak dikenal: ${asing.map((v) => `{{${v}}}`).join(', ')}. Gunakan variabel yang tersedia`, 400);
  }
};

// Pemeriksaan yang bergantung pada layanan (keputusan 7 Desember 2026):
// - isian milik layanan lain selalu kosong di surat ini, jadi ditolak;
// - template yang memakai {{no_surat}} wajib punya format nomor, kecuali layanan yang memang tanpa nomor.
const validasiTeksLayanan = (kode, semuaTeks, formatNomor) => {
  const lain = variabelLayananLain(kode, semuaTeks);
  if (lain.length > 0) {
    throw new GalatAplikasi(`Variabel ${lain.map((v) => `{{${v}}}`).join(', ')} milik isian layanan lain dan tidak terisi di surat ini. Hapus variabel itu`, 400);
  }
  if (/\{\{\s*no_surat\s*\}\}/.test(semuaTeks) && !formatNomor && !LAYANAN_TANPA_NOMOR.includes(kode)) {
    throw new GalatAplikasi('Template memakai {{no_surat}}, jadi format nomor surat wajib diisi', 400);
  }
};

const simpanTemplate = (id, input, aktor) => {
  const header = teks(input.header_surat);
  const body = teks(input.body_template);
  const footer = teks(input.footer_surat);
  // Template baru boleh disimpan setelah semua bagiannya lengkap (keputusan pengguna, 7 Desember 2026):
  // kepala, isi, kaki, dan penanda tangan. Format nomor tetap boleh kosong karena ada surat tanpa nomor,
  // dan tulisan "a.n." boleh kosong bila pejabat menandatangani langsung.
  const idPejabat = input.penandatangan?.penanda_tangan_id;
  const kurang = [
    !header && 'kepala surat',
    !body && 'isi surat',
    !footer && 'kaki surat',
    (idPejabat === undefined || idPejabat === null || idPejabat === '') && 'penanda tangan surat',
  ].filter(Boolean);
  if (kurang.length > 0) throw new GalatAplikasi(`Template belum lengkap. Lengkapi dulu: ${kurang.join(', ')}`, 400);
  validasiTeksTemplate(header, body, footer);
  const formatNomor = validasiFormatNomor(input.format_nomor);
  const penunjukan = validasiPenunjukan(input.penandatangan);
  return denganTransaksi(async (conn) => {
    const [[layanan]] = await conn.query('SELECT kode_layanan FROM jenis_layanan WHERE id = ?', [id]);
    if (!layanan) throw new GalatAplikasi('Layanan tidak ditemukan', 404);
    validasiTeksLayanan(layanan.kode_layanan, `${header}\n${body}\n${footer}`, formatNomor);
    // Nomor urut terpisah per layanan (migrasi 011): dua layanan dengan format sama akan menghasilkan nomor kembar.
    if (formatNomor) {
      const [[kembar]] = await conn.query(
        `SELECT j.nama_layanan FROM template_surat t JOIN jenis_layanan j ON j.id = t.jenis_layanan_id
         WHERE t.format_nomor = ? AND t.jenis_layanan_id <> ? LIMIT 1`,
        [formatNomor, id]
      );
      if (kembar) {
        throw new GalatAplikasi(`Format nomor surat sama dengan layanan ${kembar.nama_layanan}. Karena nomor urut dihitung per layanan, gunakan format yang berbeda agar nomor surat tidak kembar`, 409);
      }
    }
    await conn.query(
      `INSERT INTO template_surat (jenis_layanan_id, header_surat, body_template, footer_surat, format_nomor, is_diatur) VALUES (?, ?, ?, ?, ?, 1)
       ON DUPLICATE KEY UPDATE header_surat = VALUES(header_surat), body_template = VALUES(body_template),
         footer_surat = VALUES(footer_surat), format_nomor = VALUES(format_nomor), is_diatur = 1`,
      [id, header || null, body, footer || null, formatNomor]
    );
    await log(conn, aktor, 'ubah_template', `Mengubah template surat layanan ${layanan.kode_layanan}`);
    await simpanPenunjukan(conn, id, layanan.kode_layanan, penunjukan, aktor);
    return { id };
  });
};

// Penunjukan penanda tangan per layanan (docs/alur-status.md "Penandatangan per jenis surat"):
// pejabat (penanda_tangan_id, boleh kosong), tulisan "a.n." (boleh kosong), dan jenis tanda tangan.
const JENIS_TTD = ['menandatangani', 'mengetahui'];
const validasiPenunjukan = (input) => {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new GalatAplikasi('Format penanda tangan tidak valid', 400);
  const idPejabat = input.penanda_tangan_id === null || input.penanda_tangan_id === '' ? null : Number(input.penanda_tangan_id);
  if (idPejabat !== null && (!Number.isInteger(idPejabat) || idPejabat <= 0)) throw new GalatAplikasi('Penanda tangan tidak valid', 400);
  const atasNama = teks(input.atas_nama);
  if (atasNama.length > 150) throw new GalatAplikasi('Tulisan "atas nama" maksimal 150 karakter', 400);
  const jenisTtd = input.jenis_ttd || 'menandatangani';
  if (!JENIS_TTD.includes(jenisTtd)) throw new GalatAplikasi('Jenis tanda tangan harus Menandatangani atau Mengetahui', 400);
  return { idPejabat, atasNama: atasNama || null, jenisTtd };
};

// Draf yang sudah disimpan tetap memakai salinan penanda tangan lamanya sampai disimpan ulang (surat_resmi.penanda_tangan).
const simpanPenunjukan = async (conn, id, kode, { idPejabat, atasNama, jenisTtd }, aktor) => {
  let pejabat = null;
  if (idPejabat !== null) {
    [[pejabat]] = await conn.query('SELECT id, jabatan, peran FROM penanda_tangan WHERE id = ? AND is_active = 1', [idPejabat]);
    if (!pejabat) throw new GalatAplikasi('Penanda tangan tidak ditemukan atau sudah nonaktif', 404);
    if (!pejabat.peran) {
      throw new GalatAplikasi(`Penanda tangan ${pejabat.jabatan} belum punya peran persetujuan, sehingga surat tidak bisa diteruskan. Pilih penanda tangan lain`, 400);
    }
  }
  await conn.query(
    'UPDATE jenis_layanan SET penanda_tangan_id = ?, atas_nama = ?, jenis_ttd = ? WHERE id = ?',
    [idPejabat, atasNama, jenisTtd, id]
  );
  await log(conn, aktor, 'ubah_penanda_tangan', `Penanda tangan layanan ${kode}: ${pejabat ? pejabat.jabatan : 'belum ditunjuk'}${atasNama ? ` (${atasNama})` : ''}, ${jenisTtd}`);
};

// Nomor urut surat terakhir tahun berjalan untuk setiap layanan (migrasi 011: satu urutan per jenis layanan).
// Hasil: { tahun, per_layanan: Map(jenis_layanan_id -> nomor_terakhir) }. Surat berikutnya memakai nomor ini + 1.
const ambilNomorUrut = async (executor) => {
  const tahun = new Date().getFullYear();
  const [rows] = await executor.query('SELECT jenis_layanan_id, nomor_terakhir FROM nomor_urut_layanan WHERE tahun = ?', [tahun]);
  return { tahun, per_layanan: new Map(rows.map((row) => [row.jenis_layanan_id, row.nomor_terakhir])) };
};

// Staf mengatur nomor urut terakhir satu layanan pada tahun berjalan, misalnya agar melanjutkan nomor dari
// buku agenda manual.
const aturNomorUrut = (id, input, aktor) => {
  const nomor = Number(input.nomor_terakhir);
  if (input.nomor_terakhir === '' || !Number.isInteger(nomor) || nomor < 0 || nomor > 999999) {
    throw new GalatAplikasi('Nomor urut terakhir harus bilangan bulat 0 sampai 999999', 400);
  }
  return denganTransaksi(async (conn) => {
    const [[layanan]] = await conn.query('SELECT kode_layanan FROM jenis_layanan WHERE id = ?', [id]);
    if (!layanan) throw new GalatAplikasi('Layanan tidak ditemukan', 404);
    const tahun = new Date().getFullYear();
    const [[lama]] = await conn.query(
      'SELECT nomor_terakhir FROM nomor_urut_layanan WHERE jenis_layanan_id = ? AND tahun = ? FOR UPDATE',
      [id, tahun]
    );
    await conn.query(
      `INSERT INTO nomor_urut_layanan (jenis_layanan_id, tahun, nomor_terakhir) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE nomor_terakhir = VALUES(nomor_terakhir)`,
      [id, tahun, nomor]
    );
    await log(conn, aktor, 'ubah_nomor_urut', `Mengubah nomor urut surat terakhir ${layanan.kode_layanan} tahun ${tahun} dari ${lama ? lama.nomor_terakhir : 0} menjadi ${nomor}`);
    return { id, tahun, nomor_terakhir: nomor };
  });
};

// Pratinjau PDF template yang sedang disunting (tidak menyimpan apa pun). Semua data mahasiswa adalah DATA PALSU;
// penanda tangan diambil dari pejabat yang dipilih di formulir. PDF diberi tanda air DRAF.
const CONTOH_MAHASISWA = {
  nama: 'Nama Mahasiswa Contoh', nim: '2611521001', prodi: 'Sistem Informasi', jenjang: 'S1',
  no_hp: '081234567890', keperluan: 'Keperluan contoh',
};
const pratinjauTemplate = async (id, input) => {
  const header = teks(input.header_surat);
  const body = teks(input.body_template);
  const footer = teks(input.footer_surat);
  if (!body) throw new GalatAplikasi('Isi surat masih kosong. Tulis isi surat dulu untuk melihat pratinjau', 400);
  validasiTeksTemplate(header, body, footer);
  const formatNomor = validasiFormatNomor(input.format_nomor);
  const [[layanan]] = await db.query('SELECT id, kode_layanan, nama_layanan FROM jenis_layanan WHERE id = ?', [id]);
  if (!layanan) throw new GalatAplikasi('Layanan tidak ditemukan', 404);
  validasiTeksLayanan(layanan.kode_layanan, `${header}\n${body}\n${footer}`, formatNomor);

  const idPejabat = Number(input.penandatangan?.penanda_tangan_id);
  let pejabat = null;
  if (Number.isInteger(idPejabat) && idPejabat > 0) {
    [[pejabat]] = await db.query('SELECT nama, nip, pangkat_golongan, jabatan FROM penanda_tangan WHERE id = ?', [idPejabat]);
  }
  const atasNama = teks(input.penandatangan?.atas_nama).slice(0, 150);
  const tanggal = new Date();
  const { semester, tahunAkademik } = semesterAkademik(tanggal);
  const { per_layanan: perLayanan } = await ambilNomorUrut(db);
  const nilai = {
    ...penandaIsiStaf(),
    ...contohIsianLayanan(layanan.kode_layanan),
    ...CONTOH_MAHASISWA,
    semester_berjalan: semester,
    tahun_akademik: tahunAkademik,
    ...(pejabat ? nilaiPenandaTangan({ ...pejabat, atas_nama: atasNama }) : {
      ttd_nama: '[Nama penanda tangan]', ttd_nip: '-', ttd_pangkat: '-', ttd_jabatan: '[Jabatan penanda tangan]', ttd_atas_nama: atasNama,
    }),
    no_surat: formatNomor ? bentukNomor(formatNomor, (perLayanan.get(layanan.id) || 0) + 1, tanggal) : '-',
    tanggal: formatTanggalIndonesia(`${tanggal.getFullYear()}-${String(tanggal.getMonth() + 1).padStart(2, '0')}-${String(tanggal.getDate()).padStart(2, '0')}`),
  };
  return buatPdfSurat({
    header,
    isi: isiVariabel(body, nilai),
    footer: isiVariabel(footer, nilai),
    draf: true,
    judul: `Pratinjau template ${layanan.nama_layanan}`,
  });
};

module.exports = {
  pratinjauTemplate, buatLayanan, ubahLayanan, ubahStatusLayanan, hapusLayanan, simpanTemplate, ambilNomorUrut, aturNomorUrut,
};
