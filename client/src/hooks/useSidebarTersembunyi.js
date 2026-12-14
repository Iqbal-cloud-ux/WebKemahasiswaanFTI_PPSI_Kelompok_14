import { useState } from 'react'

const KUNCI = 'silma-sidebar-tersembunyi'

export function useSidebarTersembunyi() {
  const [tersembunyi, setTersembunyi] = useState(() => {
    try { return localStorage.getItem(KUNCI) === '1' } catch { return false }
  })

  const ubah = (nilai) => {
    setTersembunyi(nilai)
    try { localStorage.setItem(KUNCI, nilai ? '1' : '0') } catch { }
  }

  return [tersembunyi, ubah]
}
