// Cadangan otomatis setiap hari (KNF-02.c, keputusan pengguna 9 Desember 2026). Memakai database/cadangan.js.
// Pengaturan di server/.env:
//   CADANGAN_JAM    jam cadangan harian, format HH:MM atau HH.MM (misalnya 02:00 atau 02.00). Kosong = cadangan harian mati.
//   CADANGAN_SIMPAN jumlah cadangan harian terakhir yang disimpan (bawaan 7); yang lebih lama dihapus otomatis.
// Bila server tidak menyala pada jam itu (misalnya laptop dimatikan), cadangan dibuat saat server menyala lagi
// apabila cadangan harian terakhir sudah lebih dari 24 jam.
const {
  buatCadangan, hapusCadanganHarianLama, waktuCadanganHarianTerakhir, bersihkanGudang, teksUkuran,
} = require('../../database/cadangan');

const SIMPAN_BAWAAN = 7;
const SATU_HARI = 24 * 60 * 60 * 1000;
const JEDA_SUSULAN = 60 * 1000; // susulan saat server baru menyala, setelah server siap

// '02:00' atau '02.00' -> { jam: 2, menit: 0 }, atau null bila kosong/tidak valid.
const bacaJam = (teks = process.env.CADANGAN_JAM) => {
  const cocok = String(teks || '').trim().match(/^([01]?\d|2[0-3])[:.]([0-5]\d)$/);
  return cocok ? { jam: Number(cocok[1]), menit: Number(cocok[2]) } : null;
};

const bacaSimpan = (teks = process.env.CADANGAN_SIMPAN) => {
  const angka = Number(teks);
  return Number.isInteger(angka) && angka >= 1 ? angka : SIMPAN_BAWAAN;
};

// Milidetik sampai jam cadangan berikutnya dari waktu sekarang.
const jedaBerikutnya = ({ jam, menit }, sekarang = new Date()) => {
  const target = new Date(sekarang);
  target.setHours(jam, menit, 0, 0);
  if (target <= sekarang) target.setDate(target.getDate() + 1);
  return target - sekarang;
};

let berjalan = false;
const jalankanCadangan = async (simpan) => {
  if (berjalan) return;
  berjalan = true;
  const mulai = Date.now();
  try {
    const { folder, manifest, berkasBaru, ukuranBaru } = await buatCadangan({ label: 'harian' });
    const total = Object.values(manifest.jumlah_baris).reduce((a, b) => a + b, 0);
    const dihapus = hapusCadanganHarianLama(simpan);
    const bersih = bersihkanGudang();
    console.log(`Cadangan harian dibuat: ${folder} (${total} baris, ${manifest.jumlah_berkas_uploads} berkas, ${berkasBaru} berkas baru disalin (${teksUkuran(ukuranBaru)}), ${((Date.now() - mulai) / 1000).toFixed(1)} detik).`
      + (dihapus.length ? ` Cadangan lama dihapus: ${dihapus.join(', ')}.` : '')
      + (bersih.jumlah ? ` Berkas gudang tak terpakai dihapus: ${bersih.jumlah} (${teksUkuran(bersih.ukuran)}).` : ''));
  } catch (error) {
    console.error(`Cadangan harian GAGAL: ${error.message}`);
  } finally {
    berjalan = false;
  }
};

// Dipanggil index.js saat server menyala.
const mulaiCadanganHarian = () => {
  const jadwal = bacaJam();
  if (!jadwal) {
    if (process.env.CADANGAN_JAM?.trim()) console.warn('PERINGATAN: CADANGAN_JAM di server/.env tidak valid (contoh 02:00 atau 02.00). Cadangan harian mati.');
    else console.log('Cadangan harian mati (CADANGAN_JAM kosong). Isi misalnya CADANGAN_JAM=02:00 di server/.env untuk menyalakan.');
    return null;
  }
  const simpan = bacaSimpan();
  const teksJam = `${String(jadwal.jam).padStart(2, '0')}:${String(jadwal.menit).padStart(2, '0')}`;
  console.log(`Cadangan harian aktif: setiap pukul ${teksJam}, menyimpan ${simpan} cadangan harian terakhir.`);

  const terakhir = waktuCadanganHarianTerakhir();
  if (!terakhir || Date.now() - terakhir.getTime() > SATU_HARI) {
    setTimeout(() => jalankanCadangan(simpan), JEDA_SUSULAN).unref();
  }

  let pewaktu;
  const jadwalkan = () => {
    pewaktu = setTimeout(async () => {
      await jalankanCadangan(simpan);
      jadwalkan();
    }, jedaBerikutnya(jadwal));
    pewaktu.unref();
  };
  jadwalkan();
  return () => clearTimeout(pewaktu);
};

module.exports = { bacaJam, bacaSimpan, jedaBerikutnya, mulaiCadanganHarian };
