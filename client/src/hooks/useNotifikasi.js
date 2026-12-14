import { useCallback, useEffect } from 'react'
import { useDataServer } from './useDataServer.js'
import { bacaHasil, bacaNotifikasiRequest, bacaSemuaNotifikasiRequest, notifikasiRequest } from '../services/api.js'

export function useNotifikasi() {
  const [hasil, muat] = useDataServer(notifikasiRequest, { notifikasi: [], belum_dibaca: 0 })
  useEffect(() => {
    const pewaktu = window.setInterval(muat, 60 * 1000)
    return () => window.clearInterval(pewaktu)
  }, [muat])

  const baca = useCallback((id) => bacaNotifikasiRequest(id).then(bacaHasil).catch(() => null).then(muat), [muat])
  const bacaSemua = useCallback(() => bacaSemuaNotifikasiRequest().then(bacaHasil).catch(() => null).then(muat), [muat])

  return {
    daftar: hasil.data?.notifikasi || [],
    belumDibaca: Number(hasil.data?.belum_dibaca) || 0,
    baca,
    bacaSemua,
  }
}
