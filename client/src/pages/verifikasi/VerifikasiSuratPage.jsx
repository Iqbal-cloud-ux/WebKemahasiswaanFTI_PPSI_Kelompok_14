import { useEffect, useRef, useState } from 'react'
import {
  BadgeCheck, Camera, CameraOff, FileCheck2, FileSearch, FileWarning, ImageUp, Link2, LoaderCircle, LockKeyhole,
  RotateCcw, ScanLine, ShieldAlert, ShieldCheck,
} from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { bacaHasil, verifikasiSuratRequest } from '../../services/api.js'
import { PemindaiKamera } from './PemindaiKamera.jsx'
import { BATAS_GAMBAR, bacaIsiQr, bacaQrDariGambar, kameraDidukung, kodeDariParameter } from './bacaQr.js'

const formatTanggal = (nilai) => {
  const tanggal = new Date(nilai)
  return Number.isNaN(tanggal.getTime())
    ? '-'
    : tanggal.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}

const PILIHAN = [
  { id: 'kamera', label: 'Kamera', ikon: Camera },
  { id: 'gambar', label: 'Gambar QR', ikon: ImageUp },
  { id: 'tautan', label: 'Tautan', ikon: Link2 },
]

const LANGKAH = [
  'Pindai QR di bagian tanda tangan pejabat pada surat.',
  'SILMA mencocokkan nomor surat dan kode hash dengan catatan penerbitan.',
  'Hasil langsung tampil: surat terverifikasi atau tidak.',
]

const BATAS_PDF = 20 * 1024 * 1024

// Sidik jari SHA-256 berkas dihitung di perangkat pemeriksa; isi berkas tidak dikirim ke server.
const hitungSidikJari = async (berkas) => {
  const hasil = await crypto.subtle.digest('SHA-256', await berkas.arrayBuffer())
  return Array.from(new Uint8Array(hasil), (bait) => bait.toString(16).padStart(2, '0')).join('')
}

const HASIL_BERKAS = {
  cocok: { ikon: FileCheck2, judul: 'Berkas PDF asli', teks: 'Berkas ini sama persis dengan surat resmi di arsip SILMA. Isinya tidak diubah.' },
  berbeda: { ikon: FileWarning, judul: 'Berkas PDF berbeda dari surat resmi', teks: 'Isi berkas ini tidak sama dengan surat yang diterbitkan, kemungkinan telah diubah. Jangan menerima berkas ini; minta pemilik surat mengunduh ulang dari SILMA atau hubungi Fakultas Teknologi Informasi.' },
  tidak_tersedia: { ikon: FileWarning, judul: 'Berkas belum bisa dicocokkan', teks: 'Arsip PDF surat ini sedang tidak tersedia di server. Hubungi Fakultas Teknologi Informasi untuk konfirmasi.' },
}

const QR_BUKAN_SURAT = 'QR terbaca, tetapi bukan QR surat SILMA. Arahkan kamera ke QR di bagian tanda tangan surat.'

export function VerifikasiSuratPage() {
  const [parameter, setParameter] = useSearchParams()
  const [kodeAwal] = useState(() => kodeDariParameter(parameter))
  const sudahDiperiksa = useRef(false)
  const inputGambar = useRef(null)
  const [mode, setMode] = useState(() => (kameraDidukung() ? 'kamera' : 'tautan'))
  const [kameraAktif, setKameraAktif] = useState(false)
  const [petunjuk, setPetunjuk] = useState('')
  const [payload, setPayload] = useState('')
  const [hasil, setHasil] = useState(null)
  const [pesanGalat, setPesanGalat] = useState('')
  const [memeriksa, setMemeriksa] = useState(Boolean(kodeAwal))
  const [membacaGambar, setMembacaGambar] = useState(false)
  const [kode, setKode] = useState(kodeAwal)
  const inputPdf = useRef(null)
  const [cekBerkas, setCekBerkas] = useState({ status: '', nama: '', pesan: '' })

  // Dibuka dari QR: periksa langsung, cukup sekali (StrictMode menjalankan efek dua kali saat
  // pengembangan, dan setiap pemeriksaan dicatat server di public_verification).
  useEffect(() => {
    if (!kodeAwal || sudahDiperiksa.current) return
    sudahDiperiksa.current = true
    verifikasiSuratRequest(kodeAwal)
      .then(bacaHasil)
      .then(setHasil)
      .catch((error) => setPesanGalat(error.message))
      .finally(() => setMemeriksa(false))
  }, [kodeAwal])

  const jalankanPeriksa = async (kode) => {
    setKode(kode)
    setCekBerkas({ status: '', nama: '', pesan: '' })
    setHasil(null)
    setPesanGalat('')
    setPetunjuk('')
    setMemeriksa(true)
    try {
      setHasil(await bacaHasil(await verifikasiSuratRequest(kode)))
    } catch (error) {
      setPesanGalat(error.message)
    } finally {
      setMemeriksa(false)
    }
  }

  const gantiMode = (baru) => {
    setMode(baru)
    setKameraAktif(false)
    setPesanGalat('')
    setPetunjuk('')
  }

  // Dari kamera: QR surat yang sah langsung diperiksa dan kamera dimatikan.
  const qrDariKamera = (teks) => {
    const kode = bacaIsiQr(teks)
    if (!kode) {
      setPetunjuk(QR_BUKAN_SURAT)
      return false
    }
    navigator.vibrate?.(60)
    setKameraAktif(false)
    jalankanPeriksa(kode)
    return true
  }

  const galatKamera = (pesan) => {
    setKameraAktif(false)
    setPesanGalat(pesan)
  }

  const pilihGambar = async (event) => {
    const berkas = event.target.files?.[0]
    event.target.value = ''
    if (!berkas) return
    setPesanGalat('')
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(berkas.type)) {
      setPesanGalat('Pilih gambar berformat PNG, JPG, atau WEBP yang memuat QR surat.')
      return
    }
    if (berkas.size > BATAS_GAMBAR) {
      setPesanGalat('Ukuran gambar maksimal 10 MB.')
      return
    }
    setMembacaGambar(true)
    try {
      const kode = bacaIsiQr(await bacaQrDariGambar(berkas))
      if (kode) await jalankanPeriksa(kode)
      else setPesanGalat('QR surat tidak ditemukan pada gambar. Pastikan QR terlihat utuh, tajam, dan tidak terpotong.')
    } catch {
      setPesanGalat('Gambar tidak bisa dibaca. Coba foto atau tangkapan layar lain.')
    } finally {
      setMembacaGambar(false)
    }
  }

  const periksaTautan = (event) => {
    event.preventDefault()
    const kode = bacaIsiQr(payload)
    if (!kode) {
      setPesanGalat('Data QR tidak terbaca. Tempelkan tautan atau teks hasil pemindaian QR yang memuat nomor dan hash surat.')
      return
    }
    jalankanPeriksa(kode)
  }

  // KNF-03.a: setelah QR terverifikasi, cocokkan berkas PDF yang diterima dengan arsip resmi.
  const pilihPdf = async (event) => {
    const berkas = event.target.files?.[0]
    event.target.value = ''
    if (!berkas || !kode) return
    const galat = (pesan) => setCekBerkas({ status: '', nama: berkas.name, pesan })
    if (berkas.type !== 'application/pdf' && !berkas.name.toLowerCase().endsWith('.pdf')) return galat('Pilih berkas berformat PDF.')
    if (berkas.size > BATAS_PDF) return galat('Ukuran berkas PDF maksimal 20 MB.')
    if (!window.crypto?.subtle) return galat('Pemeriksaan berkas hanya bisa dilakukan bila halaman dibuka lewat HTTPS.')
    setCekBerkas({ status: 'memeriksa', nama: berkas.name, pesan: '' })
    try {
      const hashBerkas = await hitungSidikJari(berkas)
      const jawaban = await bacaHasil(await verifikasiSuratRequest({ ...kode, hash_berkas: hashBerkas }))
      if (!jawaban.valid || !HASIL_BERKAS[jawaban.berkas]) return galat('Berkas tidak dapat dicocokkan. Coba periksa ulang QR surat.')
      setCekBerkas({ status: jawaban.berkas, nama: berkas.name, pesan: '' })
    } catch (error) {
      galat(error.message || 'Berkas tidak bisa dibaca. Coba berkas lain.')
    }
  }

  const periksaLagi = () => {
    setKode(null)
    setCekBerkas({ status: '', nama: '', pesan: '' })
    setPayload('')
    setHasil(null)
    setPesanGalat('')
    setPetunjuk('')
    if (parameter.size > 0) setParameter({}, { replace: true })
  }

  return (
    <main className="vf-halaman">
      <div className="vf-wadah">
        <aside className="vf-info">
          <div className="vf-merek">
            <img src="/silma-ikon.png" alt="" />
            <div><strong>SILMA</strong><span>Sistem Informasi Layanan Mahasiswa · FTI Unand</span></div>
          </div>
          <span className="vf-lencana"><ShieldCheck size={14} /> Layanan publik · tanpa login</span>
          <h1>Verifikasi Keaslian Surat</h1>
          <p className="vf-lead">Pastikan surat dari Fakultas Teknologi Informasi Universitas Andalas benar diterbitkan melalui SILMA.</p>
          <ol className="vf-langkah">
            {LANGKAH.map((teks, indeks) => <li key={teks}><span>{indeks + 1}</span>{teks}</li>)}
          </ol>
          <p className="vf-privasi"><LockKeyhole size={14} /> Hanya nomor, jenis, tanggal terbit, dan status surat yang ditampilkan. Data pribadi tidak ditampilkan, dan gambar dari kamera tidak dikirim ke server.</p>
        </aside>

        <section className="vf-kerja" aria-live="polite">
          {memeriksa && (
            <div className="vf-memuat">
              <LoaderCircle className="vf-putar" size={36} />
              <strong>Memeriksa surat...</strong>
              <span>Mencocokkan nomor dan kode hash dengan catatan penerbitan.</span>
            </div>
          )}

          {!memeriksa && hasil && (
            <div className={`vf-hasil ${hasil.valid ? 'valid' : 'invalid'}`}>
              <div className="vf-hasil-ikon">{hasil.valid ? <BadgeCheck size={40} /> : <ShieldAlert size={40} />}</div>
              <h2>{hasil.valid ? 'Surat Terverifikasi' : 'Surat Tidak Terverifikasi'}</h2>
              <p>
                {hasil.valid
                  ? 'Nomor dan kode hash cocok dengan catatan penerbitan surat di SILMA. Pastikan isi surat yang Anda pegang sesuai dengan data di bawah ini.'
                  : 'Data QR tidak cocok dengan catatan surat terbit. Surat ini mungkin bukan terbitan SILMA atau datanya telah diubah. Hubungi Fakultas Teknologi Informasi untuk konfirmasi.'}
              </p>
              {hasil.valid && (
                <dl>
                  <div><dt>Nomor Surat</dt><dd>{hasil.surat.nomor}</dd></div>
                  <div><dt>Jenis Surat</dt><dd>{hasil.surat.jenis}</dd></div>
                  <div><dt>Tanggal Terbit</dt><dd>{formatTanggal(hasil.surat.tanggal_terbit)}</dd></div>
                  <div><dt>Status</dt><dd><span className="vf-status">{hasil.surat.status}</span></dd></div>
                </dl>
              )}
              {hasil.valid && (
                <div className={`vf-cek-berkas ${cekBerkas.status}`}>
                  {HASIL_BERKAS[cekBerkas.status] ? (() => {
                    const { ikon: Ikon, judul, teks } = HASIL_BERKAS[cekBerkas.status]
                    return (
                      <div className="vf-cek-hasil" role="status">
                        <Ikon size={22} />
                        <div><strong>{judul}</strong><span>{teks}</span><small>{cekBerkas.nama}</small></div>
                      </div>
                    )
                  })() : (
                    <div className="vf-cek-ajak">
                      <FileSearch size={22} />
                      <div>
                        <strong>Punya berkas PDF surat ini?</strong>
                        <span>Cocokkan berkasnya untuk memastikan isinya tidak diubah. Berkas dibaca di perangkat Anda dan tidak diunggah.</span>
                      </div>
                    </div>
                  )}
                  {cekBerkas.pesan && <div className="vf-pesan galat" role="alert"><ShieldAlert size={16} /><span>{cekBerkas.pesan}</span></div>}
                  <button type="button" className="vf-tombol vf-tombol-garis" onClick={() => inputPdf.current?.click()} disabled={cekBerkas.status === 'memeriksa'}>
                    {cekBerkas.status === 'memeriksa' ? <><LoaderCircle className="vf-putar" size={16} /> Mencocokkan berkas...</> : <><FileSearch size={16} /> {cekBerkas.status ? 'Cocokkan Berkas Lain' : 'Cocokkan Berkas PDF'}</>}
                  </button>
                  <input ref={inputPdf} type="file" accept="application/pdf,.pdf" onChange={pilihPdf} hidden />
                  <small className="vf-cek-catatan">Gunakan PDF yang diunduh langsung dari SILMA. Berkas hasil cetak ulang, pindaian, atau yang disimpan ulang lewat aplikasi lain akan terbaca berbeda.</small>
                </div>
              )}
              <p className="vf-catatan">Pengesahan berupa persetujuan elektronik beserta kode verifikasi.</p>
              <button type="button" className="vf-tombol vf-tombol-garis" onClick={periksaLagi}><RotateCcw size={16} /> Periksa Surat Lain</button>
            </div>
          )}

          {!memeriksa && !hasil && (
            <>
              <div className="vf-kepala-kerja">
                <h2>Pilih cara memeriksa</h2>
                <p>Gunakan kamera, foto QR, atau tautan dari hasil pindaian.</p>
              </div>

              <div className="vf-tab" role="tablist" aria-label="Cara memeriksa surat">
                {PILIHAN.map(({ id, label, ikon: Ikon }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    id={`tab-${id}`}
                    aria-selected={mode === id}
                    aria-controls={`panel-${id}`}
                    className={mode === id ? 'aktif' : ''}
                    onClick={() => gantiMode(id)}
                  >
                    <Ikon size={16} /><span>{label}</span>
                  </button>
                ))}
              </div>

              {pesanGalat && <div className="vf-pesan galat" role="alert"><ShieldAlert size={16} /><span>{pesanGalat}</span></div>}

              {mode === 'kamera' && (
                <div className="vf-panel" role="tabpanel" id="panel-kamera" aria-labelledby="tab-kamera">
                  {kameraAktif ? (
                    <PemindaiKamera onTemu={qrDariKamera} onGalat={galatKamera} />
                  ) : (
                    <div className="vf-kamera vf-kamera-mati">
                      <ScanLine size={44} />
                      <span>Kamera belum menyala</span>
                      <div className="vf-bingkai" aria-hidden="true"><i /><i /><i /><i /></div>
                    </div>
                  )}
                  <p className="vf-petunjuk">{petunjuk || (kameraAktif ? 'Arahkan kamera ke QR di bagian tanda tangan surat. Pemeriksaan berjalan otomatis.' : 'Browser akan meminta izin memakai kamera.')}</p>
                  {kameraAktif ? (
                    <button type="button" className="vf-tombol vf-tombol-garis" onClick={() => { setKameraAktif(false); setPetunjuk('') }}><CameraOff size={16} /> Matikan Kamera</button>
                  ) : (
                    <button type="button" className="vf-tombol" onClick={() => { setPesanGalat(''); setKameraAktif(true) }} disabled={!kameraDidukung()}><Camera size={16} /> Nyalakan Kamera</button>
                  )}
                </div>
              )}

              {mode === 'gambar' && (
                <div className="vf-panel" role="tabpanel" id="panel-gambar" aria-labelledby="tab-gambar">
                  <button type="button" className="vf-unggah" onClick={() => inputGambar.current?.click()} disabled={membacaGambar}>
                    {membacaGambar ? <LoaderCircle className="vf-putar" size={36} /> : <ImageUp size={36} />}
                    <strong>{membacaGambar ? 'Membaca QR...' : 'Pilih foto atau tangkapan layar QR'}</strong>
                    <span>PNG, JPG, atau WEBP, maksimal 10 MB. Gambar dibaca di perangkat Anda dan tidak diunggah.</span>
                  </button>
                  <input ref={inputGambar} type="file" accept="image/png,image/jpeg,image/webp" onChange={pilihGambar} hidden />
                </div>
              )}

              {mode === 'tautan' && (
                <form className="vf-panel" role="tabpanel" id="panel-tautan" aria-labelledby="tab-tautan" onSubmit={periksaTautan}>
                  <label htmlFor="payload-qr">Tautan atau data QR</label>
                  <textarea
                    id="payload-qr"
                    value={payload}
                    onChange={(event) => setPayload(event.target.value)}
                    placeholder="https://.../verifikasi?nomor=...&hash=..."
                    required
                    maxLength={1000}
                    aria-describedby="petunjuk-qr"
                  />
                  <small id="petunjuk-qr">Tempelkan tautan hasil pemindaian QR. Teks JSON dari surat lama juga diterima.</small>
                  <button type="submit" className="vf-tombol"><FileSearch size={16} /> Periksa Keaslian Surat</button>
                </form>
              )}
            </>
          )}
        </section>
      </div>
      <footer className="vf-kaki">Fakultas Teknologi Informasi, Universitas Andalas · © 2026</footer>
    </main>
  )
}
