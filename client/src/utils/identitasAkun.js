// Salinan aturan email resmi Unand dari server/src/utils/identitasAkun.js, hanya untuk pesan cepat di formulir.
// Server tetap memeriksa ulang setiap kiriman.
const POLA_EMAIL_MAHASISWA = /^(\d{10})_[a-z0-9._-]+@student\.unand\.ac\.id$/
const DOMAIN_PEGAWAI = ['unand.ac.id', 'it.unand.ac.id']

// Atribut pattern untuk input email (dicocokkan pada nilai yang sudah dijadikan huruf kecil).
export const polaEmailMahasiswa = (nim) => {
  const teks = String(nim ?? '').trim()
  return `${/^\d{10}$/.test(teks) ? teks : '[0-9]{10}'}_[a-z0-9._\\-]+@student\\.unand\\.ac\\.id`
}
export const POLA_EMAIL_PEGAWAI = '[a-z0-9._%+\\-]+@(it\\.)?unand\\.ac\\.id'
export const CONTOH_EMAIL_PEGAWAI = 'nama@it.unand.ac.id'
export const contohEmailMahasiswa = (nim) => `${/^\d{10}$/.test(String(nim ?? '').trim()) ? String(nim).trim() : 'NIM'}_nama@student.unand.ac.id`

export const masalahEmailMahasiswa = (email, nim) => {
  const teks = String(email ?? '').trim().toLowerCase()
  if (!teks) return 'Email wajib diisi.'
  const cocok = POLA_EMAIL_MAHASISWA.exec(teks)
  if (!cocok) return 'Email harus email mahasiswa Unand dengan format NIM_nama@student.unand.ac.id.'
  if (cocok[1] !== String(nim ?? '').trim()) return 'Angka NIM di depan email harus sama dengan NIM akun.'
  return null
}

export const masalahEmailPegawai = (email) => {
  const teks = String(email ?? '').trim().toLowerCase()
  if (!teks) return 'Email wajib diisi.'
  const bagian = teks.split('@')
  if (bagian.length !== 2 || !/^[a-z0-9._%+-]+$/.test(bagian[0])) return 'Format email belum benar.'
  if (!DOMAIN_PEGAWAI.includes(bagian[1])) {
    return 'Email staf dan pejabat harus email resmi Unand (@unand.ac.id atau @it.unand.ac.id). Email pribadi tidak diterima.'
  }
  return null
}
