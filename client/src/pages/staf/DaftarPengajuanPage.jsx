import { useState } from 'react'
import { useLocation } from 'react-router-dom'
import { AlertCircle, CalendarDays, ChevronLeft, ChevronRight, ClipboardCheck, Eye, RefreshCw, Search, Send } from 'lucide-react'
import { STATUS_TUNGGU, keBarisStaf } from '../../utils/statusPengajuan.js'

const PAGE_SIZE = 10

// Tab status: kumpulan nilai pengajuan.status yang ditampilkan. Diproses = sudah diverifikasi dan sedang
// menunggu paraf atau tanda tangan pejabat mana pun (STATUS_TUNGGU, termasuk pending_kasi dari migrasi 009).
const TABS = {
  Semua: null,
  'Perlu Diverifikasi': ['diajukan'],
  'Perlu Perbaikan': ['perlu_perbaikan'],
  Diproses: ['diverifikasi', ...Object.values(STATUS_TUNGGU)],
  Selesai: ['disetujui'],
  Ditolak: ['ditolak'],
}

// Daftar seluruh pengajuan untuk Staf Akademik. pengajuan = { status, data, pesan } dari StafPortal.
// Filter awal (tab dan rentang tanggal) bisa dikirim kartu Beranda lewat state navigasi (StafPortal.openPage).
export function DaftarPengajuanPage({ pengajuan, onReview }) {
  const filterAwal = useLocation().state?.filter || {}
  const [search, setSearch] = useState('')
  const [sortOrder, setSortOrder] = useState('oldest')
  const [fromDate, setFromDate] = useState(filterAwal.dari || '')
  const [toDate, setToDate] = useState(filterAwal.sampai || '')
  const [serviceFilter, setServiceFilter] = useState('')
  const [activeTab, setActiveTab] = useState(TABS[filterAwal.tab] !== undefined ? filterAwal.tab : 'Semua')
  const [page, setPage] = useState(1)

  const rows = pengajuan.data.map(keBarisStaf)
  const services = [...new Set(rows.map((row) => row.service))].sort()
  const filterAktif = Boolean(search.trim() || serviceFilter || fromDate || toDate || sortOrder !== 'oldest' || activeTab !== 'Semua')

  // Filter selain tab; jumlah di tiap tab dihitung dari sini agar sesuai dengan pencarian dan filter lain.
  const sesuaiFilter = rows
    .filter((row) => !serviceFilter || row.service === serviceFilter)
    .filter((row) => !fromDate || row.dateValue >= fromDate)
    .filter((row) => !toDate || row.dateValue <= toDate)
    .filter((row) => `${row.no} ${row.name} ${row.nim} ${row.service}`.toLowerCase().includes(search.trim().toLowerCase()))
  const jumlahTab = Object.fromEntries(Object.entries(TABS).map(([tab, kode]) => [tab, kode ? sesuaiFilter.filter((row) => kode.includes(row.statusKode)).length : sesuaiFilter.length]))

  const filteredSubmissions = sesuaiFilter
    .filter((row) => !TABS[activeTab] || TABS[activeTab].includes(row.statusKode))
    .sort((first, second) => {
      const selisih = new Date(first.createdAt) - new Date(second.createdAt) || first.id - second.id
      return sortOrder === 'oldest' ? selisih : -selisih
    })

  const pageCount = Math.max(1, Math.ceil(filteredSubmissions.length / PAGE_SIZE))
  const currentPage = Math.min(page, pageCount)
  const visibleSubmissions = filteredSubmissions.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE)

  const resetFilters = () => {
    setSearch('')
    setSortOrder('oldest')
    setFromDate('')
    setToDate('')
    setServiceFilter('')
    setActiveTab('Semua')
    setPage(1)
  }

  return (
    <>
      <div className="staff-submissions-heading">
        <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Daftar Pengajuan</div>
        <h1>Daftar Pengajuan</h1>
        <p>Kelola, periksa, dan lacak seluruh pengajuan layanan mahasiswa.</p>
      </div>

      <section className="staff-panel staff-filters-panel" aria-label="Filter pengajuan">
        <div className="staff-filter-grid staff-filter-grid-pengajuan">
          <label className="staff-filter-field staff-search-field" htmlFor="staff-search">
            <span>Cari pengajuan</span>
            <span className="staff-search-control"><input id="staff-search" type="search" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1) }} placeholder="Nomor pengajuan, nama, atau NIM" /><Search size={16} /></span>
          </label>
          <label className="staff-filter-field" htmlFor="staff-service">
            <span>Jenis Surat</span>
            <select id="staff-service" value={serviceFilter} onChange={(event) => { setServiceFilter(event.target.value); setPage(1) }}>
              <option value="">Semua jenis surat</option>
              {services.map((service) => <option key={service} value={service}>{service}</option>)}
            </select>
          </label>
          <label className="staff-filter-field" htmlFor="staff-sort">
            <span>Urutkan</span>
            <select id="staff-sort" value={sortOrder} onChange={(event) => { setSortOrder(event.target.value); setPage(1) }}>
              <option value="oldest">Tanggal masuk terlama</option>
              <option value="newest">Tanggal masuk terbaru</option>
            </select>
          </label>
          <div className="staff-filter-field">
            <span>Rentang Tanggal</span>
            <div className="staff-date-range">
              <label htmlFor="staff-date-from"><span className="staff-visually-hidden">Tanggal mulai</span><input id="staff-date-from" type="date" value={fromDate} onChange={(event) => { setFromDate(event.target.value); setPage(1) }} /></label>
              <span className="staff-date-separator">s.d.</span>
              <label htmlFor="staff-date-to"><span className="staff-visually-hidden">Tanggal akhir</span><input id="staff-date-to" type="date" value={toDate} onChange={(event) => { setToDate(event.target.value); setPage(1) }} /></label>
              <CalendarDays size={15} aria-hidden="true" />
            </div>
          </div>
        </div>

        {filterAktif && <button type="button" className="staff-clear-filters" onClick={resetFilters}>Atur ulang filter</button>}
      </section>

      <div className="staff-status-tabs" role="tablist" aria-label="Filter tab status">
        {Object.keys(TABS).map((tab) => (
          <button type="button" role="tab" aria-selected={activeTab === tab} className={activeTab === tab ? 'active' : ''} key={tab} onClick={() => { setActiveTab(tab); setPage(1) }}>
            {tab}<span className={`staff-tab-jumlah${tab === 'Perlu Diverifikasi' && jumlahTab[tab] > 0 ? ' perhatian' : ''}`}>{jumlahTab[tab]}</span>
          </button>
        ))}
      </div>

      <section className="staff-panel staff-all-submissions">
        <div className="staff-panel-heading">
          <h2>{activeTab === 'Semua' ? 'Seluruh Pengajuan' : activeTab} · {filteredSubmissions.length}</h2>
        </div>
        {pengajuan.status === 'memuat' && <div className="staff-access-message" role="status"><RefreshCw size={15} /> Memuat pengajuan...</div>}
        {pengajuan.status === 'galat' && <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{pengajuan.pesan}</span></div>}
        <div className="staff-table-wrap">
          <table className="staff-submission-table staff-all-submissions-table">
            <thead><tr>
              <th>Nomor Pengajuan</th><th>Mahasiswa / NIM</th><th>Jenis Surat</th><th>Tanggal Masuk</th><th>Status</th><th>Aksi</th>
            </tr></thead>
            <tbody>
              {visibleSubmissions.map((submission) => (
                <tr key={submission.id}>
                  <td>{submission.no}</td>
                  <td><strong>{submission.name}</strong><span>{submission.nim}</span></td>
                  <td>{submission.service}</td>
                  <td>{submission.date}</td>
                  <td><span className={`staff-submission-status status-${submission.kelas}`}>{submission.statusKode === 'diajukan' && <Send size={11} />}{submission.status}</span></td>
                  <td>{submission.statusKode === 'diajukan'
                    ? <button type="button" className="staff-aksi utama" onClick={() => onReview(submission)}><ClipboardCheck size={13} /> Periksa</button>
                    : <button type="button" className="staff-aksi" onClick={() => onReview(submission)}><Eye size={13} /> Lihat</button>}</td>
                </tr>
              ))}
              {pengajuan.status === 'siap' && visibleSubmissions.length === 0 && <tr><td className="staff-empty-results" colSpan="6">{rows.length === 0 ? 'Belum ada pengajuan masuk.' : 'Tidak ada pengajuan yang cocok dengan filter ini.'}</td></tr>}
            </tbody>
          </table>
        </div>
        <div className="staff-pagination">
          <span>Menampilkan {filteredSubmissions.length ? (currentPage - 1) * PAGE_SIZE + 1 : 0}–{Math.min(currentPage * PAGE_SIZE, filteredSubmissions.length)} dari {filteredSubmissions.length} data</span>
          <div>
            <button type="button" aria-label="Halaman sebelumnya" disabled={currentPage === 1} onClick={() => setPage((current) => current - 1)}><ChevronLeft size={15} /></button>
            {Array.from({ length: pageCount }, (_, index) => index + 1).map((pageNumber) => (
              <button type="button" className={currentPage === pageNumber ? 'current' : ''} aria-current={currentPage === pageNumber ? 'page' : undefined} key={pageNumber} onClick={() => setPage(pageNumber)}>{pageNumber}</button>
            ))}
            <button type="button" aria-label="Halaman selanjutnya" disabled={currentPage === pageCount} onClick={() => setPage((current) => current + 1)}><ChevronRight size={15} /></button>
          </div>
        </div>
      </section>
    </>
  )
}
