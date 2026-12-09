import { useState } from 'react'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ClipboardCheck, History, Settings } from 'lucide-react'
import { ErrorBoundary } from '../../components/ErrorBoundary.jsx'
import { PimpinanLayout } from '../../layouts/PimpinanLayout.jsx'
import { TidakDitemukanPage } from '../galat/TidakDitemukanPage.jsx'
import { ProfilStafPage } from '../staf/ProfilStafPage.jsx'
import { ROLE_LABELS, ROLE_ROUTES, normalizeRole } from '../../utils/roles.js'
import { antreanParafRequest, pengaturanTtePimpinanRequest, simpanPengaturanTtePimpinanRequest } from '../../services/api.js'
import { useJumlahAntrean } from '../../hooks/useJumlahAntrean.js'
import { PengaturanTtePage } from '../dekan/PengaturanTtePage.jsx'
import { AntreanParafPage } from './AntreanParafPage.jsx'
import { DetailPemeriksaanPage } from './DetailPemeriksaanPage.jsx'
import { RiwayatPengesahanPage } from './RiwayatPengesahanPage.jsx'

// Menu pimpinan (docs/alur-layar.md): Menunggu Persetujuan, Riwayat Persetujuan, Pengaturan TTE (milik akun
// sendiri, migrasi 010). Log Aktivitas hanya untuk Dekan (keputusan tim 27 November 2026).
const NAVIGASI = [
  { kunci: 'antrean', label: 'Menunggu Persetujuan', icon: ClipboardCheck, path: '' },
  { kunci: 'riwayat', label: 'Riwayat Persetujuan', icon: History, path: '/riwayat' },
  { kunci: 'pengaturan-tte', label: 'Pengaturan TTE', icon: Settings, path: '/pengaturan-tte' },
]

const halamanAktif = (sisa) => {
  if (sisa === '/profil') return 'profil'
  if (sisa.startsWith('/riwayat')) return 'riwayat'
  if (sisa.startsWith('/pengaturan-tte')) return 'pengaturan-tte'
  return 'antrean'
}

// Portal Kepala Seksi Umum & Akademik (/kepala-seksi), Kepala Kantor (/kepala-kantor), Wakil Dekan I
// (/wakil-dekan), dan Wakil Dekan II (/wakil-dekan-2, migrasi 015) (#89). Semuanya memakai halaman yang sama; server menentukan apakah peran ini memaraf atau
// menandatangani tiap surat (rantai persetujuan, docs/alur-status.md).
export function PimpinanPortal({ user, onUpdateUser, onLogout }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const peran = normalizeRole(user.role)
  const base = ROLE_ROUTES[peran]
  const peranLabel = ROLE_LABELS[peran]
  const nama = user.nama || peranLabel

  const sisa = location.pathname.replace(base, '').replace(/\/+$/, '')
  const activePage = halamanAktif(sisa)
  const jumlahAntrean = useJumlahAntrean(antreanParafRequest, location.pathname)

  const openPage = (kunci) => {
    setSidebarOpen(false)
    navigate(kunci === 'profil' ? `${base}/profil` : `${base}${NAVIGASI.find((n) => n.kunci === kunci).path}`)
  }
  const initials = nama.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase()

  return (
    <PimpinanLayout
      nama={nama}
      peranLabel={peranLabel}
      photoUrl={user.foto_profil}
      navigasi={NAVIGASI}
      jumlah={{ antrean: jumlahAntrean }}
      activePage={activePage}
      sidebarOpen={sidebarOpen}
      setSidebarOpen={setSidebarOpen}
      onOpenPage={openPage}
      onLogout={onLogout}
    >
      <ErrorBoundary resetKey={location.key}>
        <Routes>
          <Route index element={<AntreanParafPage peranLabel={peranLabel} onPeriksa={(id) => navigate(`${base}/periksa/${id}`)} pesan={location.state?.pesan} />} />
          <Route path="periksa/:id" element={<DetailPemeriksaanPage peranLabel={peranLabel} peranDb={user.role} onKembali={(pesan) => navigate(base, { state: pesan ? { pesan } : undefined })} />} />
          <Route path="riwayat" element={<RiwayatPengesahanPage onPeriksa={(id) => navigate(`${base}/periksa/${id}`)} />} />
          <Route path="pengaturan-tte" element={<PengaturanTtePage ambilRequest={pengaturanTtePimpinanRequest} simpanRequest={simpanPengaturanTtePimpinanRequest} />} />
          <Route path="profil" element={<ProfilStafPage user={user} staffName={nama} initials={initials} onUpdateUser={onUpdateUser} />} />
          <Route path="*" element={<TidakDitemukanPage dalamPortal beranda={base} />} />
        </Routes>
      </ErrorBoundary>
    </PimpinanLayout>
  )
}
