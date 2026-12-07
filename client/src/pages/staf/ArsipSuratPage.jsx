import { useCallback, useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AlertCircle, Archive, CalendarDays, CalendarRange, CheckCircle2, ChevronLeft, ChevronRight, Download, ExternalLink, Eye, LockKeyhole, Search, Trophy, X } from 'lucide-react'
import { PratinjauBerkas } from '../../components/PratinjauBerkas.jsx'
import { useDataServer } from '../../hooks/useDataServer.js'
import { usePesanOtomatis } from '../../hooks/usePesanOtomatis.js'
import { daftarArsipSuratRequest, pdfSuratTerbitRequest, pratinjauSuratTerbitRequest, qrSuratTerbitRequest } from '../../services/api.js'

const formatTanggal = (tanggal) => {
  if (!tanggal) return '-'
  const [tahun, bulan, hari] = tanggal.split('-').map(Number)
  return new Intl.DateTimeFormat('id-ID', { day: 'numeric', month: 'short', year: 'numeric' })
    .format(new Date(tahun, bulan - 1, hari))
}

export function ArsipSuratPage() {
  const [archiveState] = useDataServer(daftarArsipSuratRequest)
  const [search, setSearch] = useState('')
  const [serviceFilter, setServiceFilter] = useState('')
  // Rentang tanggal terbit awal bisa dikirim kartu Selesai Bulan Ini di Beranda (state navigasi).
  const filterAwal = useLocation().state?.filter || {}
  const [startDate, setStartDate] = useState(filterAwal.dari || '')
  const [endDate, setEndDate] = useState(filterAwal.sampai || '')
  const [page, setPage] = useState(1)
  const [selectedArchive, setSelectedArchive] = useState(null)
  const [qrState, setQrState] = useState({ status: 'kosong', url: '', pesan: '' })
  const [previewOpen, setPreviewOpen] = useState(false)
  const [downloadingId, setDownloadingId] = useState(null)
  const [notice, setNotice] = useState('')
  const [downloadError, setDownloadError] = useState('')
  usePesanOtomatis(notice, () => setNotice(''))
  const pageSize = 10

  const archives = archiveState.data.map((archive) => ({
    ...archive,
    archiveNumber: archive.no_surat || archive.no_referensi,
    name: archive.mahasiswa.nama,
    nim: archive.mahasiswa.nim,
    service: archive.nama_layanan,
    dateValue: archive.tgl_terbit,
    publishedDate: formatTanggal(archive.tgl_terbit),
  }))
  const services = [...new Set(archives.map((archive) => archive.service))].sort()
  // Ringkasan arsip (dari seluruh surat terbit, bukan hasil filter): bulan dan tahun berjalan, jenis terbanyak.
  const kini = new Date()
  const awalBulan = `${kini.getFullYear()}-${String(kini.getMonth() + 1).padStart(2, '0')}`
  const terbitBulanIni = archives.filter((archive) => archive.dateValue?.startsWith(awalBulan)).length
  const terbitTahunIni = archives.filter((archive) => archive.dateValue?.startsWith(String(kini.getFullYear()))).length
  const [jenisTerbanyak, jumlahTerbanyak] = Object.entries(archives.reduce((acc, archive) => ({ ...acc, [archive.service]: (acc[archive.service] || 0) + 1 }), {}))
    .sort((a, b) => b[1] - a[1])[0] || ['-', 0]
  const siap = archiveState.status === 'siap'
  const filterAktif = Boolean(search.trim() || serviceFilter || startDate || endDate)
  const resetFilter = () => { setSearch(''); setServiceFilter(''); setStartDate(''); setEndDate(''); setPage(1) }

  const filteredArchives = archives
    .filter((archive) => !serviceFilter || archive.service === serviceFilter)
    .filter((archive) => !startDate || archive.dateValue >= startDate)
    .filter((archive) => !endDate || archive.dateValue <= endDate)
    .filter((archive) => `${archive.archiveNumber} ${archive.name} ${archive.nim} ${archive.service}`.toLowerCase().includes(search.trim().toLowerCase()))

  const pageCount = Math.max(1, Math.ceil(filteredArchives.length / pageSize))
  const currentPage = Math.min(page, pageCount)
  const visibleArchives = filteredArchives.slice((currentPage - 1) * pageSize, currentPage * pageSize)
  const paginationItems = pageCount <= 5
    ? Array.from({ length: pageCount }, (_, index) => index + 1)
    : currentPage <= 3
      ? [1, 2, 3, 'gap', pageCount]
      : currentPage >= pageCount - 2
        ? [1, 'gap', pageCount - 2, pageCount - 1, pageCount]
        : [1, 'gap', currentPage - 1, currentPage, currentPage + 1, 'gap-end', pageCount]

  useEffect(() => {
    if (!selectedArchive) return undefined

    let aktif = true
    let url = ''
    qrSuratTerbitRequest(selectedArchive.pengajuan_id)
      .then(async (response) => {
        if (!response.ok) {
          const hasil = await response.json().catch(() => null)
          throw new Error(hasil?.message || 'Kode verifikasi gagal dimuat.')
        }
        url = URL.createObjectURL(await response.blob())
        if (aktif) setQrState({ status: 'siap', url, pesan: '' })
      })
      .catch((galat) => {
        if (aktif) setQrState({ status: 'galat', url: '', pesan: galat.message })
      })

    return () => {
      aktif = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [selectedArchive])

  const muatPdf = useCallback(
    () => pratinjauSuratTerbitRequest(selectedArchive.pengajuan_id),
    [selectedArchive]
  )
  const tutupPratinjau = useCallback(() => setPreviewOpen(false), [])
  const bukaDetailArsip = (archive) => {
    setPreviewOpen(false)
    setQrState({ status: 'memuat', url: '', pesan: '' })
    setSelectedArchive(archive)
  }

  const unduhSurat = async (archive) => {
    setDownloadingId(archive.pengajuan_id)
    setDownloadError('')
    setNotice('')
    try {
      const response = await pdfSuratTerbitRequest(archive.pengajuan_id)
      if (!response.ok) {
        const hasil = await response.json().catch(() => null)
        throw new Error(hasil?.message || 'Surat gagal diunduh. Coba lagi beberapa saat lagi.')
      }

      const url = URL.createObjectURL(await response.blob())
      const link = document.createElement('a')
      link.href = url
      link.download = `Surat-${archive.archiveNumber.replace(/[^a-zA-Z0-9._-]/g, '_')}.pdf`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      setNotice(`Surat ${archive.archiveNumber} berhasil diunduh.`)
    } catch (galat) {
      setDownloadError(galat.message)
    } finally {
      setDownloadingId(null)
    }
  }

  return (
    <>
      <div className="staff-archives-heading">
        <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Arsip Surat</div>
        <h1>Arsip Surat</h1>
        <p>Surat yang telah diterbitkan setelah disetujui penandatangannya.</p>
      </div>

      {(notice || downloadError) && (
        <div className={`staff-notice ${downloadError ? 'error' : 'success'} staff-archive-notice`} role={downloadError ? 'alert' : 'status'}>
          {downloadError ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}
          <span>{downloadError || notice}</span>
          <button type="button" onClick={() => { setNotice(''); setDownloadError('') }} aria-label="Tutup notifikasi"><X size={15} /></button>
        </div>
      )}

      <section className="staff-stats-grid staff-ringkas-4" aria-label="Ringkasan arsip">
        <article className="staff-stat-card featured"><span className="staff-stat-judul">Total Surat Terbit<i><Archive size={15} /></i></span><strong>{siap ? archives.length : '-'}</strong><b>Seluruh arsip</b><small>Semua jenis surat</small></article>
        <article className="staff-stat-card"><span className="staff-stat-judul">Terbit Bulan Ini<i><CalendarDays size={15} /></i></span><strong>{siap ? terbitBulanIni : '-'}</strong><b>{new Intl.DateTimeFormat('id-ID', { month: 'long', year: 'numeric' }).format(kini)}</b><small>Bulan berjalan</small></article>
        <article className="staff-stat-card"><span className="staff-stat-judul">Terbit Tahun Ini<i><CalendarRange size={15} /></i></span><strong>{siap ? terbitTahunIni : '-'}</strong><b>Tahun {kini.getFullYear()}</b><small>Nomor urut surat mulai dari 1 tiap tahun</small></article>
        <article className="staff-stat-card"><span className="staff-stat-judul">Jenis Terbanyak<i><Trophy size={15} /></i></span><strong>{siap ? jumlahTerbanyak : '-'}</strong><b className="staff-stat-teks" title={jenisTerbanyak}>{siap ? jenisTerbanyak : '-'}</b><small>Surat terbit dari jenis ini</small></article>
      </section>

      <section className="staff-panel staff-filters-panel staff-arsip-filter" aria-label="Filter arsip surat">
        <div className="staff-filter-grid staff-filter-grid-pengajuan">
          <label className="staff-filter-field staff-search-field" htmlFor="staff-archive-search">
            <span>Cari arsip surat</span>
            <span className="staff-search-control"><input id="staff-archive-search" type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Nomor surat, nama, atau NIM" /><Search size={16} /></span>
          </label>
          <label className="staff-filter-field" htmlFor="staff-archive-service">
            <span>Jenis Surat</span>
            <select id="staff-archive-service" value={serviceFilter} onChange={(event) => { setServiceFilter(event.target.value); setPage(1) }}>
              <option value="">Semua jenis surat</option>
              {services.map((service) => <option key={service} value={service}>{service}</option>)}
            </select>
          </label>
          <div className="staff-filter-field staff-arsip-tanggal">
            <span>Tanggal Terbit</span>
            <div className="staff-date-range">
              <label htmlFor="staff-archive-start"><span className="staff-visually-hidden">Tanggal terbit mulai</span><input id="staff-archive-start" type="date" value={startDate} max={endDate || undefined} onChange={(event) => { setStartDate(event.target.value); setPage(1) }} /></label>
              <span className="staff-date-separator">s.d.</span>
              <label htmlFor="staff-archive-end"><span className="staff-visually-hidden">Tanggal terbit sampai</span><input id="staff-archive-end" type="date" value={endDate} min={startDate || undefined} onChange={(event) => { setEndDate(event.target.value); setPage(1) }} /></label>
              <CalendarDays size={15} aria-hidden="true" />
            </div>
          </div>
        </div>
        {filterAktif && <button type="button" className="staff-clear-filters" onClick={resetFilter}>Atur ulang filter</button>}
      </section>

      <section className="staff-panel staff-archive-panel">
        <div className="staff-archive-panel-heading">
          <div>
            <h2>Surat Terbit · {siap ? filteredArchives.length : '—'}</h2>
            <p>Urut dari yang terbaru. Unduh PDF resmi, atau buka Detail untuk melihat kode QR dan sidik jari SHA-256 surat.</p>
          </div>
        </div>
        <div className="staff-table-wrap">
          <table className="staff-submission-table staff-archive-table">
            <thead><tr><th>Nomor Surat</th><th>Mahasiswa / NIM</th><th>Jenis Surat</th><th>Tanggal Terbit</th><th>Aksi</th></tr></thead>
            <tbody>
              {archiveState.status === 'memuat' && <tr><td className="staff-empty-results" colSpan="5">Memuat arsip surat...</td></tr>}
              {archiveState.status === 'galat' && <tr><td className="staff-empty-results" colSpan="5" role="alert">{archiveState.pesan}</td></tr>}
              {siap && visibleArchives.map((archive) => (
                <tr key={archive.pengajuan_id}>
                  <td className="staff-arsip-nomor"><strong>{archive.archiveNumber}</strong>{archive.no_surat && <span>{archive.no_referensi}</span>}</td>
                  <td><strong>{archive.name}</strong><span>{archive.nim}</span></td>
                  <td>{archive.service}</td>
                  <td>{archive.publishedDate}</td>
                  <td>
                    <div className="staff-archive-actions">
                      <button type="button" className="staff-aksi" onClick={() => bukaDetailArsip(archive)}><Eye size={13} /> Detail</button>
                      <button type="button" className="staff-aksi utama" disabled={downloadingId === archive.pengajuan_id} onClick={() => unduhSurat(archive)}><Download size={13} /> {downloadingId === archive.pengajuan_id ? 'Mengunduh...' : 'Unduh'}</button>
                    </div>
                  </td>
                </tr>
              ))}
              {siap && visibleArchives.length === 0 && <tr><td className="staff-empty-results" colSpan="5">{archives.length === 0 ? 'Belum ada surat yang terbit.' : 'Tidak ada arsip yang sesuai dengan pencarian dan filter.'}</td></tr>}
            </tbody>
          </table>
        </div>
        {siap && (
          <div className="staff-pagination staff-archive-pagination">
            <span>Menampilkan {filteredArchives.length ? (currentPage - 1) * pageSize + 1 : 0}–{Math.min(currentPage * pageSize, filteredArchives.length)} dari {filteredArchives.length} data</span>
            <div>
              <button type="button" aria-label="Halaman sebelumnya" disabled={currentPage === 1} onClick={() => setPage((current) => current - 1)}><ChevronLeft size={15} /></button>
              {paginationItems.map((item, index) => item === 'gap' || item === 'gap-end'
                ? <span className="staff-pagination-gap" key={`${item}-${index}`}>…</span>
                : <button type="button" className={currentPage === item ? 'current' : ''} aria-current={currentPage === item ? 'page' : undefined} key={item} onClick={() => setPage(item)}>{item}</button>)}
              <button type="button" aria-label="Halaman selanjutnya" disabled={currentPage === pageCount} onClick={() => setPage((current) => current + 1)}><ChevronRight size={15} /></button>
            </div>
          </div>
        )}
        <p className="staff-archive-footnote"><LockKeyhole size={12} /> Arsip dan kode QR hanya dapat dibuka Staf Akademik; akses unduhan dan kode verifikasi dicatat.</p>
      </section>

      {selectedArchive && (
        <div className="staff-editor-overlay">
          <section className="staff-archive-preview" role="dialog" aria-modal="true" aria-labelledby="staff-archive-preview-title">
            <header><div><span>ARSIP SURAT TERBIT</span><h2 id="staff-archive-preview-title">Detail Surat</h2></div><button type="button" onClick={() => setSelectedArchive(null)} aria-label="Tutup detail"><X size={18} /></button></header>
            <dl className="staff-archive-details">
              <div><dt>Nomor surat / referensi</dt><dd>{selectedArchive.archiveNumber}</dd></div>
              <div><dt>Mahasiswa</dt><dd>{selectedArchive.name} · {selectedArchive.nim}</dd></div>
              <div><dt>Jenis surat</dt><dd>{selectedArchive.service}</dd></div>
              <div><dt>Tanggal terbit</dt><dd>{selectedArchive.publishedDate}</dd></div>
              <div><dt>Nomor pengajuan</dt><dd>{selectedArchive.no_referensi}</dd></div>
              <div><dt>Sidik jari SHA-256</dt><dd className="staff-archive-hash">{selectedArchive.hash_sha256}</dd></div>
            </dl>
            <div className="staff-archive-qr">
              {qrState.status === 'memuat' && <p role="status">Memuat kode verifikasi...</p>}
              {qrState.status === 'galat' && <p role="alert">{qrState.pesan}</p>}
              {qrState.status === 'siap' && <img src={qrState.url} alt={`Kode verifikasi surat ${selectedArchive.archiveNumber}`} />}
            </div>
            <p className="staff-arsip-qr-catatan">Kode QR ini tercetak di surat. Siapa pun dapat memindainya untuk membuka halaman Verifikasi Keaslian Surat, yang hanya menampilkan nomor, jenis, tanggal terbit, dan status surat.</p>
            <footer>
              <button type="button" className="staff-editor-cancel" onClick={() => setSelectedArchive(null)}>Tutup</button>
              <button type="button" className="staff-archive-view" onClick={() => setPreviewOpen(true)}><ExternalLink size={14} /> Pratinjau PDF</button>
              <button type="button" className="staff-editor-save" disabled={downloadingId === selectedArchive.pengajuan_id} onClick={() => unduhSurat(selectedArchive)}><Download size={14} /> Unduh PDF</button>
            </footer>
          </section>
        </div>
      )}
      {selectedArchive && previewOpen && (
        <PratinjauBerkas
          judul={`Surat ${selectedArchive.archiveNumber}`}
          subjudul={`${selectedArchive.service} · ${selectedArchive.name}`}
          muat={muatPdf}
          onClose={tutupPratinjau}
        />
      )}
    </>
  )
}
