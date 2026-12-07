import { AlertCircle, AlertTriangle, Check, CheckCircle2, ChevronRight, ClipboardCheck, FilePen, Inbox, RotateCcw, Undo2 } from 'lucide-react'
import { useDataServer } from '../../hooks/useDataServer.js'
import { aktivitasStafRequest } from '../../services/api.js'
import { formatWaktu, hariSejak, keBarisStaf, tanggalIso } from '../../utils/statusPengajuan.js'

const JUMLAH_ANTREAN = 5
const BATAS_TUNGGU_HARI = 2

// "baru saja", "12 menit lalu", "3 jam lalu"; lebih dari sehari memakai tanggal dan jam.
const waktuRelatif = (nilai) => {
  const menit = Math.floor((Date.now() - new Date(nilai).getTime()) / 60000)
  if (Number.isNaN(menit)) return '-'
  if (menit < 1) return 'baru saja'
  if (menit < 60) return `${menit} menit lalu`
  if (menit < 24 * 60) return `${Math.floor(menit / 60)} jam lalu`
  return formatWaktu(nilai)
}

const hariIni = () => new Date().toDateString()
const bulanIni = (nilai) => {
  const tanggal = new Date(nilai)
  const sekarang = new Date()
  return tanggal.getFullYear() === sekarang.getFullYear() && tanggal.getMonth() === sekarang.getMonth()
}

// Beranda staf. Judul dan breadcrumb-nya dirender oleh StafPortal.
// pengajuan = { status, data, pesan } dari StafPortal (GET /api/pengajuan).
// Aktivitas Terbaru = perpindahan status pengajuan terakhir dari server (GET /api/pengajuan/aktivitas).
// onOpenPage(label) = pindah ke menu staf (StafPortal openPage); kartu ringkasan membuka halaman terkait.
export function BerandaStafPage({ pengajuan, onReview, onOpenPage }) {
  const [aktivitas] = useDataServer(aktivitasStafRequest)
  const rows = pengajuan.data.map((item) => ({ ...keBarisStaf(item), updatedAt: item.updated_at }))
  const siap = pengajuan.status === 'siap'
  const hitung = (cek) => (siap ? rows.filter(cek).length : '-')
  // Antrean: pengajuan berstatus Diajukan, yang paling lama menunggu lebih dulu.
  const antrean = rows
    .filter((row) => row.statusKode === 'diajukan')
    .sort((a, b) => new Date(a.createdAt) - new Date(b.createdAt))
  const perLayanan = Object.entries(rows.filter((row) => bulanIni(row.createdAt)).reduce((acc, row) => ({ ...acc, [row.service]: (acc[row.service] || 0) + 1 }), {}))
    .sort((a, b) => b[1] - a[1])
  const totalBulanIni = perLayanan.reduce((jumlah, [, nilai]) => jumlah + nilai, 0)
  const lewatBatas = antrean.filter((row) => hariSejak(row.createdAt) > BATAS_TUNGGU_HARI).length

  // Kartu ringkasan: menu tujuan saat diklik, beserta filter awal halaman tujuan agar isinya sama dengan
  // angka di kartu. Kartu yang perlu ditindaklanjuti staf (Perlu Diverifikasi) disorot.
  const tanggalHariIni = tanggalIso(new Date())
  const awalBulan = `${tanggalHariIni.slice(0, 7)}-01`
  const KARTU = [
    { judul: 'Perlu Diverifikasi', Ikon: ClipboardCheck, nilai: hitung((row) => row.statusKode === 'diajukan'), ket: 'Menunggu pemeriksaan', kecil: siap ? (lewatBatas ? `${lewatBatas} menunggu lebih dari ${BATAS_TUNGGU_HARI} hari` : 'Tidak ada yang terlambat') : '-', ke: 'Daftar Pengajuan', filter: { tab: 'Perlu Diverifikasi' }, sorot: true, perhatian: lewatBatas > 0 },
    // Draf Surat hanya berisi pengajuan berstatus diverifikasi, jadi tidak perlu filter.
    { judul: 'Sudah Diverifikasi', Ikon: FilePen, nilai: hitung((row) => row.statusKode === 'diverifikasi'), ket: 'Siap disusun drafnya', kecil: 'Buka Draf Surat', ke: 'Draf Surat' },
    { judul: 'Perlu Perbaikan', Ikon: RotateCcw, nilai: hitung((row) => row.statusKode === 'perlu_perbaikan'), ket: 'Menunggu mahasiswa', kecil: 'Dokumen perlu dilengkapi', ke: 'Daftar Pengajuan', filter: { tab: 'Perlu Perbaikan' } },
    { judul: 'Pengajuan Baru', Ikon: Inbox, nilai: hitung((row) => new Date(row.createdAt).toDateString() === hariIni()), ket: 'Masuk hari ini', kecil: 'Semua status', ke: 'Daftar Pengajuan', filter: { tab: 'Semua', dari: tanggalHariIni, sampai: tanggalHariIni } },
    { judul: 'Selesai Bulan Ini', Ikon: CheckCircle2, nilai: hitung((row) => row.statusKode === 'disetujui' && bulanIni(row.updatedAt)), ket: 'Surat telah terbit', kecil: 'Buka Arsip Surat', ke: 'Arsip Surat', filter: { dari: awalBulan, sampai: tanggalHariIni } },
  ]

  return (
    <>
      {pengajuan.status === 'galat' && <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{pengajuan.pesan}</span></div>}
      <section className="staff-stats-grid" aria-label="Ringkasan layanan">
        {KARTU.map(({ judul, Ikon, nilai, ket, kecil, ke, filter, sorot, perhatian }) => (
          <button type="button" key={judul} className={`staff-stat-card staff-stat-klik${sorot ? ' featured' : ''}`} onClick={() => onOpenPage?.(ke, filter)} aria-label={`${judul}: ${nilai}. Buka ${ke}`}>
            <span className="staff-stat-judul">{judul}<i><Ikon size={15} /></i></span>
            <strong>{nilai}</strong>
            <b>{ket}</b>
            <small className={perhatian ? 'perhatian' : ''}>{kecil}</small>
          </button>
        ))}
      </section>

      <section className="staff-panel staff-queue-panel" id="staff-queue">
        <div className="staff-panel-heading">
          <div><h2>Antrean Pengajuan</h2><p>{JUMLAH_ANTREAN} pengajuan terlama yang belum diperiksa. Dahulukan yang menunggu lebih dari {BATAS_TUNGGU_HARI} hari.</p></div>
          <button type="button" className="staff-aksi" onClick={() => onOpenPage?.('Daftar Pengajuan')}>Lihat semua <ChevronRight size={13} /></button>
        </div>
        <div className="staff-table-wrap">
          <table className="staff-submission-table staff-antrean-table">
            <thead><tr><th>Nomor Pengajuan</th><th>Mahasiswa / NIM</th><th>Jenis Surat</th><th>Tanggal Masuk</th><th>Lama Menunggu</th><th>Aksi</th></tr></thead>
            <tbody>
              {antrean.slice(0, JUMLAH_ANTREAN).map((row) => {
                const hari = hariSejak(row.createdAt)
                const lewat = hari > BATAS_TUNGGU_HARI
                return (
                  <tr key={row.id}>
                    <td>{row.no}</td>
                    <td><strong>{row.name}</strong><span>{row.nim}</span></td>
                    <td>{row.service}</td>
                    <td>{row.date}</td>
                    <td><span className={`staff-tunggu${lewat ? ' lewat' : ''}`}>{lewat && <AlertTriangle size={11} />}{hari === 0 ? 'Hari ini' : `${hari} hari`}</span></td>
                    <td><button type="button" className="staff-aksi utama" onClick={() => onReview(row)}><ClipboardCheck size={13} /> Periksa</button></td>
                  </tr>
                )
              })}
              {siap && antrean.length === 0 && <tr><td className="staff-empty-results" colSpan="6">Tidak ada pengajuan yang menunggu pemeriksaan.</td></tr>}
              {pengajuan.status === 'memuat' && <tr><td className="staff-empty-results" colSpan="6">Memuat antrean...</td></tr>}
            </tbody>
          </table>
        </div>
      </section>

      <div className="staff-lower-grid">
        <section className="staff-panel staff-activity-panel">
          <h2>Aktivitas Terbaru</h2>
          {aktivitas.status === 'galat' && <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{aktivitas.pesan}</span></div>}
          {/* Aktivitas yang perlu diperhatikan (perbaikan, penolakan, draf dikembalikan) diberi ikon dan warna berbeda. */}
          <div className="staff-activity-list">{aktivitas.data.map((item) => (
            <article className="staff-activity-item" key={item.id}>
              <span className={`staff-activity-check${item.perhatian ? ' perhatian' : ''}`}>{item.perhatian ? <Undo2 size={13} /> : <Check size={14} />}</span>
              <div><strong>{item.judul}</strong><p>{item.keterangan}</p><small>{waktuRelatif(item.waktu)}</small></div>
            </article>
          ))}</div>
          {aktivitas.status === 'memuat' && <p className="staff-chart-caption">Memuat aktivitas...</p>}
          {aktivitas.status === 'siap' && aktivitas.data.length === 0 && <p className="staff-chart-caption">Belum ada aktivitas pengajuan.</p>}
        </section>
        <section className="staff-panel staff-services-panel">
          <h2>Pengajuan per Jenis Layanan <span>(bulan ini)</span></h2>
          <div className="staff-service-chart">{perLayanan.map(([name, value], index) => (
            <div className="staff-service-row" key={name}>
              <span>{name}</span><div className="staff-service-track"><i className={index === 0 ? 'primary' : ''} style={{ width: `${(value / perLayanan[0][1]) * 100}%` }} /></div><strong>{value}</strong>
            </div>
          ))}</div>
          <p className="staff-chart-caption">{totalBulanIni} pengajuan bulan ini</p>
        </section>
      </div>
    </>
  )
}
