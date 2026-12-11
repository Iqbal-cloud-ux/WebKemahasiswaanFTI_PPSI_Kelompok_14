import { useState } from 'react'
import { Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { ClipboardCheck, History, Settings, UserCog, UserRoundCheck } from 'lucide-react'
import { ErrorBoundary } from '../../components/ErrorBoundary.jsx'
import { PimpinanLayout } from '../../layouts/PimpinanLayout.jsx'
import { TidakDitemukanPage } from '../galat/TidakDitemukanPage.jsx'
import { AksesDitolakPage } from '../galat/AksesDitolakPage.jsx'
import { ProfilStafPage } from '../staf/ProfilStafPage.jsx'
import { ROLE_LABELS, ROLE_ROUTES, normalizeRole } from '../../utils/roles.js'
import { antreanParafRequest, pengaturanTtePimpinanRequest, simpanPengaturanTtePimpinanRequest } from '../../services/api.js'
import { useJumlahAntrean } from '../../hooks/useJumlahAntrean.js'
import { PengaturanTtePage } from '../dekan/PengaturanTtePage.jsx'
import { AkunPejabatPage } from '../dekan/AkunPejabatPage.jsx'
import { AntreanParafPage } from './AntreanParafPage.jsx'
import { DetailPemeriksaanPage } from './DetailPemeriksaanPage.jsx'
import { RiwayatPengesahanPage } from './RiwayatPengesahanPage.jsx'
import { DelegasiWewenangPage } from './DelegasiWewenangPage.jsx'

// Menu pimpinan (docs/alur-layar.md): Menunggu Persetujuan, Riwayat Persetujuan, Pengaturan TTE (milik akun
// sendiri, migrasi 010). Log Aktivitas hanya untuk Dekan (keputusan tim 27 November 2026).
const NAVIGASI = [
  { kunci: 'antrean', label: 'Menunggu Persetujuan', icon: ClipboardCheck, path: '' },
  { kunci: 'riwayat', label: 'Riwayat Persetujuan', icon: History, path: '/riwayat' },
  { kunci: 'delegasi', label: 'Delegasi Wewenang', icon: UserRoundCheck, path: '/delegasi' },
  { kunci: 'pengaturan-tte', label: 'Pengaturan TTE', icon: Settings, path: '/pengaturan-tte' },
]
// Manajemen Akun pejabat (masukan UAT 11 Desember 2026) hanya untuk peran admin di server/src/config/aksesAkunPejabat.js;
// penandanya dikirim server saat login (user.boleh_kelola_akun_pejabat). Server tetap menolak peran lain dengan 403.
const MENU_AKUN = { kunci: 'akun', label: 'Manajemen Akun', icon: UserCog, path: '/akun' }

const halamanAktif = (sisa) => {
  if (sisa === '/profil') return 'profil'
  if (sisa.startsWith('/riwayat')) return 'riwayat'
  if (sisa.startsWith('/pengaturan-tte')) return 'pengaturan-tte'
  if (sisa.startsWith('/akun')) return 'akun'
  if (sisa.startsWith('/delegasi')) return 'delegasi'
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
  const bolehKelolaAkun = user.boleh_kelola_akun_pejabat === true
  const navigasi = bolehKelolaAkun ? [...NAVIGASI, MENU_AKUN] : NAVIGASI

  const openPage = (kunci) => {
    setSidebarOpen(false)
    navigate(kunci === 'profil' ? `${base}/profil` : `${base}${navigasi.find((n) => n.kunci === kunci).path}`)
  }
  const initials = nama.split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase()

  return (
    <PimpinanLayout
      nama={nama}
      peranLabel={peranLabel}
      photoUrl={user.foto_profil}
      navigasi={navigasi}
      jumlah={{ antrean: jumlahAntrean }}
      activePage={activePage}
      sidebarOpen={sidebarOpen}
      setSidebarOpen={setSidebarOpen}
      onOpenPage={openPage}
      onBukaNotifikasi={(item) => (item.pengajuan_id ? navigate(`${base}/periksa/${item.pengajuan_id}`) : openPage('delegasi'))}
      onLogout={onLogout}
    >
      <ErrorBoundary resetKey={location.key}>
        <Routes>
          <Route index element={<AntreanParafPage peranLabel={peranLabel} onPeriksa={(id) => navigate(`${base}/periksa/${id}`)} pesan={location.state?.pesan} />} />
          <Route path="periksa/:id" element={<DetailPemeriksaanPage peranLabel={peranLabel} peranDb={user.role} onKembali={(pesan) => navigate(base, { state: pesan ? { pesan } : undefined })} />} />
          <Route path="riwayat" element={<RiwayatPengesahanPage onPeriksa={(id) => navigate(`${base}/periksa/${id}`)} />} />
          <Route path="pengaturan-tte" element={<PengaturanTtePage ambilRequest={pengaturanTtePimpinanRequest} simpanRequest={simpanPengaturanTtePimpinanRequest} />} />
          <Route path="delegasi" element={<DelegasiWewenangPage user={user} />} />
          <Route path="akun" element={bolehKelolaAkun ? <AkunPejabatPage /> : <AksesDitolakPage user={user} />} />
          <Route path="profil" element={<ProfilStafPage user={user} staffName={nama} initials={initials} onUpdateUser={onUpdateUser} />} />
          <Route path="*" element={<TidakDitemukanPage dalamPortal beranda={base} />} />
        </Routes>
      </ErrorBoundary>
    </PimpinanLayout>
  )
}
