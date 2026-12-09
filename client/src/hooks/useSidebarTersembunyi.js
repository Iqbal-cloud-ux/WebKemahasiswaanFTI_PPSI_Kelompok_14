import { useState } from 'react'

const KUNCI = 'silma-sidebar-tersembunyi'

// Sembunyikan atau tampilkan sidebar di layar lebar (lebih dari 800 px), dipakai ketiga layout portal.
// Pilihan disimpan di peramban, jadi tetap berlaku setelah halaman dimuat ulang. Di layar sempit sidebar sudah
// tersembunyi dan dibuka lewat tombol menu, sehingga pilihan ini tidak berpengaruh di sana (lihat portal.css).
export function useSidebarTersembunyi() {
  const [tersembunyi, setTersembunyi] = useState(() => {
    try { return localStorage.getItem(KUNCI) === '1' } catch { return false }
  })

  const ubah = (nilai) => {
    setTersembunyi(nilai)
    try { localStorage.setItem(KUNCI, nilai ? '1' : '0') } catch { /* penyimpanan peramban tidak tersedia */ }
  }

  return [tersembunyi, ubah]
}
