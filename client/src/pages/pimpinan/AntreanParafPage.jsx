import { useState } from 'react'
import { AlertCircle, AlertTriangle, CheckCircle2, ClipboardCheck, Clock3, Search, X } from 'lucide-react'
import { useDataServer } from '../../hooks/useDataServer.js'
import { antreanParafRequest } from '../../services/api.js'
import { TINDAKAN, formatWaktu, hariSejak } from '../../utils/statusPengajuan.js'
import { usePesanOtomatis } from '../../hooks/usePesanOtomatis.js'

const BATAS_TUNGGU_HARI = 2

// Menunggu Persetujuan (#89): surat yang sedang dipegang peran yang login (GET /api/paraf/antrean).
// Kolom Tindakan menyebut apakah surat itu Anda paraf, tandatangani, atau ketahui (rantai persetujuan surat).
// Surat jabatan yang sedang didelegasikan kepada akun ini (migrasi 016) diberi tanda "Plh. <jabatan>".
// pesan = hasil keputusan terakhir dari halaman Detail Pemeriksaan.
export function AntreanParafPage({ peranLabel, onPeriksa, pesan }) {
  const [antrean] = useDataServer(antreanParafRequest)
  const [search, setSearch] = useState('')
  const [notice, setNotice] = useState(pesan || '')
  usePesanOtomatis(notice, () => setNotice(''))

  const rows = antrean.data.filter((d) => `${d.no_referensi} ${d.mahasiswa.nama} ${d.mahasiswa.nim} ${d.nama_layanan}`.toLowerCase().includes(search.trim().toLowerCase()))
  const lewat = antrean.data.filter((d) => hariSejak(d.masuk_tahap_at) > BATAS_TUNGGU_HARI).length
  const ditandatangani = antrean.data.filter((d) => d.tindakan !== 'paraf').length

  return (
    <>
      <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Menunggu Persetujuan</div>
      <div className="staff-dashboard-heading"><h1>Menunggu Persetujuan</h1><p>Periksa surat dari Staf Akademik, lalu paraf, setujui, atau kembalikan dengan catatan.</p></div>

      {notice && <div className="staff-notice success" role="status"><CheckCircle2 size={16} /><span>{notice}</span><button type="button" className="pimpinan-tutup" onClick={() => setNotice('')} aria-label="Tutup pesan"><X size={15} /></button></div>}
      {antrean.status === 'galat' && <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{antrean.pesan}</span></div>}

      <section className="staff-stats-grid pimpinan-stats" aria-label="Ringkasan antrean">
        <article className="staff-stat-card featured"><span className="staff-stat-judul">Menunggu Anda<i><ClipboardCheck size={15} /></i></span><strong>{antrean.status === 'siap' ? antrean.data.length : '-'}</strong><b>{peranLabel}</b><small>{antrean.status === 'siap' ? `${ditandatangani} untuk Anda tandatangani` : 'Surat di tahap Anda'}</small></article>
        <article className="staff-stat-card"><span className="staff-stat-judul">Menunggu &gt; {BATAS_TUNGGU_HARI} Hari<i><Clock3 size={15} /></i></span><strong>{antrean.status === 'siap' ? lewat : '-'}</strong><b>Perlu didahulukan</b><small>Sejak masuk tahap Anda</small></article>
      </section>

      <section className="staff-panel staff-queue-panel">
        <div className="staff-panel-heading">
          <div><h2>Antrean Surat · {rows.length}</h2><p>Surat yang paling lama menunggu ditampilkan lebih dulu.</p></div>
        </div>
        <label className="pimpinan-search" htmlFor="pimpinan-search">
          <span className="staff-visually-hidden">Cari surat</span>
          <span className="staff-search-control"><input id="pimpinan-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Cari nomor pengajuan, nama, atau NIM" /><Search size={16} /></span>
        </label>
        <div className="staff-table-wrap">
          <table className="staff-submission-table">
            <thead><tr><th>Nomor Pengajuan</th><th>Mahasiswa / NIM</th><th>Jenis Surat</th><th>Tindakan Anda</th><th>Masuk Tahap Anda</th><th>Lama Menunggu</th><th>Aksi</th></tr></thead>
            <tbody>
              {rows.map((d) => {
                const hari = hariSejak(d.masuk_tahap_at)
                return (
                  <tr key={d.pengajuan_id}>
                    <td>{d.no_referensi}</td>
                    <td><strong>{d.mahasiswa.nama}</strong><span>{d.mahasiswa.nim}</span></td>
                    <td>{d.nama_layanan}</td>
                    <td><span className={`staff-submission-status status-${d.tindakan === 'paraf' ? 'menunggu-persetujuan' : 'selesai'}`}>{TINDAKAN[d.tindakan]?.label || 'Paraf'}</span>{d.sebagai && <small className="pimpinan-sub">sebagai Plh. {d.sebagai.label}</small>}</td>
                    <td>{formatWaktu(d.masuk_tahap_at)}</td>
                    <td><span className={`staff-tunggu${hari > BATAS_TUNGGU_HARI ? ' lewat' : ''}`}>{hari > BATAS_TUNGGU_HARI && <AlertTriangle size={11} />}{hari === 0 ? 'Hari ini' : `${hari} hari`}</span></td>
                    <td><button type="button" className="staff-aksi utama" onClick={() => onPeriksa(d.pengajuan_id)}><ClipboardCheck size={13} /> Periksa</button></td>
                  </tr>
                )
              })}
              {antrean.status === 'memuat' && <tr><td className="staff-empty-results" colSpan="7">Memuat antrean...</td></tr>}
              {antrean.status === 'siap' && rows.length === 0 && <tr><td className="staff-empty-results" colSpan="7">{antrean.data.length === 0 ? 'Tidak ada surat yang menunggu persetujuan Anda.' : 'Tidak ada surat yang cocok dengan pencarian.'}</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
    </>
  )
}
