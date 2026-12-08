import { useCallback, useState } from 'react'

// Pengganti window.confirm yang bergaya SILMA. Pakai bersama components/DialogKonfirmasi.jsx:
//   const { konfirmasi, dialog } = useKonfirmasi()
//   if (!(await konfirmasi({ judul, pesan, labelSetuju, jenis: 'bahaya' }))) return
//   ... <DialogKonfirmasi dialog={dialog} />
// jenis: 'bahaya' (tindakan yang memutus akses atau tidak bisa dibatalkan), 'peringatan', atau 'info'.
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
