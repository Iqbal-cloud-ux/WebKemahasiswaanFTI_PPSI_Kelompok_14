import { useEffect } from 'react'
import { useDataServer } from './useDataServer.js'

// Jumlah surat di antrean pejabat yang sedang login, untuk angka di menu sidebar (A3 UC-12: pejabat diberi
// tahu ada draf yang menunggu). Diperbarui setiap menit dan setiap kali halaman berpindah (pemicu).
// Hasil: angka, atau null selama belum dimuat / gagal dimuat.
export function useJumlahAntrean(request, pemicu) {
  const [antrean, muat] = useDataServer(request)
  useEffect(() => {
    const pewaktu = window.setInterval(muat, 60 * 1000)
    return () => window.clearInterval(pewaktu)
  }, [muat])
  useEffect(() => { muat() }, [muat, pemicu])
  return antrean.status === 'siap' && Array.isArray(antrean.data) ? antrean.data.length : null
}
