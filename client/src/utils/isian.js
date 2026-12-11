// Bantuan untuk isian tambahan layanan (definisi dari server: nama, label, jenis, maks, petunjuk).
// Aturannya sama dengan server/src/utils/templateSurat.js; server tetap memeriksa ulang.

const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

// Hari ini dalam format YYYY-MM-DD (zona waktu perangkat), untuk batas atas kalender.
export const hariIni = () => {
  const kini = new Date()
  return `${kini.getFullYear()}-${String(kini.getMonth() + 1).padStart(2, '0')}-${String(kini.getDate()).padStart(2, '0')}`
}

// Membuang karakter yang tidak boleh diketik. angka: hanya digit. desimal: digit dengan satu titik
// (koma diubah menjadi titik) dan paling banyak dua angka di belakang titik. romawi: huruf kapital I, V, X, L saja.
export const rapikanAngka = (jenis, teks) => {
  if (jenis === 'romawi') return teks.toUpperCase().replace(/[^IVXL]/g, '')
  if (jenis === 'angka') return teks.replace(/\D/g, '')
  if (jenis === 'desimal') {
    const [depan, ...belakang] = teks.replace(/,/g, '.').replace(/[^\d.]/g, '').split('.')
    return belakang.length ? `${depan}.${belakang.join('').slice(0, 2)}` : depan
  }
  return teks
}

// Pesan untuk satu isian yang belum benar, atau '' bila sudah benar. Urutan dan isi pesannya sama dengan
// validasiDataIsian di server (pola dan pesanPola dikirim server bersama definisi isian).
export const pesanIsian = (item, nilai) => {
  const teks = String(nilai || '').replace(/\s+/g, ' ').trim()
  if (!teks) return item.wajib !== false ? `${item.label} wajib diisi.` : ''
  if (item.maks && teks.length > item.maks) return `${item.label} maksimal ${item.maks} karakter.`
  if (item.jenis === 'tanggal') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(teks)) return `${item.label} belum lengkap. Pilih tanggal dari kalender.`
    if (teks > hariIni()) return `${item.label} tidak boleh setelah hari ini.`
  }
  if (item.jenis === 'angka' && !/^\d+$/.test(teks)) return `${item.label} hanya boleh berisi angka.`
  if (item.jenis === 'desimal' && !/^\d+(\.\d+)?$/.test(teks)) return `${item.label} hanya boleh berisi angka, dengan titik untuk desimal.`
  if (item.jenis === 'pilihan' && !(item.pilihan || []).includes(teks)) return `${item.label}: pilih salah satu dari ${(item.pilihan || []).join(' atau ')}.`
  if (item.pola) {
    let cocok = true
    try { cocok = new RegExp(item.pola).test(teks) } catch { /* pola tidak terbaca: serahkan ke server */ }
    // pesanPola dari server sering diakhiri contoh angka ("misalnya 3.45"), jadi tidak diberi titik lagi.
    if (!cocok) return item.pesanPola || `${item.label} tidak valid.`
  }
  return ''
}

// Semua isian yang belum benar: { nama isian: pesan }.
export const periksaIsian = (daftar, nilai) => Object.fromEntries(
  daftar.map((item) => [item.nama, pesanIsian(item, nilai[item.nama])]).filter(([, pesan]) => pesan),
)

// Gulir ke kolom dan letakkan kursor di sana (kolom pertama yang salah).
export const fokusKolom = (id) => {
  const kolom = document.getElementById(id)
  if (!kolom) return
  kolom.scrollIntoView({ behavior: 'smooth', block: 'center' })
  kolom.focus({ preventScroll: true })
}

// Nilai isian untuk ditampilkan: tanggal "2002-04-24" menjadi "24 April 2002"; kosong menjadi "-".
export const tampilIsian = (item, nilai) => {
  const teks = String(nilai || '').trim()
  if (!teks) return '-'
  const cocok = item.jenis === 'tanggal' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(teks)
  return cocok ? `${Number(cocok[3])} ${BULAN[Number(cocok[2]) - 1]} ${cocok[1]}` : teks
}
