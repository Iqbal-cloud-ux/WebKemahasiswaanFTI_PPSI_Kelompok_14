import { useCallback, useState } from 'react'
import { RefreshCw, RotateCcw } from 'lucide-react'
import { PdfSematan } from './PdfSematan.jsx'

// Batas ukuran sama dengan server (server/src/services/pengesahanPdfService.js: UKURAN_QR_MIN/MAKS).
const UKURAN_MIN = 0.06
const UKURAN_MAKS = 0.3
// Perbandingan lebar/tinggi halaman A4; server memeriksa ulang dengan ukuran halaman PDF yang sebenarnya.
const LEBAR_PER_TINGGI_A4 = 595.28 / 841.89

const persen = (nilai) => Math.round(nilai * 100)
const batasi = (posisi) => {
  const ukuran = Math.min(UKURAN_MAKS, Math.max(UKURAN_MIN, posisi.ukuran))
  return {
    ...posisi,
    ukuran,
    x: Math.min(1 - ukuran, Math.max(0, posisi.x)),
    y: Math.min(1 - ukuran * LEBAR_PER_TINGGI_A4, Math.max(0, posisi.y)),
  }
}
const sama = (a, b) => Boolean(a && b) && ['halaman', 'x', 'y', 'ukuran'].every((k) => Math.abs(Number(a[k]) - Number(b[k])) < 0.0001)

// Editor posisi kode QR untuk penandatangan (keputusan 6 Desember 2026, docs/alur-status.md): penggeser kiri-kanan,
// atas-bawah, ukuran, dan pilihan halaman; "Perbarui pratinjau" menampilkan PDF draf dengan QR contoh di posisi itu.
// Posisi yang dipakai saat menyetujui adalah posisi pada pratinjau terakhir (onUbah(posisi) atau onUbah(null)).
// muatPratinjau(posisi|null) = fetch PDF pratinjau (header X-Jumlah-Halaman, X-Posisi-Qr).
// wajib = true untuk dokumen pindaian (Pernyataan Beasiswa); bila false, penandatangan boleh memakai posisi bawaan.
export function PengaturPosisiQr({ muatPratinjau, wajib, onUbah }) {
  const [aktif, setAktif] = useState(wajib)
  const [bawaan, setBawaan] = useState(null) // posisi bawaan dari server
  const [jumlahHalaman, setJumlahHalaman] = useState(1)
  const [isian, setIsian] = useState(null) // posisi di penggeser
  const [diterapkan, setDiterapkan] = useState(null) // posisi pada pratinjau terakhir (null = bawaan)

  // Pratinjau memuat ulang setiap kali posisi yang diterapkan berubah. Header dibaca sebelum PDF ditampilkan.
  const muat = useCallback(async () => {
    const response = await muatPratinjau(diterapkan)
    if (response.ok) {
      setJumlahHalaman(Number(response.headers.get('X-Jumlah-Halaman')) || 1)
      const posisiServer = JSON.parse(response.headers.get('X-Posisi-Qr') || 'null')
      if (posisiServer) {
        setBawaan((lama) => lama || posisiServer)
        setIsian((lama) => lama || posisiServer)
      }
    }
    return response
  }, [muatPratinjau, diterapkan])

  const terapkan = (posisi) => {
    const rapi = batasi(posisi)
    setIsian(rapi)
    setDiterapkan(rapi)
    onUbah(rapi)
  }

  const ubahAktif = (nilai) => {
    setAktif(nilai)
    if (!nilai) {
      setDiterapkan(null)
      if (bawaan) setIsian(bawaan)
      onUbah(null)
    }
  }

  const geser = (kunci) => (event) => setIsian((lama) => batasi({ ...lama, [kunci]: Number(event.target.value) / 100 }))
  const belumDiterapkan = aktif && isian && !sama(isian, diterapkan || bawaan)

  return (
    <section className="staff-panel pimpinan-pdf-panel posisi-qr-panel">
      <h2>Posisi Kode QR</h2>
      <p className="posisi-qr-catatan">
        {wajib
          ? 'Surat ini berupa pindaian dari mahasiswa. Letakkan kode QR tepat di kolom tanda tangan Anda (misalnya di bawah "Mengetahui"), agar tidak miring atau menutupi tulisan.'
          : 'Kode QR otomatis diletakkan di ruang tanda tangan Anda. Atur sendiri hanya bila posisinya perlu dipindah.'}
      </p>
      {!wajib && (
        <label className="posisi-qr-toggle"><input type="checkbox" checked={aktif} onChange={(event) => ubahAktif(event.target.checked)} /> Atur posisi kode QR sendiri</label>
      )}

      {aktif && (
        <>
          {isian ? (
            <div className="posisi-qr-kontrol">
              {jumlahHalaman > 1 && (
                <label>Halaman
                  <select value={isian.halaman} onChange={(event) => setIsian((lama) => ({ ...lama, halaman: Number(event.target.value) }))}>
                    {Array.from({ length: jumlahHalaman }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                  </select>
                </label>
              )}
              <label>Kiri – kanan ({persen(isian.x)}%)
                <input type="range" min="0" max={persen(1 - isian.ukuran)} value={persen(isian.x)} onChange={geser('x')} />
              </label>
              <label>Atas – bawah ({persen(isian.y)}%)
                <input type="range" min="0" max={persen(1 - isian.ukuran * LEBAR_PER_TINGGI_A4)} value={persen(isian.y)} onChange={geser('y')} />
              </label>
              <label>Ukuran ({persen(isian.ukuran)}% lebar halaman)
                <input type="range" min={persen(UKURAN_MIN)} max={persen(UKURAN_MAKS)} value={persen(isian.ukuran)} onChange={geser('ukuran')} />
              </label>
              <div className="posisi-qr-tombol">
                <button type="button" className="staff-editor-cancel" disabled={!bawaan} onClick={() => terapkan(bawaan)}><RotateCcw size={13} /> Atur ulang</button>
                <button type="button" className="staff-editor-save" onClick={() => terapkan(isian)}><RefreshCw size={13} /> Perbarui pratinjau</button>
              </div>
              {belumDiterapkan && <p className="posisi-qr-peringatan" role="status">Posisi berubah. Tekan Perbarui pratinjau; surat memakai posisi pada pratinjau terakhir.</p>}
            </div>
          ) : <p className="posisi-qr-catatan">Memuat posisi awal...</p>}
          <PdfSematan muat={muat} judul="Pratinjau posisi kode QR" />
          <p className="posisi-qr-catatan">Pratinjau memakai QR contoh pada draf. QR asli, nomor surat, dan sidik jari SHA-256 dibuat saat surat terbit.</p>
        </>
      )}
    </section>
  )
}
