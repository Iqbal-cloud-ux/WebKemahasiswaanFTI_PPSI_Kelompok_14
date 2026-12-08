// Uji KNF-05.b: pembuatan PDF surat beserta nilai verifikasinya selesai <= 10 detik.
// Satu putaran = langkah yang sama dengan penerbitan surat, tanpa menyimpan apa pun:
//   1. PDF surat dibuat dari template dan isi draf (beserta lampiran),
//   2. hash SHA-256 dan QR verifikasi dibuat,
//   3. QR ditempel ke PDF.
// Tidak ada data atau berkas yang diubah, jadi aman dijalankan berulang.
//
// Jalankan dari folder server/:
//   npm run uji:pdf
//   npm run uji:pdf -- --jumlah 20 --pengajuan 12
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env'), quiet: true });

const BATAS_MS = 10000;

const bacaArgumen = () => {
  const argumen = {};
  const daftar = process.argv.slice(2);
  for (let i = 0; i < daftar.length; i += 1) {
    if (daftar[i].startsWith('--')) argumen[daftar[i].slice(2)] = daftar[i + 1];
  }
  const jumlah = Number(argumen.jumlah);
  const pengajuan = Number(argumen.pengajuan);
  return {
    jumlah: Number.isInteger(jumlah) && jumlah > 0 ? jumlah : 20,
    pengajuanId: Number.isInteger(pengajuan) && pengajuan > 0 ? pengajuan : null,
  };
};

// Cap waktu lokal untuk nama berkas, misalnya 20261209-143005.
const capWaktu = (t) => [t.getFullYear(), t.getMonth() + 1, t.getDate()].map((n) => String(n).padStart(2, '0')).join('')
  + '-' + [t.getHours(), t.getMinutes(), t.getSeconds()].map((n) => String(n).padStart(2, '0')).join('');
const waktu = () => Number(process.hrtime.bigint() / 1000000n);

const main = async () => {
  const db = require('../src/config/db');
  const { pratinjauDraf } = require('../src/services/drafService');
  const { buatKodeVerifikasi, tempelQrDiPosisi, POSISI_BAWAAN } = require('../src/services/pengesahanPdfService');
  const { jumlah, pengajuanId } = bacaArgumen();

  try {
    const [[surat]] = await db.query(
      `SELECT s.pengajuan_id, s.isi_draf, p.no_referensi, j.nama_layanan
       FROM surat_resmi s
       JOIN pengajuan p ON p.id = s.pengajuan_id
       JOIN jenis_layanan j ON j.id = p.jenis_layanan_id
       WHERE s.isi_draf IS NOT NULL ${pengajuanId ? 'AND s.pengajuan_id = ?' : ''}
       ORDER BY s.id DESC LIMIT 1`,
      pengajuanId ? [pengajuanId] : []
    );
    if (!surat) {
      throw new Error(pengajuanId
        ? `Pengajuan ${pengajuanId} belum punya draf surat. Buat draf surat dulu lewat akun Staf Akademik.`
        : 'Belum ada draf surat di database. Buat satu draf surat dulu lewat akun Staf Akademik.');
    }

    console.log(`Uji KNF-05.b: ${jumlah} kali pembuatan PDF surat dan kode verifikasi.`);
    console.log(`Surat uji: ${surat.nama_layanan} (pengajuan ${surat.no_referensi})\n`);

    const putaran = [];
    for (let ke = 1; ke <= jumlah; ke += 1) {
      const mulai = waktu();
      const pdfSumber = await pratinjauDraf(surat.pengajuan_id, surat.isi_draf);
      const sesudahPdf = waktu();
      const { hashSha256, qrPng } = await buatKodeVerifikasi(pdfSumber, `UJI-KINERJA-${ke}`);
      const pdfFinal = await tempelQrDiPosisi({
        pdfSumber, qrPng, posisi: POSISI_BAWAAN.template, keterangan: `SHA-256: ${hashSha256}`,
      });
      const selesai = waktu();
      const baris = {
        ke,
        pdf_ms: sesudahPdf - mulai,
        verifikasi_ms: selesai - sesudahPdf,
        total_ms: selesai - mulai,
        ukuran_kb: Math.round(pdfFinal.length / 1024),
      };
      putaran.push(baris);
      console.log(`  #${String(ke).padStart(2)}  ${String(baris.total_ms).padStart(5)} ms  (PDF ${baris.pdf_ms} ms, hash + QR ${baris.verifikasi_ms} ms, ${baris.ukuran_kb} KB)`);
    }

    const total = putaran.map((baris) => baris.total_ms);
    const terlama = Math.max(...total);
    const rataRata = Math.round(total.reduce((a, b) => a + b, 0) / total.length);
    const lulus = terlama <= BATAS_MS;
    console.log(`\nRata-rata ${rataRata} ms, tercepat ${Math.min(...total)} ms, terlama ${terlama} ms.`);
    console.log(`Kesimpulan KNF-05.b: ${lulus ? 'LULUS' : 'TIDAK LULUS'} (target: waktu terlama <= 10 detik).`);

    const folder = path.join(__dirname, 'hasil');
    await fs.promises.mkdir(folder, { recursive: true });
    const cap = capWaktu(new Date());
    const berkas = path.join(folder, `pdf-${cap}.json`);
    await fs.promises.writeFile(berkas, JSON.stringify({
      kebutuhan: 'KNF-05.b',
      waktu: new Date().toISOString(),
      jenis_surat: surat.nama_layanan,
      jumlah_putaran: jumlah,
      rata_rata_ms: rataRata,
      terlama_ms: terlama,
      lingkungan: { node: process.version, platform: process.platform },
      putaran,
      kesimpulan: lulus ? 'LULUS' : 'TIDAK LULUS',
    }, null, 2));
    console.log(`Hasil disimpan di ${path.relative(process.cwd(), berkas)}`);
  } finally {
    await db.end();
  }
};

main().catch((error) => {
  console.error('Uji PDF berhenti:', error.message);
  process.exit(1);
});
