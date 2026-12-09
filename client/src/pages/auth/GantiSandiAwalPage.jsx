import { useState } from 'react'
import { Check, Eye, EyeOff, KeyRound, LockKeyhole, LogOut, Mail, Save, ShieldAlert, ShieldCheck, X } from 'lucide-react'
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

// Label kekuatan menurut jumlah syarat yang terpenuhi (0 sampai 5).
const kekuatan = (jumlah) => {
  if (jumlah === 0) return { label: 'Belum diisi', tingkat: 'kosong' }
  if (jumlah <= 2) return { label: 'Lemah', tingkat: 'lemah' }
  if (jumlah <= 4) return { label: 'Sedang', tingkat: 'sedang' }
  return { label: 'Kuat', tingkat: 'kuat' }
}

// Ditampilkan App.jsx menggantikan semua halaman selama akun wajib mengganti kata sandi sementara
// (setelah direset Staf Akademik, migrasi 008) atau kata sandi awal = NIM (akun hasil impor, migrasi 013).
// Server juga menolak permintaan lain sampai sandi diganti. Mahasiswa sekaligus wajib mengisi email notifikasi.
// Tata letak dua sisi mengikuti halaman Login (kelas .masuk di login.css).
export function GantiSandiAwalPage({ user, onSelesai, onLogout }) {
  const mahasiswa = user.role === 'mahasiswa'
  const [emailNotifikasi, setEmailNotifikasi] = useState(user.email_notifikasi ?? '')
  const [lama, setLama] = useState('')
  const [baru, setBaru] = useState('')
  const [ulang, setUlang] = useState('')
  const [tampil, setTampil] = useState({})
  const [pesan, setPesan] = useState('')
  const [menyimpan, setMenyimpan] = useState(false)

  const terpenuhi = SYARAT.filter(({ cek }) => cek(baru)).length
  const sandiKuat = terpenuhi === SYARAT.length
  const cocok = ulang !== '' && baru === ulang
  const emailSah = POLA_EMAIL.test(emailNotifikasi.trim())
  const nilaiKekuatan = kekuatan(terpenuhi)

  const langkah = [
    { judul: 'Masukkan kata sandi saat ini', isi: mahasiswa ? 'NIM Anda, atau kata sandi sementara dari Staf Akademik.' : 'Kata sandi sementara yang Anda terima.', selesai: lama !== '' },
    { judul: 'Buat kata sandi baru', isi: 'Memenuhi semua syarat, lalu ketik ulang sampai cocok.', selesai: sandiKuat && cocok },
    ...(mahasiswa ? [{ judul: 'Isi email notifikasi', isi: 'Email pribadi untuk pemberitahuan status pengajuan.', selesai: emailSah }] : []),
  ]

  const simpan = async (event) => {
    event.preventDefault()
    setPesan('')
    if (!sandiKuat) {
      setPesan('Kata sandi baru belum memenuhi semua syarat.')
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

  // Kolom kata sandi dengan ikon di kiri dan tombol tampilkan/sembunyikan sendiri-sendiri.
  const kolomSandi = ({ id, label, nilai, ubah, autoComplete, Ikon, keterangan }) => (
    <div className="masuk-kolom">
      <label htmlFor={id}>{label}</label>
      <div className="masuk-input">
        <Ikon size={16} aria-hidden="true" />
        <input
          id={id}
          className="sandi-input-kata"
          type={tampil[id] ? 'text' : 'password'}
          required
          value={nilai}
          onChange={(event) => ubah(event.target.value)}
          autoComplete={autoComplete}
          aria-describedby={keterangan}
        />
        <button type="button" className="icon-button" onClick={() => setTampil((sekarang) => ({ ...sekarang, [id]: !sekarang[id] }))} aria-label={tampil[id] ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}>
          {tampil[id] ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
    </div>
  )

  return (
    <main className="masuk">
      <section className="masuk-hero" aria-label="Langkah mengamankan akun">
        <div className="masuk-foto" aria-hidden="true" />
        <div className="masuk-merek">
          <span className="masuk-logo"><img src="/silma-ikon.png" alt="" /></span>
          <div><strong>SILMA</strong><span>Sistem Informasi Layanan Mahasiswa · FTI Unand</span></div>
        </div>
        <div className="masuk-hero-isi">
          <h2>Satu langkah lagi sebelum mulai.</h2>
          <p>Akun Anda baru dibuat atau kata sandinya baru direset. Ganti kata sandi sementara dengan kata sandi milik Anda sendiri agar akun tetap aman.</p>
          <ol className="sandi-langkah">
            {langkah.map((item, indeks) => (
              <li key={item.judul} className={item.selesai ? 'selesai' : ''}>
                <i aria-hidden="true">{item.selesai ? <Check size={15} /> : indeks + 1}</i>
                <div><strong>{item.judul}</strong><span>{item.isi}</span></div>
              </li>
            ))}
          </ol>
          <p className="sandi-tip"><ShieldCheck size={15} aria-hidden="true" /> Jangan bagikan kata sandi kepada siapa pun, termasuk staf fakultas.</p>
        </div>
        <small className="masuk-hak-cipta">© 2026 Fakultas Teknologi Informasi, Universitas Andalas</small>
      </section>

      <section className="masuk-panel">
        <div className="masuk-kartu">
          <span className="masuk-sapaan">Keamanan akun</span>
          <h1>Buat kata sandi baru</h1>
          <p className="masuk-pengantar">
            Halo, <strong>{user.nama}</strong>. {mahasiswa
              ? 'Kata sandi Anda masih kata sandi awal (NIM) atau kata sandi sementara. Buat kata sandi baru dan isi email notifikasi sebelum melanjutkan.'
              : 'Kata sandi Anda masih kata sandi sementara. Buat kata sandi baru sebelum melanjutkan.'}
          </p>

          {pesan && <div className="notice error" role="alert"><ShieldAlert size={16} /><span>{pesan}</span></div>}

          <form onSubmit={simpan} noValidate>
            {kolomSandi({ id: 'sandi-lama', label: mahasiswa ? 'Kata sandi saat ini (NIM atau kata sandi sementara)' : 'Kata sandi sementara', nilai: lama, ubah: setLama, autoComplete: 'current-password', Ikon: LockKeyhole })}

            <div>
              {kolomSandi({ id: 'sandi-baru', label: 'Kata sandi baru', nilai: baru, ubah: setBaru, autoComplete: 'new-password', Ikon: KeyRound, keterangan: 'sandi-kekuatan sandi-syarat' })}
              <div id="sandi-kekuatan" className={`sandi-kekuatan ${nilaiKekuatan.tingkat}`}>
                <div className="sandi-kekuatan-bar" aria-hidden="true">
                  {SYARAT.map(({ label }, indeks) => <span key={label} className={indeks < terpenuhi ? 'isi' : ''} />)}
                </div>
                <span>Kekuatan: <strong>{nilaiKekuatan.label}</strong></span>
              </div>
              <ul id="sandi-syarat" className="sandi-syarat-chip" aria-label="Syarat kata sandi baru">
                {SYARAT.map(({ label, cek }) => {
                  const ok = cek(baru)
                  return (
                    <li key={label} className={ok ? 'terpenuhi' : ''}>
                      {ok ? <Check size={12} aria-hidden="true" /> : <X size={12} aria-hidden="true" />}
                      {label}<span className="sr-only">{ok ? ' (terpenuhi)' : ' (belum)'}</span>
                    </li>
                  )
                })}
              </ul>
            </div>

            <div>
              {kolomSandi({ id: 'sandi-ulang', label: 'Ulangi kata sandi baru', nilai: ulang, ubah: setUlang, autoComplete: 'new-password', Ikon: ShieldCheck, keterangan: 'sandi-cocok' })}
              <small id="sandi-cocok" className={`sandi-cocok ${ulang === '' ? '' : cocok ? 'ya' : 'tidak'}`} aria-live="polite">
                {ulang === '' ? '' : cocok ? <><Check size={12} aria-hidden="true" /> Kata sandi cocok</> : <><X size={12} aria-hidden="true" /> Belum sama dengan kata sandi baru</>}
              </small>
            </div>

            {mahasiswa && (
              <div className="masuk-kolom">
                <label htmlFor="email-notifikasi">Email notifikasi</label>
                <div className="masuk-input">
                  <Mail size={16} aria-hidden="true" />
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
                <small id="email-notifikasi-info" className="sandi-petunjuk">
                  Email pribadi yang sering Anda buka (misalnya Gmail). Pemberitahuan pengajuan dikirim ke sini; masuk tetap memakai NIM atau email Unand. Bisa diubah nanti di Profil.
                </small>
              </div>
            )}

            <button type="submit" className="login-button masuk-tombol" disabled={menyimpan}>
              {menyimpan ? <><span className="masuk-putar" aria-hidden="true" /> Menyimpan...</> : <><Save size={16} /> Simpan dan lanjutkan</>}
            </button>
          </form>
          <button type="button" className="sandi-keluar" onClick={onLogout}><LogOut size={14} /> Keluar dan masuk dengan akun lain</button>
        </div>
      </section>
    </main>
  )
}
