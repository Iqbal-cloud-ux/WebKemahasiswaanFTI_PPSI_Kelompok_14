const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

export const hariIni = () => {
  const kini = new Date()
  return `${kini.getFullYear()}-${String(kini.getMonth() + 1).padStart(2, '0')}-${String(kini.getDate()).padStart(2, '0')}`
}

export const rapikanAngka = (jenis, teks) => {
  if (jenis === 'romawi') return teks.toUpperCase().replace(/[^IVXL]/g, '')
  if (jenis === 'angka') return teks.replace(/\D/g, '')
  if (jenis === 'desimal') {
    const [depan, ...belakang] = teks.replace(/,/g, '.').replace(/[^\d.]/g, '').split('.')
    return belakang.length ? `${depan}.${belakang.join('').slice(0, 2)}` : depan
  }
  return teks
}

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
    try { cocok = new RegExp(item.pola).test(teks) } catch { }
    if (!cocok) return item.pesanPola || `${item.label} tidak valid.`
  }
  return ''
}

export const periksaIsian = (daftar, nilai) => Object.fromEntries(
  daftar.map((item) => [item.nama, pesanIsian(item, nilai[item.nama])]).filter(([, pesan]) => pesan),
)

export const fokusKolom = (id) => {
  const kolom = document.getElementById(id)
  if (!kolom) return
  kolom.scrollIntoView({ behavior: 'smooth', block: 'center' })
  kolom.focus({ preventScroll: true })
}

export const tampilIsian = (item, nilai) => {
  const teks = String(nilai || '').trim()
  if (!teks) return '-'
  const cocok = item.jenis === 'tanggal' && /^(\d{4})-(\d{2})-(\d{2})$/.exec(teks)
  return cocok ? `${Number(cocok[3])} ${BULAN[Number(cocok[2]) - 1]} ${cocok[1]}` : teks
}
