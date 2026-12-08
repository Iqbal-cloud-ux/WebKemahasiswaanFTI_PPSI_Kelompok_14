// Membuat akun Dekan baru, atau mengatur ulang kata sandi Dekan yang lupa. Jalankan dari folder server:
//   npm run buat-dekan -- --nip 197001012000031001 --nama "Prof. Contoh Dekan, Ph.D." --email dekan.contoh@it.unand.ac.id
//
// - NIP atau email milik akun Dekan yang sudah ada: kata sandi akun itu diatur ulang (Dekan lupa kata sandi).
// - NIP dan email baru: akun Dekan baru dibuat (Dekan berganti orang).
// Dalam dua keadaan itu akun Dekan lain dinonaktifkan dan sesinya dicabut, sehingga hanya ada satu Dekan aktif.
// Kata sandi sementara dicetak SATU KALI di terminal ini dan wajib diganti saat masuk. Jangan menyalinnya
// ke chat grup, dokumen, atau commit; serahkan langsung kepada Dekan.
require('dotenv').config();
const { parseArgs } = require('node:util');

// Koneksi database baru dibuka setelah argumen lolos pemeriksaan.
let db = null;

const CARA_PAKAI = 'Cara pakai: npm run buat-dekan -- --nip <NIP> --nama "<Nama beserta gelar>" --email <email>';

const main = async () => {
  let opsi;
  try {
    ({ values: opsi } = parseArgs({
      options: { nip: { type: 'string' }, nama: { type: 'string' }, email: { type: 'string' } },
      strict: true,
    }));
  } catch (error) {
    throw new Error(`${error.message}\n${CARA_PAKAI}`);
  }
  if (!opsi.nip || !opsi.nama || !opsi.email) throw new Error(CARA_PAKAI);

  db = require('../src/config/db');
  const { denganTransaksi } = require('../src/utils/transaksi');
  const { siapkanAkunDekan } = require('../src/services/dekanBaruService');

  const hasil = await denganTransaksi((conn) => siapkanAkunDekan(conn, {
    identifier: opsi.nip, nama: opsi.nama, email: opsi.email,
  }));

  console.log('');
  console.log(hasil.dipulihkan
    ? `Kata sandi akun Dekan ${hasil.akun.nama} diatur ulang.`
    : `Akun Dekan baru dibuat untuk ${hasil.akun.nama}.`);
  console.log(`Masuk dengan NIP ${hasil.akun.identifier} atau email ${hasil.akun.email}.`);
  if (hasil.dinonaktifkan.length) console.log(`Akun Dekan yang dinonaktifkan: ${hasil.dinonaktifkan.join(', ')}.`);
  console.log('');
  console.log(`Kata sandi sementara: ${hasil.kata_sandi_sementara}`);
  console.log('Kata sandi ini hanya tampil sekali dan wajib diganti saat masuk. Serahkan langsung kepada Dekan.');
  console.log('Ingatkan Staf Akademik memperbarui nama dan NIP di Jenis Layanan, tab Penanda Tangan, bila Dekan berganti.');
};

main()
  .catch((error) => {
    console.error(`Gagal: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(() => db?.end());
