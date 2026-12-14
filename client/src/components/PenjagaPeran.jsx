import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { AksesDitolakPage } from '../pages/galat/AksesDitolakPage.jsx'
import { normalizeRole } from '../utils/roles.js'

export function PenjagaPeran({ user, peran }) {
  const location = useLocation()
  if (!user) return <Navigate to="/" replace state={{ dari: location.pathname }} />
  if (normalizeRole(user.role) !== peran) return <AksesDitolakPage user={user} />
  return <Outlet />
}
