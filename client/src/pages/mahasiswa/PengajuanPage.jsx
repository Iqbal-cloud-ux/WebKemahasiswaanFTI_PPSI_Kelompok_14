import { useState } from 'react'
import { hanyaAngkaHp, PANJANG_MAKS_HP } from '../../utils/noHp.js'
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Download, FileText, Trash2, Upload } from 'lucide-react'
import { bacaHasil, kirimPengajuanRequest, unduhFormulirRequest } from '../../services/api.js'
import { acceptUntuk, periksaBerkas, teksTipe, ukuranTampil } from '../../utils/berkas.js'
import { StatusMuat } from './BerandaMahasiswaPage.jsx'
import { tandaiSalah } from '../../utils/validasiForm.js'
import { InputIsian } from '../../components/InputIsian.jsx'
import { ProgresUnggah } from '../../components/ProgresUnggah.jsx'
import { fokusKolom, periksaIsian, pesanIsian, tampilIsian } from '../../utils/isian.js'

const LANGKAH = ['Pilih Layanan', 'Isi Formulir & Unggah Dokumen', 'Tinjau & Kirim']

// Formulir pengajuan 3 langkah: Pilih Layanan, Isi Formulir & Unggah Dokumen, Tinjau & Kirim.
// layanan = { status, data, pesan } dari MahasiswaPortal; initialLayananId terisi bila mahasiswa
// menekan "Ajukan" pada katalog layanan di Beranda. Memilih layanan (di Beranda atau di langkah 1)
// langsung membuka langkah 2, tanpa tombol Lanjut.
export function PengajuanPage({ user, layanan, initialLayananId = null, onCancel, onSubmitted, onOpenHistory }) {
  const [selectedId, setSelectedId] = useState(initialLayananId)
  const [stepDipilih, setStep] = useState(initialLayananId ? 2 : 1)
  const [keperluan, setKeperluan] = useState('')
  const [isian, setIsian] = useState({}) // isian tambahan layanan (misalnya data orang tua): nama -> nilai
  const [noHp, setNoHp] = useState(user.no_hp || '')
  const [files, setFiles] = useState({}) // id syarat -> File
  const [fileErrors, setFileErrors] = useState({}) // id syarat -> pesan
  const [dragOver, setDragOver] = useState(null)
  const [confirmation, setConfirmation] = useState(false)
  const [sending, setSending] = useState(false)
  const [progres, setProgres] = useState(null)
  const [mengunduh, setMengunduh] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)
  const [tandaiKurang, setTandaiKurang] = useState(false) // kotak dokumen wajib yang kosong diberi warna merah
  const [galatIsian, setGalatIsian] = useState({}) // nama isian -> pesan di bawah kolom
  const [galatKeperluan, setGalatKeperluan] = useState('')

  const selected = layanan.data.find((item) => item.id === selectedId)
  const selectedAllowed = selected && selected.kelayakan?.boleh !== false
  // Layanan dari Beranda yang tidak ditemukan atau tidak boleh diajukan: tampilkan langkah 1 beserta alasannya.
  const step = stepDipilih > 1 && layanan.status !== 'memuat' && !selectedAllowed ? 1 : stepDipilih
  const syarat = selected?.syarat || []
  const missingRequired = syarat.filter((item) => item.is_required && !files[item.id])
  // Layanan dengan keperluan tetap (misalnya Aktif Kuliah Orang Tua) tidak menampilkan kolom Keperluan.
  const keperluanTetap = selected?.keperluan_tetap || null
  const daftarIsian = selected?.isian || []

  // Memeriksa Keperluan (bila diminta) dan isian tambahan. Kolom yang belum benar diberi pesan di bawahnya,
  // lalu layar digulir ke kolom pertama. Mengembalikan true bila semuanya sudah benar.
  const periksaFormulir = (denganKeperluan) => {
    const pesanKeperluan = denganKeperluan && !keperluanTetap && !keperluan.trim() ? 'Keperluan surat wajib diisi.' : ''
    const hasil = periksaIsian(daftarIsian, isian)
    setGalatKeperluan(pesanKeperluan)
    setGalatIsian(hasil)
    const isianPertama = daftarIsian.find((item) => hasil[item.nama])
    const pertama = pesanKeperluan ? 'purpose' : isianPertama && `isian-${isianPertama.nama}`
    if (!pertama) return true
    setError('')
    fokusKolom(pertama)
    return false
  }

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

  const chooseFile = (item, file) => {
    if (!file) return
    const problem = periksaBerkas(file, item.tipe_file)
    setFileErrors((current) => ({ ...current, [item.id]: problem }))
    if (!problem) setFiles((current) => ({ ...current, [item.id]: file }))
  }

  const removeFile = (syaratId) => {
    setFiles((current) => {
      const next = { ...current }
      delete next[syaratId]
      return next
    })
    setFileErrors((current) => {
      const next = { ...current }
      delete next[syaratId]
      return next
    })
    setError('')
  }

  const chooseService = (item) => {
    if (item.kelayakan?.boleh === false) return
    if (item.id !== selectedId) {
      setFiles({})
      setFileErrors({})
      setIsian({})
      setTandaiKurang(false)
      setGalatIsian({})
      setGalatKeperluan('')
    }
    setSelectedId(item.id)
    setError('')
    setStep(2)
  }

  // Langkah 2 tidak menonaktifkan tombol Lanjut, agar mahasiswa mendapat pesan apa yang masih kurang.
  const canContinue = Boolean(selectedAllowed)
  const goNext = () => {
    // Kolom yang belum benar diberi pesan di bawahnya; dokumen yang kurang tetap disebutkan namanya.
    if (step === 2 && !periksaFormulir(true)) return
    if (step === 2 && missingRequired.length > 0) {
      setTandaiKurang(true)
      document.getElementById(`syarat-${missingRequired[0].id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      return setError(`Dokumen wajib belum diunggah: ${missingRequired.map((item) => item.nama_syarat).join(', ')}.`)
    }
    setError('')
    setStep((current) => Math.min(current + 1, 3))
  }

  // Layanan dengan formulir unduhan (Tidak Menerima Beasiswa, Pengunduran Diri): formulir dibuat server dari data
  // profil dan isian di atas, lalu dicetak, ditandatangani (dan diberi meterai bila diminta), dipindai, dan diunggah.
  const unduhFormulir = async () => {
    if (!periksaFormulir(false)) return
    setMengunduh(true)
    setError('')
    try {
      const response = await unduhFormulirRequest(selected.id, Object.fromEntries(daftarIsian.map((item) => [item.nama, (isian[item.nama] || '').trim()])), noHp.trim())
      if (!response.ok) await bacaHasil(response)
      const url = URL.createObjectURL(await response.blob())
      const tautan = document.createElement('a')
      tautan.href = url
      tautan.download = `formulir-${String(selected.kode_layanan || 'layanan').toLowerCase()}-${user.identifier || 'mahasiswa'}.pdf`
      tautan.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (galat) {
      setError(galat.message || 'Formulir gagal diunduh. Coba lagi beberapa saat lagi.')
    } finally {
      setMengunduh(false)
    }
  }

  const submit = async () => {
    if (!confirmation) { setError(''); return tandaiSalah(document.getElementById('confirmation')) }
    const formData = new FormData()
    formData.append('jenis_layanan_id', String(selected.id))
    if (!keperluanTetap) formData.append('keperluan', keperluan.trim())
    if (daftarIsian.length) {
      formData.append('data_isian', JSON.stringify(Object.fromEntries(daftarIsian.map((item) => [item.nama, (isian[item.nama] || '').trim()]))))
    }
    if (noHp.trim()) formData.append('no_hp', noHp.trim())
    Object.entries(files).forEach(([syaratId, file]) => formData.append(`berkas_${syaratId}`, file))

    setSending(true)
    setProgres(0)
    setError('')
    try {
      const hasil = await bacaHasil(await kirimPengajuanRequest(formData, setProgres))
      setResult(hasil)
      onSubmitted(hasil, noHp.trim())
    } catch (galat) {
      setError(galat.message || 'Pengajuan gagal dikirim. Coba lagi beberapa saat lagi.')
    } finally {
      setSending(false)
      setProgres(null)
    }
  }

  if (result) {
    return (
      <div className="submission-content">
        <div className="breadcrumb">Layanan Kemahasiswaan FTI / Mahasiswa</div>
        <section className="result-card success" role="status">
          <CheckCircle2 size={48} />
          <h2>Pengajuan berhasil dikirim</h2>
          <p>Pengajuan {result.layanan.nama_layanan} sudah diterima dan akan diperiksa oleh Staf Akademik. Status dan notifikasi dapat dipantau di Riwayat Pengajuan.</p>
          <small>Nomor pengajuan: {result.no_referensi}</small>
          <div className="flow-actions"><button type="button" className="outline-button" onClick={onCancel}>Kembali ke Beranda</button><button type="button" className="primary-button" onClick={onOpenHistory}>Lihat Riwayat Pengajuan <ChevronRight size={15} /></button></div>
        </section>
      </div>
    )
  }

  return (
    <div className="submission-content">
      <div className="breadcrumb">Layanan Kemahasiswaan FTI / Mahasiswa</div>
      <div className="submission-heading">
        <div><h1>{step === 1 ? 'Ajukan Layanan' : LANGKAH[step - 1]}</h1><p>Lengkapi data dan dokumen untuk mengajukan layanan.</p></div>
        <button type="button" className="submission-back-button" onClick={onCancel}><ChevronLeft size={16} /> Kembali ke Beranda</button>
      </div>
      <div className="stepper">{LANGKAH.map((label, index) => <div className={`step${step > index + 1 ? ' done' : ''}${step === index + 1 ? ' current' : ''}`} key={label}><span>{step > index + 1 ? <CheckCircle2 size={13} /> : index + 1}</span>{label}</div>)}</div>

      {step === 1 && (
        <section className="flow-card">
          <div className="flow-card-heading"><h2>Pilih layanan yang ingin diajukan</h2><p>Klik salah satu layanan untuk langsung mengisi formulir.</p></div>
          <StatusMuat state={layanan} kosong="Belum ada layanan yang dibuka." />
          <div className="service-choice-list">
            {layanan.data.map((item) => {
              const blocked = item.kelayakan?.boleh === false
              return (
                <button type="button" className={`service-choice${selectedId === item.id ? ' selected' : ''}${blocked ? ' blocked' : ''}`} key={item.id} disabled={blocked} aria-pressed={selectedId === item.id} onClick={() => chooseService(item)}>
                  <span className="service-icon"><FileText size={17} /></span>
                  <span><strong>{item.nama_layanan}</strong><small>{item.deskripsi}</small><small>{item.syarat.length ? `Dokumen: ${item.syarat.map((s) => s.nama_syarat + (s.is_required ? '' : ' (opsional)')).join('; ')}` : 'Tidak perlu mengunggah dokumen pendukung.'}</small>{blocked && <small className="service-choice-reason">{item.kelayakan.alasan}</small>}</span>
                  <span className="choice-radio" />
                </button>
              )
            })}
          </div>
        </section>
      )}

      {step > 1 && !selected && <StatusMuat state={layanan} kosong="" />}

      {step === 2 && selected && (
        <section className="form-flow-grid">
          <div className="flow-card">
            <h2>Data pengajuan</h2>
            <p className="muted-copy">{selected.nama_layanan}</p>
            {keperluanTetap
              ? <p className="muted-copy">Keperluan: {keperluanTetap}</p>
              : <>
                <label htmlFor="purpose">Keperluan Surat *</label>
                <textarea id="purpose" maxLength={500} value={keperluan} onChange={(event) => { setKeperluan(event.target.value); if (event.target.value.trim()) setGalatKeperluan('') }} placeholder="Contoh: pengajuan Beasiswa ABC Tahun 2026" aria-invalid={galatKeperluan ? true : undefined} aria-describedby={galatKeperluan ? 'purpose-galat' : undefined} />
                {galatKeperluan && <small id="purpose-galat" className="isian-galat" role="alert">{galatKeperluan}</small>}
              </>}
            {daftarIsian.length > 0 && <p className="muted-copy">Isi data berikut sesuai dokumen pendukung; Staf Akademik akan memeriksanya.</p>}
            {daftarIsian.map((item) => (
              <div key={item.nama}>
                <label htmlFor={`isian-${item.nama}`}>{item.label}{item.wajib !== false ? ' *' : ''}</label>
                <InputIsian item={item} id={`isian-${item.nama}`} value={isian[item.nama] || ''} onChange={ubahIsian(item)} galat={galatIsian[item.nama]} />
              </div>
            ))}
            <label htmlFor="phone">Nomor Telepon/WhatsApp</label>
            <input id="phone" type="tel" inputMode="numeric" pattern="[0-9]*" maxLength={PANJANG_MAKS_HP} value={noHp} onChange={(event) => setNoHp(hanyaAngkaHp(event.target.value))} placeholder="08xxxxxxxxxx" />
          </div>
          <div className="flow-card">
            <h2>Dokumen pendukung</h2>
            <p className="muted-copy">Format PDF/JPG/PNG, maksimal 5 MB per berkas. Tarik berkas ke kotak, atau tekan Pilih berkas.</p>
            {syarat.length === 0 && <p className="muted-copy">Layanan ini tidak memerlukan dokumen pendukung. Surat dibuat oleh sistem dari data Anda.</p>}
            {selected.formulir_syarat && (
              <div className="formulir-unduh">
                <strong>{selected.formulir_petunjuk?.judul || 'Formulir'}</strong>
                <ol>
                  {(selected.formulir_petunjuk?.langkah || []).map((langkah) => <li key={langkah}>{langkah}</li>)}
                  <li>Kotak unggah: "{selected.formulir_syarat}".</li>
                </ol>
                <button type="button" className="outline-button" disabled={mengunduh} onClick={unduhFormulir}><Download size={14} /> {mengunduh ? 'Menyiapkan formulir...' : 'Unduh formulir terisi'}</button>
              </div>
            )}
            {syarat.map((item) => (
              <div
                className={`document-upload${files[item.id] ? ' uploaded' : ''}${dragOver === item.id ? ' dragging' : ''}${fileErrors[item.id] || (tandaiKurang && item.is_required && !files[item.id]) ? ' invalid' : ''}`}
                key={item.id}
                id={`syarat-${item.id}`}
                onDragOver={(event) => { event.preventDefault(); setDragOver(item.id) }}
                onDragLeave={() => setDragOver(null)}
                onDrop={(event) => { event.preventDefault(); setDragOver(null); chooseFile(item, event.dataTransfer.files[0]) }}
              >
                <div>
                  <strong>{item.nama_syarat} {item.is_required ? '*' : '(opsional)'}{teksTipe(item.tipe_file) !== 'PDF/JPG/PNG' && ` (hanya ${teksTipe(item.tipe_file)})`}</strong>
                  {fileErrors[item.id]
                    ? <small className="document-upload-error">{fileErrors[item.id]}</small>
                    : <small>{files[item.id] ? `${files[item.id].name} · ${ukuranTampil(files[item.id].size)}` : 'Belum diunggah'}</small>}
                </div>
                <div className="upload-actions">
                  <label className="upload-button"><Upload size={14} /> {files[item.id] ? 'Ganti berkas' : 'Pilih berkas'}<input type="file" accept={acceptUntuk(item.tipe_file)} onChange={(event) => { chooseFile(item, event.target.files[0]); event.target.value = '' }} /></label>
                  {files[item.id] && <button type="button" className="upload-remove-button" disabled={sending} onClick={() => removeFile(item.id)} aria-label={`Hapus ${item.nama_syarat}`} title="Hapus berkas yang dipilih"><Trash2 size={14} /> Hapus</button>}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {step === 3 && selected && (
        <section className="flow-card review-card">
          <h2>Periksa kembali pengajuan Anda</h2>
          <div className="review-row"><span>Layanan</span><strong>{selected.nama_layanan}</strong></div>
          <div className="review-row"><span>Nama</span><strong>{user.nama || 'Mahasiswa'}</strong></div>
          <div className="review-row"><span>NIM</span><strong>{user.identifier || '-'}</strong></div>
          <div className="review-row"><span>Program Studi</span><strong>{user.prodi || '-'}</strong></div>
          <div className="review-row"><span>Keperluan</span><strong>{keperluanTetap || keperluan.trim()}</strong></div>
          {daftarIsian.map((item) => <div className="review-row" key={item.nama}><span>{item.label}</span><strong>{tampilIsian(item, isian[item.nama])}</strong></div>)}
          <div className="review-row"><span>Telepon/WhatsApp</span><strong>{noHp.trim() || '-'}</strong></div>
          <h3>Dokumen terunggah</h3>
          {syarat.length === 0 && <p className="muted-copy">Tidak ada dokumen yang perlu diunggah.</p>}
          {syarat.map((item) => <div className="review-document" key={item.id}>{files[item.id] ? <CheckCircle2 size={15} /> : <AlertCircle size={15} />}{item.nama_syarat}<span>{files[item.id]?.name || (item.is_required ? 'Belum diunggah' : 'Tidak dilampirkan')}</span></div>)}
          <label className="confirmation" htmlFor="confirmation"><input id="confirmation" type="checkbox" checked={confirmation} onChange={(event) => setConfirmation(event.target.checked)} /> Saya menyatakan data dan dokumen yang diunggah sudah benar.</label>
        </section>
      )}

      {error && <div className="flow-error" role="alert"><AlertCircle size={15} />{error}</div>}
      <ProgresUnggah persen={progres} />
      <div className="flow-actions">
        <button type="button" className="outline-button" disabled={sending} onClick={step === 1 ? onCancel : () => { setError(''); setStep((current) => current - 1) }}>{step === 1 ? 'Kembali ke Beranda' : 'Kembali'}</button>
        {step === 2
          ? <button type="button" className="primary-button" disabled={!canContinue} onClick={goNext}>Lanjut <ChevronRight size={15} /></button>
          : step === 3 && <button type="button" className="primary-button" disabled={sending} onClick={submit}>{sending ? 'Mengirim...' : 'Kirim Pengajuan'} {!sending && <ChevronRight size={15} />}</button>}
      </div>
    </div>
  )
}
