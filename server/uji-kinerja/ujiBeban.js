// Uji beban KNF-05.a: halaman utama (login, daftar pengajuan, status) dimuat <= 3 detik pada minimal
// 95% permintaan dengan 50 pengguna bersamaan. Tanpa pustaka tambahan (fetch bawaan Node 18+).
//
// Jalankan dari folder server/ saat server (dan bila perlu client) sedang berjalan:
//   npm run uji:beban
//   npm run uji:beban -- --pengguna 50 --durasi 120 --api http://localhost:5000 --web http://localhost:5173
//
// Akun: akun uji mahasiswa dari seed (UJI_IDENTIFIER, bawaan 2311529001) dengan kata sandi UJI_SANDI atau
// SEED_PASSWORD dari server/.env. Kata sandi tidak pernah ditulis di sini atau di berkas hasil.
// Jalankan di database UJI: setiap login tercatat di log_aktivitas.
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const BATAS_MS = 3000;
const TARGET_PERSEN = 95;
const BATAS_GAGAL_PERSEN = 1;

const bacaArgumen = () => {
  const argumen = {};
  const daftar = process.argv.slice(2);
  for (let i = 0; i < daftar.length; i += 1) {
    if (daftar[i].startsWith('--')) argumen[daftar[i].slice(2)] = daftar[i + 1];
  }
  const angka = (nilai, bawaan) => (Number.isFinite(Number(nilai)) && Number(nilai) > 0 ? Number(nilai) : bawaan);
  return {
    pengguna: angka(argumen.pengguna, 50),
    durasiDetik: angka(argumen.durasi, 120),
    rampDetik: angka(argumen.ramp, 20),
    api: (argumen.api || process.env.UJI_API || `http://localhost:${process.env.PORT || 5000}`).replace(/\/$/, ''),
    web: (argumen.web || process.env.UJI_WEB || '').replace(/\/$/, ''),
    identifier: process.env.UJI_IDENTIFIER || '2311529001',
    sandi: process.env.UJI_SANDI || process.env.SEED_PASSWORD || '',
  };
};

const tunggu = (ms) => new Promise((selesai) => { setTimeout(selesai, ms); });
// Cap waktu lokal untuk nama berkas, misalnya 20261209-143005.
const capWaktu = (t) => [t.getFullYear(), t.getMonth() + 1, t.getDate()].map((n) => String(n).padStart(2, '0')).join('')
  + '-' + [t.getHours(), t.getMinutes(), t.getSeconds()].map((n) => String(n).padStart(2, '0')).join('');
const waktu = () => Number(process.hrtime.bigint() / 1000000n);

class GalatPermintaan extends Error {}

const minta = async (url, opsi = {}) => {
  const jawaban = await fetch(url, { ...opsi, signal: AbortSignal.timeout(30000) });
  const isi = await jawaban.arrayBuffer();
  if (!jawaban.ok) throw new GalatPermintaan(`${opsi.method || 'GET'} ${new URL(url).pathname} -> HTTP ${jawaban.status}`);
  return isi;
};
const mintaJson = async (url, opsi) => JSON.parse(Buffer.from(await minta(url, opsi)).toString('utf8'));

// Satu "halaman" = semua permintaan yang dibutuhkan halaman itu (paralel, seperti browser).
const catatan = {};
const contohGalat = new Map();
const ukurHalaman = async (nama, kerja) => {
  const data = catatan[nama] || (catatan[nama] = { waktu: [], gagal: 0 });
  const mulai = waktu();
  try {
    const hasil = await kerja();
    data.waktu.push(waktu() - mulai);
    return hasil;
  } catch (error) {
    data.gagal += 1;
    const pesan = error instanceof GalatPermintaan ? error.message : `${error.name}: ${error.message}`;
    contohGalat.set(pesan, (contohGalat.get(pesan) || 0) + 1);
    return null;
  }
};

const persentil = (urut, p) => (urut.length ? urut[Math.min(urut.length - 1, Math.ceil((p / 100) * urut.length) - 1)] : 0);

const penggunaMaya = async (konfigurasi, berakhir) => {
  const { api, web, identifier, sandi } = konfigurasi;
  let token = null;
  let putaran = 0;
  while (Date.now() < berakhir) {
    // Login di awal dan setiap 10 putaran (pengguna kembali masuk), bukan setiap klik.
    if (!token || putaran % 10 === 0) {
      token = await ukurHalaman('Login', async () => {
        const muatHalaman = web ? minta(`${web}/`) : Promise.resolve();
        const [, jawaban] = await Promise.all([muatHalaman, mintaJson(`${api}/api/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ identifier, password: sandi }),
        })]);
        return jawaban?.data?.token || null;
      });
      if (!token) { await tunggu(2000); continue; }
    }
    const header = { Authorization: `Bearer ${token}` };

    const daftar = await ukurHalaman('Daftar pengajuan', async () => {
      const [pengajuan] = await Promise.all([
        mintaJson(`${api}/api/pengajuan/saya`, { headers: header }),
        minta(`${api}/api/notifikasi`, { headers: header }),
        minta(`${api}/api/layanan`, { headers: header }),
      ]);
      return Array.isArray(pengajuan?.data) ? pengajuan.data : [];
    });

    if (daftar?.length) {
      const pilihan = daftar[Math.floor(Math.random() * daftar.length)];
      await ukurHalaman('Status pengajuan', () => minta(`${api}/api/pengajuan/${pilihan.id}`, { headers: header }));
    }

    putaran += 1;
    await tunggu(1000 + Math.random() * 2000); // jeda baca 1-3 detik, seperti pengguna sungguhan
  }
};

const ringkas = () => Object.entries(catatan).map(([halaman, data]) => {
  const urut = [...data.waktu].sort((a, b) => a - b);
  const total = urut.length + data.gagal;
  const dalamBatas = urut.filter((ms) => ms <= BATAS_MS).length;
  return {
    halaman,
    permintaan: total,
    berhasil: urut.length,
    gagal: data.gagal,
    persen_gagal: total ? Number(((data.gagal / total) * 100).toFixed(2)) : 0,
    rata_rata_ms: urut.length ? Math.round(urut.reduce((a, b) => a + b, 0) / urut.length) : 0,
    median_ms: persentil(urut, 50),
    p95_ms: persentil(urut, 95),
    maks_ms: urut.length ? urut[urut.length - 1] : 0,
    persen_dalam_3_detik: total ? Number(((dalamBatas / total) * 100).toFixed(2)) : 0,
  };
});

const lulus = (baris) => baris.p95_ms <= BATAS_MS && baris.persen_dalam_3_detik >= TARGET_PERSEN && baris.persen_gagal < BATAS_GAGAL_PERSEN;

const main = async () => {
  const konfigurasi = bacaArgumen();
  if (!konfigurasi.sandi) {
    console.error('Kata sandi akun uji belum diisi. Isi SEED_PASSWORD di server/.env atau atur UJI_SANDI.');
    process.exit(1);
  }
  try {
    await minta(`${konfigurasi.api}/api/kesehatan`);
  } catch (error) {
    console.error(`Server tidak bisa dihubungi di ${konfigurasi.api} (${error.message}). Jalankan server dulu (npm run dev).`);
    process.exit(1);
  }

  const { pengguna, durasiDetik, rampDetik } = konfigurasi;
  console.log(`Uji beban KNF-05.a: ${pengguna} pengguna bersamaan, ${durasiDetik} detik (naik bertahap ${rampDetik} detik).`);
  console.log(`API: ${konfigurasi.api}${konfigurasi.web ? ` | Halaman web: ${konfigurasi.web}` : ' | Halaman web: tidak diukur (tambahkan --web)'}`);
  console.log(`Akun uji: ${konfigurasi.identifier}\n`);

  const mulai = new Date();
  const berakhir = Date.now() + durasiDetik * 1000;
  const pemantau = setInterval(() => {
    const selesai = Object.values(catatan).reduce((jumlah, data) => jumlah + data.waktu.length + data.gagal, 0);
    process.stdout.write(`\r  Berjalan... ${Math.max(0, Math.ceil((berakhir - Date.now()) / 1000))} detik lagi, ${selesai} halaman dimuat   `);
  }, 1000);

  await Promise.all(Array.from({ length: pengguna }, async (_, indeks) => {
    await tunggu((rampDetik * 1000 * indeks) / pengguna);
    await penggunaMaya(konfigurasi, berakhir);
  }));
  clearInterval(pemantau);
  process.stdout.write('\n\n');

  const hasil = ringkas();
  console.table(hasil.map((baris) => ({
    Halaman: baris.halaman,
    Dimuat: baris.permintaan,
    Gagal: baris.gagal,
    'Rata-rata (ms)': baris.rata_rata_ms,
    'P95 (ms)': baris.p95_ms,
    'Maks (ms)': baris.maks_ms,
    '<= 3 detik': `${baris.persen_dalam_3_detik}%`,
    Hasil: lulus(baris) ? 'LULUS' : 'GAGAL',
  })));
  if (contohGalat.size) {
    console.log('Kegagalan yang terjadi:');
    for (const [pesan, jumlah] of contohGalat) console.log(`  ${jumlah}x ${pesan}`);
  }
  const semuaLulus = hasil.length > 0 && hasil.every(lulus);
  console.log(`\nKesimpulan KNF-05.a: ${semuaLulus ? 'LULUS' : 'TIDAK LULUS'} (target: P95 <= 3 detik, >= ${TARGET_PERSEN}% halaman <= 3 detik, gagal < ${BATAS_GAGAL_PERSEN}%).`);

  const folder = path.join(__dirname, 'hasil');
  await fs.promises.mkdir(folder, { recursive: true });
  const cap = capWaktu(mulai);
  const berkas = path.join(folder, `beban-${cap}.json`);
  await fs.promises.writeFile(berkas, JSON.stringify({
    kebutuhan: 'KNF-05.a',
    waktu_mulai: mulai.toISOString(),
    pengguna_bersamaan: pengguna,
    durasi_detik: durasiDetik,
    naik_bertahap_detik: rampDetik,
    alamat_api: konfigurasi.api,
    alamat_web: konfigurasi.web || null,
    akun_uji: konfigurasi.identifier,
    lingkungan: { node: process.version, platform: process.platform },
    hasil,
    kegagalan: Object.fromEntries(contohGalat),
    kesimpulan: semuaLulus ? 'LULUS' : 'TIDAK LULUS',
  }, null, 2));
  console.log(`Hasil disimpan di ${path.relative(process.cwd(), berkas)}`);
};

main().catch((error) => {
  console.error('Uji beban berhenti:', error.message);
  process.exit(1);
});
