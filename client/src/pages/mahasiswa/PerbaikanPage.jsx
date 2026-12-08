import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AlertCircle, CheckCircle2, ChevronRight, Upload } from 'lucide-react'
import { ProgresUnggah } from '../../components/ProgresUnggah.jsx'
import { ajukanUlangRequest, bacaHasil, detailPengajuanRequest } from '../../services/api.js'
import { acceptUntuk, periksaBerkas, ukuranTampil } from '../../utils/berkas.js'
import { InputIsian } from '../../components/InputIsian.jsx'
import { fokusKolom, periksaIsian, pesanIsian } from '../../utils/isian.js'

// Perbaiki dan ajukan ulang (#77): mahasiswa membaca catatan staf, mengganti berkas yang Tidak Sesuai
// (berkas lain boleh ikut diganti), lalu mengajukan ulang. Status kembali ke Diajukan.
export function PerbaikanPage({ onSelesai, onOpenHistory }) {
  const { id } = useParams()
  const [detail, setDetail] = useState({ status: 'memuat', data: null, pesan: '' })
  const [keperluan, setKeperluan] = useState('')
  const [isian, setIsian] = useState({}) // isian tambahan layanan: nama -> nilai
  const [files, setFiles] = useState({}) // id syarat -> File
  const [fileErrors, setFileErrors] = useState({})
  const [dragOver, setDragOver] = useState(null)
  const [sending, setSending] = useState(false)
  const [progres, setProgres] = useState(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [galatIsian, setGalatIsian] = useState({}) // nama isian -> pesan di bawah kolom
  const [galatKeperluan, setGalatKeperluan] = useState('')

  useEffect(() => {
    let aktif = true
    detailPengajuanRequest(id)
      .then(bacaHasil)
      .then((data) => {
        if (!aktif) return
        setDetail({ status: 'siap', data, pesan: '' })
        setKeperluan(data.keperluan)
        setIsian(data.data_isian || {})
      })
      .catch((galat) => { if (aktif) setDetail({ status: 'galat', data: null, pesan: galat.message }) })
    return () => { aktif = false }
  }, [id])

  const heading = <><div className="breadcrumb">Layanan Kemahasiswaan FTI / Mahasiswa</div><div className="submission-heading"><div><h1>Perbaiki Pengajuan</h1><p>Ganti berkas yang ditandai tidak sesuai, lalu ajukan ulang.</p></div></div></>

  if (result) {
    return (
      <div className="submission-content">
        {heading}
        <section className="result-card success" role="status">
          <CheckCircle2 size={48} />
          <h2>Perbaikan berhasil dikirim</h2>
          <p>Pengajuan {result.no_referensi} kembali berstatus Diajukan dan akan diperiksa ulang oleh Staf Akademik.</p>
          <div className="flow-actions"><button type="button" className="primary-button" onClick={onOpenHistory}>Lihat Riwayat Pengajuan <ChevronRight size={15} /></button></div>
        </section>
      </div>
    )
  }

  if (detail.status !== 'siap') {
    return (
      <div className="submission-content">
        {heading}
        {detail.status === 'memuat'
          ? <p className="muted-copy" role="status">Memuat pengajuan...</p>
          : <div className="flow-error" role="alert"><AlertCircle size={15} />{detail.pesan}</div>}
      </div>
    )
  }

  const data = detail.data
  if (data.status !== 'perlu_perbaikan') {
    return (
      <div className="submission-content">
        {heading}
        <div className="flow-error" role="alert"><AlertCircle size={15} />Pengajuan {data.no_referensi} tidak sedang menunggu perbaikan, jadi tidak bisa diajukan ulang.</div>
        <div className="flow-actions"><button type="button" className="outline-button" onClick={onOpenHistory}>Kembali ke Riwayat</button></div>
      </div>
    )
  }

  const wajibDiganti = data.berkas.filter((b) => b.status_verifikasi === 'tidak_sesuai')
  const chooseFile = (berkas, file) => {
    if (!file) return
    const problem = periksaBerkas(file, berkas.tipe_file)
    setFileErrors((current) => ({ ...current, [berkas.syarat_layanan_id]: problem }))
    if (!problem) setFiles((current) => ({ ...current, [berkas.syarat_layanan_id]: file }))
  }

  const daftarIsian = data.isian || []
  const isianBerubah = daftarIsian.some((item) => (isian[item.nama] || '').trim() !== ((data.data_isian || {})[item.nama] || ''))

  // Saat kolom yang sudah bermasalah diubah, pesannya diperbarui atau dihapus bila isinya sudah benar.
  const ubahIsian = (item) => (nilai) => {
    setIsian((current) => ({ ...current, [item.nama]: nilai }))
    if (!galatIsian[item.nama]) return
    setGalatIsian((current) => {
      const next = { ...current }
      const pesan = pesanIsian(item, nilai)
      if (pesan) next[item.nama] = pesan
      else delete next[item.nama]
      return next
    })
  }

  const submit = async () => {
    const belum = wajibDiganti.filter((b) => !files[b.syarat_layanan_id])
    // Kolom yang belum benar diberi pesan di bawahnya, lalu layar digulir ke kolom pertama.
    const pesanKeperluan = !data.keperluan_tetap && !keperluan.trim() ? 'Keperluan surat wajib diisi.' : ''
    const hasilIsian = periksaIsian(daftarIsian, isian)
    setGalatKeperluan(pesanKeperluan)
    setGalatIsian(hasilIsian)
    const isianPertama = daftarIsian.find((item) => hasilIsian[item.nama])
    const kolomPertama = pesanKeperluan ? 'perbaikan-keperluan' : isianPertama && `perbaikan-isian-${isianPertama.nama}`
    if (kolomPertama) {
      setError('')
      return fokusKolom(kolomPertama)
    }
    if (belum.length > 0) {
      document.getElementById(`berkas-${belum[0].id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return setError(`Unggah berkas pengganti untuk: ${belum.map((b) => b.nama_syarat).join(', ')}.`)
    }
    const formData = new FormData()
    if (!data.keperluan_tetap && keperluan.trim() !== data.keperluan) formData.append('keperluan', keperluan.trim())
    if (isianBerubah) {
      formData.append('data_isian', JSON.stringify(Object.fromEntries(daftarIsian.map((item) => [item.nama, (isian[item.nama] || '').trim()]))))
    }
    Object.entries(files).forEach(([syaratId, file]) => formData.append(`berkas_${syaratId}`, file))

    setSending(true)
    setProgres(0)
    setError('')
    try {
      const hasil = await bacaHasil(await ajukanUlangRequest(data.id, formData, setProgres))
      setResult(hasil)
      onSelesai(hasil)
    } catch (galat) {
      setError(galat.message)
    } finally {
      setSending(false)
      setProgres(null)
    }
  }

  return (
    <div className="submission-content">
      {heading}
      <section className="flow-card">
        <h2>{data.layanan.nama_layanan}</h2>
        <p className="muted-copy">{data.no_referensi}</p>
        {data.catatan_revisi && <div className="history-detail-catatan"><AlertCircle size={15} /><div><strong>Catatan Staf Akademik</strong><p>{data.catatan_revisi}</p></div></div>}
        {data.keperluan_tetap
          ? <p className="muted-copy">Keperluan: {data.keperluan_tetap}</p>
          : <>
            <label htmlFor="perbaikan-keperluan">Keperluan Surat *</label>
            <textarea id="perbaikan-keperluan" maxLength={500} value={keperluan} onChange={(event) => { setKeperluan(event.target.value); if (event.target.value.trim()) setGalatKeperluan('') }} aria-invalid={galatKeperluan ? true : undefined} aria-describedby={galatKeperluan ? 'perbaikan-keperluan-galat' : undefined} />
            {galatKeperluan && <small id="perbaikan-keperluan-galat" className="isian-galat" role="alert">{galatKeperluan}</small>}
          </>}
        {daftarIsian.map((item) => (
          <div key={item.nama}>
            <label htmlFor={`perbaikan-isian-${item.nama}`}>{item.label}{item.wajib !== false ? ' *' : ''}</label>
            <InputIsian item={item} id={`perbaikan-isian-${item.nama}`} value={isian[item.nama] || ''} onChange={ubahIsian(item)} galat={galatIsian[item.nama]} />
          </div>
        ))}
      </section>

      <section className="flow-card">
        <h2>Berkas pendukung</h2>
        <p className="muted-copy">Berkas bertanda Tidak sesuai wajib diganti. Berkas lain boleh diganti bila perlu. Format PDF/JPG/PNG, maksimal 5 MB.</p>
        {data.berkas.map((berkas) => {
          const wajib = berkas.status_verifikasi === 'tidak_sesuai'
          const baru = files[berkas.syarat_layanan_id]
          const galat = fileErrors[berkas.syarat_layanan_id]
          return (
            <div
              key={berkas.id}
              id={`berkas-${berkas.id}`}
              className={`document-upload${baru ? ' uploaded' : ''}${dragOver === berkas.id ? ' dragging' : ''}${galat || (wajib && !baru) ? ' invalid' : ''}`}
              onDragOver={(event) => { event.preventDefault(); setDragOver(berkas.id) }}
              onDragLeave={() => setDragOver(null)}
              onDrop={(event) => { event.preventDefault(); setDragOver(null); chooseFile(berkas, event.dataTransfer.files[0]) }}
            >
              <div>
                <strong>{berkas.nama_syarat} {wajib ? '* (tidak sesuai, wajib diganti)' : berkas.status_verifikasi === 'sesuai' ? '(sesuai)' : ''}</strong>
                {berkas.catatan_verifikasi && <small className="document-upload-error">Catatan: {berkas.catatan_verifikasi}</small>}
                {galat
                  ? <small className="document-upload-error">{galat}</small>
                  : <small>{baru ? `Pengganti: ${baru.name} · ${ukuranTampil(baru.size)}` : `Berkas saat ini: ${berkas.original_name}`}</small>}
              </div>
              <label className="upload-button"><Upload size={14} /> {baru ? 'Ganti lagi' : 'Unggah pengganti'}<input type="file" accept={acceptUntuk(berkas.tipe_file)} onChange={(event) => { chooseFile(berkas, event.target.files[0]); event.target.value = '' }} /></label>
            </div>
          )
        })}
      </section>

      {error && <div className="flow-error" role="alert"><AlertCircle size={15} />{error}</div>}
      <ProgresUnggah persen={progres} />
      <div className="flow-actions">
        <button type="button" className="outline-button" disabled={sending} onClick={onOpenHistory}>Batal</button>
        <button type="button" className="primary-button" disabled={sending} onClick={submit}>{sending ? 'Mengirim...' : 'Ajukan Ulang'} {!sending && <ChevronRight size={15} />}</button>
      </div>
    </div>
  )
}
