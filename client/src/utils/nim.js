// Struktur NIM FTI 10 digit: digit 1-2 tahun masuk, digit 3 jenjang (1 = S1), digit 4-5 fakultas (15 = FTI).
// Kode prodi dibaca dari digit 5-6: 51 Teknik Komputer, 52 Sistem Informasi, 53 Informatika.
// Salinan aturan server/src/utils/nim.js; server tetap memeriksa ulang.
const JENJANG_DARI_KODE = { 1: 'S1' }
const PROGRAM_STUDI_DARI_KODE = { 51: 'Teknik Komputer', 52: 'Sistem Informasi', 53: 'Informatika' }

// { angkatan, jenjang } atau null bila NIM belum 10 digit angka. jenjang null = kodenya belum dikenal.
export const bacaNim = (nim) => {
  const teks = String(nim ?? '').trim()
  if (!/^\d{10}$/.test(teks)) return null
  return { angkatan: 2000 + Number(teks.slice(0, 2)), jenjang: JENJANG_DARI_KODE[teks[2]] || null }
}

export const prodiDariNim = (nim) => {
  const teks = String(nim ?? '').trim()
  if (!/^\d{10}$/.test(teks)) return null
  return PROGRAM_STUDI_DARI_KODE[teks.slice(4, 6)] || null
}
