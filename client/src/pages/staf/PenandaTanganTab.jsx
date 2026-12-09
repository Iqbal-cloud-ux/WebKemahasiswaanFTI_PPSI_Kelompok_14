import { useState } from 'react'
import { AlertCircle, Pencil, Plus, X } from 'lucide-react'
import { useDataServer } from '../../hooks/useDataServer.js'
import {
  bacaHasil, daftarPenandaTanganRequest, statusPenandaTanganRequest, tambahPenandaTanganRequest, ubahPenandaTanganRequest,
} from '../../services/api.js'
import { NAMA_PEJABAT } from '../../utils/statusPengajuan.js'

// Peran persetujuan yang bisa dipilih untuk pejabat (penanda_tangan.peran, migrasi 009).
const PERAN = ['kasi', 'kakor', 'wadek1', 'wadek2', 'dekan']
const KOSONG = { nama: '', nip: '', pangkat_golongan: '', jabatan: '', peran: '' }

// Tab Penanda Tangan di Jenis Layanan & Template: daftar pejabat yang namanya dicetak di surat.
// Nama dan NIP pejabat sungguhan hanya diisi lewat sini (tidak pernah di kode atau seed; repositori publik).
// Pejabat tidak dihapus, hanya dinonaktifkan; pejabat yang masih ditunjuk layanan tidak bisa dinonaktifkan.
// onPesan(notice) menampilkan pesan di halaman induk; onBerubah() memuat ulang data layanan (pilihan pejabat).
export function PenandaTanganTab({ onPesan, onBerubah }) {
  const [daftar, muat] = useDataServer(daftarPenandaTanganRequest)
  const [editor, setEditor] = useState(null) // { id?, nama, nip, pangkat_golongan, jabatan, peran }
  const [formError, setFormError] = useState('')
  const [saving, setSaving] = useState(false)

  const selesai = (pesan) => {
    onPesan({ type: 'success', message: pesan })
    muat()
    onBerubah()
  }

  const simpan = async (event) => {
    event.preventDefault()
    setSaving(true)
    setFormError('')
    try {
      const data = { nama: editor.nama, nip: editor.nip, pangkat_golongan: editor.pangkat_golongan, jabatan: editor.jabatan, peran: editor.peran }
      await bacaHasil(await (editor.id ? ubahPenandaTanganRequest(editor.id, data) : tambahPenandaTanganRequest(data)))
      setEditor(null)
      selesai(`Penanda tangan ${editor.jabatan.trim()} tersimpan. Draf baru memakai data ini; draf yang sudah tersimpan berubah setelah disimpan ulang.`)
    } catch (galat) {
      setFormError(galat.message)
    } finally {
      setSaving(false)
    }
  }

  const ubahStatus = async (pejabat) => {
    setSaving(true)
    try {
      await bacaHasil(await statusPenandaTanganRequest(pejabat.id, !pejabat.is_active))
      selesai(`Penanda tangan ${pejabat.jabatan} ${pejabat.is_active ? 'dinonaktifkan' : 'diaktifkan'}.`)
    } catch (galat) {
      onPesan({ type: 'error', message: galat.message })
    } finally {
      setSaving(false)
    }
  }

  const ubahIsian = (kolom) => (event) => setEditor((current) => ({ ...current, [kolom]: event.target.value }))

  return (
    <section className="staff-panel staff-service-config-panel">
      <div className="staff-service-panel-heading staff-pejabat-heading">
        <div>
          <h2>Penanda Tangan · {daftar.data.length} pejabat</h2>
          <p>Pejabat yang namanya dicetak di surat. Peran persetujuan menentukan akun yang menyetujui surat atas jabatan itu. Pilih pejabat untuk tiap layanan di tab Template Surat.</p>
        </div>
        <button type="button" className="staff-service-add-button" onClick={() => { setFormError(''); setEditor({ ...KOSONG }) }}><Plus size={15} /> Tambah Penanda Tangan</button>
      </div>
      {daftar.status === 'galat' && <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{daftar.pesan}</span></div>}
      <div className="staff-table-wrap">
        <table className="staff-service-config-table">
          <thead><tr><th>Jabatan / Nama</th><th>NIP</th><th>Peran Persetujuan</th><th>Ditunjuk untuk</th><th>Status</th><th>Aksi</th></tr></thead>
          <tbody>
            {daftar.data.map((pejabat) => (
              <tr key={pejabat.id}>
                <td><strong>{pejabat.jabatan}</strong><span>{pejabat.nama}{pejabat.pangkat_golongan ? ` · ${pejabat.pangkat_golongan}` : ''}</span></td>
                <td>{pejabat.nip}</td>
                <td>{pejabat.peran ? NAMA_PEJABAT[pejabat.peran] : <span className="staff-template-status inactive">Belum diatur</span>}</td>
                <td>{pejabat.layanan.length ? pejabat.layanan.join(', ') : '-'}</td>
                <td>
                  <div className="staff-service-state">
                    <button type="button" role="switch" aria-checked={pejabat.is_active} disabled={saving} aria-label={`${pejabat.is_active ? 'Nonaktifkan' : 'Aktifkan'} ${pejabat.jabatan}`} className={`staff-switch${pejabat.is_active ? ' on' : ''}`} onClick={() => ubahStatus(pejabat)}><i /></button>
                    <span>{pejabat.is_active ? 'Aktif' : 'Nonaktif'}</span>
                  </div>
                </td>
                <td><div className="staff-service-row-actions">
                  <button type="button" className="staff-service-edit" onClick={() => { setFormError(''); setEditor({ ...KOSONG, ...pejabat, pangkat_golongan: pejabat.pangkat_golongan || '', peran: pejabat.peran || '' }) }}><Pencil size={13} /> Edit</button>
                </div></td>
              </tr>
            ))}
            {daftar.status === 'memuat' && <tr><td className="staff-empty-results" colSpan="6">Memuat penanda tangan...</td></tr>}
            {daftar.status === 'siap' && daftar.data.length === 0 && <tr><td className="staff-empty-results" colSpan="6">Belum ada penanda tangan.</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="staff-service-config-footnote">Pejabat tidak bisa dihapus karena datanya tersalin di draf dan surat yang sudah terbit; nonaktifkan bila sudah tidak menjabat.</p>

      {editor && (
        <div className="staff-editor-overlay">
          <section className="staff-config-editor" role="dialog" aria-modal="true" aria-labelledby="staff-pejabat-editor-title">
            <header><div><span>PENANDA TANGAN SURAT</span><h2 id="staff-pejabat-editor-title">{editor.id ? 'Edit Penanda Tangan' : 'Tambah Penanda Tangan'}</h2></div><button type="button" onClick={() => setEditor(null)} aria-label="Tutup form penanda tangan"><X size={18} /></button></header>
            <form onSubmit={simpan}>
              <label htmlFor="staff-pejabat-jabatan">Jabatan (dicetak di blok tanda tangan)</label>
              <input id="staff-pejabat-jabatan" required minLength={3} maxLength={150} value={editor.jabatan} onChange={ubahIsian('jabatan')} placeholder="Contoh: Kepala Kantor Sekretariat" autoFocus />
              <label htmlFor="staff-pejabat-nama">Nama lengkap beserta gelar</label>
              <input id="staff-pejabat-nama" required minLength={3} maxLength={150} value={editor.nama} onChange={ubahIsian('nama')} />
              <label htmlFor="staff-pejabat-nip">NIP (8–30 digit angka)</label>
              <input id="staff-pejabat-nip" required inputMode="numeric" pattern="[0-9 ]{8,40}" maxLength={40} value={editor.nip} onChange={ubahIsian('nip')} />
              <label htmlFor="staff-pejabat-pangkat">Pangkat/golongan (opsional)</label>
              <input id="staff-pejabat-pangkat" maxLength={100} value={editor.pangkat_golongan} onChange={ubahIsian('pangkat_golongan')} placeholder="Contoh: Penata Tk. I / III/d" />
              <label htmlFor="staff-pejabat-peran">Peran persetujuan di sistem</label>
              <select id="staff-pejabat-peran" required value={editor.peran} onChange={ubahIsian('peran')}>
                <option value="" disabled>Pilih akun yang menyetujui surat atas jabatan ini</option>
                {PERAN.map((peran) => <option key={peran} value={peran}>{NAMA_PEJABAT[peran]}</option>)}
              </select>
              <p className="staff-config-helper">Surat yang ditandatangani pejabat ini disetujui oleh akun berperan tersebut. Rantai paraf mengikuti peran ini (Kepala Kantor, Wakil Dekan I, lalu Dekan; surat Wakil Dekan II hanya diparaf Kepala Kantor). Teks Jabatan hanya dicetak di surat dan tidak menentukan siapa yang menyetujui.</p>
              {formError && <p className="staff-editor-error" role="alert">{formError}</p>}
              <div className="staff-editor-actions"><button type="button" className="staff-editor-cancel" onClick={() => setEditor(null)}>Batal</button><button type="submit" className="staff-editor-save" disabled={saving}>Simpan Penanda Tangan</button></div>
            </form>
          </section>
        </div>
      )}
    </section>
  )
}
