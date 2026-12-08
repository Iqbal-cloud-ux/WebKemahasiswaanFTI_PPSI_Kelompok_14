// Pembacaan isi QR surat untuk halaman /verifikasi.
// Pustaka jsQR dimuat saat dibutuhkan saja (kamera dibuka atau gambar dipilih), jadi tidak
// memberatkan halaman lain. jsQR dipakai karena pembaca bawaan browser (BarcodeDetector) belum
// tersedia di Chrome Windows dan Safari iPhone.

const muatJsQr = () => import('jsqr').then((modul) => modul.default)

// Ambil { nomor, hash } dari parameter alamat (?nomor=...&hash=...); null bila tidak lengkap.
export const kodeDariParameter = (parameter) => {
  const nomor = parameter.get('nomor')
  const hash = parameter.get('hash')
  return nomor && hash ? { nomor, hash } : null
}

// Isi QR bisa berupa tautan verifikasi (surat baru) atau teks JSON (surat lama).
export const bacaIsiQr = (teks) => {
  const isi = String(teks || '').trim()
  if (!isi) return null
  try {
    const kode = JSON.parse(isi)
    if (kode && typeof kode === 'object' && !Array.isArray(kode) && typeof kode.nomor === 'string' && typeof kode.hash === 'string') {
      return { nomor: kode.nomor, hash: kode.hash }
    }
    return null
  } catch {
    try {
      return kodeDariParameter(new URL(isi).searchParams)
    } catch {
      return null
    }
  }
}

// Baca satu bingkai dari sumber gambar (video atau gambar) lewat kanvas; teks QR atau null.
const pindaiSumber = (jsQR, sumber, lebar, tinggi, batas, opsi) => {
  const skala = Math.min(1, batas / Math.max(lebar, tinggi))
  const kanvas = document.createElement('canvas')
  kanvas.width = Math.max(1, Math.round(lebar * skala))
  kanvas.height = Math.max(1, Math.round(tinggi * skala))
  const konteks = kanvas.getContext('2d', { willReadFrequently: true })
  konteks.drawImage(sumber, 0, 0, kanvas.width, kanvas.height)
  const gambar = konteks.getImageData(0, 0, kanvas.width, kanvas.height)
  return jsQR(gambar.data, gambar.width, gambar.height, opsi)?.data ?? null
}

// Pembaca bingkai kamera: dipanggil berulang selama kamera menyala.
export const buatPembacaVideo = async () => {
  const jsQR = await muatJsQr()
  return (video) => (video.readyState >= 2 && video.videoWidth
    ? pindaiSumber(jsQR, video, video.videoWidth, video.videoHeight, 720, { inversionAttempts: 'dontInvert' })
    : null)
}

export const BATAS_GAMBAR = 10 * 1024 * 1024

// Baca QR dari foto atau tangkapan layar. Dicoba dua ukuran: QR kecil pada foto besar
// sering baru terbaca pada resolusi lebih tinggi.
export const bacaQrDariGambar = async (berkas) => {
  const jsQR = await muatJsQr()
  const bitmap = await createImageBitmap(berkas)
  try {
    const opsi = { inversionAttempts: 'attemptBoth' }
    return pindaiSumber(jsQR, bitmap, bitmap.width, bitmap.height, 1200, opsi)
      ?? pindaiSumber(jsQR, bitmap, bitmap.width, bitmap.height, 2600, opsi)
  } finally {
    bitmap.close?.()
  }
}

// Pesan yang jelas untuk kegagalan membuka kamera.
export const pesanGalatKamera = (error) => {
  if (!window.isSecureContext) return 'Kamera hanya bisa dipakai bila halaman dibuka lewat HTTPS. Gunakan pilihan Gambar QR atau Tautan.'
  switch (error?.name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return 'Izin kamera ditolak. Izinkan akses kamera di pengaturan browser (ikon di kiri alamat situs), lalu coba lagi.'
    case 'NotFoundError':
    case 'OverconstrainedError':
      return 'Kamera tidak ditemukan di perangkat ini. Gunakan pilihan Gambar QR atau Tautan.'
    case 'NotReadableError':
      return 'Kamera sedang dipakai aplikasi lain. Tutup aplikasi itu, lalu coba lagi.'
    default:
      return 'Kamera tidak bisa dibuka. Gunakan pilihan Gambar QR atau Tautan.'
  }
}

export const kameraDidukung = () => typeof navigator !== 'undefined' && Boolean(navigator.mediaDevices?.getUserMedia)
