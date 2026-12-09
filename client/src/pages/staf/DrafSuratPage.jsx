import { useCallback, useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Eye, FilePlus, Pencil, RefreshCw, Search, Send, Undo2, X } from 'lucide-react'
import { PdfSematan } from '../../components/PdfSematan.jsx'
import { useDataServer } from '../../hooks/useDataServer.js'
import {
  bacaHasil, daftarDrafRequest, detailDrafRequest, mintaPerbaikanDrafRequest, pdfDrafRequest, pratinjauDrafRequest, simpanDrafRequest,
  teruskanDrafRequest,
} from '../../services/api.js'
import { formatTanggal, statusStaf } from '../../utils/statusPengajuan.js'
import { usePesanOtomatis } from '../../hooks/usePesanOtomatis.js'

const PAGE_SIZE = 10
// surat_resmi.status_draf -> label dan akhiran kelas CSS (docs/alur-status.md).
const STATUS_DRAF = {
  belum_dibuat: { label: 'Belum Dibuat', kelas: 'belum-dibuat' },
  dibuat: { label: 'Draf Dibuat', kelas: 'draf-dibuat' },
  dikembalikan: { label: 'Dikembalikan untuk Revisi', kelas: 'dikembalikan-untuk-revisi' },
  diteruskan: { label: 'Diteruskan ke Pimpinan', kelas: 'diteruskan' },
}
const NAMA_PIMPINAN = { kasi: 'Kepala Seksi Umum & Akademik', kakor: 'Kepala Kantor', wadek1: 'Wakil Dekan I', wadek2: 'Wakil Dekan II', dekan: 'Dekan' }
// Tindakan pejabat pertama dalam rantai surat (dari server: penerusan.tindakan).
const TINDAKAN_TERUSKAN = { paraf: 'paraf', tanda_tangan: 'tanda tangan', mengetahui: 'persetujuan (Mengetahui)' }
const TABS = ['Semua Draf', ...Object.keys(STATUS_DRAF)]
// Bagian yang wajib diisi staf sebelum diteruskan (penanda dari server: utils/templateSurat.js PENANDA_ISI_STAF).
const POLA_ISI_STAF = /\[ISI OLEH STAF:\s*([^\]]*)\]/g
// Ringkasan aturan penulisan isi surat (lengkapnya di docs/data.md, "Aturan penulisan template").
const PANDUAN_FORMAT = [
  ['Label :: nilai', 'baris "Label : nilai"; titik duanya disejajarkan dengan baris di atas dan bawahnya'],
  ['spasi di awal baris', 'baris menjorok ke kanan (4 spasi kira-kira 1 cm)'],
  ['**teks**', 'huruf tebal'],
  ['*teks*', 'huruf miring'],
  ['__teks__', 'garis bawah'],
  ['^ di awal baris', 'rata tengah'],
  ['> di awal baris', 'rata kanan'],
  ['| a | b |', 'baris tabel; baris pertama menjadi judul kolom'],
  ['baris kosong', 'jarak antarparagraf'],
  ['{{no_surat}}, {{tanggal}}', 'biarkan apa adanya; diisi otomatis saat penandatangan menyetujui'],
]

// PDF untuk kolom pratinjau: PDF draf tersimpan bila isi editor sama dengan yang tersimpan (atau draf tidak
// bisa diubah lagi); selain itu pratinjau dari isi editor saat ini (belum disimpan).
const buatPratinjau = (pengajuanId, data, isi, tersimpan) => {
  const bisaUbah = data.pengajuan.status === 'diverifikasi'
  if (data.ada_pdf && (!bisaUbah || isi === tersimpan)) return { muat: () => pdfDrafRequest(pengajuanId), sesuaiIsi: isi }
  if (bisaUbah && isi.trim()) return { muat: () => pratinjauDrafRequest(pengajuanId, isi), sesuaiIsi: isi }
  return null
}

// Draf surat dari pengajuan terverifikasi (#82): buat atau sunting draf dari template, pratinjau PDF,
// simpan, lalu teruskan ke pejabat pertama dalam rantai surat (penerusan dari server). Data dari GET /api/draf.
export function DrafSuratPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const draftAwalId = searchParams.get('buat')
  const draftAwalNomor = Number(draftAwalId)
  const [daftar, muatDaftar] = useDataServer(daftarDrafRequest)
  const [search, setSearch] = useState('')
  const [serviceFilter, setServiceFilter] = useState('')
  const [activeTab, setActiveTab] = useState('Semua Draf')
  const [page, setPage] = useState(1)
  const [editor, setEditor] = useState(() => Number.isInteger(draftAwalNomor) && draftAwalNomor > 0
    ? {
      status: 'memuat',
      ringkas: {
        pengajuan_id: draftAwalNomor,
        no_referensi: `Pengajuan #${draftAwalNomor}`,
        mahasiswa: { nama: '-', nim: '-' },
        nama_layanan: '',
        status_draf: 'belum_dibuat',
      },
    }
    : null) // { status, data, isi, tersimpan, pesan }
  const [busy, setBusy] = useState('')
  const [editorError, setEditorError] = useState('')
  const [notice, setNotice] = useState('')
  usePesanOtomatis(notice, () => setNotice(''))
  // Pratinjau PDF di kolom kanan editor: { muat, sesuaiIsi } (muat = fungsi fetch PDF untuk PdfSematan;
  // sesuaiIsi = isi editor saat pratinjau dibuat, untuk memberi tahu bila pratinjau sudah tertinggal).
  const [pratinjau, setPratinjau] = useState(null)
  const [konfirmasiTeruskan, setKonfirmasiTeruskan] = useState(false)
  // Dialog Minta Perbaikan: { catatan, berkas: [id berkas yang harus diganti], galat } atau null.
  const [perbaikan, setPerbaikan] = useState(null)
  const autoOpenedId = useRef(null)

  const drafts = daftar.data
  const services = [...new Set(drafts.map((d) => d.nama_layanan))].sort()
  const filtered = drafts
    .filter((d) => !serviceFilter || d.nama_layanan === serviceFilter)
    .filter((d) => activeTab === 'Semua Draf' || d.status_draf === activeTab)
    .filter((d) => `${d.no_referensi} ${d.mahasiswa.nama} ${d.mahasiswa.nim} ${d.nama_layanan}`.toLowerCase().includes(search.trim().toLowerCase()))
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)
  const counts = Object.fromEntries(Object.keys(STATUS_DRAF).map((key) => [key, drafts.filter((d) => d.status_draf === key).length]))

  const openEditor = async (draft) => {
    setEditorError('')
    setEditor({ status: 'memuat', ringkas: draft })
    try {
      const data = await bacaHasil(await detailDrafRequest(draft.pengajuan_id))
      const tersimpan = data.status_draf !== 'belum_dibuat' ? data.isi_draf : null
      setEditor({ status: 'siap', ringkas: draft, data, isi: data.isi_draf, tersimpan })
      setPratinjau(buatPratinjau(draft.pengajuan_id, data, data.isi_draf, tersimpan))
    } catch (galat) {
      setEditor({ status: 'galat', ringkas: draft, pesan: galat.message })
    }
  }

  const bukaEditorLangsung = useCallback(async (pengajuanId) => {
    const ringkasAwal = {
      pengajuan_id: Number(pengajuanId),
      no_referensi: `Pengajuan #${pengajuanId}`,
      mahasiswa: { nama: '-', nim: '-' },
      nama_layanan: '',
      status_draf: 'belum_dibuat',
    }
    try {
      const data = await bacaHasil(await detailDrafRequest(pengajuanId))
      const ringkas = {
        pengajuan_id: data.pengajuan.id,
        no_referensi: data.pengajuan.no_referensi,
        mahasiswa: {
          nama: data.pengajuan.mahasiswa.nama,
          nim: data.pengajuan.mahasiswa.nim,
        },
        nama_layanan: data.pengajuan.layanan.nama_layanan,
        status_draf: data.status_draf,
      }
      const tersimpan = data.status_draf !== 'belum_dibuat' ? data.isi_draf : null
      setEditor({ status: 'siap', ringkas, data, isi: data.isi_draf, tersimpan })
      setPratinjau(buatPratinjau(ringkas.pengajuan_id, data, data.isi_draf, tersimpan))
    } catch (galat) {
      setEditor({ status: 'galat', ringkas: ringkasAwal, pesan: galat.message })
    } finally {
      setSearchParams((current) => {
        const next = new URLSearchParams(current)
        next.delete('buat')
        return next
      }, { replace: true })
    }
  }, [setSearchParams])

  useEffect(() => {
    if (!draftAwalId) {
      autoOpenedId.current = null
      return
    }
    if (!/^\d+$/.test(draftAwalId) || autoOpenedId.current === draftAwalId) return
    autoOpenedId.current = draftAwalId
    void bukaEditorLangsung(draftAwalId)
  }, [draftAwalId, bukaEditorLangsung])

  const bisaDiubah = editor?.status === 'siap' && editor.data.pengajuan.status === 'diverifikasi'
  const belumDisimpan = editor?.status === 'siap' && editor.isi !== editor.tersimpan
  // Bagian [ISI OLEH STAF: ...] yang masih ada di isi; server menolak penerusan selama masih ada.
  const wajibIsi = editor?.status === 'siap' ? [...editor.isi.matchAll(POLA_ISI_STAF)].map((m) => m[1].trim() || 'Isian staf') : []
  const isiLengkap = editor?.status === 'siap' && Boolean(editor.isi.trim()) && wajibIsi.length === 0
  const sudahDisimpan = editor?.status === 'siap' && !belumDisimpan && editor.tersimpan !== null
  // Alasan tombol Teruskan belum bisa ditekan, ditampilkan di samping tombol (kosong = siap diteruskan).
  const alasanTeruskan = editor?.status !== 'siap' ? ''
    : !editor.data.penerusan?.ke ? 'Penanda tangan layanan ini belum diatur.'
      : !isiLengkap ? (wajibIsi.length ? 'Lengkapi dulu bagian yang wajib diisi staf.' : 'Isi surat masih kosong.')
        : !sudahDisimpan ? 'Simpan draf dulu sebelum meneruskan.' : ''
  const langkah = [
    { label: editor?.data?.formulir_mahasiswa ? 'Periksa pindaian mahasiswa' : 'Periksa dan lengkapi isi', selesai: isiLengkap },
    { label: 'Simpan draf', selesai: sudahDisimpan },
    { label: `Teruskan ke ${editor?.data?.penerusan?.nama || 'pejabat'}`, selesai: false },
  ]
  const langkahAktif = langkah.findIndex((item) => !item.selesai)

  const simpan = async () => {
    setBusy('simpan')
    setEditorError('')
    try {
      await bacaHasil(await simpanDrafRequest(editor.ringkas.pengajuan_id, editor.isi))
      setEditor((current) => ({ ...current, tersimpan: current.isi, data: { ...current.data, status_draf: 'dibuat', ada_pdf: true } }))
      setPratinjau({ muat: () => pdfDrafRequest(editor.ringkas.pengajuan_id), sesuaiIsi: editor.isi })
      setNotice(`Draf ${editor.ringkas.no_referensi} tersimpan. Periksa PDF-nya, lalu teruskan ke ${editor.data.penerusan?.nama || 'pejabat penandatangan'}.`)
      muatDaftar()
    } catch (galat) {
      setEditorError(galat.message)
    } finally {
      setBusy('')
    }
  }

  const teruskan = async () => {
    if (belumDisimpan) return setEditorError('Simpan perubahan draf terlebih dahulu sebelum meneruskan.')
    setBusy('teruskan')
    setEditorError('')
    try {
      const hasil = await bacaHasil(await teruskanDrafRequest(editor.ringkas.pengajuan_id))
      setNotice(`Draf ${editor.ringkas.no_referensi} diteruskan (${statusStaf(hasil.status).label}). Mahasiswa sudah menerima notifikasi.`)
      setEditor(null)
      muatDaftar()
    } catch (galat) {
      setEditorError(galat.message)
    } finally {
      setBusy('')
    }
  }

  // Kembalikan ke mahasiswa (diverifikasi -> perlu_perbaikan): draf tersimpan ikut dihapus di server.
  const kirimPerbaikan = async () => {
    if (!perbaikan.catatan.trim()) return setPerbaikan((current) => ({ ...current, galat: 'Tulis catatan untuk mahasiswa: apa yang harus diperbaiki.' }))
    setBusy('perbaikan')
    try {
      await bacaHasil(await mintaPerbaikanDrafRequest(editor.ringkas.pengajuan_id, perbaikan.catatan.trim(), perbaikan.berkas))
      setNotice(`Pengajuan ${editor.ringkas.no_referensi} dikembalikan ke mahasiswa untuk diperbaiki. Mahasiswa sudah menerima notifikasi.`)
      setPerbaikan(null)
      setEditor(null)
      muatDaftar()
    } catch (galat) {
      setPerbaikan((current) => ({ ...current, galat: galat.message }))
    } finally {
      setBusy('')
    }
  }
  const pilihBerkas = (id) => setPerbaikan((current) => ({
    ...current,
    berkas: current.berkas.includes(id) ? current.berkas.filter((item) => item !== id) : [...current.berkas, id],
  }))

  const perbaruiPratinjau = () => setPratinjau(buatPratinjau(editor.ringkas.pengajuan_id, editor.data, editor.isi, editor.tersimpan))
  const pratinjauTertinggal = Boolean(pratinjau) && editor?.status === 'siap' && pratinjau.sesuaiIsi !== editor.isi

  return (
    <>
      <div className="staff-drafts-heading">
        <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Draf Surat</div>
        <h1>Draf Surat</h1>
        <p>Susun draf dari pengajuan yang telah diverifikasi, lalu teruskan kepada pejabat sesuai penandatangan surat untuk diparaf atau ditandatangani.</p>
      </div>

      {notice && <div className="staff-notice success staff-draft-notice" role="status"><CheckCircle2 size={16} /><span>{notice}</span><button type="button" onClick={() => setNotice('')} aria-label="Tutup notifikasi"><X size={15} /></button></div>}
      {daftar.status === 'galat' && <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{daftar.pesan}</span></div>}

      <section className="staff-panel staff-draft-filters" aria-label="Filter draf surat">
        <label className="staff-draft-search" htmlFor="staff-draft-search">
          <span>Cari pengajuan terverifikasi</span>
          <span className="staff-search-control"><input id="staff-draft-search" type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Cari nama, NIM, atau nomor pengajuan" /><Search size={16} /></span>
        </label>
        <label className="staff-filter-field" htmlFor="staff-draft-service">
          <span>Jenis Surat</span>
          <select id="staff-draft-service" value={serviceFilter} onChange={(event) => { setServiceFilter(event.target.value); setPage(1) }}>
            <option value="">Semua jenis surat</option>
            {services.map((service) => <option key={service} value={service}>{service}</option>)}
          </select>
        </label>
      </section>

      <div className="staff-draft-tabs" role="tablist" aria-label="Filter status draf">
        {TABS.map((tab) => (
          <button type="button" role="tab" aria-selected={activeTab === tab} className={activeTab === tab ? 'active' : ''} key={tab} onClick={() => { setActiveTab(tab); setPage(1) }}>
            {STATUS_DRAF[tab]?.label || tab}
            <span className={`staff-tab-jumlah${['belum_dibuat', 'dikembalikan'].includes(tab) && counts[tab] > 0 ? ' perhatian' : ''}`}>{tab === 'Semua Draf' ? drafts.length : counts[tab]}</span>
          </button>
        ))}
      </div>

      <section className="staff-panel staff-draft-table-panel">
        <div className="staff-draft-table-heading">
          <div>
            <h2>{activeTab === 'Semua Draf' ? 'Pengajuan Terverifikasi' : STATUS_DRAF[activeTab].label} · {filtered.length}</h2>
          </div>
        </div>
        <div className="staff-table-wrap">
          <table className="staff-submission-table staff-draft-table">
            <thead><tr><th>Nomor Pengajuan</th><th>Mahasiswa / NIM</th><th>Jenis Surat</th><th>Tanggal Masuk</th><th>Status Draf</th><th>Aksi</th></tr></thead>
            <tbody>
              {visible.map((draft) => {
                const status = STATUS_DRAF[draft.status_draf] || STATUS_DRAF.belum_dibuat
                return (
                  <tr key={draft.pengajuan_id}>
                    <td>{draft.no_referensi}</td>
                    <td><strong>{draft.mahasiswa.nama}</strong><span>{draft.mahasiswa.nim}</span></td>
                    <td>{draft.nama_layanan}</td>
                    <td>{formatTanggal(draft.created_at)}</td>
                    <td><span className={`staff-draft-status status-${status.kelas}`}>{draft.status_draf === 'diteruskan' ? statusStaf(draft.status).label : status.label}</span>{draft.catatan_pengembalian && <small className="staff-draft-catatan">{NAMA_PIMPINAN[draft.pengembali] || 'Pimpinan'}: {draft.catatan_pengembalian}</small>}</td>
                    <td>{draft.status_draf === 'belum_dibuat'
                      ? <button type="button" className="staff-aksi utama" onClick={() => openEditor(draft)}><FilePlus size={13} /> Buat Draf</button>
                      : draft.status_draf === 'diteruskan'
                        ? <button type="button" className="staff-aksi" onClick={() => openEditor(draft)}><Eye size={13} /> Lihat Draf</button>
                        : <button type="button" className="staff-aksi" onClick={() => openEditor(draft)}><Pencil size={13} /> Edit Draf</button>}</td>
                  </tr>
                )
              })}
              {daftar.status === 'memuat' && <tr><td className="staff-empty-results" colSpan="6">Memuat draf...</td></tr>}
              {daftar.status === 'siap' && visible.length === 0 && <tr><td className="staff-empty-results" colSpan="6">{drafts.length === 0 ? 'Belum ada pengajuan terverifikasi.' : 'Tidak ada pengajuan yang cocok dengan filter draf ini.'}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="staff-pagination">
          <span>Menampilkan {filtered.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(currentPage * PAGE_SIZE, filtered.length)} dari {filtered.length} data</span>
          <div>
            <button type="button" aria-label="Halaman sebelumnya" disabled={currentPage === 1} onClick={() => setPage((current) => current - 1)}><ChevronLeft size={15} /></button>
            {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
              <button type="button" className={currentPage === pageNumber ? 'current' : ''} aria-current={currentPage === pageNumber ? 'page' : undefined} key={pageNumber} onClick={() => setPage(pageNumber)}>{pageNumber}</button>
            ))}
            <button type="button" aria-label="Halaman selanjutnya" disabled={currentPage === pageCount} onClick={() => setPage((current) => current + 1)}><ChevronRight size={15} /></button>
          </div>
        </div>
      </section>

      {editor && (
        <div className="staff-editor-overlay staff-draft-editor-overlay">
          <section className="staff-draft-editor" role="dialog" aria-modal="true" aria-labelledby="staff-draft-editor-title">
            <header>
              <div>
                <span>EDITOR DRAF SURAT</span>
                <h2 id="staff-draft-editor-title">{!bisaDiubah && editor.status === 'siap' ? 'Lihat Draf Surat' : editor.ringkas.status_draf === 'belum_dibuat' ? 'Buat Draf Surat' : 'Edit Draf Surat'}</h2>
                <p>{editor.ringkas.mahasiswa.nama} · {editor.ringkas.mahasiswa.nim} · {editor.ringkas.no_referensi}</p>
              </div>
              <button type="button" onClick={() => setEditor(null)} aria-label="Tutup editor"><X size={18} /></button>
            </header>
            {editor.status === 'memuat' && <p className="staff-editor-note" role="status">Memuat draf...</p>}
            {editor.status === 'galat' && <p className="staff-editor-error" role="alert">{editor.pesan}</p>}
            {editor.status === 'siap' && (
              <form className="staff-draft-kerja" onSubmit={(event) => { event.preventDefault(); simpan() }}>
                {bisaDiubah && (
                  <ol className="staff-draft-langkah" aria-label="Langkah menyusun draf">
                    {langkah.map((item, index) => (
                      <li key={item.label} className={item.selesai ? 'selesai' : index === langkahAktif ? 'aktif' : ''} aria-current={index === langkahAktif ? 'step' : undefined}>
                        <span>{item.selesai ? <CheckCircle2 size={13} /> : index + 1}</span>{item.label}
                      </li>
                    ))}
                  </ol>
                )}

                <div className="staff-draft-kolom">
                  <div className="staff-draft-kiri">
                    {editor.data.pengembalian && <div className="staff-notice error staff-draft-kembali"><AlertCircle size={15} /><span><strong>Dikembalikan oleh {NAMA_PIMPINAN[editor.data.pengembalian.role_pimpinan] || 'pimpinan'}:</strong> {editor.data.pengembalian.catatan}</span></div>}
                    <dl className="staff-draft-ringkas">
                      <div><dt>Jenis surat</dt><dd>{editor.data.pengajuan.layanan?.nama_layanan || editor.ringkas.nama_layanan}</dd></div>
                      {editor.data.pengajuan.keperluan && <div><dt>Keperluan</dt><dd>{editor.data.pengajuan.keperluan}</dd></div>}
                      {editor.data.penerusan?.ke && <div><dt>Diteruskan ke</dt><dd>{editor.data.penerusan.nama} ({TINDAKAN_TERUSKAN[editor.data.penerusan.tindakan] || 'pemeriksaan'})</dd></div>}
                      {editor.data.penerusan?.ke && <div><dt>Ditandatangani</dt><dd>{editor.data.penerusan.penandatangan}</dd></div>}
                    </dl>
                    {bisaDiubah && !editor.data.penerusan?.ke && <p className="staff-editor-error" role="alert">{editor.data.penerusan?.pesan || 'Layanan ini belum punya penanda tangan dengan peran persetujuan.'}</p>}

                    {bisaDiubah && wajibIsi.length > 0 && (
                      <div className="staff-draft-wajib" role="note">
                        <strong><AlertCircle size={14} /> Wajib diisi staf ({wajibIsi.length})</strong>
                        <ul>{wajibIsi.map((item, index) => <li key={`${item}-${index}`}>{item}</li>)}</ul>
                        <small>Ganti teks <code>[ISI OLEH STAF: ...]</code> di isi surat dengan nilainya.</small>
                      </div>
                    )}

                    <div className="staff-draft-isi-judul">
                      <label htmlFor="staff-draft-content">Isi surat</label>
                      {!editor.data.formulir_mahasiswa && (
                        <details className="staff-draft-panduan">
                          <summary>Panduan tanda format</summary>
                          <p>Kop dan kaki surat (tanda tangan, kode QR) diambil dari template layanan. Tanda berikut mengatur tampilan isi di PDF:</p>
                          <dl>{PANDUAN_FORMAT.map(([tanda, arti]) => <div key={tanda}><dt><code>{tanda}</code></dt><dd>{arti}</dd></div>)}</dl>
                        </details>
                      )}
                    </div>
                    <textarea id="staff-draft-content" maxLength={20000} readOnly={!bisaDiubah || editor.data.formulir_mahasiswa} value={editor.isi} onChange={(event) => setEditor((current) => ({ ...current, isi: event.target.value }))} />
                    <p className="staff-editor-note">{bisaDiubah && editor.data.formulir_mahasiswa
                      ? 'Layanan ini memakai pernyataan bermeterai yang diunggah mahasiswa, jadi isinya tidak disunting. Periksa pindaiannya di pratinjau, lalu Simpan dan Teruskan.'
                      : bisaDiubah
                        ? (belumDisimpan ? 'Ada perubahan yang belum disimpan.' : 'Semua perubahan sudah disimpan.')
                        : `Draf sedang dalam proses persetujuan (${statusStaf(editor.data.pengajuan.status).label}) dan tidak bisa diubah.`}</p>
                  </div>

                  <div className="staff-draft-kanan">
                    <div className="staff-draft-pratinjau-judul">
                      <div>
                        <h3>Pratinjau surat</h3>
                        <small className={pratinjauTertinggal ? 'tertinggal' : ''}>{!pratinjau ? 'Belum ada pratinjau.' : pratinjauTertinggal ? 'Isi sudah berubah. Perbarui pratinjau untuk melihat hasilnya.' : 'Sesuai isi surat saat ini.'}</small>
                      </div>
                      {bisaDiubah && <button type="button" className="staff-editor-cancel" disabled={!editor.isi.trim()} onClick={perbaruiPratinjau}><RefreshCw size={13} /> Perbarui pratinjau</button>}
                    </div>
                    {pratinjau
                      ? <PdfSematan muat={pratinjau.muat} judul={`Pratinjau draf ${editor.ringkas.no_referensi}`} />
                      : <p className="pimpinan-pdf-pesan">Tulis isi surat, lalu tekan Perbarui pratinjau.</p>}
                  </div>
                </div>

                <footer className="staff-editor-actions">
                  {editorError
                    ? <p className="staff-editor-error" role="alert">{editorError}</p>
                    : bisaDiubah && <p className="staff-draft-berikutnya">{alasanTeruskan || `Draf siap diteruskan ke ${editor.data.penerusan.nama}.`}</p>}
                  <button type="button" className="staff-editor-cancel" onClick={() => setEditor(null)}>Tutup</button>
                  {bisaDiubah && <button type="button" className="staff-editor-cancel" disabled={Boolean(busy)} onClick={() => setPerbaikan({ catatan: '', berkas: [], galat: '' })}><Undo2 size={13} /> Minta Perbaikan</button>}
                  {bisaDiubah && <button type="submit" className={belumDisimpan ? 'staff-editor-save' : 'staff-editor-cancel'} disabled={Boolean(busy) || !belumDisimpan}>{busy === 'simpan' ? 'Menyimpan...' : sudahDisimpan ? 'Tersimpan' : 'Simpan Draf'}</button>}
                  {bisaDiubah && <button type="button" className="staff-editor-save" disabled={Boolean(busy) || Boolean(alasanTeruskan)} onClick={() => setKonfirmasiTeruskan(true)}><Send size={13} /> {busy === 'teruskan' ? 'Meneruskan...' : `Teruskan ke ${editor.data.penerusan?.nama || 'Pejabat'}`}</button>}
                </footer>
              </form>
            )}
          </section>
        </div>
      )}

      {perbaikan && editor?.status === 'siap' && (
        <div className="staff-editor-overlay staff-draft-confirm-overlay">
          <section className="staff-draft-forward-confirm" role="dialog" aria-modal="true" aria-labelledby="staff-draft-perbaikan-title">
            <div className="staff-draft-forward-icon"><Undo2 size={20} /></div>
            <span className="staff-draft-forward-label">KEMBALIKAN KE MAHASISWA</span>
            <h2 id="staff-draft-perbaikan-title">Minta perbaikan {editor.ringkas.no_referensi}?</h2>
            <p>Status pengajuan menjadi Perlu Perbaikan dan draf yang sudah disimpan dihapus. Setelah mahasiswa mengajukan ulang, berkas diperiksa lagi lalu draf disusun dari awal.</p>
            <label className="staff-draft-perbaikan-label" htmlFor="staff-draft-perbaikan-catatan">Catatan untuk mahasiswa (wajib)</label>
            <textarea id="staff-draft-perbaikan-catatan" className="staff-draft-perbaikan-catatan" maxLength={1000} rows={3} value={perbaikan.catatan} placeholder="Contoh: Pas foto tidak dapat dibaca. Unggah ulang pas foto berformat JPG atau PNG." onChange={(event) => setPerbaikan((current) => ({ ...current, catatan: event.target.value, galat: '' }))} />
            {editor.data.berkas?.length > 0 && (
              <fieldset className="staff-draft-perbaikan-berkas">
                <legend>Berkas yang harus diganti (boleh lebih dari satu, atau kosong bila hanya data isian)</legend>
                {editor.data.berkas.map((berkas) => (
                  <label key={berkas.id}>
                    <input type="checkbox" checked={perbaikan.berkas.includes(berkas.id)} onChange={() => pilihBerkas(berkas.id)} />
                    <span>{berkas.nama_syarat}</span>
                  </label>
                ))}
              </fieldset>
            )}
            {perbaikan.galat && <p className="staff-editor-error" role="alert">{perbaikan.galat}</p>}
            <div className="staff-draft-forward-actions">
              <button type="button" className="staff-editor-cancel" disabled={Boolean(busy)} onClick={() => setPerbaikan(null)}>Batal</button>
              <button type="button" className="staff-editor-save" disabled={Boolean(busy)} onClick={() => { void kirimPerbaikan() }}>
                <Undo2 size={14} /> {busy === 'perbaikan' ? 'Mengirim...' : 'Kembalikan ke Mahasiswa'}
              </button>
            </div>
          </section>
        </div>
      )}

      {konfirmasiTeruskan && editor?.status === 'siap' && (
        <div className="staff-editor-overlay staff-draft-confirm-overlay">
          <section className="staff-draft-forward-confirm" role="alertdialog" aria-modal="true" aria-labelledby="staff-draft-forward-title" aria-describedby="staff-draft-forward-description">
            <div className="staff-draft-forward-icon"><AlertCircle size={20} /></div>
            <span className="staff-draft-forward-label">KONFIRMASI PENERUSAN</span>
            <h2 id="staff-draft-forward-title">Teruskan draf ke {editor.data.penerusan?.nama}?</h2>
            <p id="staff-draft-forward-description">
              Draf <strong>{editor.ringkas.no_referensi}</strong> akan masuk ke antrean pemeriksaan. Setelah diteruskan, draf tidak bisa diubah sampai dikembalikan untuk revisi.
            </p>
            <div className="staff-draft-forward-next">
              <span>Tahap berikutnya</span>
              <strong>Menunggu {TINDAKAN_TERUSKAN[editor.data.penerusan?.tindakan] || 'pemeriksaan'} {editor.data.penerusan?.nama}</strong>
              {editor.data.penerusan?.tindakan === 'paraf' && <span>Setelah diparaf, surat ditandatangani {editor.data.penerusan.penandatangan}.</span>}
            </div>
            <div className="staff-draft-forward-actions">
              <button type="button" className="staff-editor-cancel" disabled={Boolean(busy)} onClick={() => setKonfirmasiTeruskan(false)}>Kembali ke Draf</button>
              <button type="button" className="staff-editor-save" disabled={Boolean(busy)} onClick={() => { setKonfirmasiTeruskan(false); void teruskan() }}>
                <Send size={14} /> {busy === 'teruskan' ? 'Meneruskan...' : 'Ya, Teruskan'}
              </button>
            </div>
          </section>
        </div>
      )}
    </>
  )
}
