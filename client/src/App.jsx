import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { PenjagaPeran } from './components/PenjagaPeran.jsx'
import { useSession } from './hooks/useSession.js'
import { GantiSandiAwalPage } from './pages/auth/GantiSandiAwalPage.jsx'
import { LoginPage } from './pages/auth/LoginPage.jsx'
import { TidakDitemukanPage } from './pages/galat/TidakDitemukanPage.jsx'
import { PeranBelumTersediaPage } from './pages/PeranBelumTersediaPage.jsx'
import { ROLE_ROUTES, homeRouteFor, normalizeRole } from './utils/roles.js'

const muatHalaman = (impor, nama) => lazy(() => impor().then((modul) => ({ default: modul[nama] })))
const MahasiswaPortal = muatHalaman(() => import('./pages/mahasiswa/MahasiswaPortal.jsx'), 'MahasiswaPortal')
const StafPortal = muatHalaman(() => import('./pages/staf/StafPortal.jsx'), 'StafPortal')
const PimpinanPortal = muatHalaman(() => import('./pages/pimpinan/PimpinanPortal.jsx'), 'PimpinanPortal')
const DekanPortal = muatHalaman(() => import('./pages/dekan/DekanPortal.jsx'), 'DekanPortal')
const VerifikasiSuratPage = muatHalaman(() => import('./pages/verifikasi/VerifikasiSuratPage.jsx'), 'VerifikasiSuratPage')

const PERAN_PIMPINAN = ['kepala-seksi', 'kepala-kantor', 'wakil-dekan', 'wakil-dekan-2']

function App() {
  const location = useLocation()
  const { user, sessionMessage, login, logout, updateUser } = useSession()
  const role = user ? normalizeRole(user.role) : null
  const home = homeRouteFor(user)

  const dari = location.state?.dari
  const tujuan = dari && (dari === home || dari.startsWith(`${home}/`)) ? dari : home
  const halamanAwal = !user
    ? <LoginPage sessionMessage={sessionMessage} onLogin={login} />
    : role ? <Navigate to={tujuan} replace /> : <PeranBelumTersediaPage user={user} onLogout={logout} />

  if (user?.wajib_ganti_sandi && location.pathname !== '/verifikasi') {
    return <GantiSandiAwalPage user={user} onLogout={logout} onSelesai={(tambahan) => updateUser({ ...user, ...tambahan, wajib_ganti_sandi: false })} />
  }

  return (
    <Suspense fallback={<p className="halaman-memuat" role="status">Memuat halaman...</p>}>
      <Routes>
        <Route path="/" element={halamanAwal} />
        <Route path="/verifikasi" element={<VerifikasiSuratPage />} />
        <Route element={<PenjagaPeran user={user} peran="mahasiswa" />}>
          <Route path="/mahasiswa/*" element={<MahasiswaPortal user={user} onUpdateUser={updateUser} onLogout={logout} />} />
        </Route>
        <Route element={<PenjagaPeran user={user} peran="staf" />}>
          <Route path="/staf/*" element={<StafPortal user={user} onUpdateUser={updateUser} onLogout={logout} />} />
        </Route>
        {PERAN_PIMPINAN.map((peran) => (
          <Route key={peran} element={<PenjagaPeran user={user} peran={peran} />}>
            <Route path={`${ROLE_ROUTES[peran]}/*`} element={<PimpinanPortal user={user} onUpdateUser={updateUser} onLogout={logout} />} />
          </Route>
        ))}
        <Route element={<PenjagaPeran user={user} peran="dekan" />}>
          <Route path={`${ROLE_ROUTES.dekan}/*`} element={<DekanPortal user={user} onUpdateUser={updateUser} onLogout={logout} />} />
        </Route>
        <Route path="*" element={user ? <TidakDitemukanPage beranda={home} /> : <Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

export default App
