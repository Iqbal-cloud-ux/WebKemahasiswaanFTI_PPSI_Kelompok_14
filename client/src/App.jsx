import { Suspense, lazy } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { PenjagaPeran } from './components/PenjagaPeran.jsx'
import { useSession } from './hooks/useSession.js'
import { GantiSandiAwalPage } from './pages/auth/GantiSandiAwalPage.jsx'
import { LoginPage } from './pages/auth/LoginPage.jsx'
import { TidakDitemukanPage } from './pages/galat/TidakDitemukanPage.jsx'
import { PeranBelumTersediaPage } from './pages/PeranBelumTersediaPage.jsx'
import { ROLE_ROUTES, homeRouteFor, normalizeRole } from './utils/roles.js'

// Portal tiap peran dan halaman verifikasi dimuat terpisah (berkas JS sendiri) saat pertama dibuka,
// supaya Login dan portal mahasiswa tidak ikut mengunduh kode halaman peran lain. CSS tetap diimpor
// di main.jsx karena urutannya penting.
const muatHalaman = (impor, nama) => lazy(() => impor().then((modul) => ({ default: modul[nama] })))
const MahasiswaPortal = muatHalaman(() => import('./pages/mahasiswa/MahasiswaPortal.jsx'), 'MahasiswaPortal')
const StafPortal = muatHalaman(() => import('./pages/staf/StafPortal.jsx'), 'StafPortal')
const PimpinanPortal = muatHalaman(() => import('./pages/pimpinan/PimpinanPortal.jsx'), 'PimpinanPortal')
const DekanPortal = muatHalaman(() => import('./pages/dekan/DekanPortal.jsx'), 'DekanPortal')
const VerifikasiSuratPage = muatHalaman(() => import('./pages/verifikasi/VerifikasiSuratPage.jsx'), 'VerifikasiSuratPage')

// Kepala Seksi Umum & Akademik, Kepala Kantor, Wakil Dekan I, dan Wakil Dekan II memakai portal pimpinan yang sama (#89).
const PERAN_PIMPINAN = ['kepala-seksi', 'kepala-kantor', 'wakil-dekan', 'wakil-dekan-2']

// App hanya mendaftarkan rute. Setiap kelompok rute dijaga PenjagaPeran (#58):
// belum login -> Login, peran lain -> 403. Halaman tiap peran ada di pages/<peran>/.
function App() {
  const location = useLocation()
  const { user, sessionMessage, login, logout, updateUser } = useSession()
  const role = user ? normalizeRole(user.role) : null
  const home = homeRouteFor(user)

  // Setelah login: kembali ke alamat yang tadi dibuka (bila milik perannya), selain itu ke beranda.
  const dari = location.state?.dari
  const tujuan = dari && (dari === home || dari.startsWith(`${home}/`)) ? dari : home
  const halamanAwal = !user
    ? <LoginPage sessionMessage={sessionMessage} onLogin={login} />
    : role ? <Navigate to={tujuan} replace /> : <PeranBelumTersediaPage user={user} onLogout={logout} />

  // Kata sandi sementara (direset Staf Akademik) wajib diganti sebelum halaman lain dibuka.
  // Halaman verifikasi publik tetap bisa dibuka.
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
        {/* Alamat tidak dikenal: belum login -> Login (docs/alur-layar.md), sudah login -> 404. */}
        <Route path="*" element={user ? <TidakDitemukanPage beranda={home} /> : <Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}

export default App
