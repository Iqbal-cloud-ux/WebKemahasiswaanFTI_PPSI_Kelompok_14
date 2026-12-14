import { useCallback, useState } from 'react'

export function useKonfirmasi() {
  const [isi, setIsi] = useState(null)

  const konfirmasi = useCallback((opsi) => new Promise((resolve) => {
    setIsi({ jenis: 'peringatan', labelSetuju: 'Lanjutkan', labelBatal: 'Batal', ...opsi, resolve })
  }), [])

  const selesai = useCallback((setuju) => {
    setIsi((lama) => {
      lama?.resolve(setuju)
      return null
    })
  }, [])

  const dialog = isi ? { ...isi, onSetuju: () => selesai(true), onBatal: () => selesai(false) } : null
  return { konfirmasi, dialog }
}
