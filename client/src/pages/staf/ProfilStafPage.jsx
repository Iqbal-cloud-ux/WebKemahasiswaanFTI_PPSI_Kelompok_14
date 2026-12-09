import { useState } from 'react'
import { hanyaAngkaHp, PANJANG_MAKS_HP } from '../../utils/noHp.js'
import { AlertCircle, BadgeCheck, Building2, Camera, UserPen, CheckCircle2, Eye, EyeOff, IdCard, KeyRound, LockKeyhole, Save, X } from 'lucide-react'
import { bacaHasil, hapusFotoProfilRequest, simpanTokenBaru, ubahFotoProfilRequest, ubahIdentitasRequest, ubahKataSandiRequest, ubahKontakRequest } from '../../services/api.js'
import { usePesanOtomatis } from '../../hooks/usePesanOtomatis.js'
import { tandaiSalah } from '../../utils/validasiForm.js'
import { perkecilFotoProfil } from '../../utils/fotoProfil.js'
import { ROLE_LABELS, normalizeRole } from '../../utils/roles.js'

// Unit kerja bawaan per peran bila portal tidak mengirim prop unitKerja.
const UNIT_KERJA = {
  staf: 'Akademik - Fakultas Teknologi Informasi',
  'kepala-seksi': 'Seksi Umum & Akademik - Fakultas Teknologi Informasi',
  'kepala-kantor': 'Kantor Sekretariat - Fakultas Teknologi Informasi',
  'wakil-dekan': 'Pimpinan Fakultas Teknologi Informasi',
  'wakil-dekan-2': 'Pimpinan Fakultas Teknologi Informasi',
  dekan: 'Pimpinan Fakultas Teknologi Informasi',
}

// Profil staf dan pejabat (dipakai juga portal pimpinan dan Dekan): identitas hanya baca, ubah kontak,
// dan ganti kata sandi (tersambung ke /api/profil). Label peran diambil dari users.role bila tidak dikirim.
// bolehUbahIdentitas (hanya portal Dekan): kartu Identitas Akun untuk mengubah nama dan NIP akun sendiri,
// dipakai saat akun Dekan diwariskan ke Dekan baru. Server tetap menolak peran lain.
export function ProfilStafPage({ user, staffName, initials, onUpdateUser, roleLabel, unitKerja, bolehUbahIdentitas = false }) {
  const peran = normalizeRole(user?.role)
  const labelPeran = roleLabel || ROLE_LABELS[peran] || 'Staf Akademik'
  const unit = unitKerja || UNIT_KERJA[peran] || UNIT_KERJA.staf
  const [email, setEmail] = useState(user?.email || '')
  const [phone, setPhone] = useState(user?.no_hp || '')
  const [saving, setSaving] = useState(false)
  const [namaIdentitas, setNamaIdentitas] = useState(user?.nama || '')
  const [nipIdentitas, setNipIdentitas] = useState(user?.identifier || '')
  const [identitasTerbuka, setIdentitasTerbuka] = useState(false)
  const [galatIdentitas, setGalatIdentitas] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [visiblePasswords, setVisiblePasswords] = useState({ current: false, new: false, confirm: false })
  const [feedback, setFeedback] = useState(null)
  usePesanOtomatis(feedback, () => setFeedback(null), feedback?.type === 'success')

  const passwordCriteria = [
    { label: 'Minimal 8 karakter', passed: newPassword.length >= 8 },
    { label: 'Memuat huruf besar (A-Z)', passed: /[A-Z]/.test(newPassword) },
    { label: 'Memuat huruf kecil (a-z)', passed: /[a-z]/.test(newPassword) },
    { label: 'Memuat angka (0-9)', passed: /[0-9]/.test(newPassword) },
    { label: 'Memuat simbol (contoh: !, @, #)', passed: /[^A-Za-z0-9]/.test(newPassword) },
  ]

  const pilihFoto = async (event) => {
    const file = event.target.files?.[0]
    if (!file) return
    setSaving(true)
    try {
      const fotoDiperkecil = await perkecilFotoProfil(file)
      const profil = await bacaHasil(await ubahFotoProfilRequest(fotoDiperkecil))
      onUpdateUser({ ...user, foto_profil: profil.foto_profil })
      setFeedback({ type: 'success', message: 'Foto profil berhasil diperbarui.' })
    } catch (galat) {
      setFeedback({ type: 'error', message: galat.message })
    } finally {
      setSaving(false)
      event.target.value = ''
    }
  }

  const hapusFoto = async () => {
    setSaving(true)
    try {
      const profil = await bacaHasil(await hapusFotoProfilRequest())
      onUpdateUser({ ...user, foto_profil: profil.foto_profil })
      setFeedback({ type: 'success', message: 'Foto profil berhasil dihapus.' })
    } catch (galat) {
      setFeedback({ type: 'error', message: galat.message })
    } finally {
      setSaving(false)
    }
  }

  const bukaIdentitas = () => {
    setNamaIdentitas(user?.nama || '')
    setNipIdentitas(user?.identifier || '')
    setGalatIdentitas('')
    setIdentitasTerbuka(true)
  }

  const tutupIdentitas = () => setIdentitasTerbuka(false)

  const simpanIdentitas = async (event) => {
    event.preventDefault()
    setSaving(true)
    setGalatIdentitas('')
    try {
      const hasil = simpanTokenBaru(await bacaHasil(await ubahIdentitasRequest({ nama: namaIdentitas.trim(), identifier: nipIdentitas.trim() })))
      onUpdateUser({ ...user, nama: hasil.profil.nama, identifier: hasil.profil.identifier })
      setIdentitasTerbuka(false)
      setFeedback({ type: 'success', message: 'Nama dan NIP akun disimpan. Gunakan NIP baru atau email untuk masuk berikutnya.' })
    } catch (galat) {
      // Galat tampil di dalam jendela supaya isian tidak hilang dan mudah diperbaiki.
      setGalatIdentitas(galat.message)
    } finally {
      setSaving(false)
    }
  }

  const saveContactProfile = async (event) => {
    event.preventDefault()
    // Kolom kosong atau email tidak valid sudah ditangani atribut required/type (ditandai merah tanpa pesan).
    setSaving(true)
    try {
      const profil = await bacaHasil(await ubahKontakRequest({ email: email.trim(), no_hp: phone.trim() }))
      onUpdateUser({ ...user, email: profil.email, no_hp: profil.no_hp })
      setFeedback({ type: 'success', message: 'Informasi kontak berhasil disimpan.' })
    } catch (galat) {
      setFeedback({ type: 'error', message: galat.message })
    } finally {
      setSaving(false)
    }
  }

  const changePassword = async (event) => {
    event.preventDefault()
    // Kolom kosong sudah ditangani atribut required (ditandai merah tanpa pesan).
    if (newPassword.length < 8 || !/[A-Z]/.test(newPassword) || !/[a-z]/.test(newPassword) || !/[0-9]/.test(newPassword) || !/[^A-Za-z0-9]/.test(newPassword)) {
      tandaiSalah(document.getElementById('staff-password-new'))
      setFeedback({ type: 'error', message: 'Kata sandi baru harus memenuhi seluruh persyaratan keamanan.' })
      return
    }
    if (newPassword !== confirmPassword) {
      tandaiSalah(document.getElementById('staff-password-confirm'))
      setFeedback({ type: 'error', message: 'Konfirmasi kata sandi baru tidak cocok.' })
      return
    }
    setSaving(true)
    try {
      simpanTokenBaru(await bacaHasil(await ubahKataSandiRequest({ kata_sandi_lama: currentPassword, kata_sandi_baru: newPassword })))
      setFeedback({ type: 'success', message: 'Kata sandi berhasil diubah. Sesi di perangkat lain sudah diakhiri.' })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (galat) {
      setFeedback({ type: 'error', message: galat.message })
    } finally {
      setSaving(false)
    }
  }

  const passwordFields = [
    { key: 'current', label: 'Kata Sandi Saat Ini', placeholder: 'Masukkan kata sandi lama', value: currentPassword, setValue: setCurrentPassword, autoComplete: 'current-password' },
    { key: 'new', label: 'Kata Sandi Baru', placeholder: 'Masukkan kata sandi baru', value: newPassword, setValue: setNewPassword, autoComplete: 'new-password' },
    { key: 'confirm', label: 'Konfirmasi Kata Sandi Baru', placeholder: 'Masukkan kata sandi baru', value: confirmPassword, setValue: setConfirmPassword, autoComplete: 'new-password' },
  ]

  return (
    <>
      <div className="staff-profile-heading">
        <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Profil</div>
      </div>
      <div className="staff-profile-title">
        <h1>Profil</h1>
        <p>Kelola identitas akun, informasi kontak, dan keamanan akun kerja Anda.</p>
      </div>
      {feedback && <div className={`staff-notice ${feedback.type === 'success' ? 'success' : 'error'} staff-profile-feedback`} role={feedback.type === 'success' ? 'status' : 'alert'}>{feedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}<span>{feedback.message}</span><button type="button" onClick={() => setFeedback(null)} aria-label="Tutup pesan"><X size={15} /></button></div>}

      <section className="staff-profile-summary">
        <div className="staff-profile-photo">
          {user.foto_profil
            ? <img className="staff-profile-avatar" src={user.foto_profil} alt={`Foto ${staffName}`} />
            : <span className="staff-profile-avatar">{initials || 'SA'}</span>}
          <label className="staff-profile-photo-edit" title="Ganti foto profil" aria-label="Ganti foto profil">
            <Camera size={14} />
            <input type="file" accept="image/jpeg,image/png" onChange={pilihFoto} disabled={saving} />
          </label>
          {user.foto_profil && <button type="button" className="staff-profile-photo-remove" onClick={hapusFoto} disabled={saving}>Hapus foto</button>}
        </div>
        <div className="staff-profile-summary-main">
          <h2>{staffName}</h2>
          <p>{labelPeran}</p>
        </div>
        <ul className="staff-profile-chips" aria-label="Ringkasan akun">
          <li className="aktif"><BadgeCheck size={13} /> Akun aktif</li>
          {user.identifier && <li><IdCard size={13} /> {user.identifier}</li>}
          <li><Building2 size={13} /> {unit}</li>
          {bolehUbahIdentitas && <li className="staff-profile-chip-aksi"><button type="button" onClick={bukaIdentitas}><UserPen size={13} /> Ubah Nama &amp; NIP</button></li>}
        </ul>
      </section>

      {identitasTerbuka && (
        <div className="staff-editor-overlay" onKeyDown={(event) => { if (event.key === 'Escape' && !saving) tutupIdentitas() }}>
          <section className="staff-config-editor" role="dialog" aria-modal="true" aria-labelledby="staff-identitas-judul">
            <header><div><span>IDENTITAS AKUN</span><h2 id="staff-identitas-judul">Ubah Nama dan NIP</h2></div><button type="button" onClick={tutupIdentitas} disabled={saving} aria-label="Tutup form identitas"><X size={18} /></button></header>
            <form onSubmit={simpanIdentitas}>
              <p className="staff-config-helper">Dipakai bila akun Dekan ini diserahkan kepada Dekan yang baru. NIP dipakai untuk masuk ke sistem. Setelah serah terima, ganti juga kata sandi di halaman Profil.</p>
              <label htmlFor="staff-identitas-nama">Nama lengkap beserta gelar</label>
              <input id="staff-identitas-nama" required maxLength={100} value={namaIdentitas} onChange={(event) => setNamaIdentitas(event.target.value)} autoFocus />
              <label htmlFor="staff-identitas-nip">NIP (8–30 digit angka)</label>
              <input id="staff-identitas-nip" required inputMode="numeric" pattern="[0-9]{8,30}" title="NIP: 8 sampai 30 digit angka" maxLength={30} value={nipIdentitas} onChange={(event) => setNipIdentitas(event.target.value)} />
              <p className="staff-config-helper">Nama dan NIP yang tercetak di surat diambil dari data Penanda Tangan, bukan dari akun ini; minta Staf Akademik memperbaruinya di Jenis Layanan, tab Penanda Tangan. Riwayat keputusan lama akan tampil dengan nama baru akun ini, dan log aktivitas mencatat pergantian nama.</p>
              {galatIdentitas && <p className="staff-editor-error" role="alert">{galatIdentitas}</p>}
              <div className="staff-editor-actions"><button type="button" className="staff-editor-cancel" onClick={tutupIdentitas} disabled={saving}>Batal</button><button type="submit" className="staff-editor-save" disabled={saving}>{saving ? 'Menyimpan...' : 'Simpan Identitas'}</button></div>
            </form>
          </section>
        </div>
      )}

      <div className="staff-profile-layout">
        <section className="staff-panel staff-profile-card">
          <h2>Informasi Kontak</h2>
          <p>Informasi kontak digunakan untuk koordinasi layanan internal fakultas.</p>
          <form onSubmit={saveContactProfile}>
            <label className="staff-profile-readonly" htmlFor="staff-profile-name">
              <span>Nama</span>
              <span><input id="staff-profile-name" value={staffName} readOnly /><LockKeyhole size={15} /></span>
              <small>{bolehUbahIdentitas ? 'Ubah lewat tombol Ubah Nama & NIP di atas.' : 'Nama dan NIP dikelola Staf Akademik lewat Manajemen Akun.'}</small>
            </label>
            <label className="staff-profile-readonly" htmlFor="staff-profile-nip">
              <span>NIP / ID Pengguna</span>
              <span><input id="staff-profile-nip" value={user.identifier || '-'} readOnly /><LockKeyhole size={15} /></span>
              <small>Dipakai untuk masuk ke sistem.</small>
            </label>
            <label className="staff-profile-input" htmlFor="staff-profile-email">
              <span>Alamat Surel</span>
              <input id="staff-profile-email" type="email" required placeholder="nama@it.unand.ac.id" value={email} onChange={(event) => setEmail(event.target.value.toLowerCase())} />
              <small>Email resmi Unand (berakhiran unand.ac.id), misalnya @it.unand.ac.id atau @fti.unand.ac.id.</small>
            </label>
            <label className="staff-profile-input" htmlFor="staff-profile-phone">
              <span>Nomor Telepon</span>
              <input id="staff-profile-phone" type="tel" inputMode="numeric" pattern="[0-9]*" maxLength={PANJANG_MAKS_HP} required value={phone} onChange={(event) => setPhone(hanyaAngkaHp(event.target.value))} />
            </label>
            <label className="staff-profile-readonly" htmlFor="staff-profile-unit">
              <span>Unit Kerja</span>
              <span><input id="staff-profile-unit" value={unit} readOnly /></span>
              <small>Akses: {labelPeran}</small>
            </label>
            <button type="submit" className="staff-profile-save" disabled={saving}><Save size={14} /> Simpan Perubahan</button>
          </form>
        </section>

        <section className="staff-panel staff-profile-card staff-profile-password-card">
          <h2>Ubah Kata Sandi</h2>
          <p>Gunakan minimal 8 karakter dengan kombinasi huruf, angka, dan simbol. Setelah diubah, sesi di perangkat lain otomatis berakhir.</p>
          <form onSubmit={changePassword}>
            {passwordFields.map((field) => (
              <label className="staff-profile-password-field" htmlFor={`staff-password-${field.key}`} key={field.key}>
                <span>{field.label} <b>*</b></span>
                <span>
                  <input id={`staff-password-${field.key}`} type={visiblePasswords[field.key] ? 'text' : 'password'} autoComplete={field.autoComplete} required placeholder={field.placeholder} value={field.value} onChange={(event) => field.setValue(event.target.value)} />
                  <button type="button" aria-label={visiblePasswords[field.key] ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'} onClick={() => setVisiblePasswords((current) => ({ ...current, [field.key]: !current[field.key] }))}>
                    {visiblePasswords[field.key] ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </span>
              </label>
            ))}
            <div className="password-requirements" aria-label="Syarat kata sandi baru">
              <strong>Syarat kata sandi baru:</strong>
              <ul>
                {passwordCriteria.map((item) => (
                  <li className={item.passed ? 'passed' : ''} key={item.label}>
                    <CheckCircle2 size={13} aria-hidden="true" />
                    <span>{item.label}</span>
                  </li>
                ))}
              </ul>
            </div>
            <button type="submit" className="staff-profile-save" disabled={saving}><KeyRound size={14} /> Ubah Kata Sandi</button>
          </form>
        </section>
      </div>
    </>
  )
}
