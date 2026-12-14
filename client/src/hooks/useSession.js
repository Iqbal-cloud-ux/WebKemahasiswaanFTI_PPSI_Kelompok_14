import { useCallback, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { PERISTIWA_SESI_DITOLAK, logoutRequest, refreshRequest, sessionCheckRequest } from '../services/api.js'

const SESSION_IDLE_MS = 30 * 60 * 1000
const SESSION_REFRESH_MS = 5 * 60 * 1000
const ACTIVITY_EVENTS = ['click', 'keydown', 'mousemove', 'scroll', 'touchstart']

const pesanSesiBerakhir = async (response) => {
  const hasil = await response.json().catch(() => null)
  return hasil?.message || 'Sesi Anda sudah berakhir. Silakan masuk kembali.'
}

const loadStoredUser = () => {
  try {
    return JSON.parse(localStorage.getItem('user'))
  } catch {
    return null
  }
}

export function useSession() {
  const navigate = useNavigate()
  const [user, setUser] = useState(loadStoredUser)
  const [sessionMessage, setSessionMessage] = useState(null)
  const isLoggedIn = Boolean(user)

  const endSession = useCallback((message = null) => {
    localStorage.removeItem('token')
    localStorage.removeItem('user')
    setSessionMessage(message)
    setUser(null)
  }, [])

  const periksaSesi = useCallback(() => {
    sessionCheckRequest()
      .then(async (response) => {
        if (response.status === 401) endSession(await pesanSesiBerakhir(response))
      })
      .catch(() => {})
  }, [endSession])

  useEffect(() => {
    if (isLoggedIn) periksaSesi()
  }, [isLoggedIn, periksaSesi])

  useEffect(() => {
    if (!isLoggedIn) return undefined
    const saatDitolak = (event) => endSession(event.detail || 'Sesi Anda sudah berakhir. Silakan masuk kembali.')
    window.addEventListener(PERISTIWA_SESI_DITOLAK, saatDitolak)
    return () => window.removeEventListener(PERISTIWA_SESI_DITOLAK, saatDitolak)
  }, [isLoggedIn, endSession])

  useEffect(() => {
    const saatStorage = (event) => {
      if (event.key !== null && event.key !== 'user') return
      const tersimpan = loadStoredUser()
      if (tersimpan) {
        setUser(tersimpan)
      } else if (isLoggedIn) {
        setSessionMessage('Anda sudah keluar di tab atau jendela lain. Silakan masuk kembali.')
        setUser(null)
      }
    }
    window.addEventListener('storage', saatStorage)
    return () => window.removeEventListener('storage', saatStorage)
  }, [isLoggedIn])

  const lastActivityRef = useRef(0)
  const lastRefreshRef = useRef(0)
  useEffect(() => {
    if (!isLoggedIn) return undefined
    lastActivityRef.current = Date.now()
    lastRefreshRef.current = Date.now()

    const refreshSession = () => {
      lastRefreshRef.current = Date.now()
      refreshRequest()
        .then(async (response) => {
          if (response.status === 401) {
            endSession(await pesanSesiBerakhir(response))
            return
          }
          const result = await response.json().catch(() => null)
          if (response.ok && result?.data?.token) localStorage.setItem('token', result.data.token)
        })
        .catch(() => {})
    }

    const handleActivity = () => {
      const now = Date.now()
      lastActivityRef.current = now
      if (now - lastRefreshRef.current >= SESSION_REFRESH_MS) refreshSession()
    }

    const idleTimer = window.setInterval(() => {
      if (Date.now() - lastActivityRef.current >= SESSION_IDLE_MS) {
        endSession('Sesi berakhir karena tidak ada aktivitas selama 30 menit. Silakan masuk kembali.')
      } else {
        periksaSesi()
      }
    }, 60 * 1000)

    ACTIVITY_EVENTS.forEach((name) => window.addEventListener(name, handleActivity, { passive: true }))
    return () => {
      window.clearInterval(idleTimer)
      ACTIVITY_EVENTS.forEach((name) => window.removeEventListener(name, handleActivity))
    }
  }, [isLoggedIn, endSession, periksaSesi])

  const login = (token, profile) => {
    localStorage.setItem('token', token)
    localStorage.setItem('user', JSON.stringify(profile))
    setSessionMessage(null)
    setUser(profile)
  }

  const logout = () => {
    logoutRequest().catch(() => {})
    navigate('/', { replace: true })
    endSession()
  }

  const updateUser = (updatedUser) => {
    localStorage.setItem('user', JSON.stringify(updatedUser))
    setUser(updatedUser)
  }

  return { user, sessionMessage, login, logout, updateUser }
}
