import { useEffect, useRef, useState } from 'react'
import { hanyaAngkaHp, PANJANG_MAKS_HP } from '../../utils/noHp.js'
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Download, FileSpreadsheet, KeyRound, Pencil, RefreshCw, Search, Trash2, Upload, UserCheck, UserPlus, X } from 'lucide-react'
import { useDataServer } from '../../hooks/useDataServer.js'
import { usePesanOtomatis } from '../../hooks/usePesanOtomatis.js'
import { DialogKonfirmasi } from '../../components/DialogKonfirmasi.jsx'
import { useKonfirmasi } from '../../hooks/useKonfirmasi.js'
import { aktifkanAkunRequest, bacaHasil, daftarAkunRequest, imporAkunRequest, resetSandiAkunRequest, tambahAkunRequest, ubahAkunRequest, unduhHasilImporAkunRequest, unduhTemplateAkunRequest } from '../../services/api.js'
import { PROGRAM_STUDI, POLA_NIM_INPUT, bacaNim, pesanNim, prodiDariNim } from '../../utils/nim.js'
import { contohEmailMahasiswa, masalahEmailMahasiswa, polaEmailMahasiswa } from '../../utils/identitasAkun.js'
import { ROLE_LABELS, normalizeRole } from '../../utils/roles.js'

const PAGE_SIZE = 10
// Sama dengan daftar di server/src/services/akunService.js dan server/src/utils/statusStudi.js.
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
// 'YYYY-MM-DD HH:mm' dari server -> "15 Desember 2026 pukul 10.00".
const formatWaktu = (nilai) => (nilai
  ? new Date(nilai.replace(' ', 'T')).toLocaleString('id-ID', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' })
  : '-')
// Penanda akun yang belum mengganti kata sandi awal/sementara (migrasi 013).
const keteranganSandi = (item) => {
  if (!item.wajib_ganti_sandi) return null
  if (!item.sandi_awal_kedaluwarsa) return { teks: 'Belum mengganti kata sandi sementara', kedaluwarsa: false }
  if (new Date(item.sandi_awal_kedaluwarsa.replace(' ', 'T')) < new Date()) {
    return { teks: 'Kata sandi awal (NIM) kedaluwarsa: lakukan Reset Sandi', kedaluwarsa: true }
  }
  return { teks: `Belum mengganti kata sandi awal (NIM), berlaku s.d. ${formatWaktu(item.sandi_awal_kedaluwarsa)}`, kedaluwarsa: false }
}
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
const ISIAN_TAMBAH = { identifier: '', nama: '', email: '', no_hp: '', prodi: '' }

// Pesan di bawah kolom formulir Ubah Data Mahasiswa atau Tambah Mahasiswa yang salah (kolom itu juga diberi warna merah oleh
// utils/validasiForm.js). Dibaca dari validity browser, jadi selalu sesuai atribut required/pattern/min/max.
const pesanKolom = (kolom) => {
  const v = kolom.validity
  const nilai = kolom.value.trim()
  // Kolom Tambah Mahasiswa (id tambah-...) memakai pesan yang sama dengan kolom Ubah (id akun-...).
  switch (kolom.id.replace(/^tambah-/, 'akun-')) {
    case 'akun-nim':
      return pesanNim(nilai) || kolom.validationMessage
    case 'akun-nama':
      return 'Nama wajib diisi.'
    case 'akun-email': {
      // NIM dibaca dari kolom NIM pada formulir yang sama (tambah-nim atau akun-nim).
      const nim = document.getElementById(kolom.id.replace(/email$/, 'nim'))?.value
      return masalahEmailMahasiswa(nilai, nim) || kolom.validationMessage
    }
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
  // Jendela Tambah Mahasiswa dan Ubah Data Mahasiswa (mengambang). galatForm = galat server di dalam jendela.
  const [tambahTerbuka, setTambahTerbuka] = useState(false)
  const [galatForm, setGalatForm] = useState('')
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
  const dariNim = sunting ? bacaNim(sunting.isian.identifier) : null

  // Setelah jendela Tambah terbuka, arahkan kursor ke kolom NIM.
  useEffect(() => {
    if (tambahTerbuka) nimTambahRef.current?.focus({ preventScroll: true })
  }, [tambahTerbuka])

  const ubahFilter = (setter) => (event) => { setter(event.target.value); setPage(1) }
  // Email disimpan huruf kecil (aturan server). NIM baru yang sah ikut memperbarui saran program studi.
  const nilaiIsian = (kolom, event) => (kolom === 'email' ? event.target.value.toLowerCase() : kolom === 'no_hp' ? hanyaAngkaHp(event.target.value) : event.target.value)
  const saranProdi = (kolom, nilai) => (kolom === 'identifier' && prodiDariNim(nilai) ? { prodi: prodiDariNim(nilai) } : {})
  const ubahIsian = (kolom) => (event) => {
    const nilai = nilaiIsian(kolom, event)
    setSunting((lama) => ({ ...lama, isian: { ...lama.isian, [kolom]: nilai, ...saranProdi(kolom, nilai) } }))
  }

  const ubahTambah = (kolom) => (event) => {
    const nilai = nilaiIsian(kolom, event)
    setIsianTambah((lama) => ({ ...lama, [kolom]: nilai, ...saranProdi(kolom, nilai) }))
  }
  const hapusGalatTambah = () => setGalatKolom((lama) => Object.fromEntries(Object.entries(lama).filter(([id]) => !id.startsWith('tambah-'))))
  const tutupTambah = () => {
    if (menyimpan) return
    setTambahTerbuka(false)
    setIsianTambah(ISIAN_TAMBAH)
    setGalatForm('')
    hapusGalatTambah()
  }
  const bukaTambah = () => {
    setPesan(null)
    setGalatForm('')
    setSunting(null)
    setTambahTerbuka(true)
  }
  const tutupSunting = () => {
    if (menyimpan) return
    setSunting(null)
    setGalatForm('')
    setGalatKolom({})
  }

  const simpanTambah = async (event) => {
    event.preventDefault()
    setMenyimpan(true)
    setPesan(null)
    setSandiSementara(null)
    setGalatForm('')
    try {
      const hasil = await bacaHasil(await tambahAkunRequest(isianTambah))
      setSandiSementara({ nama: hasil.akun.nama, identifier: hasil.akun.identifier, sandi: hasil.kata_sandi_sementara, baru: true })
      setTambahTerbuka(false)
      setIsianTambah(ISIAN_TAMBAH)
      hapusGalatTambah()
      // Daftar langsung menampilkan akun yang baru dibuat.
      setCari(hasil.akun.identifier)
      setPeran('mahasiswa')
      setStatus('semua')
      setPage(1)
      muatAkun()
    } catch (galat) {
      setGalatForm(galat.message)
    } finally {
      setMenyimpan(false)
    }
  }

  const mulaiSunting = (item) => {
    setPesan(null)
    setGalatForm('')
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
    setGalatForm('')
    try {
      const hasil = await bacaHasil(await ubahAkunRequest(sunting.id, sunting.isian))
      setPesan({
        jenis: 'success',
        teks: hasil.berubah.length ? `Data ${hasil.akun.nama} disimpan (${hasil.berubah.join(', ')}).` : 'Tidak ada data yang berubah.',
      })
      setSunting(null)
      setGalatKolom({})
      muatAkun()
    } catch (galat) {
      setGalatForm(galat.message)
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
            <button type="button" className="staff-aksi utama" onClick={bukaTambah} disabled={menyimpan}><UserPlus size={13} /> Tambah Mahasiswa</button>
          </div>
        </div>
      </section>

      <section className="staff-panel staff-akun-impor">
        <div className="staff-panel-heading">
          <div>
            <h2><FileSpreadsheet size={15} /> Impor Akun Mahasiswa</h2>
            <p>Unduh template, isi data mahasiswa, lalu unggah kembali. Maksimal 100 baris data per file. Kata sandi awal = NIM, berlaku 7 hari.</p>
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
        <p className="staff-akun-catatan">NIM, nama, dan email wajib diisi. Hanya NIM mahasiswa S1 FTI (digit ke-3 sampai ke-5 "115", digit ke-6 1, 2, atau 3) dengan email NIM_nama@student.unand.ac.id yang diterima; baris lain dilewati dan dilaporkan alasannya. Program studi, angkatan, dan jenjang S1 dibaca dari NIM. Sandi sementara dibuat sistem, dapat diunduh pada hasil impor, dan harus disampaikan secara pribadi kepada mahasiswa; sandi wajib diganti saat login pertama.</p>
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
              {hasilImpor.dibuat.length > 0 && <button type="button" className="staff-review-button staff-akun-ubah" onClick={unduhHasilImpor}><Download size={13} /> Unduh hasil</button>}
              <button type="button" className="staff-review-button staff-akun-ubah staff-akun-hapus-hasil" onClick={bersihkanImpor}><Trash2 size={13} /> Hapus hasil / impor ulang</button>
            </div>
          </div>
          {hasilImpor.dibuat.length > 0 && (
            <>
              <p className="staff-akun-catatan">
                Kata sandi awal setiap akun = NIM-nya, berlaku sampai <strong>{formatWaktu(hasilImpor.sandi_awal_berlaku_sampai)}</strong>.
                Mahasiswa wajib menggantinya dan mengisi email notifikasi saat login pertama. Setelah lewat batas itu, akun yang belum
                login perlu Reset Sandi.
              </p>
              <div className="staff-table-wrap">
                <table className="staff-submission-table staff-akun-kredensial">
                  <thead><tr><th>Nama</th><th>NIM</th><th>Email</th><th>Program Studi</th></tr></thead>
                  <tbody>{hasilImpor.dibuat.map((item) => (
                    <tr key={item.baris}><td>{item.nama}</td><td>{item.identifier}</td><td>{item.email}</td><td>{item.prodi}</td></tr>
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
              {['mahasiswa', 'staf', 'kasi', 'kakor', 'wadek1', 'wadek2', 'dekan'].map((role) => <option key={role} value={role}>{labelPeran(role)}</option>)}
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
                    {keteranganSandi(item) && (
                      <small className={`staff-akun-keterangan staff-akun-sandi-awal${keteranganSandi(item).kedaluwarsa ? ' kedaluwarsa' : ''}`}>{keteranganSandi(item).teks}</small>
                    )}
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
      {tambahTerbuka && (
        <div className="staff-editor-overlay" onKeyDown={(event) => { if (event.key === 'Escape') tutupTambah() }}>
          <section className="staff-config-editor staff-akun-jendela" role="dialog" aria-modal="true" aria-labelledby="akun-tambah-judul">
            <header>
              <div><span>MANAJEMEN AKUN</span><h2 id="akun-tambah-judul">Tambah Mahasiswa</h2></div>
              <button type="button" onClick={tutupTambah} disabled={menyimpan} aria-label="Tutup formulir"><X size={18} /></button>
            </header>
            <form onSubmit={simpanTambah} onInvalidCapture={catatKolomSalah} onChangeCapture={periksaKolomSalah}>
              <div className="staff-akun-form-grid">
                <label className="staff-profile-input" htmlFor="tambah-nim">
                  <span>NIM</span>
                  <input ref={nimTambahRef} id="tambah-nim" inputMode="numeric" required maxLength={10} pattern={POLA_NIM_INPUT} title="NIM S1 FTI: 10 digit, digit ke-3 sampai ke-5 = 115, digit ke-6 = 1, 2, atau 3" placeholder="Contoh: 2311529001" value={isianTambah.identifier} onChange={ubahTambah('identifier')} aria-describedby={keterangan('tambah-nim')} />
                  {galat('tambah-nim')}
                </label>
                <label className="staff-profile-input" htmlFor="tambah-nama">
                  <span>Nama</span>
                  <input id="tambah-nama" required maxLength={100} value={isianTambah.nama} onChange={ubahTambah('nama')} aria-describedby={keterangan('tambah-nama')} />
                  {galat('tambah-nama')}
                </label>
                <label className="staff-profile-input" htmlFor="tambah-email">
                  <span>Email</span>
                  <input id="tambah-email" type="email" required maxLength={100} pattern={polaEmailMahasiswa(isianTambah.identifier)} placeholder={contohEmailMahasiswa(isianTambah.identifier)} value={isianTambah.email} onChange={ubahTambah('email')} aria-describedby={keterangan('tambah-email')} />
                  {galat('tambah-email') || <small className="staff-akun-keterangan">Email mahasiswa Unand, diawali NIM yang sama.</small>}
                </label>
                <label className="staff-profile-input" htmlFor="tambah-hp">
                  <span>Nomor telepon (opsional)</span>
                  <input id="tambah-hp" type="tel" inputMode="numeric" pattern="[0-9]*" maxLength={PANJANG_MAKS_HP} value={isianTambah.no_hp} onChange={ubahTambah('no_hp')} />
                </label>
                <label className="staff-profile-input" htmlFor="tambah-prodi">
                  <span>Program studi (saran dari NIM, boleh diganti)</span>
                  <select id="tambah-prodi" value={isianTambah.prodi} onChange={ubahTambah('prodi')}>
                    <option value="">Terisi setelah NIM lengkap</option>
                    {PROGRAM_STUDI.map((prodi) => <option key={prodi} value={prodi}>{prodi}</option>)}
                  </select>
                </label>
                <label className="staff-profile-input" htmlFor="tambah-jenjang">
                  <span>Jenjang</span>
                  <input id="tambah-jenjang" value="S1" readOnly />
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
              {galatForm && <p className="staff-editor-error" role="alert">{galatForm}</p>}
              <div className="staff-editor-actions">
                <button type="button" className="staff-editor-cancel" onClick={tutupTambah} disabled={menyimpan}>Batal</button>
                <button type="submit" className="staff-editor-save" disabled={menyimpan}>{menyimpan ? 'Menyimpan...' : 'Buat Akun'}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      {sunting && (
        <div className="staff-editor-overlay" onKeyDown={(event) => { if (event.key === 'Escape') tutupSunting() }}>
          <section className="staff-config-editor staff-akun-jendela" role="dialog" aria-modal="true" aria-labelledby="akun-ubah-judul">
            <header>
              <div><span>MANAJEMEN AKUN</span><h2 id="akun-ubah-judul">Ubah Data Mahasiswa</h2><p>{akunDisunting ? `${akunDisunting.nama} · ${akunDisunting.identifier}` : ''}. Kata sandi dan peran akun tidak diubah di sini.</p></div>
              <button type="button" onClick={tutupSunting} disabled={menyimpan} aria-label="Tutup formulir"><X size={18} /></button>
            </header>
            <form onSubmit={simpan} onInvalidCapture={catatKolomSalah} onChangeCapture={periksaKolomSalah}>
              <div className="staff-akun-form-grid">
                <label className="staff-profile-input" htmlFor="akun-nim">
                  <span>NIM</span>
                  <input id="akun-nim" inputMode="numeric" required maxLength={10} pattern={POLA_NIM_INPUT} title="NIM S1 FTI: 10 digit, digit ke-3 sampai ke-5 = 115, digit ke-6 = 1, 2, atau 3" value={sunting.isian.identifier} onChange={ubahIsian('identifier')} aria-describedby={keterangan('akun-nim')} />
                  {galat('akun-nim')}
                </label>
                <label className="staff-profile-input" htmlFor="akun-nama">
                  <span>Nama</span>
                  <input id="akun-nama" required maxLength={100} value={sunting.isian.nama} onChange={ubahIsian('nama')} aria-describedby={keterangan('akun-nama')} />
                  {galat('akun-nama')}
                </label>
                <label className="staff-profile-input" htmlFor="akun-email">
                  <span>Email</span>
                  <input id="akun-email" type="email" required maxLength={100} pattern={polaEmailMahasiswa(sunting.isian.identifier)} placeholder={contohEmailMahasiswa(sunting.isian.identifier)} value={sunting.isian.email} onChange={ubahIsian('email')} aria-describedby={keterangan('akun-email')} />
                  {galat('akun-email') || <small className="staff-akun-keterangan">Email mahasiswa Unand, diawali NIM yang sama.</small>}
                </label>
                <label className="staff-profile-input" htmlFor="akun-hp">
                  <span>Nomor telepon (opsional)</span>
                  <input id="akun-hp" type="tel" inputMode="numeric" pattern="[0-9]*" maxLength={PANJANG_MAKS_HP} value={sunting.isian.no_hp} onChange={ubahIsian('no_hp')} />
                </label>
                <label className="staff-profile-input" htmlFor="akun-prodi">
                  <span>Program studi (saran dari NIM, boleh diganti)</span>
                  <select id="akun-prodi" value={PROGRAM_STUDI.includes(sunting.isian.prodi) ? sunting.isian.prodi : ''} onChange={ubahIsian('prodi')}>
                    <option value="">{prodiDariNim(sunting.isian.identifier) ? `Ikuti NIM (${prodiDariNim(sunting.isian.identifier)})` : 'Pilih program studi'}</option>
                    {PROGRAM_STUDI.map((prodi) => <option key={prodi} value={prodi}>{prodi}</option>)}
                  </select>
                </label>
                <label className="staff-profile-input" htmlFor="akun-jenjang">
                  <span>Jenjang</span>
                  <input id="akun-jenjang" value="S1" readOnly />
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
              {galatForm && <p className="staff-editor-error" role="alert">{galatForm}</p>}
              <div className="staff-editor-actions">
                <button type="button" className="staff-editor-cancel" onClick={tutupSunting} disabled={menyimpan}>Batal</button>
                <button type="submit" className="staff-editor-save" disabled={menyimpan}>{menyimpan ? 'Menyimpan...' : 'Simpan Perubahan'}</button>
              </div>
            </form>
          </section>
        </div>
      )}

      <DialogKonfirmasi dialog={dialog} />
    </>
  )
}
