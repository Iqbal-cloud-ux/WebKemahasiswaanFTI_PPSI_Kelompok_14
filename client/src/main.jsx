import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
// Urutan impor CSS penting (aturan di file belakang menang bila sama kuat). Jangan diubah sembarangan.
import './layouts/portal.css'
import './pages/staf/staf.css'
import './styles/dasar.css'
import './pages/auth/login.css'
import './pages/verifikasi/verifikasi.css'
import './pages/mahasiswa/mahasiswa.css'
import './pages/pimpinan/pimpinan.css'
import './pages/dekan/dekan.css'
import './styles/pratinjauTipografi.css'
import App from './App.jsx'
import { ErrorBoundary } from './components/ErrorBoundary.jsx'
import { pasangValidasiForm } from './utils/validasiForm.js'

// Kolom yang salah atau kosong ditandai merah dan difokuskan, tanpa gelembung bawaan browser.
pasangValidasiForm()

// Semua rute tetap ditulis di App.jsx (<Routes>). Router data dipakai hanya supaya perpindahan
// halaman bisa memakai View Transitions API: isi halaman lama memudar dan yang baru muncul halus.
// Browser yang belum mendukungnya tetap pindah halaman seperti biasa. Animasinya di styles/dasar.css.
// ErrorBoundary dipasang di dalam rute supaya galat tetap memakai tampilan kita, bukan halaman galat bawaan router.
const router = createBrowserRouter([{ path: '*', element: <ErrorBoundary penuh><App /></ErrorBoundary> }])
const navigasiAsli = router.navigate
router.navigate = (tujuan, opsi) => (typeof tujuan === 'number'
  ? navigasiAsli(tujuan, opsi)
  : navigasiAsli(tujuan, { viewTransition: true, ...opsi }))

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ErrorBoundary penuh>
      <RouterProvider router={router} />
    </ErrorBoundary>
  </StrictMode>,
)
