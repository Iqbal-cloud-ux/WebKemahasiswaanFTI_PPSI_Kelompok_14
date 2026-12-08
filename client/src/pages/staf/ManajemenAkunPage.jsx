import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Download, FileSpreadsheet, KeyRound, Pencil, RefreshCw, Search, Trash2, Upload, UserCheck, UserPlus, X } from 'lucide-react'
import { useDataServer } from '../../hooks/useDataServer.js'
import { usePesanOtomatis } from '../../hooks/usePesanOtomatis.js'
import { DialogKonfirmasi } from '../../components/DialogKonfirmasi.jsx'
import { useKonfirmasi } from '../../hooks/useKonfirmasi.js'
import { aktifkanAkunRequest, bacaHasil, daftarAkunRequest, imporAkunRequest, resetSandiAkunRequest, tambahAkunRequest, ubahAkunRequest, unduhHasilImporAkunRequest, unduhTemplateAkunRequest } from '../../services/api.js'
import { bacaNim, prodiDariNim } from '../../utils/nim.js'
import { ROLE_LABELS, normalizeRole } from '../../utils/roles.js'

const PAGE_SIZE = 10
// Sama dengan daftar di server/src/services/akunService.js dan server/src/utils/statusStudi.js.
const JENJANG = ['D3', 'D4', 'S1', 'S2', 'S3']
const MAKS_SEMESTER = 14
// Status akun (status_studi.kode dari server) -> label filter dan warna lencana.
const STATUS_AKUN = {
  aktif: { label: 'Aktif', kelas: 'status-selesai' },
  masa_tenggang: { label: 'Lulus (masa tenggang)', kelas: 'status-menunggu-persetujuan' },
  lulus: { label: 'Lulus', kelas: 'status-diproses' },
  lewat_masa_studi: { label: 'Lewat masa studi', kelas: 'status-perlu-perbaikan' },
  nonaktif: { label: 'Nonaktif', kelas: 'status-ditolak' },
}

const labelPeran = (role) => ROLE_LABELS[normalizeRole(role)] || role
const hariIni = () => {
  const sekarang = new Date()
  return `${sekarang.getFullYear()}-${String(sekarang.getMonth() + 1).padStart(2, '0')}-${String(sekarang.getDate()).padStart(2, '0')}`
}
const formatTanggal = (nilai) => (nilai
  ? new Date(`${nilai}T00:00:00`).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
  : '-')

const isianDari = (akun) => ({
  identifier: akun.identifier || '',
  nama: akun.nama || '',
  email: akun.email || '',
  no_hp: akun.no_hp || '',
  prodi: akun.prodi || '',
  jenjang: akun.jenjang || '',
  tgl_lulus: akun.tgl_lulus || '',
  tambahan_semester: String(akun.tambahan_semester || 0),
})
// Isian kosong formulir Tambah Mahasiswa.
const ISIAN_TAMBAH = { identifier: '', nama: '', email: '', no_hp: '', jenjang: '' }

// Pesan di bawah kolom formulir Ubah Data Mahasiswa atau Tambah Mahasiswa yang salah (kolom itu juga diberi warna merah oleh
// utils/validasiForm.js). Dibaca dari validity browser, jadi selalu sesuai atribut required/pattern/min/max.
const pesanKolom = (kolom) => {
  const v = kolom.validity
  const nilai = kolom.value.trim()
  // Kolom Tambah Mahasiswa (id tambah-...) memakai pesan yang sama dengan kolom Ubah (id akun-...).
  switch (kolom.id.replace(/^tambah-/, 'akun-')) {
    case 'akun-nim':
      if (v.valueMissing) return 'NIM wajib diisi.'
      if (!/^\d+$/.test(nilai)) return 'NIM hanya boleh berisi angka.'
      if (nilai.length !== 10) return `NIM harus 10 digit (sekarang ${nilai.length} digit).`
      if (nilai.slice(3, 5) !== '15') return 'Digit ke-4 dan ke-5 NIM harus 15 (kode Fakultas Teknologi Informasi).'
      return 'Digit ke-5 dan ke-6 NIM harus 51, 52, atau 53 (kode program studi).'
    case 'akun-nama':
      return 'Nama wajib diisi.'
    case 'akun-email':
      if (v.valueMissing) return 'Email wajib diisi.'
      return 'Format email belum benar, contoh: nama@contoh.test.'
    case 'akun-lulus':
      if (v.rangeOverflow) return 'Tanggal lulus tidak boleh setelah hari ini.'
      return 'Tanggal lulus belum lengkap.'
    case 'akun-perpanjangan':
      if (v.badInput) return 'Perpanjangan semester hanya boleh berisi angka.'
      if (v.stepMismatch) return 'Perpanjangan semester harus bilangan bulat.'
      return `Perpanjangan semester harus 0 sampai ${MAKS_SEMESTER}.`
    default:
      return kolom.validationMessage
  }
}

// Keterangan kecil di bawah lencana status: semester berjalan atau tanggal akun ditutup.
const keteranganStatus = (status) => {
  if (status.kode === 'masa_tenggang') return `Ditutup ${formatTanggal(status.tutup_pada)}`
  if (status.kode === 'lulus') return `Ditutup sejak ${formatTanggal(status.tutup_pada)}`
  if (status.semester) return `Semester ${status.semester} dari ${status.batas_semester}`
  return null
}

// Manajemen Data dan Akun: daftar akun beserta status studi, perbaikan data mahasiswa, dan impor akun mahasiswa.
// Status akun mahasiswa dihitung server (utils/statusStudi.js). Akun peran lain hanya ditampilkan.
export function ManajemenAkunPage() {
  const [akun, muatAkun] = useDataServer(daftarAkunRequest)
  const { konfirmasi, dialog } = useKonfirmasi()
  const [cari, setCari] = useState('')
  const [peran, setPeran] = useState('mahasiswa')
  const [status, setStatus] = useState('semua')
  const [page, setPage] = useState(1)
  const [sunting, setSunting] = useState(null) // { id, isian }
  const [galatKolom, setGalatKolom] = useState({}) // { id kolom: pesan }
  const [menyimpan, setMenyimpan] = useState(false)
  const [pesan, setPesan] = useState(null) // { jenis: 'success' | 'error', teks }
  const [sandiSementara, setSandiSementara] = useState(null) // { nama, identifier, sandi }; hanya di memori halaman
  const [hasilImpor, setHasilImpor] = useState(null)
  const [memprosesImpor, setMemprosesImpor] = useState(false)
  const formImporRef = useRef(null)
  // Formulir impor tersembunyi sampai staf menekan "Impor dari Excel", agar daftar akun langsung terlihat.
  const [imporTerbuka, setImporTerbuka] = useState(false)
  // Panel Tambah Mahasiswa: tertutup sampai staf menekan "Tambah Mahasiswa", lalu mengembang.
  const [tambahTerbuka, setTambahTerbuka] = useState(false)
  const [isianTambah, setIsianTambah] = useState(ISIAN_TAMBAH)
  const nimTambahRef = useRef(null)
  usePesanOtomatis(pesan, () => setPesan(null), pesan?.jenis === 'success')

  const kataKunci = cari.trim().toLowerCase()
  const tersaring = akun.data
    .filter((item) => peran === 'semua' || item.role === peran)
    .filter((item) => status === 'semua' || item.status_studi.kode === status)
    .filter((item) => `${item.nama} ${item.identifier} ${item.email}`.toLowerCase().includes(kataKunci))
  const pageCount = Math.max(1, Math.ceil(tersaring.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const tampil = tersaring.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const jumlahTertutup = akun.data.filter((item) => item.role === 'mahasiswa' && !['aktif', 'masa_tenggang'].includes(item.status_studi.kode)).length
  const dariNimTambah = bacaNim(isianTambah.identifier)
  const prodiTambah = prodiDariNim(isianTambah.identifier)
  const dariNim = sunting ? bacaNim(sunting.isian.identifier) : null
  const prodiDari = sunting ? prodiDariNim(sunting.isian.identifier) : null

  // Setelah panel Tambah terbuka (dan tidak lagi inert), arahkan kursor ke kolom NIM.
  useEffect(() => {
    if (tambahTerbuka) nimTambahRef.current?.focus({ preventScroll: true })
  }, [tambahTerbuka])

  const ubahFilter = (setter) => (event) => { setter(event.target.value); setPage(1) }
  const ubahIsian = (kolom) => (event) => setSunting((lama) => ({ ...lama, isian: { ...lama.isian, [kolom]: event.target.value } }))

  const ubahTambah = (kolom) => (event) => setIsianTambah((lama) => ({ ...lama, [kolom]: event.target.value }))
  const hapusGalatTambah = () => setGalatKolom((lama) => Object.fromEntries(Object.entries(lama).filter(([id]) => !id.startsWith('tambah-'))))
  const tutupTambah = () => {
    setTambahTerbuka(false)
    setIsianTambah(ISIAN_TAMBAH)
    hapusGalatTambah()
  }
  const alihTambah = () => {
    if (tambahTerbuka) return tutupTambah()
    setPesan(null)
    setTambahTerbuka(true)
  }

  const simpanTambah = async (event) => {
    event.preventDefault()
    setMenyimpan(true)
    setPesan(null)
    setSandiSementara(null)
    try {
      const hasil = await bacaHasil(await tambahAkunRequest(isianTambah))
      setSandiSementara({ nama: hasil.akun.nama, identifier: hasil.akun.identifier, sandi: hasil.kata_sandi_sementara, baru: true })
      tutupTambah()
      // Daftar langsung menampilkan akun yang baru dibuat.
      setCari(hasil.akun.identifier)
      setPeran('mahasiswa')
      setStatus('semua')
      setPage(1)
      muatAkun()
    } catch (galat) {
      setPesan({ jenis: 'error', teks: galat.message })
    } finally {
      setMenyimpan(false)
    }
  }

  const mulaiSunting = (item) => {
    setPesan(null)
    setGalatKolom({})
    setSunting({ id: item.id, isian: isianDari(item) })
  }

  // Kirim formulir memicu event invalid untuk setiap kolom yang salah: simpan pesannya.
  const catatKolomSalah = (event) => {
    const kolom = event.target
    setGalatKolom((lama) => ({ ...lama, [kolom.id]: pesanKolom(kolom) }))
  }
  // Saat kolom yang sudah bermasalah diubah: perbarui pesannya, atau hapus bila isinya sudah benar.
  const periksaKolomSalah = (event) => {
    const kolom = event.target
    if (!galatKolom[kolom.id]) return
    setGalatKolom((lama) => {
      const baru = { ...lama }
      if (kolom.validity.valid) delete baru[kolom.id]
      else baru[kolom.id] = pesanKolom(kolom)
      return baru
    })
  }
  const galat = (id) => (galatKolom[id]
    ? <small id={`${id}-galat`} className="staff-akun-galat-kolom" role="alert">{galatKolom[id]}</small>
    : null)
  const keterangan = (id) => (galatKolom[id] ? `${id}-galat` : undefined)

  const simpan = async (event) => {
    event.preventDefault()
    setMenyimpan(true)
    setPesan(null)
    try {
      const hasil = await bacaHasil(await ubahAkunRequest(sunting.id, sunting.isian))
      setPesan({
        jenis: 'success',
        teks: hasil.berubah.length ? `Data ${hasil.akun.nama} disimpan (${hasil.berubah.join(', ')}).` : 'Tidak ada data yang berubah.',
      })
      setSunting(null)
      muatAkun()
    } catch (galat) {
      setPesan({ jenis: 'error', teks: galat.message })
    } finally {
      setMenyimpan(false)
    }
  }

  const aktifkan = async (item) => {
    const setuju = await konfirmasi({
      jenis: 'info',
      judul: 'Aktifkan kembali akun ini?',
      pesan: `${item.nama} (${item.identifier}) akan bisa masuk lagi dengan kata sandi yang terakhir dipakainya.`,
      labelSetuju: 'Ya, aktifkan',
    })
    if (!setuju) return
    setMenyimpan(true)
    setPesan(null)
    try {
      await bacaHasil(await aktifkanAkunRequest(item.id))
      setPesan({ jenis: 'success', teks: `Akun ${item.nama} sudah aktif kembali.` })
      muatAkun()
    } catch (galat) {
      setPesan({ jenis: 'error', teks: galat.message })
    } finally {
      setMenyimpan(false)
    }
  }

  const resetSandi = async (item) => {
    const setuju = await konfirmasi({
      jenis: 'peringatan',
      judul: 'Reset kata sandi?',
      pesan: `Kata sandi sementara baru akan dibuat untuk ${item.nama} (${item.identifier}).`,
      rincian: ['Semua sesi yang sedang berjalan langsung berakhir.', 'Kata sandi sementara hanya tampil sekali; sampaikan secara pribadi.', 'Mahasiswa wajib menggantinya saat masuk.'],
      labelSetuju: 'Ya, reset sandi',
    })
    if (!setuju) return
    setMenyimpan(true)
    setPesan(null)
    setSandiSementara(null)
    try {
      const hasil = await bacaHasil(await resetSandiAkunRequest(item.id))
      setSandiSementara({ nama: item.nama, identifier: item.identifier, sandi: hasil.kata_sandi_sementara })
    } catch (galat) {
      setPesan({ jenis: 'error', teks: galat.message })
    } finally {
      setMenyimpan(false)
    }
  }

  const unduhTemplate = async () => {
    setPesan(null)
    try {
      const response = await unduhTemplateAkunRequest()
      if (!response.ok) await bacaHasil(response)
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = 'template_akun_mahasiswa.xlsx'
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (galat) {
      setPesan({ jenis: 'error', teks: galat.message })
    }
  }

  const unduhHasilImpor = async () => {
    if (!hasilImpor?.dibuat.length) return
    try {
      const response = await unduhHasilImporAkunRequest(hasilImpor.dibuat)
      if (!response.ok) await bacaHasil(response)
      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = 'hasil_impor_akun_mahasiswa.xlsx'
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (galat) {
      setPesan({ jenis: 'error', teks: galat.message })
    }
  }

  const bersihkanImpor = () => {
    formImporRef.current?.reset()
    setHasilImpor(null)
    setPesan(null)
  }

  const impor = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    const file = form.elements.namedItem('file').files[0]
    if (!file) return
    setMemprosesImpor(true)
    setMenyimpan(true)
    setPesan(null)
    setSandiSementara(null)
    setHasilImpor(null)
    try {
      const hasil = await bacaHasil(await imporAkunRequest(file))
      setHasilImpor(hasil)
      setPesan({
        jenis: 'success',
        teks: `Impor selesai: ${hasil.dibuat.length} akun dibuat, ${hasil.dilewati.length} baris dilewati.`,
      })
      form.reset()
      muatAkun()
    } catch (galat) {
      setPesan({ jenis: 'error', teks: galat.message })
    } finally {
      setMemprosesImpor(false)
      setMenyimpan(false)
    }
  }

  const akunDisunting = sunting && akun.data.find((item) => item.id === sunting.id)

  return (
    <>
      <div className="staff-submissions-heading">
        <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Manajemen Akun</div>
        <h1>Manajemen Data dan Akun</h1>
        <p>Periksa dan perbaiki data mahasiswa. Akun mahasiswa ditutup otomatis 30 hari setelah lulus, atau bila masa studi melewati {MAKS_SEMESTER} semester tanpa perpanjangan.</p>
      </div>

      <section className="staff-panel staff-akun-impor staff-akun-tambah">
        <div className="staff-panel-heading">
          <div>
            <h2><UserPlus size={15} /> Tambah Akun Mahasiswa</h2>
            <p>Buat satu akun mahasiswa. Kata sandi sementara dibuat sistem dan wajib diganti saat login pertama.</p>
          </div>
          <div className="staff-akun-impor-tombol">
            <button type="button" className={tambahTerbuka ? 'staff-aksi' : 'staff-aksi utama'} onClick={alihTambah} disabled={menyimpan} aria-expanded={tambahTerbuka} aria-controls="akun-tambah-lipat">
              {tambahTerbuka ? <><X size={13} /> Tutup</> : <><UserPlus size={13} /> Tambah Mahasiswa</>}
            </button>
          </div>
        </div>
        <div id="akun-tambah-lipat" className="staff-akun-lipat" data-terbuka={tambahTerbuka} inert={!tambahTerbuka}>
          <div className="staff-akun-lipat-isi">
            <form onSubmit={simpanTambah} onInvalidCapture={catatKolomSalah} onChangeCapture={periksaKolomSalah}>
              <div className="staff-akun-form-grid">
                <label className="staff-profile-input" htmlFor="tambah-nim">
                  <span>NIM</span>
                  <input ref={nimTambahRef} id="tambah-nim" inputMode="numeric" required maxLength={10} pattern="[0-9]{3}15[1-3][0-9]{4}" title="NIM FTI: 10 digit angka; digit ke-4 dan ke-5 = 15; digit ke-5 dan ke-6 = 51, 52, atau 53" value={isianTambah.identifier} onChange={ubahTambah('identifier')} aria-describedby={keterangan('tambah-nim')} />
                  {galat('tambah-nim')}
                </label>
                <label className="staff-profile-input" htmlFor="tambah-nama">
                  <span>Nama</span>
                  <input id="tambah-nama" required maxLength={100} value={isianTambah.nama} onChange={ubahTambah('nama')} aria-describedby={keterangan('tambah-nama')} />
                  {galat('tambah-nama')}
                </label>
                <label className="staff-profile-input" htmlFor="tambah-email">
                  <span>Email</span>
                  <input id="tambah-email" type="email" required maxLength={100} value={isianTambah.email} onChange={ubahTambah('email')} aria-describedby={keterangan('tambah-email')} />
                  {galat('tambah-email')}
                </label>
                <label className="staff-profile-input" htmlFor="tambah-hp">
                  <span>Nomor telepon (opsional)</span>
                  <input id="tambah-hp" type="tel" maxLength={20} value={isianTambah.no_hp} onChange={ubahTambah('no_hp')} />
                </label>
                <label className="staff-profile-input" htmlFor="tambah-prodi">
                  <span>Program studi (otomatis dari NIM)</span>
                  <input id="tambah-prodi" value={prodiTambah || ''} placeholder="Terisi setelah NIM lengkap" readOnly />
                </label>
                <label className="staff-profile-input" htmlFor="tambah-jenjang">
                  <span>Jenjang{dariNimTambah?.jenjang ? ' (dari NIM)' : ''}</span>
                  {dariNimTambah?.jenjang ? (
                    <input id="tambah-jenjang" value={dariNimTambah.jenjang} readOnly />
                  ) : (
                    <select id="tambah-jenjang" value={isianTambah.jenjang} onChange={ubahTambah('jenjang')}>
                      <option value="">Belum diisi</option>
                      {JENJANG.map((jenjang) => <option key={jenjang} value={jenjang}>{jenjang}</option>)}
                    </select>
                  )}
                </label>
                <label className="staff-profile-input" htmlFor="tambah-angkatan">
                  <span>Angkatan (dari NIM)</span>
                  <input id="tambah-angkatan" value={dariNimTambah ? dariNimTambah.angkatan : ''} placeholder="Terisi setelah NIM lengkap" readOnly />
                </label>
              </div>
              <p className="staff-akun-catatan">
                NIM atau email yang sudah terdaftar, misalnya dari impor Excel, ditolak; perbaiki akun itu lewat tombol Ubah.
                Tanggal lulus dan perpanjangan semester diatur lewat Ubah setelah akun dibuat.
              </p>
              <div className="staff-akun-aksi">
                <button type="submit" className="staff-profile-save" disabled={menyimpan}>{menyimpan ? 'Menyimpan...' : 'Buat Akun'}</button>
                <button type="button" className="staff-clear-filters" onClick={tutupTambah} disabled={menyimpan}>Batal</button>
              </div>
            </form>
          </div>
        </div>
      </section>

      <section className="staff-panel staff-akun-impor">
        <div className="staff-panel-heading">
          <div>
            <h2><FileSpreadsheet size={15} /> Impor Akun Mahasiswa</h2>
            <p>Unduh template, isi data mahasiswa, lalu unggah kembali. Maksimal 100 baris data per file.</p>
          </div>
          <div className="staff-akun-impor-tombol">
            <button type="button" className="staff-aksi" onClick={unduhTemplate} disabled={memprosesImpor}>
              <Download size={13} /> Unduh Template
            </button>
            <button type="button" className={imporTerbuka ? 'staff-aksi' : 'staff-aksi utama'} onClick={() => setImporTerbuka((buka) => !buka)} disabled={memprosesImpor} aria-expanded={imporTerbuka} aria-controls="akun-impor-form">
              {imporTerbuka ? <><X size={13} /> Tutup</> : <><Upload size={13} /> Impor dari Excel</>}
            </button>
          </div>
        </div>
        {imporTerbuka && <>
        <form ref={formImporRef} id="akun-impor-form" className="staff-akun-impor-form" onSubmit={impor}>
          <label className="staff-profile-input" htmlFor="akun-template">
            <span>File template (.xlsx)</span>
            <input id="akun-template" name="file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" required disabled={memprosesImpor} />
          </label>
          <button type="submit" className="staff-profile-save" disabled={memprosesImpor}>
            <Upload size={14} /> {memprosesImpor ? 'Memproses...' : 'Impor Akun'}
          </button>
          <button type="button" className="staff-clear-filters staff-akun-batal-impor" onClick={bersihkanImpor} disabled={memprosesImpor}>
            <Trash2 size={13} /> Hapus pilihan / batal
          </button>
        </form>
        <p className="staff-akun-catatan">NIM, nama, dan email wajib diisi. Program studi, angkatan, dan jenjang S1 dibaca dari NIM; baris dengan kode prodi tak dikenal akan dilewati. Sandi sementara dibuat sistem, dapat diunduh pada hasil impor, dan harus disampaikan secara pribadi kepada mahasiswa; sandi wajib diganti saat login pertama.</p>
        </>}
      </section>

      {pesan && (
        <div className={`staff-notice ${pesan.jenis}`} role={pesan.jenis === 'error' ? 'alert' : 'status'}>
          {pesan.jenis === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{pesan.teks}</span>
          <button type="button" className="staff-akun-tutup" onClick={() => setPesan(null)} aria-label="Tutup pesan"><X size={15} /></button>
        </div>
      )}

      {sandiSementara && (
        <section className="staff-panel staff-akun-form-panel staff-akun-sandi" aria-label="Kata sandi sementara" role="status">
          <div className="staff-panel-heading">
            <div>
              <h2><KeyRound size={15} /> {sandiSementara.baru ? 'Akun dibuat. ' : ''}Kata sandi sementara untuk {sandiSementara.nama} ({sandiSementara.identifier})</h2>
              <p>Sampaikan langsung kepada mahasiswa (tatap muka atau pesan pribadi). Kata sandi ini tidak akan ditampilkan lagi dan wajib diganti saat ia masuk.</p>
            </div>
            <button type="button" className="staff-akun-tutup" onClick={() => setSandiSementara(null)} aria-label="Tutup kata sandi sementara"><X size={15} /></button>
          </div>
          <code className="staff-akun-sandi-teks">{sandiSementara.sandi}</code>
        </section>
      )}

      {hasilImpor && (
        <section className="staff-panel staff-akun-impor-hasil" aria-label="Hasil impor akun">
          <div className="staff-panel-heading">
            <div>
              <h2>Hasil Impor</h2>
              <p>{hasilImpor.dibuat.length} akun dibuat · {hasilImpor.dilewati.length} baris dilewati.</p>
            </div>
            <div className="staff-akun-impor-hasil-aksi">
              {hasilImpor.dibuat.length > 0 && <button type="button" className="staff-review-button staff-akun-ubah" onClick={unduhHasilImpor}><Download size={13} /> Unduh hasil + sandi</button>}
              <button type="button" className="staff-review-button staff-akun-ubah staff-akun-hapus-hasil" onClick={bersihkanImpor}><Trash2 size={13} /> Hapus hasil / impor ulang</button>
            </div>
          </div>
          {hasilImpor.dibuat.length > 0 && (
            <>
              <p className="staff-akun-catatan">Sandi sementara hanya tersedia di halaman ini dan file hasil unduhan. Simpan dengan aman, sampaikan melalui jalur pribadi, lalu hapus hasil setelah selesai.</p>
              <div className="staff-table-wrap">
                <table className="staff-submission-table staff-akun-kredensial">
                  <thead><tr><th>Nama</th><th>NIM</th><th>Email</th><th>Program Studi</th><th>Sandi sementara</th></tr></thead>
                  <tbody>{hasilImpor.dibuat.map((item) => (
                    <tr key={item.baris}><td>{item.nama}</td><td>{item.identifier}</td><td>{item.email}</td><td>{item.prodi}</td><td><code>{item.kata_sandi_sementara}</code></td></tr>
                  ))}</tbody>
                </table>
              </div>
            </>
          )}
          {hasilImpor.dilewati.length > 0 && (
            <div className="staff-akun-impor-gagal">
              <h3>Baris yang dilewati</h3>
              <ul>{hasilImpor.dilewati.map((item) => <li key={`${item.baris}-${item.alasan}`}>Baris {item.baris}: {item.alasan}</li>)}</ul>
            </div>
          )}
        </section>
      )}

      {sunting && (
        <section className="staff-panel staff-akun-form-panel" aria-label="Ubah data mahasiswa">
          <div className="staff-panel-heading">
            <div>
              <h2>Ubah Data Mahasiswa</h2>
              <p>{akunDisunting ? `${akunDisunting.nama} · ${akunDisunting.identifier}` : ''}. Kata sandi dan peran akun tidak diubah di sini.</p>
            </div>
          </div>
          <form onSubmit={simpan} onInvalidCapture={catatKolomSalah} onChangeCapture={periksaKolomSalah}>
            <div className="staff-akun-form-grid">
              <label className="staff-profile-input" htmlFor="akun-nim">
                <span>NIM</span>
                <input id="akun-nim" inputMode="numeric" required maxLength={10} pattern="[0-9]{3}15[0-9]{5}" title="NIM FTI: 10 digit angka, digit ke-4 dan ke-5 = 15" value={sunting.isian.identifier} onChange={ubahIsian('identifier')} aria-describedby={keterangan('akun-nim')} />
                {galat('akun-nim')}
              </label>
              <label className="staff-profile-input" htmlFor="akun-nama">
                <span>Nama</span>
                <input id="akun-nama" required maxLength={100} value={sunting.isian.nama} onChange={ubahIsian('nama')} aria-describedby={keterangan('akun-nama')} />
                {galat('akun-nama')}
              </label>
              <label className="staff-profile-input" htmlFor="akun-email">
                <span>Email</span>
                <input id="akun-email" type="email" required maxLength={100} value={sunting.isian.email} onChange={ubahIsian('email')} aria-describedby={keterangan('akun-email')} />
                {galat('akun-email')}
              </label>
              <label className="staff-profile-input" htmlFor="akun-hp">
                <span>Nomor telepon (opsional)</span>
                <input id="akun-hp" type="tel" maxLength={20} value={sunting.isian.no_hp} onChange={ubahIsian('no_hp')} />
              </label>
              <label className="staff-profile-input" htmlFor="akun-prodi">
                <span>Program studi{prodiDari ? ' (otomatis dari NIM)' : ''}</span>
                <input id="akun-prodi" maxLength={100} value={prodiDari || sunting.isian.prodi} readOnly={Boolean(prodiDari)} onChange={ubahIsian('prodi')} />
              </label>
              <label className="staff-profile-input" htmlFor="akun-jenjang">
                <span>Jenjang{dariNim?.jenjang ? ' (dari NIM)' : ''}</span>
                {dariNim?.jenjang ? (
                  <input id="akun-jenjang" value={dariNim.jenjang} readOnly />
                ) : (
                  <select id="akun-jenjang" value={sunting.isian.jenjang} onChange={ubahIsian('jenjang')}>
                    <option value="">Belum diisi</option>
                    {JENJANG.map((jenjang) => <option key={jenjang} value={jenjang}>{jenjang}</option>)}
                  </select>
                )}
              </label>
              <label className="staff-profile-input" htmlFor="akun-angkatan">
                <span>Angkatan (dari NIM)</span>
                <input id="akun-angkatan" value={dariNim ? dariNim.angkatan : '-'} readOnly />
              </label>
              <label className="staff-profile-input" htmlFor="akun-lulus">
                <span>Tanggal lulus (kosongkan bila belum lulus)</span>
                <input id="akun-lulus" type="date" max={hariIni()} value={sunting.isian.tgl_lulus} onChange={ubahIsian('tgl_lulus')} aria-describedby={keterangan('akun-lulus')} />
                {galat('akun-lulus')}
              </label>
              <label className="staff-profile-input" htmlFor="akun-perpanjangan">
                <span>Perpanjangan semester (cuti)</span>
                <input id="akun-perpanjangan" type="number" min="0" max={MAKS_SEMESTER} step="1" value={sunting.isian.tambahan_semester} onChange={ubahIsian('tambahan_semester')} aria-describedby={keterangan('akun-perpanjangan')} />
                {galat('akun-perpanjangan')}
              </label>
            </div>
            <p className="staff-akun-catatan">
              Angkatan dan jenjang diambil dari NIM, lalu dipakai untuk menghitung masa studi dan syarat Permohonan Penyesuaian UKT.
              Akun ditutup 30 hari setelah tanggal lulus; tanggal ini terisi otomatis saat Surat Keterangan Lulus terbit.
              Perpanjangan semester menambah batas {MAKS_SEMESTER} semester, misalnya untuk mahasiswa yang pernah cuti.
            </p>
            <div className="staff-akun-aksi">
              <button type="submit" className="staff-profile-save" disabled={menyimpan}>{menyimpan ? 'Menyimpan...' : 'Simpan Perubahan'}</button>
              <button type="button" className="staff-clear-filters" onClick={() => { setSunting(null); setGalatKolom({}) }} disabled={menyimpan}>Batal</button>
            </div>
          </form>
        </section>
      )}

      <section className="staff-panel staff-filters-panel staff-akun-filter" aria-label="Filter akun">
        <div className="staff-filter-grid">
          <label className="staff-filter-field staff-search-field" htmlFor="akun-cari">
            <span>Cari akun</span>
            <span className="staff-search-control"><input id="akun-cari" type="search" value={cari} onChange={ubahFilter(setCari)} placeholder="Cari nama, NIM/NIP, atau email" /><Search size={16} /></span>
          </label>
          <label className="staff-filter-field" htmlFor="akun-peran">
            <span>Peran</span>
            <select id="akun-peran" value={peran} onChange={ubahFilter(setPeran)}>
              <option value="semua">Semua peran</option>
              {['mahasiswa', 'staf', 'kasi', 'kakor', 'wadek1', 'dekan'].map((role) => <option key={role} value={role}>{labelPeran(role)}</option>)}
            </select>
          </label>
          <label className="staff-filter-field" htmlFor="akun-status">
            <span>Status akun</span>
            <select id="akun-status" value={status} onChange={ubahFilter(setStatus)}>
              <option value="semua">Semua status</option>
              {Object.entries(STATUS_AKUN).map(([kode, { label }]) => <option key={kode} value={kode}>{label}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="staff-panel staff-all-submissions">
        <div className="staff-panel-heading">
          <h2>Daftar Akun · {tersaring.length}</h2>
          {jumlahTertutup > 0 && <p>{jumlahTertutup} akun mahasiswa tertutup (lulus, lewat masa studi, atau nonaktif).</p>}
        </div>
        {akun.status === 'memuat' && <div className="staff-access-message" role="status"><RefreshCw size={15} /> Memuat akun...</div>}
        {akun.status === 'galat' && <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{akun.pesan}</span></div>}
        <div className="staff-table-wrap">
          <table className="staff-submission-table">
            <thead><tr>
              <th>Peran</th><th>Nama / NIM-NIP</th><th>Email</th><th>Program Studi</th><th>Jenjang · Angkatan</th><th>Status</th><th>Aksi</th>
            </tr></thead>
            <tbody>
              {tampil.map((item) => (
                <tr key={item.id}>
                  <td>{labelPeran(item.role)}</td>
                  <td><strong>{item.nama}</strong><span>{item.identifier}</span></td>
                  <td>{item.email}</td>
                  <td>{item.prodi || '-'}</td>
                  <td>{item.role === 'mahasiswa' ? `${item.jenjang || '-'} · ${item.angkatan || '-'}` : '-'}</td>
                  <td>
                    <span className={`staff-submission-status ${STATUS_AKUN[item.status_studi.kode]?.kelas || ''}`}>{item.status_studi.label}</span>
                    {item.role === 'mahasiswa' && keteranganStatus(item.status_studi) && <small className="staff-akun-keterangan">{keteranganStatus(item.status_studi)}</small>}
                  </td>
                  <td>
                    {item.role === 'mahasiswa' ? (
                      <span className="staff-akun-tombol">
                        <button type="button" className="staff-aksi" onClick={() => mulaiSunting(item)} disabled={menyimpan}><Pencil size={13} /> Ubah</button>
                        <button type="button" className="staff-aksi" onClick={() => resetSandi(item)} disabled={menyimpan}><KeyRound size={13} /> Reset Sandi</button>
                        {item.status_studi.kode === 'nonaktif' && <button type="button" className="staff-aksi utama" onClick={() => aktifkan(item)} disabled={menyimpan}><UserCheck size={13} /> Aktifkan</button>}
                      </span>
                    ) : '-'}
                  </td>
                </tr>
              ))}
              {akun.status === 'siap' && tampil.length === 0 && <tr><td className="staff-empty-results" colSpan="7">Tidak ada akun yang cocok dengan pencarian atau filter ini.</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="staff-pagination">
          <span>Menampilkan {tersaring.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(currentPage * PAGE_SIZE, tersaring.length)} dari {tersaring.length} akun</span>
          <div>
            <button type="button" aria-label="Halaman sebelumnya" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft size={15} /></button>
            <span className="staff-akun-halaman">{currentPage} / {pageCount}</span>
            <button type="button" aria-label="Halaman selanjutnya" disabled={currentPage === pageCount} onClick={() => setPage(currentPage + 1)}><ChevronRight size={15} /></button>
          </div>
        </div>
      </section>
      <DialogKonfirmasi dialog={dialog} />
    </>
  )
}
