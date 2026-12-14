import { useEffect, useRef } from 'react'

export function usePesanOtomatis(pesan, tutup, aktif = true, jeda = 5000) {
  const tutupRef = useRef(tutup)
  useEffect(() => { tutupRef.current = tutup })

  useEffect(() => {
    if (!pesan || !aktif) return undefined
    const timer = setTimeout(() => tutupRef.current(), jeda)
    return () => clearTimeout(timer)
  }, [pesan, aktif, jeda])
}
