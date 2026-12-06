import { useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Eye, Pencil, Plus, Save, Search, Trash2, X } from 'lucide-react'
import { useDataServer } from '../../hooks/useDataServer.js'
import {
  aturNomorUrutRequest, bacaHasil, hapusLayananRequest, kelolaLayananRequest, simpanTemplateRequest, statusLayananRequest,
  tambahLayananRequest, ubahLayananRequest,
} from '../../services/api.js'
import { formatTanggal } from '../../utils/statusPengajuan.js'
import { usePesanOtomatis } from '../../hooks/usePesanOtomatis.js'
import { PenandaTanganTab } from './PenandaTanganTab.jsx'
import { tandaiSalah } from '../../utils/validasiForm.js'

// Contoh nilai untuk pratinjau template (data palsu).
const CONTOH_NILAI = {
  nama: 'Mahasiswa Contoh',
  nim: '9900000000',
  prodi: 'Sistem Informasi',
  keperluan: 'pengajuan Beasiswa ABC Tahun 2026',
  semester_berjalan: 'Ganjil',
  tahun_akademik: '2026/2027',
  ttd_nama: 'Pejabat Contoh, S.Kom',
  ttd_nip: '990000000000000000',
  ttd_pangkat: 'Penata Tk. I / III/d',
  ttd_jabatan: 'Kepala Kantor Sekretariat',
  ttd_atas_nama: 'a.n. Wakil Dekan I',
  no_surat: '001/FTI/CONTOH/2026',
  tanggal: formatTanggal(new Date()),
}
const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
// Contoh nomor dari format, sama dengan aturan server (server/src/utils/nomorSurat.js).
const contohNomor = (format, urut) => {
  const sekarang = new Date()
  return String(format).replace(/\{(urut|tahun|bulan)\}/g, (_, nama) => (
    nama === 'urut' ? String(urut) : nama === 'tahun' ? String(sekarang.getFullYear()) : ROMAWI[sekarang.getMonth()]
  ))
}
const isiContoh = (teks = '', nilai = {}) => String(teks).replace(/\{\{\s*([a-z_]+)\s*\}\}/g, (asli, nama) => nilai[nama] ?? CONTOH_NILAI[nama] ?? asli)

// Rantai persetujuan dari peran penandatangan (sama dengan server: utils/rantaiPersetujuan.js):
// pejabat dalam rantai Kepala Kantor -> Wakil Dekan I -> Dekan di bawah penandatangan memaraf lebih dulu.
const RANTAI_PARAF = ['kakor', 'wadek1', 'dekan']
const NAMA_PERAN = { kasi: 'Kepala Seksi Umum & Akademik', kakor: 'Kepala Kantor', wadek1: 'Wakil Dekan I', dekan: 'Dekan' }
const teksRantai = (peran, jenisTtd) => {
  if (!peran) return 'Penanda tangan ini belum punya peran persetujuan; surat tidak bisa diteruskan.'
  const posisi = RANTAI_PARAF.indexOf(peran)
  const pemaraf = posisi > 0 ? RANTAI_PARAF.slice(0, posisi).map((p) => NAMA_PERAN[p]) : []
  const akhir = `${jenisTtd === 'mengetahui' ? 'diketahui' : 'ditandatangani'} ${NAMA_PERAN[peran]}`
  return pemaraf.length ? `Alur: diparaf ${pemaraf.join(', lalu ')}, lalu ${akhir}.` : `Alur: langsung ${akhir}, tanpa paraf.`
}

// Kelola jenis layanan, syarat dokumen, dan template surat (#80). Satu layanan punya satu template.
// Data dari GET /api/layanan/kelola; perubahan langsung berlaku untuk formulir pengajuan mahasiswa.
export function LayananTemplatePage() {
  const [kelola, muat] = useDataServer(kelolaLayananRequest, { layanan: [], variabel: {}, penanda_nomor: {}, nomor_urut: null })
  const [activeTab, setActiveTab] = useState('services')
  const [search, setSearch] = useState('')
  const [serviceEditor, setServiceEditor] = useState(null)
  const [templateEditor, setTemplateEditor] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [previewTemplate, setPreviewTemplate] = useState(null)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState(null)
  usePesanOtomatis(notice, () => setNotice(null), notice?.type === 'success')
  const [saving, setSaving] = useState(false)
  const fokusTemplate = useRef({ field: 'body_template', el: null })

  const layanan = kelola.data.layanan
  const variabel = kelola.data.variabel
  const penandaNomor = kelola.data.penanda_nomor || {}
  const daftarPejabat = kelola.data.penanda_tangan || []
  const nomorUrut = kelola.data.nomor_urut
  const [nomorTerakhir, setNomorTerakhir] = useState('')
  const urutBerikutnya = (nomorUrut?.nomor_terakhir || 0) + 1
  const filtered = layanan.filter((item) => `${item.nama_layanan} ${item.kode_layanan}`.toLowerCase().includes(search.trim().toLowerCase()))
  const activeCount = layanan.filter((item) => item.is_active).length

  // Menjalankan request, menampilkan pesan, lalu memuat ulang daftar. Mengembalikan pesan galat atau null.
  const jalankan = async (request, pesanSukses, setelah) => {
    setSaving(true)
    setFormError('')
    try {
      await bacaHasil(await request())
      setNotice({ type: 'success', message: pesanSukses })
      setelah?.()
      muat()
      return null
    } catch (galat) {
      setFormError(galat.message)
      return galat.message
    } finally {
      setSaving(false)
    }
  }

  const openServiceEditor = (item = null) => {
    setFormError('')
    setServiceEditor(item
      ? { id: item.id, kode_layanan: item.kode_layanan, nama_layanan: item.nama_layanan, deskripsi: item.deskripsi || '', syarat: item.syarat.map((s) => ({ ...s })) }
      : { id: null, kode_layanan: '', nama_layanan: '', deskripsi: '', syarat: [{ nama_syarat: '', is_required: true, dipakai: 0 }] })
  }
  const ubahSyarat = (index, nilai) => setServiceEditor((current) => ({ ...current, syarat: current.syarat.map((s, i) => (i === index ? { ...s, ...nilai } : s)) }))

  const saveService = async (event) => {
    event.preventDefault()
    const data = {
      kode_layanan: serviceEditor.kode_layanan.trim().toUpperCase(),
      nama_layanan: serviceEditor.nama_layanan.trim(),
      deskripsi: serviceEditor.deskripsi.trim(),
      syarat: serviceEditor.syarat.map(({ id, nama_syarat, is_required }) => ({ id, nama_syarat: nama_syarat.trim(), is_required })),
    }
    // Kolom wajib yang kosong ditandai merah; kursor diletakkan di kolom kosong pertama.
    const kosong = [
      !data.nama_layanan && 'staff-service-name',
      !data.kode_layanan && 'staff-service-code',
      ...data.syarat.map((s, index) => !s.nama_syarat && `staff-service-syarat-${index}`),
    ].filter(Boolean)
    if (kosong.length > 0) {
      setFormError('')
      kosong.forEach((id, index) => tandaiSalah(document.getElementById(id), index === 0))
      return
    }
    await jalankan(
      () => (serviceEditor.id ? ubahLayananRequest(serviceEditor.id, data) : tambahLayananRequest(data)),
      `Layanan ${data.nama_layanan} tersimpan.${serviceEditor.id ? '' : ' Template bawaan sudah dibuat; sesuaikan di tab Template Surat.'}`,
      () => setServiceEditor(null),
    )
  }

  const toggleService = (item) => {
    setNotice(null)
    jalankan(() => statusLayananRequest(item.id, !item.is_active), `Layanan ${item.nama_layanan} ${item.is_active ? 'dinonaktifkan; tidak menerima pengajuan baru' : 'diaktifkan'}.`)
      .then((galat) => { if (galat) setNotice({ type: 'error', message: galat }) })
  }

  const confirmDelete = () => jalankan(() => hapusLayananRequest(deleteTarget.id), `Layanan ${deleteTarget.nama_layanan} dihapus.`, () => setDeleteTarget(null))

  const openTemplateEditor = (item) => {
    setFormError('')
    setTemplateEditor({
      id: item.id,
      nama_layanan: item.nama_layanan,
      header_surat: item.template?.header_surat || '',
      body_template: item.template?.body_template || '',
      footer_surat: item.template?.footer_surat || '',
      format_nomor: item.template?.format_nomor || '',
      tanpa_nomor: Boolean(item.tanpa_nomor),
      penanda_tangan_id: item.penandatangan?.penanda_tangan_id ? String(item.penandatangan.penanda_tangan_id) : '',
      atas_nama: item.penandatangan?.atas_nama || '',
      jenis_ttd: item.penandatangan?.jenis_ttd || 'menandatangani',
    })
  }

  // Menyisipkan {penanda} di akhir format nomor surat.
  const sisipkanPenandaNomor = (nama) => setTemplateEditor((current) => ({ ...current, format_nomor: `${current.format_nomor}{${nama}}` }))

  const saveNomorUrut = async (event) => {
    event.preventDefault()
    const nilai = nomorTerakhir.trim()
    if (!/^\d{1,6}$/.test(nilai)) { setFormError(''); return tandaiSalah(document.getElementById('staff-nomor-urut')) }
    const galat = await jalankan(
      () => aturNomorUrutRequest(Number(nilai)),
      `Nomor urut terakhir tahun ${nomorUrut?.tahun} disimpan. Surat berikutnya bernomor urut ${Number(nilai) + 1}.`,
      () => setNomorTerakhir(''),
    )
    if (galat) setNotice({ type: 'error', message: galat })
  }

  // Menyisipkan {{variabel}} di posisi kursor pada kolom template yang terakhir difokuskan.
  const sisipkanVariabel = (nama) => {
    const { field, el } = fokusTemplate.current
    const sisip = `{{${nama}}}`
    setTemplateEditor((current) => {
      const teks = current[field] || ''
      const mulai = el?.selectionStart ?? teks.length
      const akhir = el?.selectionEnd ?? teks.length
      return { ...current, [field]: teks.slice(0, mulai) + sisip + teks.slice(akhir) }
    })
  }

  const saveTemplate = async (event) => {
    event.preventDefault()
    if (!templateEditor.body_template.trim()) { setFormError(''); return tandaiSalah(document.getElementById('staff-template-body_template')) }
    await jalankan(
      () => simpanTemplateRequest(templateEditor.id, {
        header_surat: templateEditor.header_surat,
        body_template: templateEditor.body_template,
        footer_surat: templateEditor.footer_surat,
        format_nomor: templateEditor.format_nomor,
        penandatangan: {
          penanda_tangan_id: templateEditor.penanda_tangan_id ? Number(templateEditor.penanda_tangan_id) : null,
          atas_nama: templateEditor.atas_nama,
          jenis_ttd: templateEditor.jenis_ttd,
        },
      }),
      `Template ${templateEditor.nama_layanan} tersimpan. Draf baru akan memakai template ini.`,
      () => setTemplateEditor(null),
    )
  }

  const templateField = (field, label, rows) => (
    <>
      <label htmlFor={`staff-template-${field}`}>{label}</label>
      <textarea
        id={`staff-template-${field}`}
        rows={rows}
        value={templateEditor[field]}
        onFocus={(event) => { fokusTemplate.current = { field, el: event.target } }}
        onChange={(event) => setTemplateEditor((current) => ({ ...current, [field]: event.target.value }))}
      />
    </>
  )

  return (
    <>
      <div className="staff-service-config-heading">
        <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Jenis Layanan &amp; Template</div>
        <h1>Jenis Layanan &amp; Template</h1>
        <p>Kelola layanan mahasiswa, persyaratan dokumen, dan template surat fakultas.</p>
      </div>

      {notice && <div className={`staff-notice ${notice.type} staff-service-notice`} role="status">{notice.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}<span>{notice.message}</span><button type="button" onClick={() => setNotice(null)} aria-label="Tutup pesan"><X size={15} /></button></div>}
      {kelola.status === 'galat' && <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{kelola.pesan}</span></div>}

      <div className="staff-service-tabs" role="tablist" aria-label="Pengaturan layanan dan template">
        <button type="button" role="tab" aria-selected={activeTab === 'services'} className={activeTab === 'services' ? 'active' : ''} onClick={() => setActiveTab('services')}>Jenis Layanan</button>
        <button type="button" role="tab" aria-selected={activeTab === 'templates'} className={activeTab === 'templates' ? 'active' : ''} onClick={() => setActiveTab('templates')}>Template Surat</button>
        <button type="button" role="tab" aria-selected={activeTab === 'signers'} className={activeTab === 'signers' ? 'active' : ''} onClick={() => setActiveTab('signers')}>Penanda Tangan</button>
      </div>

      {activeTab !== 'signers' && <div className="staff-service-toolbar">
        <label htmlFor="staff-service-search">
          <span>Cari jenis layanan</span>
          <span className="staff-service-search-control">
            <input id="staff-service-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nama atau kode layanan" />
            <Search size={16} />
          </span>
        </label>
        {activeTab === 'services' && <button type="button" className="staff-service-add-button" onClick={() => openServiceEditor()}><Plus size={15} /> Tambah Layanan</button>}
      </div>}

      {activeTab === 'signers' ? (
        <PenandaTanganTab onPesan={setNotice} onBerubah={muat} />
      ) : activeTab === 'services' ? (
        <section className="staff-panel staff-service-config-panel">
          <div className="staff-service-panel-heading">
            <div>
              <h2>Jenis Layanan · {filtered.length} layanan</h2>
              <p>Perubahan langsung berlaku untuk formulir pengajuan mahasiswa. Layanan yang sudah punya pengajuan tidak bisa dihapus, hanya dinonaktifkan.</p>
            </div>
          </div>
          <div className="staff-table-wrap">
            <table className="staff-service-config-table">
              <thead><tr><th>Layanan / Kode</th><th>Dokumen Persyaratan</th><th>Pengajuan</th><th>Status Layanan</th><th>Aksi</th></tr></thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td><strong>{item.nama_layanan}</strong><span>{item.kode_layanan}</span></td>
                    <td>{item.syarat.length === 0 ? 'Tidak ada' : `${item.syarat.length} dokumen (${item.syarat.filter((s) => s.is_required).length} wajib)`}</td>
                    <td>{item.jumlah_pengajuan}</td>
                    <td>
                      <div className="staff-service-state">
                        <button type="button" role="switch" aria-checked={item.is_active} disabled={saving} aria-label={`${item.is_active ? 'Nonaktifkan' : 'Aktifkan'} layanan ${item.nama_layanan}`} className={`staff-switch${item.is_active ? ' on' : ''}`} onClick={() => toggleService(item)}><i /></button>
                        <span>{item.is_active ? 'Aktif' : 'Nonaktif'}</span>
                      </div>
                      <small className="staff-service-state-note">{item.is_active ? 'Menerima pengajuan' : 'Pengajuan ditutup'}</small>
                    </td>
                    <td><div className="staff-service-row-actions">
                      <button type="button" className="staff-service-edit" onClick={() => openServiceEditor(item)}><Pencil size={13} /> Edit</button>
                      <button type="button" className="staff-service-delete" disabled={item.jumlah_pengajuan > 0} title={item.jumlah_pengajuan > 0 ? 'Sudah punya pengajuan; nonaktifkan saja' : undefined} onClick={() => { setFormError(''); setDeleteTarget(item) }}><Trash2 size={13} /> Hapus</button>
                    </div></td>
                  </tr>
                ))}
                {kelola.status === 'memuat' && <tr><td className="staff-empty-results" colSpan="5">Memuat layanan...</td></tr>}
                {kelola.status === 'siap' && filtered.length === 0 && <tr><td className="staff-empty-results" colSpan="5">Tidak ada jenis layanan yang cocok dengan pencarian.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="staff-service-config-footnote">{activeCount} dari {layanan.length} layanan aktif.</p>
        </section>
      ) : (
        <section className="staff-panel staff-service-config-panel">
          <div className="staff-service-panel-heading">
            <div>
              <h2>Template Surat · {filtered.length} template</h2>
              <p>Satu template untuk setiap layanan. Template dipakai saat staf membuat draf surat; draf yang sudah tersimpan tidak ikut berubah.</p>
            </div>
          </div>
          <form className="staff-nomor-urut" onSubmit={saveNomorUrut}>
            <div>
              <strong>Nomor urut surat {nomorUrut ? `tahun ${nomorUrut.tahun}` : ''}</strong>
              <span>
                Satu urutan untuk semua surat yang terbit, mulai dari 1 setiap tahun. Nomor terakhir yang terpakai: <b>{nomorUrut?.nomor_terakhir ?? '-'}</b>; surat berikutnya bernomor urut <b>{urutBerikutnya}</b>.
                Ubah hanya untuk melanjutkan nomor dari buku agenda; nomor yang lebih kecil dari yang sudah dipakai bisa membuat penerbitan gagal karena nomor surat kembar.
              </span>
            </div>
            <label htmlFor="staff-nomor-urut">Nomor urut terakhir</label>
            <input id="staff-nomor-urut" inputMode="numeric" value={nomorTerakhir} onChange={(event) => setNomorTerakhir(event.target.value)} placeholder={String(nomorUrut?.nomor_terakhir ?? 0)} />
            <button type="submit" className="staff-editor-save" disabled={saving || !nomorUrut}><Save size={13} /> Simpan</button>
          </form>
          <div className="staff-table-wrap">
            <table className="staff-service-config-table staff-template-config-table">
              <thead><tr><th>Template / Layanan</th><th>Kode</th><th>Diperbarui</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td><strong>Template {item.nama_layanan}</strong><span>{item.template ? `${item.template.body_template.split('\n')[0]}` : 'Belum ada template'}</span></td>
                    <td>{item.kode_layanan}</td>
                    <td>{item.template ? formatTanggal(item.template.updated_at) : '-'}</td>
                    <td><span className={`staff-template-status${item.template ? '' : ' inactive'}`}>{item.template ? 'Tersedia' : 'Belum ada'}</span></td>
                    <td><div className="staff-service-row-actions">
                      {item.template && <button type="button" className="staff-template-view" onClick={() => setPreviewTemplate(item)}><Eye size={13} /> Lihat</button>}
                      <button type="button" className="staff-service-edit" onClick={() => openTemplateEditor(item)}><Pencil size={13} /> {item.template ? 'Edit' : 'Buat'}</button>
                    </div></td>
                  </tr>
                ))}
                {kelola.status === 'siap' && filtered.length === 0 && <tr><td className="staff-empty-results" colSpan="5">Tidak ada template yang cocok dengan pencarian.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="staff-service-config-footnote">Variabel seperti {'{{nama}}'} diganti otomatis dari data pengajuan. {'{{no_surat}}'} dan {'{{tanggal}}'} baru diisi saat surat terbit.</p>
        </section>
      )}

      {serviceEditor && (
        <div className="staff-editor-overlay">
          <section className="staff-config-editor" role="dialog" aria-modal="true" aria-labelledby="staff-service-editor-title">
            <header><div><span>PENGELOLAAN LAYANAN</span><h2 id="staff-service-editor-title">{serviceEditor.id ? 'Edit Jenis Layanan' : 'Tambah Jenis Layanan'}</h2></div><button type="button" onClick={() => setServiceEditor(null)} aria-label="Tutup form layanan"><X size={18} /></button></header>
            <form onSubmit={saveService}>
              <label htmlFor="staff-service-name">Nama layanan</label>
              <input id="staff-service-name" maxLength={100} value={serviceEditor.nama_layanan} onChange={(event) => setServiceEditor((current) => ({ ...current, nama_layanan: event.target.value }))} autoFocus />
              <label htmlFor="staff-service-code">Kode layanan (huruf besar, angka, tanda hubung)</label>
              <input id="staff-service-code" maxLength={20} value={serviceEditor.kode_layanan} onChange={(event) => setServiceEditor((current) => ({ ...current, kode_layanan: event.target.value.toUpperCase() }))} placeholder="Contoh: AKTIF-PRIBADI" />
              <label htmlFor="staff-service-desc">Deskripsi untuk mahasiswa</label>
              <textarea id="staff-service-desc" rows="2" maxLength={1000} value={serviceEditor.deskripsi} onChange={(event) => setServiceEditor((current) => ({ ...current, deskripsi: event.target.value }))} />
              <fieldset className="staff-syarat-fieldset">
                <legend>Dokumen persyaratan</legend>
                {serviceEditor.syarat.length === 0 && <p className="staff-config-helper">Tidak ada dokumen yang perlu diunggah mahasiswa.</p>}
                {serviceEditor.syarat.map((s, index) => (
                  <div className="staff-syarat-row" key={s.id || `baru-${index}`}>
                    <input id={`staff-service-syarat-${index}`} aria-label={`Nama dokumen ${index + 1}`} maxLength={150} value={s.nama_syarat} onChange={(event) => ubahSyarat(index, { nama_syarat: event.target.value })} placeholder="Nama dokumen" />
                    <label><input type="checkbox" checked={Boolean(s.is_required)} onChange={(event) => ubahSyarat(index, { is_required: event.target.checked })} /> Wajib</label>
                    <button type="button" disabled={s.dipakai > 0} title={s.dipakai > 0 ? 'Sudah dipakai berkas pengajuan; tidak bisa dihapus' : 'Hapus dokumen'} aria-label={`Hapus dokumen ${index + 1}`} onClick={() => setServiceEditor((current) => ({ ...current, syarat: current.syarat.filter((_, i) => i !== index) }))}><X size={14} /></button>
                  </div>
                ))}
                <button type="button" className="staff-syarat-add" onClick={() => setServiceEditor((current) => ({ ...current, syarat: [...current.syarat, { nama_syarat: '', is_required: true, dipakai: 0 }] }))}><Plus size={13} /> Tambah dokumen</button>
              </fieldset>
              {formError && <p className="staff-editor-error" role="alert">{formError}</p>}
              <div className="staff-editor-actions"><button type="button" className="staff-editor-cancel" onClick={() => setServiceEditor(null)}>Batal</button><button type="submit" className="staff-editor-save" disabled={saving}>Simpan Layanan</button></div>
            </form>
          </section>
        </div>
      )}

      {templateEditor && (
        <div className="staff-editor-overlay">
          <section className="staff-config-editor staff-template-editor" role="dialog" aria-modal="true" aria-labelledby="staff-template-editor-title">
            <header><div><span>TEMPLATE SURAT</span><h2 id="staff-template-editor-title">{templateEditor.nama_layanan}</h2></div><button type="button" onClick={() => setTemplateEditor(null)} aria-label="Tutup form template"><X size={18} /></button></header>
            <form onSubmit={saveTemplate}>
              <div className="staff-variabel-chips" aria-label="Sisipkan variabel">
                <span>Sisipkan variabel:</span>
                {Object.entries(variabel).map(([nama, arti]) => <button type="button" key={nama} title={arti} onClick={() => sisipkanVariabel(nama)}>{`{{${nama}}}`}</button>)}
              </div>
              <label htmlFor="staff-template-penanda_tangan">Penanda tangan surat</label>
              <select
                id="staff-template-penanda_tangan"
                value={templateEditor.penanda_tangan_id}
                onChange={(event) => setTemplateEditor((current) => ({ ...current, penanda_tangan_id: event.target.value }))}
              >
                <option value="">Belum ditunjuk (surat tidak bisa diteruskan)</option>
                {daftarPejabat.map((pejabat) => (
                  <option key={pejabat.id} value={String(pejabat.id)} disabled={!pejabat.peran}>
                    {pejabat.jabatan} · {pejabat.nama}{pejabat.peran ? '' : ' (belum punya peran persetujuan)'}
                  </option>
                ))}
              </select>
              <label htmlFor="staff-template-atas_nama">Tulisan &quot;atas nama&quot; (kosongkan bila pejabat menandatangani langsung)</label>
              <input
                id="staff-template-atas_nama"
                maxLength={150}
                value={templateEditor.atas_nama}
                onChange={(event) => setTemplateEditor((current) => ({ ...current, atas_nama: event.target.value }))}
                placeholder="Contoh: a.n. Wakil Dekan I"
              />
              <label htmlFor="staff-template-jenis_ttd">Jenis tanda tangan pejabat</label>
              <select
                id="staff-template-jenis_ttd"
                value={templateEditor.jenis_ttd}
                onChange={(event) => setTemplateEditor((current) => ({ ...current, jenis_ttd: event.target.value }))}
              >
                <option value="menandatangani">Menandatangani</option>
                <option value="mengetahui">Mengetahui (surat pernyataan mahasiswa)</option>
              </select>
              <p className="staff-config-helper">
                {templateEditor.penanda_tangan_id
                  ? teksRantai(daftarPejabat.find((p) => String(p.id) === templateEditor.penanda_tangan_id)?.peran, templateEditor.jenis_ttd)
                  : 'Pilih penanda tangan agar draf layanan ini bisa diteruskan.'}
                {' '}Draf yang sudah tersimpan tetap memakai penanda tangan lama sampai draf disimpan ulang.
              </p>
              {templateEditor.tanpa_nomor ? (
                <p className="staff-config-helper">Format nomor surat: layanan ini tidak memakai nomor surat, mengikuti contoh surat resmi.</p>
              ) : (
                <>
                  <label htmlFor="staff-template-format_nomor">Format nomor surat</label>
                  <input
                    id="staff-template-format_nomor"
                    maxLength={150}
                    value={templateEditor.format_nomor}
                    onChange={(event) => setTemplateEditor((current) => ({ ...current, format_nomor: event.target.value }))}
                    placeholder="Contoh: B/{urut}/UN.16.15/KM.00.00/{tahun}"
                  />
                  <div className="staff-variabel-chips" aria-label="Sisipkan penanda nomor surat">
                    <span>Penanda:</span>
                    {Object.entries(penandaNomor).map(([nama, arti]) => <button type="button" key={nama} title={arti} onClick={() => sisipkanPenandaNomor(nama)}>{`{${nama}}`}</button>)}
                  </div>
                  <p className="staff-config-helper">
                    {templateEditor.format_nomor.trim()
                      ? <>Contoh nomor surat berikutnya: <b>{contohNomor(templateEditor.format_nomor.trim(), urutBerikutnya)}</b>. Wajib memuat {'{urut}'}.</>
                      : 'Belum diatur. Surat layanan ini tidak bisa terbit sebelum format nomor diisi.'}
                  </p>
                </>
              )}
              {templateField('header_surat', 'Kepala surat (setiap baris di tengah; baris pertama tebal)', 3)}
              {templateField('body_template', 'Isi surat (baris pertama berhuruf kapital = judul)', 10)}
              {templateField('footer_surat', 'Kaki surat (sebelum baris kosong = blok tanda tangan; sesudahnya = keterangan kecil)', 5)}
              <p className="staff-config-helper">Pratinjau dengan data contoh:</p>
              <pre className="staff-template-preview-text">{(() => {
                const nilai = templateEditor.format_nomor.trim() ? { no_surat: contohNomor(templateEditor.format_nomor.trim(), urutBerikutnya) } : {}
                return [templateEditor.header_surat, templateEditor.body_template, templateEditor.footer_surat].map((t) => isiContoh(t, nilai)).filter(Boolean).join('\n\n')
              })()}</pre>
              {formError && <p className="staff-editor-error" role="alert">{formError}</p>}
              <div className="staff-editor-actions"><button type="button" className="staff-editor-cancel" onClick={() => setTemplateEditor(null)}>Batal</button><button type="submit" className="staff-editor-save" disabled={saving}>Simpan Template</button></div>
            </form>
          </section>
        </div>
      )}

      {deleteTarget && (
        <div className="staff-editor-overlay">
          <section className="staff-config-delete" role="alertdialog" aria-modal="true" aria-labelledby="staff-config-delete-title">
            <span className="staff-config-delete-icon"><Trash2 size={17} /></span>
            <h2 id="staff-config-delete-title">Hapus layanan?</h2>
            <p><strong>{deleteTarget.nama_layanan}</strong> beserta syarat dan templatenya akan dihapus permanen. Mahasiswa tidak bisa lagi mengajukan layanan ini.</p>
            {formError && <p className="staff-editor-error" role="alert">{formError}</p>}
            <div className="staff-editor-actions"><button type="button" className="staff-editor-cancel" onClick={() => setDeleteTarget(null)}>Batal</button><button type="button" className="staff-config-delete-confirm" disabled={saving} onClick={confirmDelete}>Hapus</button></div>
          </section>
        </div>
      )}

      {previewTemplate && (
        <div className="staff-editor-overlay">
          <section className="staff-config-editor staff-template-preview" role="dialog" aria-modal="true" aria-labelledby="staff-template-preview-title">
            <header><div><span>PRATINJAU TEMPLATE</span><h2 id="staff-template-preview-title">{previewTemplate.nama_layanan}</h2></div><button type="button" onClick={() => setPreviewTemplate(null)} aria-label="Tutup pratinjau template"><X size={18} /></button></header>
            <pre>{[previewTemplate.template.header_surat, previewTemplate.template.body_template, previewTemplate.template.footer_surat].filter(Boolean).map(isiContoh).join('\n\n')}</pre>
            <p className="staff-config-helper">Pratinjau dengan data contoh (palsu).</p>
            <div className="staff-editor-actions"><button type="button" className="staff-editor-cancel" onClick={() => setPreviewTemplate(null)}>Tutup</button><button type="button" className="staff-editor-save" onClick={() => { setPreviewTemplate(null); openTemplateEditor(previewTemplate) }}><Pencil size={13} /> Edit Template</button></div>
          </section>
        </div>
      )}
    </>
  )
}
