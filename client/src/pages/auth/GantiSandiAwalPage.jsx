import { useState } from 'react'
import { Check, Eye, EyeOff, KeyRound, Mail, ShieldAlert, X } from 'lucide-react'
import { bacaHasil, simpanTokenBaru, ubahKataSandiRequest } from '../../services/api.js'

// Aturan sama dengan server (controllers/profilController.js, masalahKataSandi).
const SYARAT = [
  { label: '8 sampai 72 karakter', cek: (sandi) => sandi.length >= 8 && sandi.length <= 72 },
  { label: 'Huruf besar', cek: (sandi) => /[A-Z]/.test(sandi) },
  { label: 'Huruf kecil', cek: (sandi) => /[a-z]/.test(sandi) },
  { label: 'Angka', cek: (sandi) => /[0-9]/.test(sandi) },
  { label: 'Simbol', cek: (sandi) => /[^A-Za-z0-9]/.test(sandi) },
]

const POLA_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Ditampilkan App.jsx menggantikan semua halaman selama akun wajib mengganti kata sandi sementara
// (setelah direset Staf Akademik, migrasi 008) atau kata sandi awal = NIM (akun hasil impor, migrasi 013).
// Server juga menolak permintaan lain sampai sandi diganti. Mahasiswa sekaligus wajib mengisi email notifikasi.
export function GantiSandiAwalPage({ user, onSelesai, onLogout }) {
  const mahasiswa = user.role === 'mahasiswa'
  const [emailNotifikasi, setEmailNotifikasi] = useState(user.email_notifikasi ?? '')
  const [lama, setLama] = useState('')
  const [baru, setBaru] = useState('')
  const [ulang, setUlang] = useState('')
  const [tampil, setTampil] = useState(false)
  const [pesan, setPesan] = useState('')
  const [menyimpan, setMenyimpan] = useState(false)

  const simpan = async (event) => {
    event.preventDefault()
    setPesan('')
    if (!SYARAT.every(({ cek }) => cek(baru))) {
      setPesan('Kata sandi baru belum memenuhi semua syarat di bawah.')
      return
    }
    if (baru !== ulang) {
      setPesan('Ulangi kata sandi baru tidak cocok.')
      return
    }
    const email = emailNotifikasi.trim().toLowerCase()
    if (mahasiswa && !POLA_EMAIL.test(email)) {
      setPesan('Isi email notifikasi dengan benar, contoh: nama@gmail.com.')
      return
    }
    setMenyimpan(true)
    try {
      simpanTokenBaru(await bacaHasil(await ubahKataSandiRequest({
        kata_sandi_lama: lama,
        kata_sandi_baru: baru,
        email_notifikasi: mahasiswa ? email : undefined,
      })))
      onSelesai(mahasiswa ? { email_notifikasi: email } : {})
    } catch (galat) {
      setPesan(galat.message)
      setMenyimpan(false)
    }
  }

  const kolom = (id, label, nilai, ubah, autoComplete) => (
    <div className="password-field">
      <label htmlFor={id}>{label}</label>
      <div className="password-input">
        <input id={id} type={tampil ? 'text' : 'password'} required value={nilai} onChange={(event) => ubah(event.target.value)} autoComplete={autoComplete} />
        {id === 'sandi-lama' && (
          <button type="button" className="icon-button" onClick={() => setTampil((sekarang) => !sekarang)} aria-label={tampil ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>
            {tampil ? <EyeOff size={16} /> : <Eye size={16} />}
          </button>
        )}
      </div>
    </div>
  )

  return (
    <main className="login-page">
      <section className="login-card">
        <div className="brand-row">
          <img className="brand-logo" src="/silma-ikon.png" alt="" />
          <div><strong>SILMA</strong><span>Sistem Informasi Layanan Mahasiswa · FTI Unand</span></div>
        </div>
        <div className="divider" />
        <header className="login-heading">
          <h1><KeyRound size={22} /> Ganti Kata Sandi</h1>
          <p>
            Halo {user.nama}. {mahasiswa
              ? 'Kata sandi Anda masih kata sandi awal (NIM) atau kata sandi sementara dari Staf Akademik. Buat kata sandi baru dan isi email notifikasi sebelum melanjutkan.'
              : 'Kata sandi Anda adalah kata sandi sementara. Buat kata sandi baru sebelum melanjutkan.'}
          </p>
        </header>

        {pesan && <div className="notice error" role="alert"><ShieldAlert size={16} /><span>{pesan}</span></div>}

        <form onSubmit={simpan}>
          {kolom('sandi-lama', mahasiswa ? 'Kata sandi saat ini (NIM atau kata sandi sementara)' : 'Kata sandi sementara', lama, setLama, 'current-password')}
          {kolom('sandi-baru', 'Kata sandi baru', baru, setBaru, 'new-password')}
          {kolom('sandi-ulang', 'Ulangi kata sandi baru', ulang, setUlang, 'new-password')}
          <ul className="sandi-syarat" aria-label="Syarat kata sandi baru">
            {SYARAT.map(({ label, cek }) => (
              <li key={label} className={cek(baru) ? 'terpenuhi' : ''}>{cek(baru) ? <Check size={13} /> : <X size={13} />} {label}</li>
            ))}
          </ul>
          {mahasiswa && (
            <div className="password-field">
              <label htmlFor="email-notifikasi"><Mail size={14} /> Email notifikasi</label>
              <div className="password-input">
                <input
                  id="email-notifikasi"
                  type="email"
                  required
                  maxLength={100}
                  placeholder="nama@gmail.com"
                  value={emailNotifikasi}
                  onChange={(event) => setEmailNotifikasi(event.target.value.toLowerCase())}
                  autoComplete="email"
                  aria-describedby="email-notifikasi-info"
                />
              </div>
              <small id="email-notifikasi-info" className="field-hint">
                Email pribadi yang sering Anda buka (misalnya Gmail). Pemberitahuan pengajuan dikirim ke sini; masuk tetap memakai NIM atau email Unand. Bisa diubah nanti di Profil.
              </small>
            </div>
          )}
          <button type="submit" className="login-button" disabled={menyimpan}>{menyimpan ? 'Menyimpan...' : 'Simpan Kata Sandi Baru'}</button>
        </form>
        <button type="button" className="forgot-button" onClick={onLogout}>Keluar</button>
      </section>
      <footer>Fakultas Teknologi Informasi, Universitas Andalas</footer>
    </main>
  )
}
