// Struktur NIM S1 FTI 10 digit: digit 1-2 tahun masuk, digit 3 jenjang (1 = S1), digit 4-5 fakultas (15 = FTI),
// digit 6 program studi (1 Teknik Komputer, 2 Sistem Informasi, 3 Informatika). Digit 7-10 tidak dipakai
// untuk keputusan apa pun (arti digit ke-7 [BELUM FINAL]).
// Salinan aturan server/src/utils/nim.js; server tetap memeriksa ulang.
const POLA_NIM_FTI = /^\d{2}115[123]\d{4}$/
const PROGRAM_STUDI_DARI_KODE = { 1: 'Teknik Komputer', 2: 'Sistem Informasi', 3: 'Informatika' }
export const PROGRAM_STUDI = Object.values(PROGRAM_STUDI_DARI_KODE)
// Untuk atribut pattern pada input NIM.
export const POLA_NIM_INPUT = '[0-9]{2}115[1-3][0-9]{4}'

// { angkatan, jenjang } atau null bila NIM belum 10 digit angka. jenjang null = digit ke-3 bukan 1.
export const bacaNim = (nim) => {
  const teks = String(nim ?? '').trim()
  if (!/^\d{10}$/.test(teks)) return null
  return { angkatan: 2000 + Number(teks.slice(0, 2)), jenjang: teks[2] === '1' ? 'S1' : null }
}

export const nimFtiSah = (nim) => POLA_NIM_FTI.test(String(nim ?? '').trim())

// Saran program studi dari digit ke-6; staf boleh menggantinya.
export const prodiDariNim = (nim) => {
  const teks = String(nim ?? '').trim()
  if (!POLA_NIM_FTI.test(teks)) return null
  return PROGRAM_STUDI_DARI_KODE[teks[5]] || null
}

// Pesan untuk kolom NIM yang salah, sama dengan pesan server.
export const pesanNim = (nim) => {
  const teks = String(nim ?? '').trim()
  if (!teks) return 'NIM wajib diisi.'
  if (!/^\d+$/.test(teks)) return 'NIM hanya boleh berisi angka.'
  if (teks.length !== 10) return `NIM harus tepat 10 digit (sekarang ${teks.length} digit).`
  if (!POLA_NIM_FTI.test(teks)) return 'NIM ini bukan NIM mahasiswa S1 FTI Unand, jadi akun tidak bisa dibuat. Digit ke-3 sampai ke-5 harus "115" dan digit ke-6 1, 2, atau 3.'
  return null
}
