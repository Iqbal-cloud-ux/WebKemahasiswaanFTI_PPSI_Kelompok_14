import { useCallback, useEffect } from 'react'
import { useDataServer } from './useDataServer.js'
import { bacaHasil, bacaNotifikasiRequest, bacaSemuaNotifikasiRequest, notifikasiRequest } from '../services/api.js'

// Notifikasi lonceng milik pengguna yang login (staf dan pejabat; keputusan pengguna 12 Desember 2026: delegasi
// wewenang diberitahukan lewat lonceng, tanpa email). Diperbarui setiap menit.
// Hasil: { daftar, belumDibaca, baca(id), bacaSemua() }.
export function useNotifikasi() {
  const [hasil, muat] = useDataServer(notifikasiRequest, { notifikasi: [], belum_dibaca: 0 })
  useEffect(() => {
    const pewaktu = window.setInterval(muat, 60 * 1000)
    return () => window.clearInterval(pewaktu)
  }, [muat])

  // Gagal menandai dibaca tidak menghalangi pengguna membuka halaman tujuan.
  const baca = useCallback((id) => bacaNotifikasiRequest(id).then(bacaHasil).catch(() => null).then(muat), [muat])
  const bacaSemua = useCallback(() => bacaSemuaNotifikasiRequest().then(bacaHasil).catch(() => null).then(muat), [muat])

  return {
    daftar: hasil.data?.notifikasi || [],
    belumDibaca: Number(hasil.data?.belum_dibaca) || 0,
    baca,
    bacaSemua,
  }
}
