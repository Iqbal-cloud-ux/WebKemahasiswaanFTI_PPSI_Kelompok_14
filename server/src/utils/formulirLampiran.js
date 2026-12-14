const { bersihkanNilai } = require('./templateSurat');

const FORMULIR_LAMPIRAN = {
  'UNDUR-DIRI': 'Surat permohonan pengunduran diri yang sudah ditandatangani (hasil pindai)',
};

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
