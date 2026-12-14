import { useEffect } from 'react'
import { useDataServer } from './useDataServer.js'

export function useJumlahAntrean(request, pemicu) {
  const [antrean, muat] = useDataServer(request)
  useEffect(() => {
    const pewaktu = window.setInterval(muat, 60 * 1000)
    return () => window.clearInterval(pewaktu)
  }, [muat])
  useEffect(() => { muat() }, [muat, pemicu])
  return antrean.status === 'siap' && Array.isArray(antrean.data) ? antrean.data.length : null
}
