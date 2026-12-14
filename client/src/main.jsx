import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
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

pasangValidasiForm()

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
