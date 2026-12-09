import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BellRing, Eye, EyeOff, FileText, Info, LockKeyhole, LogIn, QrCode, ShieldAlert, ShieldCheck, UserRound } from 'lucide-react'
import { loginRequest, loginUjiRequest } from '../../services/api.js'

// Tombol login pintasan hanya ada saat client dijalankan dengan "npm run dev" (tidak ikut di hasil build).
// Server juga harus menyalakan LOGIN_UJI=aktif di server/.env.
const LOGIN_PINTASAN = import.meta.env.DEV
const PERAN_UJI = [
  { role: 'mahasiswa', label: 'Mahasiswa' },
  { role: 'staf', label: 'Staf Akademik' },
  { role: 'kasi', label: 'Kepala Seksi' },
  { role: 'kakor', label: 'Kepala Kantor' },
  { role: 'wadek1', label: 'Wakil Dekan I' },
  { role: 'wadek2', label: 'Wakil Dekan II' },
  { role: 'dekan', label: 'Dekan' },
]

// Halaman Login untuk semua peran. sessionMessage berisi alasan bila sesi sebelumnya berakhir.
export function LoginPage({ sessionMessage, onLogin }) {
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errors, setErrors] = useState({})
  const [notice, setNotice] = useState(sessionMessage ? { type: 'error', message: sessionMessage } : null)
  const [isLoading, setIsLoading] = useState(false)

  const validate = () => {
    const nextErrors = {}
    if (!identifier.trim()) nextErrors.identifier = 'NIM/NIP atau email wajib diisi.'
    if (!password) nextErrors.password = 'Kata sandi wajib diisi.'
    setErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setNotice(null)
    if (!validate()) return

    await masuk(() => loginRequest(identifier.trim(), password))
  }

  // request = fungsi yang mengembalikan fetch login (biasa atau pintasan uji).
  const masuk = async (request) => {
    setNotice(null)
    setIsLoading(true)
    try {
      const response = await request()
      const result = await response.json().catch(() => null)
      if (LOGIN_PINTASAN && response.status === 404 && !result) {
        throw new Error('Login pintasan belum aktif. Isi LOGIN_UJI=aktif di server/.env, lalu jalankan ulang server.')
      }

      if (!response.ok || !result?.success) {
        throw new Error(result?.message || 'Server tidak dapat dihubungi. Coba lagi beberapa saat lagi.')
      }

      const { token, ...profile } = result.data
      setErrors({})
      onLogin(token, profile)
    } catch (error) {
      const message = error instanceof TypeError ? 'Server tidak dapat dihubungi. Coba lagi beberapa saat lagi.' : error.message
      setNotice({ type: 'error', message })
      setIsLoading(false)
    }
  }

  return (
    <main className="masuk">
      {/* Panel kiri: identitas layanan. Di layar sempit menjadi spanduk di atas formulir. */}
      <section className="masuk-hero" aria-label="Tentang SILMA">
        {/* Foto gedung FTI di bagian bawah panel, memudar ke atas (hiasan saja). */}
        <div className="masuk-foto" aria-hidden="true" />
        <div className="masuk-merek">
          <span className="masuk-logo"><img src="/silma-ikon.png" alt="" /></span>
          <div><strong>SILMA</strong><span>Sistem Informasi Layanan Mahasiswa · FTI Unand</span></div>
        </div>
        <div className="masuk-hero-isi">
          <h2>Urus surat akademik tanpa antre, dari mana saja.</h2>
          <p>Ajukan surat, unggah berkas, dan pantau prosesnya sampai surat terbit, semuanya di satu tempat.</p>
          <ul className="masuk-fitur">
            <li><i><FileText size={16} /></i><div><strong>Pengajuan daring</strong><span>Pilih layanan, isi formulir, dan unggah berkas persyaratan.</span></div></li>
            <li><i><BellRing size={16} /></i><div><strong>Status terpantau</strong><span>Notifikasi setiap kali pengajuan Anda berpindah tahap.</span></div></li>
            <li><i><QrCode size={16} /></i><div><strong>Kode verifikasi surat</strong><span>Keaslian surat terbit dapat diperiksa lewat kode QR.</span></div></li>
          </ul>
          <Link className="masuk-verifikasi" to="/verifikasi"><ShieldCheck size={15} /> Periksa keaslian surat <ArrowRight size={14} /></Link>
        </div>
        <small className="masuk-hak-cipta">© 2026 Fakultas Teknologi Informasi, Universitas Andalas</small>
      </section>

      <section className="masuk-panel">
        <div className="masuk-kartu">
          <img className="masuk-wordmark" src="/silma-logo.webp" alt="SILMA - Sistem Informasi Layanan Mahasiswa FTI Unand" width="720" height="222" />
          <span className="masuk-sapaan">Selamat datang</span>
          <h1>Masuk ke akun Anda</h1>
          <p className="masuk-pengantar">Gunakan NIM, NIP, atau email yang terdaftar. Anda akan diarahkan ke halaman sesuai peran akun.</p>

          {notice && <div className={`notice ${notice.type === 'info' ? 'info' : 'error'}`} role={notice.type === 'info' ? 'status' : 'alert'}>{notice.type === 'info' ? <Info size={16} /> : <ShieldAlert size={16} />}<span>{notice.message}</span></div>}

          <form onSubmit={handleSubmit} noValidate>
            <div className="masuk-kolom">
              <label htmlFor="identifier">NIM / NIP / Email</label>
              <div className="masuk-input">
                <UserRound size={16} aria-hidden="true" />
                <input
                  id="identifier"
                  type="text"
                  value={identifier}
                  onChange={(event) => { setIdentifier(event.target.value); setErrors((current) => ({ ...current, identifier: '' })) }}
                  placeholder="Masukkan NIM, NIP, atau email"
                  aria-invalid={Boolean(errors.identifier)}
                  autoComplete="username"
                />
              </div>
              {errors.identifier && <small className="field-error">{errors.identifier}</small>}
            </div>

            <div className="masuk-kolom">
              <div className="masuk-label-baris">
                <label htmlFor="password">Kata Sandi</label>
                <button type="button" className="forgot-button" onClick={() => setNotice({ type: 'info', message: 'Hubungi Staf Akademik untuk mereset kata sandi. Anda akan menerima kata sandi sementara yang wajib diganti saat masuk.' })}>Lupa kata sandi?</button>
              </div>
              <div className="masuk-input">
                <LockKeyhole size={16} aria-hidden="true" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(event) => { setPassword(event.target.value); setErrors((current) => ({ ...current, password: '' })) }}
                  placeholder="Masukkan kata sandi"
                  aria-invalid={Boolean(errors.password)}
                  autoComplete="current-password"
                />
                <button type="button" className="icon-button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
              {errors.password && <small className="field-error">{errors.password}</small>}
            </div>

            <button type="submit" className="login-button masuk-tombol" disabled={isLoading}>
              {isLoading ? <><span className="masuk-putar" aria-hidden="true" /> Memproses...</> : <><LogIn size={16} /> Masuk</>}
            </button>
          </form>

          {LOGIN_PINTASAN && (
            <div className="login-uji" aria-label="Login pintasan untuk pengujian">
              <p>Login pintasan (khusus pengujian lokal)</p>
              <div>
                {PERAN_UJI.map((item) => (
                  <button type="button" key={item.role} disabled={isLoading} onClick={() => masuk(() => loginUjiRequest(item.role))}>{item.label}</button>
                ))}
              </div>
            </div>
          )}
        </div>
        <p className="masuk-bantuan">Belum punya akun atau data tidak sesuai? Hubungi Staf Akademik FTI.</p>
      </section>
    </main>
  )
}
