import { useMemo, useState } from 'react'
import { hanyaAngkaHp, PANJANG_MAKS_HP } from '../../utils/noHp.js'
import { AlertCircle, AlertTriangle, CheckCircle2, KeyRound, Pencil, RefreshCw, Search, Trash2, UserCheck, UserPlus, UserX, X } from 'lucide-react'
import { useDataServer } from '../../hooks/useDataServer.js'
import { DialogKonfirmasi } from '../../components/DialogKonfirmasi.jsx'
import { useKonfirmasi } from '../../hooks/useKonfirmasi.js'
import { CONTOH_EMAIL_PEGAWAI, POLA_EMAIL_PEGAWAI } from '../../utils/identitasAkun.js'
import {
  bacaHasil, daftarAkunPejabatRequest, hapusAkunPejabatRequest, resetSandiAkunPejabatRequest, statusAkunPejabatRequest,
  tambahAkunPejabatRequest, ubahAkunPejabatRequest,
} from '../../services/api.js'

// Nilai users.role yang dikelola Dekan di halaman ini, beserta label jabatannya.
const PERAN = {
  staf: 'Staf Akademik',
  kasi: 'Kepala Seksi Umum & Akademik',
  kakor: 'Kepala Kantor',
  wadek1: 'Wakil Dekan I',
  wadek2: 'Wakil Dekan II',
}
const labelPeran = (role) => PERAN[role] || (role === 'dekan' ? 'Dekan' : role)
const ISIAN_KOSONG = { role: '', identifier: '', nama: '', email: '', no_hp: '' }
const AWAL = { akun: [], peringatan: [], hak: { ubah: false, hapus: false } }

// Manajemen akun Staf Akademik dan pejabat oleh Dekan (keputusan pengguna, 8 Desember 2026) dan admin
// (masukan UAT 11 Desember 2026; peran admin diatur di server/src/config/aksesAkunPejabat.js). Dipakai portal Dekan
// dan portal pimpinan. Hak akses tetap diperiksa server (/api/akun-pejabat); tombol mengikuti `hak` dari server:
// Ubah dan Hapus khusus Dekan. Peran akun tidak bisa diubah, akun Dekan dan akun sendiri tidak dikelola di sini,
// dan akun mahasiswa oleh Staf Akademik.
export function AkunPejabatPage() {
  const [hasil, muatUlang] = useDataServer(daftarAkunPejabatRequest, AWAL)
  const { konfirmasi, dialog } = useKonfirmasi()
  const [cari, setCari] = useState('')
  const [peran, setPeran] = useState('')
  const [editor, setEditor] = useState(null) // { id?, ...isian }; null = tertutup
  const [galatEditor, setGalatEditor] = useState('')
  const [menyimpan, setMenyimpan] = useState(false)
  const [pesan, setPesan] = useState(null) // { jenis: 'success' | 'error', teks }
  const [sandiSementara, setSandiSementara] = useState(null) // { nama, sandi, judul }; hanya di memori halaman

  const { akun, peringatan } = hasil.data
  const hak = hasil.data.hak || AWAL.hak
  const tampil = useMemo(() => {
    const kata = cari.trim().toLowerCase()
    return akun.filter((item) => (!peran || item.role === peran)
      && (!kata || `${item.nama} ${item.identifier} ${item.email}`.toLowerCase().includes(kata)))
  }, [akun, cari, peran])

  const bukaTambah = () => { setGalatEditor(''); setEditor({ ...ISIAN_KOSONG }) }
  const bukaUbah = (item) => {
    setGalatEditor('')
    setEditor({ id: item.id, role: item.role, identifier: item.identifier, nama: item.nama, email: item.email, no_hp: item.no_hp || '' })
  }
  const tutupEditor = () => { if (!menyimpan) setEditor(null) }
  const ubahIsian = (kunci) => (event) => setEditor((lama) => ({ ...lama, [kunci]: kunci === 'no_hp' ? hanyaAngkaHp(event.target.value) : event.target.value }))

  const simpan = async (event) => {
    event.preventDefault()
    setMenyimpan(true)
    setGalatEditor('')
    try {
      const data = { identifier: editor.identifier.trim(), nama: editor.nama.trim(), email: editor.email.trim(), no_hp: editor.no_hp.trim() }
      if (editor.id) {
        const respons = await bacaHasil(await ubahAkunPejabatRequest(editor.id, data))
        setPesan({ jenis: 'success', teks: respons.berubah.length ? `Data akun ${respons.akun.nama} disimpan (${respons.berubah.join(', ')}).` : 'Tidak ada data yang berubah.' })
        setSandiSementara(null)
      } else {
        const respons = await bacaHasil(await tambahAkunPejabatRequest({ ...data, role: editor.role }))
        setSandiSementara({ nama: respons.akun.nama, sandi: respons.kata_sandi_sementara, judul: 'Akun dibuat. ' })
        setPesan(respons.peringatan ? { jenis: 'error', teks: respons.peringatan } : null)
      }
      setEditor(null)
      muatUlang()
    } catch (galat) {
      setGalatEditor(galat.message)
    } finally {
      setMenyimpan(false)
    }
  }

  const aturStatus = async (item, aktif) => {
    const setuju = await konfirmasi(aktif
      ? {
          jenis: 'info',
          judul: 'Aktifkan kembali akun ini?',
          pesan: `${item.nama} (${labelPeran(item.role)}) akan bisa masuk lagi dengan kata sandi yang terakhir dipakainya.`,
          labelSetuju: 'Ya, aktifkan',
        }
      : {
          jenis: 'bahaya',
          judul: 'Nonaktifkan akun ini?',
          pesan: `Akun ${item.nama} (${labelPeran(item.role)}) akan dinonaktifkan.`,
          rincian: ['Semua sesi yang sedang berjalan langsung berakhir.', 'Akun tidak bisa masuk sampai diaktifkan kembali.', 'Riwayat dan data akun tetap tersimpan.'],
          labelSetuju: 'Ya, nonaktifkan',
        })
    if (!setuju) return
    setMenyimpan(true)
    try {
      const respons = await bacaHasil(await statusAkunPejabatRequest(item.id, aktif))
      setPesan(respons.peringatan
        ? { jenis: 'error', teks: respons.peringatan }
        : { jenis: 'success', teks: `Akun ${item.nama} ${aktif ? 'diaktifkan' : 'dinonaktifkan'}.` })
      muatUlang()
    } catch (galat) {
      setPesan({ jenis: 'error', teks: galat.message })
    } finally {
      setMenyimpan(false)
    }
  }

  // Hanya akun yang belum pernah dipakai; server tetap memeriksa jejaknya.
  const hapus = async (item) => {
    const setuju = await konfirmasi({
      jenis: 'bahaya',
      judul: 'Hapus akun ini secara permanen?',
      pesan: `Akun ${item.nama} (${labelPeran(item.role)}) akan dihapus dari sistem.`,
      rincian: ['Hanya akun yang belum pernah dipakai yang bisa dihapus.', 'Tindakan ini tidak bisa dibatalkan.', 'Penghapusan dicatat di Log Aktivitas.'],
      labelSetuju: 'Ya, hapus akun',
    })
    if (!setuju) return
    setMenyimpan(true)
    try {
      const respons = await bacaHasil(await hapusAkunPejabatRequest(item.id))
      setPesan(respons.peringatan ? { jenis: 'error', teks: respons.peringatan } : { jenis: 'success', teks: `Akun ${item.nama} dihapus.` })
      setSandiSementara(null)
      muatUlang()
    } catch (galat) {
      setPesan({ jenis: 'error', teks: galat.message })
    } finally {
      setMenyimpan(false)
    }
  }

  const resetSandi = async (item) => {
    const setuju = await konfirmasi({
      jenis: 'peringatan',
      judul: 'Reset kata sandi?',
      pesan: `Kata sandi sementara baru akan dibuat untuk ${item.nama} (${labelPeran(item.role)}).`,
      rincian: ['Semua sesi yang sedang berjalan langsung berakhir.', 'Kata sandi sementara hanya tampil sekali; sampaikan secara pribadi.', 'Pemilik akun wajib menggantinya saat masuk.'],
      labelSetuju: 'Ya, reset sandi',
    })
    if (!setuju) return
    setMenyimpan(true)
    setSandiSementara(null)
    try {
      const respons = await bacaHasil(await resetSandiAkunPejabatRequest(item.id))
      setSandiSementara({ nama: item.nama, sandi: respons.kata_sandi_sementara })
      setPesan(null)
      muatUlang()
    } catch (galat) {
      setPesan({ jenis: 'error', teks: galat.message })
    } finally {
      setMenyimpan(false)
    }
  }

  return (
    <>
      <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Manajemen Akun</div>
      <div className="staff-dashboard-heading">
        <h1>Manajemen Akun</h1>
        <p>Kelola akun Staf Akademik, Kepala Seksi Umum & Akademik, Kepala Kantor, Wakil Dekan I, dan Wakil Dekan II. Peran akun tidak dapat diubah; akun Dekan hanya dikelola Dekan, dan akun mahasiswa dikelola Staf Akademik.</p>
      </div>

      {peringatan.map((item) => (
        <div key={`${item.peran}-${item.jenis}`} className="staff-notice error" role="status"><AlertTriangle size={16} /><span>{item.pesan}</span></div>
      ))}
      {pesan && (
        <div className={`staff-notice ${pesan.jenis}`} role={pesan.jenis === 'success' ? 'status' : 'alert'}>
          {pesan.jenis === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}<span>{pesan.teks}</span>
          <button type="button" className="staff-akun-tutup" onClick={() => setPesan(null)} aria-label="Tutup pesan"><X size={15} /></button>
        </div>
      )}

      {sandiSementara && (
        <section className="staff-panel staff-akun-form-panel staff-akun-sandi" aria-label="Kata sandi sementara" role="status">
          <div className="staff-panel-heading">
            <div>
              <h2><KeyRound size={15} /> {sandiSementara.judul || ''}Kata sandi sementara untuk {sandiSementara.nama}</h2>
              <p>Sampaikan langsung kepada pemilik akun (tatap muka atau pesan pribadi). Kata sandi ini tidak akan ditampilkan lagi dan wajib diganti saat ia masuk.</p>
            </div>
            <button type="button" className="staff-akun-tutup" onClick={() => setSandiSementara(null)} aria-label="Tutup kata sandi sementara"><X size={15} /></button>
          </div>
          <code className="staff-akun-sandi-teks">{sandiSementara.sandi}</code>
        </section>
      )}

      <section className="staff-panel staff-filters-panel akun-pejabat-filter" aria-label="Cari akun">
        <label className="staff-filter-field staff-search-field" htmlFor="akun-pejabat-cari">
          <span>Cari</span>
          <span className="staff-search-control"><input id="akun-pejabat-cari" type="search" maxLength={100} value={cari} onChange={(event) => setCari(event.target.value)} placeholder="Nama, NIP, atau email" /><Search size={16} /></span>
        </label>
        <label className="staff-filter-field" htmlFor="akun-pejabat-peran">
          <span>Peran</span>
          <select id="akun-pejabat-peran" value={peran} onChange={(event) => setPeran(event.target.value)}>
            <option value="">Semua peran</option>
            <option value="dekan">Dekan</option>
            {Object.entries(PERAN).map(([kode, label]) => <option key={kode} value={kode}>{label}</option>)}
          </select>
        </label>
        <button type="button" className="staff-profile-save akun-pejabat-tambah" onClick={bukaTambah} disabled={menyimpan}><UserPlus size={14} /> Tambah Akun</button>
      </section>

      <section className="staff-panel staff-all-submissions">
        <div className="staff-panel-heading">
          <h2>Daftar Akun · {tampil.length}</h2>
          <button type="button" className="staff-aksi" onClick={muatUlang}><RefreshCw size={13} /> Muat ulang</button>
        </div>
        {hasil.status === 'memuat' && <div className="staff-access-message" role="status"><RefreshCw size={15} /> Memuat akun...</div>}
        {hasil.status === 'galat' && <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{hasil.pesan}</span></div>}
        <div className="staff-table-wrap">
          <table className="staff-submission-table">
            <thead><tr><th>Peran</th><th>Nama / NIP</th><th>Email</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>
              {tampil.map((item) => (
                <tr key={item.id} className={item.is_active ? undefined : 'akun-pejabat-nonaktif'}>
                  <td>{labelPeran(item.role)}</td>
                  <td><strong>{item.nama}</strong><span>{item.identifier}</span></td>
                  <td>{item.email}</td>
                  <td>
                    <span className={`staff-submission-status ${item.is_active ? 'status-selesai' : 'status-ditolak'}`}>{item.is_active ? 'Aktif' : 'Nonaktif'}</span>
                    {item.is_active && item.wajib_ganti_sandi && <small className="staff-akun-keterangan">Belum mengganti kata sandi sementara</small>}
                  </td>
                  <td>
                    {item.dikelola ? (
                      <span className="staff-akun-tombol">
                        {hak.ubah && <button type="button" className="staff-aksi" onClick={() => bukaUbah(item)} disabled={menyimpan}><Pencil size={13} /> Ubah</button>}
                        <button type="button" className="staff-aksi" onClick={() => resetSandi(item)} disabled={menyimpan}><KeyRound size={13} /> Reset Sandi</button>
                        {item.is_active
                          ? <button type="button" className="staff-aksi" onClick={() => aturStatus(item, false)} disabled={menyimpan}><UserX size={13} /> Nonaktifkan</button>
                          : <button type="button" className="staff-aksi utama" onClick={() => aturStatus(item, true)} disabled={menyimpan}><UserCheck size={13} /> Aktifkan</button>}
                        {hak.hapus && item.bisa_dihapus && <button type="button" className="staff-aksi akun-pejabat-hapus" onClick={() => hapus(item)} disabled={menyimpan}><Trash2 size={13} /> Hapus</button>}
                      </span>
                    ) : (
                      <small className="staff-akun-keterangan">
                        {item.diri_sendiri ? 'Akun Anda sendiri: ubah lewat Profil' : hak.ubah ? 'Akun Dekan: ubah lewat Profil' : 'Akun Dekan hanya dikelola Dekan'}
                      </small>
                    )}
                  </td>
                </tr>
              ))}
              {hasil.status === 'siap' && tampil.length === 0 && <tr><td className="staff-empty-results" colSpan="5">Tidak ada akun yang cocok dengan pencarian atau filter ini.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="staff-akun-catatan">Akun nonaktif ditampilkan di bawah daftar. Tombol Hapus hanya muncul untuk akun yang belum pernah dipakai (belum pernah masuk, memaraf, atau mengubah status pengajuan); akun lain cukup dinonaktifkan agar riwayat audit tetap utuh.</p>
        <p className="staff-akun-catatan">Nama dan NIP yang tercetak di surat diambil dari data Penanda Tangan, bukan dari akun. Bila pejabat berganti, minta Staf Akademik memperbaruinya di Jenis Layanan, tab Penanda Tangan.</p>
      </section>

      {editor && (
        <div className="staff-editor-overlay" onKeyDown={(event) => { if (event.key === 'Escape') tutupEditor() }}>
          <section className="staff-config-editor" role="dialog" aria-modal="true" aria-labelledby="akun-pejabat-judul">
            <header>
              <div><span>MANAJEMEN AKUN</span><h2 id="akun-pejabat-judul">{editor.id ? 'Ubah Akun' : 'Tambah Akun'}</h2></div>
              <button type="button" onClick={tutupEditor} disabled={menyimpan} aria-label="Tutup form akun"><X size={18} /></button>
            </header>
            <form onSubmit={simpan}>
              <label htmlFor="akun-pejabat-role">Peran</label>
              {editor.id
                ? <input id="akun-pejabat-role" value={labelPeran(editor.role)} readOnly />
                : (
                  <select id="akun-pejabat-role" required value={editor.role} onChange={ubahIsian('role')} autoFocus>
                    <option value="" disabled>Pilih peran akun</option>
                    {Object.entries(PERAN).map(([kode, label]) => <option key={kode} value={kode}>{label}</option>)}
                  </select>
                )}
              <label htmlFor="akun-pejabat-nama">Nama lengkap beserta gelar</label>
              <input id="akun-pejabat-nama" required minLength={3} maxLength={100} value={editor.nama} onChange={ubahIsian('nama')} autoFocus={Boolean(editor.id)} />
              <label htmlFor="akun-pejabat-nip">NIP (8–30 digit angka, dipakai untuk masuk)</label>
              <input id="akun-pejabat-nip" required inputMode="numeric" pattern="[0-9]{8,30}" title="NIP: 8 sampai 30 digit angka" maxLength={30} value={editor.identifier} onChange={ubahIsian('identifier')} />
              <label htmlFor="akun-pejabat-email">Email resmi Unand (berakhiran unand.ac.id)</label>
              <input id="akun-pejabat-email" type="email" required maxLength={100} pattern={POLA_EMAIL_PEGAWAI} title="Email resmi Unand: @unand.ac.id atau @it.unand.ac.id" placeholder={CONTOH_EMAIL_PEGAWAI} value={editor.email} onChange={(event) => setEditor((lama) => ({ ...lama, email: event.target.value.toLowerCase() }))} />
              <label htmlFor="akun-pejabat-hp">Nomor telepon (opsional)</label>
              <input id="akun-pejabat-hp" type="tel" inputMode="numeric" pattern="[0-9]*" maxLength={PANJANG_MAKS_HP} value={editor.no_hp} onChange={ubahIsian('no_hp')} />
              <p className="staff-config-helper">
                {editor.id
                  ? 'Peran dan kata sandi tidak diubah di sini. Gunakan Reset Sandi bila pemilik akun lupa kata sandinya.'
                  : 'Kata sandi sementara dibuat sistem, ditampilkan sekali setelah disimpan, dan wajib diganti saat pemilik akun pertama kali masuk.'}
              </p>
              {galatEditor && <p className="staff-editor-error" role="alert">{galatEditor}</p>}
              <div className="staff-editor-actions">
                <button type="button" className="staff-editor-cancel" onClick={tutupEditor} disabled={menyimpan}>Batal</button>
                <button type="submit" className="staff-editor-save" disabled={menyimpan}>{menyimpan ? 'Menyimpan...' : editor.id ? 'Simpan Perubahan' : 'Buat Akun'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
      <DialogKonfirmasi dialog={dialog} />
    </>
  )
}
