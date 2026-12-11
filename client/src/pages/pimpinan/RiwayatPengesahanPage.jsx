import { useState } from 'react'
import { AlertCircle, ClipboardCheck, Eye, PenLine, Search, Undo2 } from 'lucide-react'
import { useDataServer } from '../../hooks/useDataServer.js'
import { riwayatParafRequest } from '../../services/api.js'
import { formatWaktu, statusStaf } from '../../utils/statusPengajuan.js'

const KEPUTUSAN = {
  approved: { label: 'Disetujui', kelas: 'selesai' }, // paraf, tanda tangan, atau Mengetahui
  returned: { label: 'Dikembalikan', kelas: 'perlu-perbaikan' },
  rejected: { label: 'Ditolak', kelas: 'ditolak' },
}

// Riwayat Persetujuan (#89): statistik dan daftar surat yang sudah diparaf, disetujui, dikembalikan, atau
// ditolak pimpinan yang login.
export function RiwayatPengesahanPage({ onPeriksa }) {
  const [riwayat] = useDataServer(riwayatParafRequest, { statistik: { total: 0, diparaf: 0, dikembalikan: 0, ditolak: 0 }, riwayat: [] })
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('')
  const { statistik } = riwayat.data
  const rows = riwayat.data.riwayat
    .filter((r) => !filter || r.keputusan === filter)
    .filter((r) => `${r.no_referensi} ${r.mahasiswa.nama} ${r.mahasiswa.nim} ${r.nama_layanan}`.toLowerCase().includes(search.trim().toLowerCase()))
  const angka = (nilai) => (riwayat.status === 'siap' ? nilai : '-')

  return (
    <>
      <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Riwayat Persetujuan</div>
      <div className="staff-dashboard-heading"><h1>Riwayat Persetujuan</h1><p>Surat yang sudah Anda paraf, setujui, kembalikan, atau tolak.</p></div>
      {riwayat.status === 'galat' && <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{riwayat.pesan}</span></div>}

      <section className="staff-stats-grid pimpinan-stats" aria-label="Statistik persetujuan">
        <article className="staff-stat-card featured"><span className="staff-stat-judul">Total Diperiksa<i><ClipboardCheck size={15} /></i></span><strong>{angka(statistik.total)}</strong><b>Semua keputusan</b><small>Sejak awal</small></article>
        <article className="staff-stat-card"><span className="staff-stat-judul">Disetujui<i><PenLine size={15} /></i></span><strong>{angka(statistik.diparaf)}</strong><b>Diparaf atau diterbitkan</b><small>{statistik.ditolak ? `${statistik.ditolak} ditolak` : 'Termasuk Mengetahui'}</small></article>
        <article className="staff-stat-card"><span className="staff-stat-judul">Dikembalikan<i><Undo2 size={15} /></i></span><strong>{angka(statistik.dikembalikan)}</strong><b>Untuk direvisi</b><small>Ke Staf Akademik</small></article>
      </section>

      <section className="staff-panel staff-queue-panel">
        <div className="staff-panel-heading"><div><h2>Daftar Keputusan · {rows.length}</h2><p>Status sekarang menunjukkan posisi pengajuan saat ini.</p></div></div>
        <div className="pimpinan-filter">
          <span className="staff-search-control"><input type="search" aria-label="Cari riwayat" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nomor pengajuan, nama, atau NIM" /><Search size={16} /></span>
          <select aria-label="Filter keputusan" value={filter} onChange={(event) => setFilter(event.target.value)}>
            <option value="">Semua keputusan</option>
            <option value="approved">Disetujui</option>
            <option value="returned">Dikembalikan</option>
            <option value="rejected">Ditolak</option>
          </select>
        </div>
        <div className="staff-table-wrap">
          <table className="staff-submission-table">
            <thead><tr><th>Waktu Keputusan</th><th>Mahasiswa / NIM</th><th>Pengajuan</th><th>Keputusan</th><th>Status Sekarang</th><th>Aksi</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>{formatWaktu(r.created_at)}</td>
                  <td><strong>{r.mahasiswa.nama}</strong><span>{r.mahasiswa.nim}</span></td>
                  <td>{r.no_referensi}<small className="pimpinan-sub">{r.nama_layanan}</small></td>
                  <td><span className={`staff-submission-status status-${KEPUTUSAN[r.keputusan]?.kelas}`}>{KEPUTUSAN[r.keputusan]?.label || r.keputusan}</span>{r.sebagai && <small className="pimpinan-sub">sebagai Plh. {r.sebagai.label}</small>}{r.catatan && <small className="pimpinan-sub">{r.catatan}</small>}</td>
                  <td>{statusStaf(r.status_pengajuan).label}</td>
                  <td><button type="button" className="staff-aksi" onClick={() => onPeriksa(r.pengajuan_id)}><Eye size={13} /> Lihat</button></td>
                </tr>
              ))}
              {riwayat.status === 'memuat' && <tr><td className="staff-empty-results" colSpan="6">Memuat riwayat...</td></tr>}
              {riwayat.status === 'siap' && rows.length === 0 && <tr><td className="staff-empty-results" colSpan="6">Belum ada riwayat persetujuan.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
