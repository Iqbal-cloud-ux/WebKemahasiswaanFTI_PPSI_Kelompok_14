import { useState } from 'react'
import { ClipboardCheck, History, Home, ScrollText, Settings, UserCog, UserRoundCheck } from 'lucide-react'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ErrorBoundary } from '../../components/ErrorBoundary.jsx'
import { PimpinanLayout } from '../../layouts/PimpinanLayout.jsx'
import { TidakDitemukanPage } from '../galat/TidakDitemukanPage.jsx'
import { LogAktivitasPage } from './LogAktivitasPage.jsx'
import { ProfilStafPage } from '../staf/ProfilStafPage.jsx'
import { ROLE_ROUTES, normalizeRole } from '../../utils/roles.js'
import { antreanDekanRequest } from '../../services/api.js'
import { useJumlahAntrean } from '../../hooks/useJumlahAntrean.js'
import { AntreanKeputusanPage } from './AntreanKeputusanPage.jsx'
import { BerandaDekanPage } from './BerandaDekanPage.jsx'
import { DetailKeputusanPage } from './DetailKeputusanPage.jsx'
import { RiwayatKeputusanPage } from './RiwayatKeputusanPage.jsx'
import { PengaturanTtePage } from './PengaturanTtePage.jsx'
import { AkunPejabatPage } from './AkunPejabatPage.jsx'
import { DelegasiWewenangPage } from '../pimpinan/DelegasiWewenangPage.jsx'

const NAVIGASI = [
  { kunci: 'beranda', label: 'Beranda', icon: Home, path: '' },
  { kunci: 'antrean', label: 'Menunggu Keputusan', icon: ClipboardCheck, path: '/antrean' },
  { kunci: 'riwayat', label: 'Riwayat Keputusan', icon: History, path: '/riwayat' },
  { kunci: 'log', label: 'Log Aktivitas', icon: ScrollText, path: '/log' },
  { kunci: 'akun', label: 'Manajemen Akun', icon: UserCog, path: '/akun' },
  { kunci: 'delegasi', label: 'Delegasi Wewenang', icon: UserRoundCheck, path: '/delegasi' },
  { kunci: 'pengaturan-tte', label: 'Pengaturan TTE', icon: Settings, path: '/pengaturan-tte' },
]

const halamanAktif = (sisa) => {
  if (sisa === '/profil') return 'profil'
  if (sisa.startsWith('/pengaturan-tte')) return 'pengaturan-tte'
  if (sisa.startsWith('/riwayat')) return 'riwayat'
  if (sisa.startsWith('/log')) return 'log'
  if (sisa.startsWith('/akun')) return 'akun'
  if (sisa.startsWith('/delegasi')) return 'delegasi'
  if (sisa.startsWith('/antrean') || sisa.startsWith('/tinjau')) return 'antrean'
  return 'beranda'
}

export function DekanPortal({ user, onUpdateUser, onLogout }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const base = ROLE_ROUTES[normalizeRole(user.role)]
  const nama = user.nama || 'Dekan'
  const sisa = location.pathname.replace(base, '').replace(/\/+$/, '')
  const activePage = halamanAktif(sisa)
  const jumlahAntrean = useJumlahAntrean(antreanDekanRequest, location.pathname)
  const initials = nama.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase()

  const openPage = (kunci) => {
    setSidebarOpen(false)
    navigate(kunci === 'profil' ? `${base}/profil` : `${base}${NAVIGASI.find((item) => item.kunci === kunci).path}`)
  }

  return (
    <PimpinanLayout
      nama={nama}
      peranLabel="Dekan"
      photoUrl={user.foto_profil}
      navigasi={NAVIGASI}
      jumlah={{ antrean: jumlahAntrean }}
      activePage={activePage}
      sidebarOpen={sidebarOpen}
      setSidebarOpen={setSidebarOpen}
      onOpenPage={openPage}
      onBukaNotifikasi={(item) => (item.pengajuan_id ? navigate(`${base}/tinjau/${item.pengajuan_id}`) : openPage('delegasi'))}
      onLogout={onLogout}
    >
      <ErrorBoundary resetKey={location.key}>
        <Routes>
          <Route index element={<BerandaDekanPage onTinjau={(id) => navigate(`${base}/tinjau/${id}`)} onBukaAntrean={() => openPage('antrean')} onBukaRiwayat={() => openPage('riwayat')} />} />
          <Route path="antrean" element={<AntreanKeputusanPage onTinjau={(id) => navigate(`${base}/tinjau/${id}`)} pesan={location.state?.pesan} />} />
          <Route path="tinjau/:id" element={<DetailKeputusanPage onKembali={(pesan) => navigate(`${base}/antrean`, { state: pesan ? { pesan } : undefined })} />} />
          <Route path="riwayat" element={<RiwayatKeputusanPage onTinjau={(id) => navigate(`${base}/tinjau/${id}`)} />} />
          <Route path="log" element={<LogAktivitasPage />} />
          <Route path="akun" element={<AkunPejabatPage />} />
          <Route path="delegasi" element={<DelegasiWewenangPage user={user} />} />
          <Route path="pengaturan-tte" element={<PengaturanTtePage />} />
          <Route path="profil" element={<ProfilStafPage user={user} staffName={nama} initials={initials} onUpdateUser={onUpdateUser} roleLabel="Dekan" unitKerja="Pimpinan Fakultas Teknologi Informasi" bolehUbahIdentitas />} />
          <Route path="*" element={<TidakDitemukanPage dalamPortal beranda={base} />} />
        </Routes>
      </ErrorBoundary>
    </PimpinanLayout>
  )
}
