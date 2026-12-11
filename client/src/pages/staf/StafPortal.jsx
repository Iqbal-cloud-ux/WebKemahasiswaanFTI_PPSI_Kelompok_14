import { useEffect, useState } from 'react'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ClipboardCheck, History, ShieldAlert, UserRoundCheck } from 'lucide-react'
import { ErrorBoundary } from '../../components/ErrorBoundary.jsx'
import { TidakDitemukanPage } from '../galat/TidakDitemukanPage.jsx'
import { StaffLayout } from '../../layouts/StaffLayout.jsx'
import { useDataServer } from '../../hooks/useDataServer.js'
import { antreanParafRequest, checkStaffAccess, daftarDelegasiRequest, daftarSemuaPengajuanRequest } from '../../services/api.js'
import { useJumlahAntrean } from '../../hooks/useJumlahAntrean.js'
import { AntreanParafPage } from '../pimpinan/AntreanParafPage.jsx'
import { DetailPemeriksaanPage } from '../pimpinan/DetailPemeriksaanPage.jsx'
import { RiwayatPengesahanPage } from '../pimpinan/RiwayatPengesahanPage.jsx'
import { DelegasiWewenangPage } from '../pimpinan/DelegasiWewenangPage.jsx'
import { ArsipSuratPage } from './ArsipSuratPage.jsx'
import { BerandaStafPage } from './BerandaStafPage.jsx'
import { DaftarPengajuanPage } from './DaftarPengajuanPage.jsx'
import { DrafSuratPage } from './DrafSuratPage.jsx'
import { LayananTemplatePage } from './LayananTemplatePage.jsx'
import { ManajemenAkunPage } from './ManajemenAkunPage.jsx'
import { PeriksaPengajuanPage } from './PeriksaPengajuanPage.jsx'
import { ProfilStafPage } from './ProfilStafPage.jsx'
import { RekapPage } from './RekapPage.jsx'

// Alamat tiap menu staf; kuncinya = label menu di layouts/StaffLayout.jsx.
// Nama rute [BELUM FINAL], mengikuti pola /staf/...
const PAGE_PATHS = {
  Beranda: '/staf',
  'Daftar Pengajuan': '/staf/pengajuan',
  'Draf Surat': '/staf/draf-surat',
  'Arsip Surat': '/staf/arsip-surat',
  'Jenis Layanan & Template': '/staf/layanan-template',
  'Manajemen Akun': '/staf/akun',
  'Rekapitulasi & Laporan': '/staf/rekap',
  Profil: '/staf/profil',
  // Menu pengganti (delegasi wewenang, migrasi 016): tampil bila staf pernah atau sedang menerima delegasi.
  'Tugas Pengganti (Plh.)': '/staf/plh',
  'Riwayat Plh.': '/staf/plh/riwayat',
  'Delegasi Wewenang': '/staf/delegasi',
}

const pageFromPath = (pathname) => {
  const path = pathname.replace(/\/+$/, '')
  return Object.keys(PAGE_PATHS).find((label) => PAGE_PATHS[label] === path) || null
}

// Portal staf: memeriksa hak akses ke server, lalu menampilkan halaman sesuai alamat.
// Untuk menambah halaman staf: buat file di folder ini, tambahkan di PAGE_PATHS,
// NAVIGATION (layouts/StaffLayout.jsx), dan <Route> di bawah.
export function StafPortal({ user, onUpdateUser, onLogout }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [access, setAccess] = useState({ status: 'checking', message: '' })
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [selectedSubmission, setSelectedSubmission] = useState(null)
  // Seluruh pengajuan dari server; dimuat ulang setelah staf mengambil keputusan pemeriksaan.
  const [pengajuan, muatPengajuan] = useDataServer(daftarSemuaPengajuanRequest)
  // Delegasi wewenang yang diterima staf ini (Kepala Seksi atau pejabat lain menunjuknya sebagai Plh.).
  const [delegasi] = useDataServer(daftarDelegasiRequest, { delegasi: [] })
  const jumlahPlh = useJumlahAntrean(antreanParafRequest, location.pathname)
  const pernahPlh = delegasi.data.delegasi.some((d) => d.penerima_id === user.id)
  const menuPlh = pernahPlh || jumlahPlh > 0
    ? [
        { label: 'Tugas Pengganti (Plh.)', icon: ClipboardCheck, jumlah: jumlahPlh },
        { label: 'Riwayat Plh.', icon: History },
        { label: 'Delegasi Wewenang', icon: UserRoundCheck },
      ]
    : []
  // Muat ulang tiap menit agar lonceng tugas dan daftar mengikuti pengajuan baru.
  useEffect(() => {
    const pewaktu = window.setInterval(muatPengajuan, 60 * 1000)
    return () => window.clearInterval(pewaktu)
  }, [muatPengajuan])
  // Jumlah tugas untuk lonceng: berkas menunggu diperiksa dan draf yang perlu disusun/direvisi.
  const tugas = pengajuan.status === 'siap'
    ? {
        periksa: pengajuan.data.filter((item) => item.status === 'diajukan').length,
        draf: pengajuan.data.filter((item) => item.status === 'diverifikasi').length,
      }
    : null

  useEffect(() => {
    let active = true
    checkStaffAccess()
      .then(async (response) => {
        const result = await response.json()
        if (!response.ok || !result.success) {
          throw new Error(response.status === 403
            ? 'Akses ditolak. Halaman ini khusus Staff Akademik.'
            : result.message || 'Sesi tidak valid. Silakan masuk kembali.')
        }
        return result
      })
      .then((result) => {
        if (active) setAccess({ status: 'authorized', message: result.message })
      })
      .catch((error) => {
        if (active) setAccess({ status: 'denied', message: error.message || 'Server tidak dapat dihubungi.' })
      })
    return () => { active = false }
  }, [])

  const activePage = pageFromPath(location.pathname)
  const staffName = user?.nama || 'Staf Akademik Contoh'
  const initials = staffName.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase()
  const today = new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date())

  // filter (opsional) = filter awal halaman tujuan, misalnya { tab: 'Perlu Perbaikan' } dari kartu Beranda.
  // Dikirim lewat state navigasi agar tidak menempel di URL; membuka menu dari sidebar tetap tanpa filter.
  const openPage = (label, filter) => {
    setSidebarOpen(false)
    setSelectedSubmission(null)
    if (filter) navigate(PAGE_PATHS[label], { state: { filter } })
    else if (location.pathname !== PAGE_PATHS[label]) navigate(PAGE_PATHS[label])
  }
  const closeReview = () => setSelectedSubmission(null)
  const buatDrafDariPemeriksaan = (pengajuanId) => {
    setSelectedSubmission(null)
    setSidebarOpen(false)
    navigate(`${PAGE_PATHS['Draf Surat']}?buat=${encodeURIComponent(pengajuanId)}`)
  }

  return (
    <StaffLayout
      staffName={staffName}
      initials={initials}
      photoUrl={user.foto_profil}
      activePage={activePage}
      sidebarOpen={sidebarOpen}
      setSidebarOpen={setSidebarOpen}
      onOpenPage={openPage}
      onBukaNotifikasi={() => openPage('Delegasi Wewenang')}
      onLogout={onLogout}
      tugas={tugas}
      menuTambahan={menuPlh}
    >
      {access.status === 'checking' && <div className="staff-access-message" role="status"><span className="staff-spinner" /> Memeriksa hak akses...</div>}
      {access.status === 'denied' && (
        <div className="staff-access-card">
          <div className="staff-notice error" role="alert"><ShieldAlert size={17} /><span>{access.message}</span></div>
          <button type="button" className="staff-login-button staff-access-link" onClick={onLogout}>Kembali ke Login</button>
        </div>
      )}
      {access.status === 'authorized' && (
        <ErrorBoundary resetKey={`${location.key}:${selectedSubmission?.id || ''}`}>
          {activePage === 'Beranda' && <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Beranda</div>}
          {activePage === 'Beranda' && <div className="staff-dashboard-heading"><h1>Beranda</h1><p>{today} · Ringkasan layanan dan pekerjaan yang perlu Anda tindak lanjuti.</p></div>}

          {/* Periksa pengajuan tampil menimpa halaman aktif (dari Beranda atau Daftar Pengajuan). */}
          {selectedSubmission ? (
            <PeriksaPengajuanPage key={selectedSubmission.id} pengajuanId={selectedSubmission.id} onClose={closeReview} onSelesai={muatPengajuan} onBuatDraf={buatDrafDariPemeriksaan} />
          ) : (
            <Routes>
              <Route index element={<BerandaStafPage pengajuan={pengajuan} onReview={setSelectedSubmission} onOpenPage={openPage} />} />
              <Route path="pengajuan" element={<DaftarPengajuanPage pengajuan={pengajuan} onReview={setSelectedSubmission} />} />
              <Route path="draf-surat" element={<DrafSuratPage />} />
              <Route path="arsip-surat" element={<ArsipSuratPage />} />
              <Route path="layanan-template" element={<LayananTemplatePage />} />
              <Route path="akun" element={<ManajemenAkunPage />} />
              <Route path="rekap" element={<RekapPage />} />
              <Route path="plh" element={<AntreanParafPage peranLabel="Pengganti (Plh.)" onPeriksa={(id) => navigate(`/staf/plh/periksa/${id}`)} pesan={location.state?.pesan} />} />
              <Route path="plh/periksa/:id" element={<DetailPemeriksaanPage peranLabel="Staf Akademik" peranDb="staf" onKembali={(pesan) => navigate('/staf/plh', { state: pesan ? { pesan } : undefined })} />} />
              <Route path="plh/riwayat" element={<RiwayatPengesahanPage onPeriksa={(id) => navigate(`/staf/plh/periksa/${id}`)} />} />
              <Route path="delegasi" element={<DelegasiWewenangPage user={user} />} />
              <Route path="profil" element={<ProfilStafPage user={user} staffName={staffName} initials={initials} onUpdateUser={onUpdateUser} />} />
              <Route path="*" element={<TidakDitemukanPage dalamPortal beranda={PAGE_PATHS.Beranda} />} />
            </Routes>
          )}
        </ErrorBoundary>
      )}
    </StaffLayout>
  )
}
