// Formulir lampiran yang dibuat sistem untuk diisi, dicetak, dan ditandatangani di atas kertas, lalu dipindai dan
// diunggah mahasiswa sebagai berkas persyaratan. Berbeda dengan FORMULIR_MAHASISWA (templateSurat.js), surat yang
// terbit tetap surat dari template layanan; pindaian formulir digabung di belakangnya sebagai lampiran.
// Saat ini: formulir permohonan Pengunduran Diri (keputusan 6 Desember 2026, docs/persyaratan-layanan.md),
// mengikuti formulir resmi FTI "Form Permohonan Pengunduran Diri Mahasiswa" (kolom dan pilihan alasan sama persis).
// Template ini sengaja di kode, bukan di template_surat, karena template_surat layanan dipakai untuk surat dinasnya.
const { bersihkanNilai } = require('./templateSurat');

// kode_layanan -> nama syarat tempat pindaian formulir diunggah (harus sama dengan syarat di seed).
const FORMULIR_LAMPIRAN = {
  'UNDUR-DIRI': 'Surat permohonan pengunduran diri yang sudah ditandatangani (hasil pindai)',
};

// Teks petunjuk di formulir pengajuan mahasiswa.
const PETUNJUK_FORMULIR = {
  'TIDAK-BEASISWA': {
    judul: 'Formulir surat pernyataan',
    langkah: [
      'Lengkapi data di formulir ini, lalu unduh formulir yang sudah terisi.',
      'Cetak, tempel meterai Rp10.000, lalu tanda tangani di atas meterai.',
      'Pindai menjadi satu berkas PDF yang jelas, lalu unggah pada kotak dokumen di bawah.',
    ],
  },
  'UNDUR-DIRI': {
    judul: 'Formulir permohonan pengunduran diri',
    langkah: [
      'Lengkapi data di formulir ini, lalu unduh formulir permohonan yang sudah terisi.',
      'Cetak, tanda tangani sebagai pemohon, lalu minta tanda tangan Ketua Departemen (Mengetahui) dan orang tua/wali.',
      'Pindai menjadi satu berkas PDF yang jelas, lalu unggah pada kotak dokumen di bawah. Isi formulir harus sama dengan data yang Anda isi di sini.',
    ],
  },
};

// Template formulir (aturan penulisan sama dengan template surat; lihat services/pdfService.js).
// Tanpa kop, seperti formulir resmi. Variabel: data mahasiswa, isian layanan (ISIAN_LAYANAN), dan nilai centang.
const TEMPLATE_FORMULIR = {
  'UNDUR-DIRI': {
    header: '',
    isi: [
      'Hal :: **Permohonan Pengunduran Diri**',
      '',
      'Kepada Yth.',
      'Dekan Fakultas Teknologi Informasi',
      'Universitas Andalas',
      'Padang',
      '',
      'Dengan Hormat,',
      'Saya yang bertanda tangan di bawah ini:',
      '    Nama :: {{nama}}',
      '    NIM :: {{nim}}',
      '    Program Studi :: {{prodi}}',
      '    Alamat Lengkap :: {{alamat_lengkap}}',
      '    No. HP :: {{no_hp}}',
      '    IPK Terakhir :: {{ipk_terakhir}}',
      '    Jumlah SKS :: {{jumlah_sks}}',
      '',
      'Mengajukan permohonan pengunduran diri sebagai mahasiswa Program Studi S-1 {{prodi}} Fakultas Teknologi Informasi terhitung sejak semester {{semester_berhenti}} Tahun Akademik {{tahun_akademik_berhenti}} dengan alasan:',
      '    {{centang_pindah}} Pindah ke Universitas/Akademi lain (Sebutkan: {{sebutan_pindah}})',
      '    {{centang_lain}} Lain-lain (Sebutkan: {{sebutan_lain}})',
      '',
      'Demikian surat permohonan ini saya buat dengan sesungguhnya. Atas perhatian dan bantuan Bapak/Ibu, saya mengucapkan terima kasih.',
    ].join('\n'),
    // Tata letak tanda tangan sama dengan formulir resmi: kolom kanan dimulai di tengah halaman; Pemohon di atas,
    // lalu Ketua Departemen (kiri) dan Orangtua/Wali (kanan); tanda tangan basah di atas garis, keterangan di bawahnya.
    footer: [
      ' || Padang,',
      ' || Pemohon,',
      '[[ttd]]',
      ' || [[garis]]',
      ' || NIM. {{nim}}',
      'Mengetahui, || ',
      'Ketua Departemen, || Orangtua/Wali Mahasiswa',
      '[[ttd]]',
      '[[garis]] || [[garis]]',
      'NIP || ({{nama_ortu}})',
    ].join('\n'),
  },
};

// Nilai tambahan untuk template formulir yang dihitung dari isian (misalnya tanda centang pilihan alasan).
const PILIHAN_PINDAH = 'Pindah ke Universitas/Akademi lain';
const nilaiTambahanFormulir = (kodeLayanan, dataIsian = {}) => {
  if (kodeLayanan !== 'UNDUR-DIRI') return {};
  const pindah = dataIsian.alasan_pengunduran_diri === PILIHAN_PINDAH;
  const keterangan = bersihkanNilai(dataIsian.keterangan_alasan || '');
  return {
    centang_pindah: pindah ? '[ X ]' : '[    ]',
    centang_lain: pindah ? '[    ]' : '[ X ]',
    sebutan_pindah: pindah ? keterangan : '....................',
    sebutan_lain: pindah ? '....................' : keterangan,
  };
};

module.exports = { FORMULIR_LAMPIRAN, PETUNJUK_FORMULIR, TEMPLATE_FORMULIR, nilaiTambahanFormulir };
