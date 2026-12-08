import { useEffect, useRef } from 'react'
import { AlertTriangle, HelpCircle, ShieldAlert } from 'lucide-react'

const IKON = { bahaya: ShieldAlert, peringatan: AlertTriangle, info: HelpCircle }

// Jendela konfirmasi bersama (lihat hooks/useKonfirmasi.js). Tombol Batal mendapat fokus lebih dulu agar
// Enter yang tidak disengaja tidak menjalankan tindakan berisiko. Esc atau klik di luar kotak = Batal.
export function DialogKonfirmasi({ dialog }) {
  const kotakRef = useRef(null)
  const batalRef = useRef(null)

  useEffect(() => {
    if (!dialog) return undefined
    const fokusSebelumnya = document.activeElement
    batalRef.current?.focus()
    return () => fokusSebelumnya?.focus?.()
  }, [dialog])

  if (!dialog) return null
  const { judul, pesan, rincian, labelSetuju, labelBatal, jenis, onSetuju, onBatal } = dialog
  const Ikon = IKON[jenis] || AlertTriangle

  const tanganiTombol = (event) => {
    if (event.key === 'Escape') {
      event.stopPropagation()
      onBatal()
      return
    }
    if (event.key !== 'Tab') return
    // Fokus tetap berputar di dalam jendela.
    const tombol = kotakRef.current?.querySelectorAll('button')
    if (!tombol?.length) return
    const pertama = tombol[0]
    const terakhir = tombol[tombol.length - 1]
    if (event.shiftKey && document.activeElement === pertama) { event.preventDefault(); terakhir.focus() }
    else if (!event.shiftKey && document.activeElement === terakhir) { event.preventDefault(); pertama.focus() }
  }

  return (
    <div className="dialog-konfirmasi-latar" onMouseDown={(event) => { if (event.target === event.currentTarget) onBatal() }} onKeyDown={tanganiTombol}>
      <section ref={kotakRef} className={`dialog-konfirmasi ${jenis}`} role="alertdialog" aria-modal="true" aria-labelledby="dialog-konfirmasi-judul" aria-describedby="dialog-konfirmasi-pesan">
        <span className="dialog-konfirmasi-ikon" aria-hidden="true"><Ikon size={22} /></span>
        <div className="dialog-konfirmasi-isi">
          <h2 id="dialog-konfirmasi-judul">{judul}</h2>
          <div id="dialog-konfirmasi-pesan">
            {pesan && <p>{pesan}</p>}
            {rincian?.length > 0 && <ul>{rincian.map((baris) => <li key={baris}>{baris}</li>)}</ul>}
          </div>
        </div>
        <footer>
          <button ref={batalRef} type="button" className="dialog-konfirmasi-batal" onClick={onBatal}>{labelBatal}</button>
          <button type="button" className="dialog-konfirmasi-setuju" onClick={onSetuju}>{labelSetuju}</button>
        </footer>
      </section>
    </div>
  )
}
