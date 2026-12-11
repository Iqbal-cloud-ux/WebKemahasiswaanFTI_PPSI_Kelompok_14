import { useMemo, useState } from 'react'
import { AlertCircle, CheckCircle2, CornerDownRight, RefreshCw, UserRoundCheck, X, XCircle } from 'lucide-react'
import { useDataServer } from '../../hooks/useDataServer.js'
import { DialogKonfirmasi } from '../../components/DialogKonfirmasi.jsx'
import { useKonfirmasi } from '../../hooks/useKonfirmasi.js'
import { bacaHasil, buatDelegasiRequest, cabutDelegasiRequest, daftarDelegasiRequest, penggunaDelegasiRequest } from '../../services/api.js'
import { NAMA_PEJABAT, formatWaktu } from '../../utils/statusPengajuan.js'

const NAMA_JABATAN = { ...NAMA_PEJABAT, staf: 'Staf Akademik' }
const STATUS = {
  aktif: { label: 'Aktif', kelas: 'selesai' },
  terjadwal: { label: 'Terjadwal', kelas: 'menunggu-persetujuan' },
  berakhir: { label: 'Berakhir', kelas: 'diproses' },
  dicabut: { label: 'Dicabut', kelas: 'ditolak' },
  tidak_berlaku: { label: 'Tidak berlaku (delegasi asal berhenti)', kelas: 'ditolak' },
}
const AWAL = { delegasi: [], tingkat: {}, masa_maks_hari: 30, hak: { jabatan_sendiri: null, atas_nama_pejabat_lain: false, admin_bukan_dekan: false } }

const dua = (n) => String(n).padStart(2, '0')
// Date -> "YYYY-MM-DDTHH:MM" (waktu lokal) untuk <input type="datetime-local">.
const isianWaktu = (waktu) => `${waktu.getFullYear()}-${dua(waktu.getMonth() + 1)}-${dua(waktu.getDate())}T${dua(waktu.getHours())}:${dua(waktu.getMinutes())}`
const sekarangBulat = () => { const w = new Date(); w.setSeconds(0, 0); return w }

// Delegasi Wewenang (masukan UAT 11 Desember 2026, migrasi 016): pejabat yang dinas luar atau cuti menunjuk
// bawahannya untuk sementara memproses antrean surat jabatannya, tanpa memberikan akunnya. Dipakai portal
// pimpinan, Dekan, dan Staf Akademik. Semua aturan (jabatan di bawah, masa, alasan, siapa boleh membuat atau
// mencabut) diperiksa ulang server (services/delegasiService.js); halaman ini hanya menyaring pilihan.
export function DelegasiWewenangPage({ user }) {
  const [hasil, muatUlang] = useDataServer(daftarDelegasiRequest, AWAL)
  const [pengguna] = useDataServer(penggunaDelegasiRequest, [])
  const { konfirmasi, dialog } = useKonfirmasi()
  const [form, setForm] = useState(null) // null = tertutup
  const [galatForm, setGalatForm] = useState('')
  const [menyimpan, setMenyimpan] = useState(false)
  const [pesan, setPesan] = useState(null)

  const { delegasi, tingkat, masa_maks_hari: masaMaks, hak } = hasil.data
  const bisaDiteruskan = delegasi.filter((d) => d.bisa_diteruskan)
  const bolehBuat = Boolean(hak.jabatan_sendiri || hak.atas_nama_pejabat_lain || bisaDiteruskan.length)

  const bukaForm = (awal = {}) => {
    const mulai = sekarangBulat()
    const selesai = new Date(mulai.getTime() + 24 * 60 * 60 * 1000)
    const sumber = awal.induk_id ? 'teruskan' : hak.jabatan_sendiri ? 'sendiri' : hak.atas_nama_pejabat_lain ? 'atas_nama' : 'teruskan'
    setGalatForm('')
    setForm({ sumber, peran: hak.jabatan_sendiri || '', pemberi_id: '', induk_id: bisaDiteruskan[0]?.id || '', penerima_id: '', alasan: '', mulai: isianWaktu(mulai), selesai: isianWaktu(selesai), ...awal })
  }
  const ubah = (kunci) => (event) => setForm((lama) => ({ ...lama, [kunci]: event.target.value, ...(kunci === 'sumber' || kunci === 'peran' || kunci === 'induk_id' ? { penerima_id: '' } : {}), ...(kunci === 'peran' ? { pemberi_id: '' } : {}) }))
  const tutupForm = () => { if (!menyimpan) setForm(null) }

  // Jabatan pemberi dan pilihan pengganti menurut sumber delegasi.
  const pilihan = useMemo(() => {
    if (!form) return { peran: '', tingkatPemberi: 0, pemberiId: null, pemberiDaftar: [], penerima: [] }
    const induk = delegasi.find((d) => String(d.id) === String(form.induk_id))
    const peran = form.sumber === 'teruskan' ? induk?.peran : form.sumber === 'sendiri' ? hak.jabatan_sendiri : form.peran
    const tingkatPemberi = form.sumber === 'teruskan' ? tingkat[user.role] : tingkat[peran]
    const pemberiId = form.sumber === 'atas_nama' ? Number(form.pemberi_id) || null : user.id
    const pemberiDaftar = pengguna.data.filter((p) => p.role === peran)
    const penerima = pengguna.data.filter((p) => tingkat[p.role] < tingkatPemberi && p.id !== pemberiId
      && !(form.sumber === 'atas_nama' && hak.admin_bukan_dekan && p.id === user.id))
    return { peran, induk, tingkatPemberi, pemberiId, pemberiDaftar, penerima }
  }, [form, delegasi, tingkat, pengguna.data, hak, user])

  const simpan = async (event) => {
    event.preventDefault()
    setMenyimpan(true)
    setGalatForm('')
    try {
      const data = { penerima_id: Number(form.penerima_id), alasan: form.alasan.trim(), mulai: form.mulai, selesai: form.selesai }
      if (form.sumber === 'teruskan') data.induk_id = Number(form.induk_id)
      else data.peran = pilihan.peran
      if (form.sumber === 'atas_nama') data.pemberi_id = Number(form.pemberi_id)
      await bacaHasil(await buatDelegasiRequest(data))
      const penerima = pengguna.data.find((p) => p.id === data.penerima_id)
      setPesan({ jenis: 'success', teks: `Wewenang ${NAMA_PEJABAT[pilihan.peran]} didelegasikan kepada ${penerima?.nama || 'pengganti'}.` })
      setForm(null)
      muatUlang()
    } catch (galat) {
      setGalatForm(galat.message)
    } finally {
      setMenyimpan(false)
    }
  }

  const cabut = async (item) => {
    const setuju = await konfirmasi({
      jenis: 'peringatan',
      judul: 'Cabut delegasi ini?',
      pesan: `${item.penerima_nama} tidak lagi dapat memproses surat sebagai Plh. ${NAMA_PEJABAT[item.peran]}.`,
      rincian: ['Delegasi lanjutan dari delegasi ini ikut berhenti.', 'Tindakan yang sudah diambil pengganti tetap tercatat.', 'Pencabutan dicatat di Log Aktivitas.'],
      labelSetuju: 'Ya, cabut',
    })
    if (!setuju) return
    setMenyimpan(true)
    try {
      await bacaHasil(await cabutDelegasiRequest(item.id))
      setPesan({ jenis: 'success', teks: `Delegasi kepada ${item.penerima_nama} dicabut.` })
      muatUlang()
    } catch (galat) {
      setPesan({ jenis: 'error', teks: galat.message })
    } finally {
      setMenyimpan(false)
    }
  }

  return (
    <>
      <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Delegasi Wewenang</div>
      <div className="staff-dashboard-heading">
        <h1>Delegasi Wewenang</h1>
        <p>Saat dinas luar atau cuti, tunjuk bawahan untuk sementara memproses surat jabatan Anda (paraf, tanda tangan, Mengetahui, kembalikan, atau tolak) dengan akunnya sendiri. Akun dan kata sandi Anda tidak diberikan, dan surat tetap mencetak nama penanda tangan seperti biasa.</p>
      </div>

      {pesan && (
        <div className={`staff-notice ${pesan.jenis}`} role={pesan.jenis === 'success' ? 'status' : 'alert'}>
          {pesan.jenis === 'success' ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}<span>{pesan.teks}</span>
          <button type="button" className="staff-akun-tutup" onClick={() => setPesan(null)} aria-label="Tutup pesan"><X size={15} /></button>
        </div>
      )}

      <section className="staff-panel staff-all-submissions">
        <div className="staff-panel-heading">
          <h2>Daftar Delegasi · {delegasi.length}</h2>
          <span className="staff-akun-tombol">
            <button type="button" className="staff-aksi" onClick={muatUlang}><RefreshCw size={13} /> Muat ulang</button>
            {bolehBuat && <button type="button" className="staff-aksi utama" onClick={() => bukaForm()} disabled={menyimpan}><UserRoundCheck size={13} /> Buat Delegasi</button>}
          </span>
        </div>
        {hasil.status === 'memuat' && <div className="staff-access-message" role="status"><RefreshCw size={15} /> Memuat delegasi...</div>}
        {hasil.status === 'galat' && <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{hasil.pesan}</span></div>}
        <div className="staff-table-wrap">
          <table className="staff-submission-table">
            <thead><tr><th>Wewenang</th><th>Pemberi → Pengganti</th><th>Masa</th><th>Alasan</th><th>Status</th><th>Aksi</th></tr></thead>
            <tbody>
              {delegasi.map((item) => (
                <tr key={item.id}>
                  <td><strong>Plh. {NAMA_PEJABAT[item.peran]}</strong>{item.induk_id && <span>Delegasi lanjutan</span>}</td>
                  <td>
                    <strong>{item.pemberi_nama}</strong><span>{NAMA_JABATAN[item.pemberi_role]}</span>
                    <strong>→ {item.penerima_nama}</strong><span>{NAMA_JABATAN[item.penerima_role]}</span>
                    {item.dibuat_oleh !== item.pemberi_id && <small className="staff-akun-keterangan">Dibuat oleh {item.pembuat_nama}</small>}
                  </td>
                  <td>{formatWaktu(item.mulai)}<span>s.d. {formatWaktu(item.selesai)}</span></td>
                  <td>{item.alasan}</td>
                  <td><span className={`staff-submission-status status-${STATUS[item.status]?.kelas}`}>{STATUS[item.status]?.label || item.status}</span></td>
                  <td>
                    <span className="staff-akun-tombol">
                      {item.bisa_diteruskan && <button type="button" className="staff-aksi" onClick={() => bukaForm({ sumber: 'teruskan', induk_id: item.id })} disabled={menyimpan}><CornerDownRight size={13} /> Teruskan</button>}
                      {item.bisa_dicabut && <button type="button" className="staff-aksi akun-pejabat-hapus" onClick={() => cabut(item)} disabled={menyimpan}><XCircle size={13} /> Cabut</button>}
                    </span>
                  </td>
                </tr>
              ))}
              {hasil.status === 'siap' && delegasi.length === 0 && <tr><td className="staff-empty-results" colSpan="6">Belum ada delegasi wewenang.</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="staff-akun-catatan">Pengganti harus berjabatan di bawah pemberi: Dekan, lalu Wakil Dekan I dan II (setingkat), Kepala Kantor, Kepala Seksi Umum & Akademik, dan Staf Akademik. Pengganti yang juga berhalangan dapat meneruskan ke bawahannya, di dalam masa delegasi asal. Masa delegasi paling lama {masaMaks} hari dan bisa dicabut lebih awal.</p>
      </section>

      {form && (
        <div className="staff-editor-overlay" onKeyDown={(event) => { if (event.key === 'Escape') tutupForm() }}>
          <section className="staff-config-editor" role="dialog" aria-modal="true" aria-labelledby="delegasi-judul">
            <header>
              <div><span>DELEGASI WEWENANG</span><h2 id="delegasi-judul">Buat Delegasi</h2></div>
              <button type="button" onClick={tutupForm} disabled={menyimpan} aria-label="Tutup form delegasi"><X size={18} /></button>
            </header>
            <form onSubmit={simpan}>
              <label htmlFor="delegasi-sumber">Wewenang yang didelegasikan</label>
              <select id="delegasi-sumber" value={form.sumber} onChange={ubah('sumber')}>
                {hak.jabatan_sendiri && <option value="sendiri">Jabatan saya ({NAMA_PEJABAT[hak.jabatan_sendiri]})</option>}
                {hak.atas_nama_pejabat_lain && <option value="atas_nama">Atas nama pejabat lain</option>}
                {bisaDiteruskan.length > 0 && <option value="teruskan">Teruskan delegasi yang saya terima</option>}
              </select>

              {form.sumber === 'atas_nama' && (
                <>
                  <label htmlFor="delegasi-peran">Jabatan</label>
                  <select id="delegasi-peran" required value={form.peran} onChange={ubah('peran')}>
                    <option value="" disabled>Pilih jabatan</option>
                    {Object.entries(NAMA_PEJABAT).filter(([kode]) => !(hak.admin_bukan_dekan && kode === 'dekan')).map(([kode, label]) => <option key={kode} value={kode}>{label}</option>)}
                  </select>
                  <label htmlFor="delegasi-pemberi">Pejabat yang berhalangan</label>
                  <select id="delegasi-pemberi" required value={form.pemberi_id} onChange={ubah('pemberi_id')} disabled={!form.peran}>
                    <option value="" disabled>Pilih akun pejabat</option>
                    {pilihan.pemberiDaftar.map((p) => <option key={p.id} value={p.id}>{p.nama}</option>)}
                  </select>
                </>
              )}

              {form.sumber === 'teruskan' && (
                <>
                  <label htmlFor="delegasi-induk">Delegasi yang diteruskan</label>
                  <select id="delegasi-induk" required value={form.induk_id} onChange={ubah('induk_id')}>
                    {bisaDiteruskan.map((d) => <option key={d.id} value={d.id}>Plh. {NAMA_PEJABAT[d.peran]} dari {d.pemberi_nama} (s.d. {formatWaktu(d.selesai)})</option>)}
                  </select>
                </>
              )}

              <label htmlFor="delegasi-penerima">Pengganti (jabatan di bawah pemberi)</label>
              <select id="delegasi-penerima" required value={form.penerima_id} onChange={ubah('penerima_id')} disabled={!pilihan.peran}>
                <option value="" disabled>Pilih pengganti</option>
                {pilihan.penerima.map((p) => <option key={p.id} value={p.id}>{p.nama} · {NAMA_JABATAN[p.role]}</option>)}
              </select>

              <label htmlFor="delegasi-alasan">Alasan (wajib)</label>
              <textarea id="delegasi-alasan" required minLength={5} maxLength={255} rows={2} value={form.alasan} onChange={ubah('alasan')} placeholder="Misalnya: dinas luar ke Jakarta" />

              <label htmlFor="delegasi-mulai">Mulai</label>
              <input id="delegasi-mulai" type="datetime-local" required value={form.mulai} onChange={ubah('mulai')} />
              <label htmlFor="delegasi-selesai">Selesai</label>
              <input id="delegasi-selesai" type="datetime-local" required value={form.selesai} onChange={ubah('selesai')} />

              <p className="staff-config-helper">
                {form.sumber === 'teruskan' && pilihan.induk
                  ? `Masa harus di dalam masa delegasi asal (${formatWaktu(pilihan.induk.mulai)} s.d. ${formatWaktu(pilihan.induk.selesai)}), dan ikut berhenti bila delegasi asal dicabut.`
                  : `Paling lama ${masaMaks} hari. Selama masa ini pengganti melihat surat jabatan tersebut di antreannya, dan Anda tetap bisa memprosesnya sendiri.`}
                {form.sumber === 'atas_nama' && hak.admin_bukan_dekan && ' Admin tidak dapat menunjuk dirinya sendiri sebagai pengganti.'}
              </p>
              {galatForm && <p className="staff-editor-error" role="alert">{galatForm}</p>}
              <div className="staff-editor-actions">
                <button type="button" className="staff-editor-cancel" onClick={tutupForm} disabled={menyimpan}>Batal</button>
                <button type="submit" className="staff-editor-save" disabled={menyimpan}>{menyimpan ? 'Menyimpan...' : 'Buat Delegasi'}</button>
              </div>
            </form>
          </section>
        </div>
      )}
      <DialogKonfirmasi dialog={dialog} />
    </>
  )
}
