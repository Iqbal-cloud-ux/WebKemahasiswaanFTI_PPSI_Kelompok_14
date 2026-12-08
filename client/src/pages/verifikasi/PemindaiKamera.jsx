import { useEffect, useRef, useState } from 'react'
import { LoaderCircle } from 'lucide-react'
import { buatPembacaVideo, pesanGalatKamera } from './bacaQr.js'

const JEDA_PINDAI_MS = 120

// Pratinjau kamera yang terus mencari QR. Dipasang hanya saat kamera dinyalakan; kamera dimatikan
// saat komponen dilepas. onTemu(teks) mengembalikan true bila QR diterima (pemindaian berhenti).
export function PemindaiKamera({ onTemu, onGalat }) {
  const videoRef = useRef(null)
  const panggilan = useRef({ onTemu, onGalat })
  const [siap, setSiap] = useState(false)

  useEffect(() => {
    panggilan.current = { onTemu, onGalat }
  })

  useEffect(() => {
    let berhenti = false
    let aliran = null
    let idBingkai = 0
    let terakhir = 0

    const mulai = async () => {
      try {
        const [baca, media] = await Promise.all([
          buatPembacaVideo(),
          navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false }),
        ])
        aliran = media
        if (berhenti) return
        const video = videoRef.current
        video.srcObject = media
        await video.play()
        if (berhenti) return
        setSiap(true)

        const pindai = (waktu) => {
          if (berhenti) return
          if (waktu - terakhir >= JEDA_PINDAI_MS) {
            terakhir = waktu
            const teks = baca(video)
            if (teks && panggilan.current.onTemu(teks)) return
          }
          idBingkai = requestAnimationFrame(pindai)
        }
        idBingkai = requestAnimationFrame(pindai)
      } catch (error) {
        if (!berhenti) panggilan.current.onGalat(pesanGalatKamera(error))
      }
    }
    mulai()

    return () => {
      berhenti = true
      cancelAnimationFrame(idBingkai)
      aliran?.getTracks().forEach((jalur) => jalur.stop())
    }
  }, [])

  return (
    <div className={`vf-kamera ${siap ? 'siap' : ''}`}>
      <video ref={videoRef} muted playsInline aria-label="Pratinjau kamera untuk memindai QR surat" />
      {!siap && (
        <div className="vf-kamera-memuat"><LoaderCircle className="vf-putar" size={26} /><span>Membuka kamera...</span></div>
      )}
      <div className="vf-bingkai" aria-hidden="true"><i /><i /><i /><i />{siap && <b className="vf-garis-pindai" />}</div>
    </div>
  )
}
