import { useState } from 'react'
import { AlertCircle, CheckCircle2, KeyRound, LockKeyhole, RefreshCw, Save, ShieldCheck } from 'lucide-react'
import { useDataServer } from '../../hooks/useDataServer.js'
import { bacaHasil, pengaturanTteRequest, simpanPengaturanTteRequest } from '../../services/api.js'

const KOSONG = {
  provider_name: 'Internal Engine FTI',
  api_endpoint: '',
  is_active: false,
  has_secret_key: false,
  updated_at: null,
}

// Dipakai Dekan dan portal pimpinan (kasi, kakor, wadek1, wadek2). Setiap pejabat hanya mengelola konfigurasi
// miliknya sendiri (migrasi 010); portal pimpinan mengirim fungsi request /api/paraf/pengaturan-tte.
export function PengaturanTtePage({ ambilRequest = pengaturanTteRequest, simpanRequest = simpanPengaturanTteRequest }) {
  const [hasil, muatUlang] = useDataServer(ambilRequest, KOSONG)
  const [perubahan, setPerubahan] = useState({})
  const form = { ...(hasil.status === 'siap' ? hasil.data : KOSONG), ...perubahan }
  const [secretKey, setSecretKey] = useState('')
  const [hapusKunci, setHapusKunci] = useState(false)
  const [menyimpan, setMenyimpan] = useState(false)
  const [pesan, setPesan] = useState(null)

  const ubah = (kunci) => (event) => {
    const nilai = event.target.type === 'checkbox' ? event.target.checked : event.target.value
    setPerubahan((lama) => ({ ...lama, [kunci]: nilai }))
  }

  const simpan = async (event) => {
    event.preventDefault()
    setMenyimpan(true)
    setPesan(null)
    try {
      await bacaHasil(await simpanRequest({
        provider_name: form.provider_name,
        api_endpoint: form.api_endpoint,
        is_active: form.is_active,
        secret_key: secretKey,
        hapus_kunci_rahasia: hapusKunci,
      }))
      setSecretKey('')
      setHapusKunci(false)
      setPerubahan({})
      setPesan({ jenis: 'success', teks: 'Pengaturan TTE berhasil disimpan.' })
      muatUlang()
    } catch (error) {
      setPesan({ jenis: 'error', teks: error.message })
    } finally {
      setMenyimpan(false)
    }
  }

  const muat = () => {
    setPesan(null)
    muatUlang()
  }

  return (
    <>
      <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Pengaturan TTE</div>
      <div className="staff-dashboard-heading">
        <h1>Pengaturan TTE</h1>
        <p>Atur provider dan konfigurasi persetujuan elektronik beserta kode verifikasi milik akun Anda. Pejabat lain mengelola konfigurasinya masing-masing.</p>
      </div>

      {pesan && (
        <div className={`staff-notice ${pesan.jenis}`} role={pesan.jenis === 'error' ? 'alert' : 'status'}>
          {pesan.jenis === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{pesan.teks}</span>
        </div>
      )}
      {hasil.status === 'galat' && (
        <div className="staff-notice error" role="alert">
          <AlertCircle size={16} /><span>{hasil.pesan}</span>
          <button type="button" className="pimpinan-tutup" onClick={muat} aria-label="Coba muat ulang"><RefreshCw size={15} /></button>
        </div>
      )}

      <div className="tte-status-grid">
        <section className="staff-panel tte-status-card">
          <span className="tte-icon"><ShieldCheck size={19} /></span>
          <div>
            <h2>Status provider</h2>
            <p>{hasil.status === 'siap' ? form.provider_name : 'Memuat pengaturan...'}</p>
            {hasil.status === 'siap' && (
              <span className={`tte-badge ${form.is_active ? 'aktif' : 'nonaktif'}`}>
                {form.is_active ? 'Konfigurasi aktif' : 'Konfigurasi nonaktif'}
              </span>
            )}
          </div>
        </section>
        <section className="staff-panel tte-status-card">
          <span className="tte-icon"><LockKeyhole size={19} /></span>
          <div>
            <h2>Perlindungan kunci</h2>
            <p>{hasil.status === 'siap' && form.has_secret_key ? 'Kunci rahasia tersimpan terenkripsi' : 'Belum ada kunci rahasia tersimpan'}</p>
            <small>Kunci rahasia tidak pernah ditampilkan kembali.</small>
          </div>
        </section>
      </div>

      <section className="staff-panel tte-info" role="note">
        <ShieldCheck size={17} />
        <p>Pengaturan ini menyimpan pilihan provider, tetapi belum mengaktifkan integrasi penandatanganan otomatis. Jangan menyebut surat sebagai bertanda tangan elektronik tersertifikasi atau berkekuatan hukum.</p>
      </section>

      <form className="staff-panel tte-form" onSubmit={simpan}>
        <div className="staff-panel-heading">
          <div><h2>Konfigurasi provider</h2><p>Perubahan dicatat di Log Aktivitas. Kunci rahasia tidak masuk ke catatan audit.</p></div>
        </div>

        <label className="tte-field" htmlFor="tte-provider">
          <span>Provider</span>
          <select id="tte-provider" value={form.provider_name} onChange={ubah('provider_name')} disabled={hasil.status !== 'siap' || menyimpan}>
            <option value="Internal Engine FTI">Internal Engine FTI</option>
            <option value="External BSrE API">External BSrE API</option>
          </select>
        </label>

        <label className="tte-field" htmlFor="tte-endpoint">
          <span>Alamat endpoint API <small>(opsional)</small></span>
          <input id="tte-endpoint" type="url" maxLength="255" value={form.api_endpoint} onChange={ubah('api_endpoint')} placeholder="https://contoh.unand.ac.id/api" disabled={hasil.status !== 'siap' || menyimpan} />
          <small>Endpoint disimpan sebagai konfigurasi dan belum dipanggil oleh aplikasi.</small>
        </label>

        <label className="tte-field" htmlFor="tte-secret">
          <span><KeyRound size={14} /> Kunci rahasia baru <small>(opsional)</small></span>
          <input id="tte-secret" type="password" autoComplete="new-password" maxLength="4096" value={secretKey} onChange={(event) => { setSecretKey(event.target.value); setHapusKunci(false) }} placeholder={form.has_secret_key ? 'Isi hanya jika ingin mengganti kunci' : 'Masukkan kunci rahasia bila diperlukan'} disabled={hasil.status !== 'siap' || menyimpan || hapusKunci} />
          <small>Disimpan dengan enkripsi AES-256-GCM. Isi kosong berarti kunci yang tersimpan tidak diubah.</small>
        </label>

        {form.has_secret_key && (
          <label className="tte-delete-key" htmlFor="tte-delete-secret">
            <input id="tte-delete-secret" type="checkbox" checked={hapusKunci} onChange={(event) => { setHapusKunci(event.target.checked); setSecretKey('') }} disabled={hasil.status !== 'siap' || menyimpan} />
            <span>Hapus kunci rahasia tersimpan</span>
          </label>
        )}

        <label className="tte-toggle" htmlFor="tte-active">
          <input id="tte-active" type="checkbox" checked={form.is_active} onChange={ubah('is_active')} disabled={hasil.status !== 'siap' || menyimpan} />
          <span><strong>Aktifkan konfigurasi</strong><small>Ini hanya menandai konfigurasi sebagai aktif; belum menghubungkan provider.</small></span>
        </label>

        {hasil.data.updated_at && <p className="tte-updated">Terakhir diperbarui: {new Date(hasil.data.updated_at).toLocaleString('id-ID')}</p>}

        <div className="tte-actions">
          <button type="submit" className="staff-profile-save" disabled={hasil.status !== 'siap' || menyimpan}>
            <Save size={15} />{menyimpan ? 'Menyimpan...' : 'Simpan pengaturan'}
          </button>
        </div>
      </form>
    </>
  )
}
