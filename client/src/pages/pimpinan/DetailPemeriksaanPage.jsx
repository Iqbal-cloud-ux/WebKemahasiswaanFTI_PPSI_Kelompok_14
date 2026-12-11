import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { AlertCircle, Check, ChevronLeft, Clock3, Eye, FileText, PenLine, Undo2, X } from 'lucide-react'
import { PdfSematan } from '../../components/PdfSematan.jsx'
import { PengaturPosisiQr } from '../../components/PengaturPosisiQr.jsx'
import { PratinjauBerkas } from '../../components/PratinjauBerkas.jsx'
import { bacaHasil, detailParafRequest, kembalikanParafRequest, pdfDrafRequest, pratinjauQrParafRequest, setujuiParafRequest, tolakParafRequest } from '../../services/api.js'
import { NAMA_PEJABAT, STATUS_TUNGGU, TINDAKAN, formatTanggal, formatWaktu, namaPelaku, statusStaf } from '../../utils/statusPengajuan.js'
import { teksSemester } from '../../utils/semester.js'
import { tandaiSalah } from '../../utils/validasiForm.js'

// Rantai bawaan bila server tidak mengirim rantai surat (alur lama: paraf Kepala Kantor, paraf Wakil Dekan I, Dekan).
const RANTAI_LAMA = ['kakor', 'wadek1', 'dekan']
const KEPUTUSAN = { approved: 'Disetujui', returned: 'Dikembalikan', rejected: 'Ditolak' }
const PERMINTAAN = { kembalikan: kembalikanParafRequest, tolak: tolakParafRequest }

// Tindakan satu peran pada surat dengan rantai tertentu (sama dengan server: utils/rantaiPersetujuan.js).
const tindakanPeran = (rantai, peran, jenisTtd) => {
  if (rantai[rantai.length - 1] !== peran) return 'paraf'
  return jenisTtd === 'mengetahui' ? 'mengetahui' : 'tanda_tangan'
}

// Detail Pemeriksaan Surat (#89): PDF draf langsung di kiri; di kanan kotak tindakan, ringkasan pengajuan, dan
// rantai persetujuan surat. Pemaraf: Setujui dan Paraf atau Kembalikan. Penandatangan: Setujui (atau Mengetahui)
// sehingga surat terbit, Kembalikan, atau Tolak (docs/alur-status.md). Tata letaknya sama dengan Tinjau Surat Dekan.
// peranDb = users.role yang login (kasi, kakor, wadek1, wadek2, atau staf). Bila surat menunggu jabatan yang sedang
// didelegasikan kepada akun ini, server mengirim sebagai = { peran, label } dan halaman bertindak sebagai Plh. jabatan itu.
export function DetailPemeriksaanPage({ peranLabel: labelAkun, peranDb: peranAkun, onKembali }) {
  const { id } = useParams()
  const [detail, setDetail] = useState({ status: 'memuat', data: null, pesan: '' })
  const [catatan, setCatatan] = useState('')
  const [konfirmasi, setKonfirmasi] = useState(null) // 'setujui' | 'kembalikan' | 'tolak'
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [pratinjau, setPratinjau] = useState(null)
  const tutupPratinjau = useCallback(() => setPratinjau(null), [])
  const muatPdf = useCallback(() => pdfDrafRequest(id), [id])
  const muatPratinjauQr = useCallback((posisi) => pratinjauQrParafRequest(id, posisi), [id])
  const [posisiQr, setPosisiQr] = useState(null) // posisi QR pilihan penandatangan; null = posisi bawaan

  useEffect(() => {
    let aktif = true
    detailParafRequest(id)
      .then(bacaHasil)
      .then((data) => { if (aktif) setDetail({ status: 'siap', data, pesan: '' }) })
      .catch((galat) => { if (aktif) setDetail({ status: 'galat', data: null, pesan: galat.message }) })
    return () => { aktif = false }
  }, [id])

  const heading = (
    <div className="staff-review-heading">
      <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Detail Pemeriksaan Surat</div>
      <h1>Detail Pemeriksaan Surat</h1>
      <div className="staff-review-meta">
        {detail.data && <><strong>{detail.data.pengajuan.no_referensi}</strong><span className={`staff-submission-status status-${statusStaf(detail.data.pengajuan.status).kelas}`}>{statusStaf(detail.data.pengajuan.status).label}</span></>}
        <button type="button" onClick={() => onKembali()}><ChevronLeft size={14} /> Kembali</button>
      </div>
    </div>
  )

  if (detail.status !== 'siap') {
    return <>{heading}{detail.status === 'memuat'
      ? <div className="staff-access-message" role="status"><span className="staff-spinner" /> Memuat draf...</div>
      : <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{detail.pesan}</span></div>}</>
  }

  const { pengajuan, berkas, persetujuan, persetujuan_surat: suratInfo, sebagai } = detail.data
  const peranDb = sebagai?.peran || peranAkun
  const peranLabel = sebagai ? `Plh. ${sebagai.label}` : labelAkun
  const rantai = suratInfo?.rantai?.length ? suratInfo.rantai : RANTAI_LAMA
  const jenisTtd = suratInfo?.jenis_ttd || 'menandatangani'
  const tindakanSaya = tindakanPeran(rantai, peranDb, jenisTtd)
  const sayaPenandatangan = tindakanSaya !== 'paraf'
  const giliranSaya = pengajuan.status === STATUS_TUNGGU[peranDb]
  const urutanStatus = [...rantai.map((peran) => STATUS_TUNGGU[peran]), 'disetujui']
  const posisi = urutanStatus.indexOf(pengajuan.status)
  const berikutnya = rantai[rantai.indexOf(peranDb) + 1]
  const tindakanTerakhir = (role) => [...persetujuan].reverse().find((p) => p.role_pimpinan === role && p.status === 'approved')

  const buka = (jenis) => {
    setError('')
    if (jenis !== 'setujui' && !catatan.trim()) return tandaiSalah(document.getElementById('catatan-paraf'))
    setKonfirmasi(jenis)
  }

  const kirim = async () => {
    setSending(true)
    setError('')
    try {
      const hasil = await bacaHasil(await (konfirmasi === 'setujui'
        ? setujuiParafRequest(pengajuan.id, catatan.trim(), sayaPenandatangan ? posisiQr : null)
        : PERMINTAAN[konfirmasi](pengajuan.id, catatan.trim())))
      if (konfirmasi === 'kembalikan') onKembali(`Draf ${hasil.no_referensi} dikembalikan ke Staf Akademik untuk direvisi.`)
      else if (konfirmasi === 'tolak') onKembali(`Pengajuan ${hasil.no_referensi} ditolak.`)
      else if (hasil.tindakan === 'terbit') onKembali(`Surat ${hasil.no_referensi} sudah Anda ${tindakanSaya === 'mengetahui' ? 'ketahui' : 'setujui'} dan berhasil terbit${hasil.no_surat ? ` dengan nomor ${hasil.no_surat}` : ''}.`)
      else onKembali(`Draf ${hasil.no_referensi} sudah Anda paraf dan diteruskan ke tahap berikutnya (${statusStaf(hasil.status).label}).`)
    } catch (galat) {
      setError(galat.message)
      setKonfirmasi(null)
      setSending(false)
    }
  }

  const judulKonfirmasi = {
    setujui: sayaPenandatangan ? `${TINDAKAN[tindakanSaya].tombol} surat ini?` : 'Setujui dan paraf draf ini?',
    kembalikan: 'Kembalikan draf ke Staf Akademik?',
    tolak: 'Tolak pengajuan ini?',
  }
  const isiKonfirmasi = {
    setujui: sayaPenandatangan
      ? <>Surat {pengajuan.no_referensi} akan terbit dengan persetujuan elektronik beserta kode verifikasi atas jabatan <strong>{peranLabel}</strong>. Nomor surat, kode QR, dan sidik jari SHA-256 dibuat otomatis, dan tindakan ini tidak dapat dibatalkan.</>
      : <>Paraf Anda sebagai <strong>{peranLabel}</strong> akan tercatat dan draf {pengajuan.no_referensi} diteruskan ke {NAMA_PEJABAT[berikutnya] || 'tahap berikutnya'}.</>,
    kembalikan: <>Draf {pengajuan.no_referensi} akan dikembalikan dengan catatan: “{catatan.trim()}”.</>,
    tolak: <>Pengajuan {pengajuan.no_referensi} akan ditolak dengan alasan: “{catatan.trim()}”. Penolakan bersifat akhir dan mahasiswa mendapat notifikasi.</>,
  }

  return (
    <>
      {heading}
      {!giliranSaya && <div className="staff-notice info" role="status"><span>Surat ini tidak sedang menunggu tindakan {peranLabel} ({statusStaf(pengajuan.status).label}). Halaman ini hanya untuk dibaca.</span></div>}
      {error && <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{error}</span><button type="button" className="pimpinan-tutup" onClick={() => setError('')} aria-label="Tutup pesan"><X size={15} /></button></div>}

      <div className="staff-review-layout pimpinan-review-layout">
        <div className="staff-review-main">
          <section className="staff-panel pimpinan-pdf-panel">
            <h2>Pratinjau Draf Surat</h2>
            <PdfSematan muat={muatPdf} judul="Pratinjau draf surat" />
          </section>
          {giliranSaya && sayaPenandatangan && <PengaturPosisiQr muatPratinjau={muatPratinjauQr} wajib={Boolean(suratInfo?.formulir)} onUbah={setPosisiQr} />}
        </div>

        <aside className="staff-review-aside">
          {giliranSaya && (
            <section className="staff-panel pimpinan-keputusan pimpinan-keputusan-samping">
              <h2>{TINDAKAN[tindakanSaya].label} {peranLabel}</h2>
              <label htmlFor="catatan-paraf">Catatan (wajib bila mengembalikan{sayaPenandatangan ? ' atau menolak' : ''}; opsional saat menyetujui)</label>
              <textarea id="catatan-paraf" maxLength={1000} value={catatan} onChange={(event) => setCatatan(event.target.value)} placeholder="Contoh: perbaiki penulisan keperluan pada paragraf kedua." />
              <p>{sayaPenandatangan
                ? `Anda penandatangan surat ini${tindakanSaya === 'mengetahui' ? ' (Mengetahui)' : ''}. Setelah disetujui, surat langsung terbit.`
                : `Anda memaraf surat ini sebelum diteruskan ke ${NAMA_PEJABAT[berikutnya] || 'tahap berikutnya'}.`}</p>
              <div className={`pimpinan-keputusan-tombol${sayaPenandatangan ? '' : ' dua'}`}>
                <button type="button" className="staff-review-verify" disabled={sending} onClick={() => buka('setujui')}><PenLine size={13} /> {TINDAKAN[tindakanSaya].tombol}</button>
                <button type="button" className="staff-review-correction" disabled={sending} onClick={() => buka('kembalikan')}><Undo2 size={13} /> Kembalikan</button>
                {sayaPenandatangan && <button type="button" className="staff-review-reject" disabled={sending} onClick={() => buka('tolak')}><X size={13} /> Tolak</button>}
              </div>
            </section>
          )}

          <section className="staff-panel staff-review-applicant">
            <h2>Ringkasan Pengajuan</h2>
            <div className="staff-review-applicant-grid">
              <dl>
                <div><dt>Mahasiswa</dt><dd>{pengajuan.mahasiswa.nama}</dd></div>
                <div><dt>NIM</dt><dd>{pengajuan.mahasiswa.nim}</dd></div>
                <div><dt>Program Studi</dt><dd>{pengajuan.mahasiswa.prodi || '-'}</dd></div>
                <div><dt>Semester</dt><dd>{teksSemester(pengajuan.mahasiswa.angkatan)}</dd></div>
                <div><dt>Layanan</dt><dd>{pengajuan.layanan.nama_layanan}</dd></div>
                <div><dt>Keperluan</dt><dd>{pengajuan.keperluan}</dd></div>
                <div><dt>Tanggal Pengajuan</dt><dd>{formatTanggal(pengajuan.created_at)}</dd></div>
              </dl>
            </div>
            {berkas.length > 0 && (
              <ul className="pimpinan-berkas">
                {berkas.map((b) => <li key={b.id}><FileText size={13} /><span>{b.nama_syarat}</span><button type="button" onClick={() => setPratinjau(b)} aria-label={`Lihat ${b.nama_syarat}`}><Eye size={13} /></button></li>)}
              </ul>
            )}
          </section>

          <section className="staff-panel staff-review-timeline">
            <h2>Alur Persetujuan Surat</h2>
            <ol>
              <li className="done"><span><Check size={11} /></span><div><strong>Staf Akademik</strong><p>Draf disusun dan diteruskan.</p></div></li>
              {rantai.map((peran, index) => {
                const selesai = posisi > index
                const sekarang = posisi === index
                const jejak = selesai ? tindakanTerakhir(peran) : null
                const tindakan = TINDAKAN[tindakanPeran(rantai, peran, jenisTtd)].label
                return (
                  <li className={selesai ? 'done' : sekarang ? 'current' : ''} key={peran}>
                    <span>{selesai ? <Check size={11} /> : sekarang ? <Clock3 size={11} /> : null}</span>
                    <div>
                      <strong>{NAMA_PEJABAT[peran]} · {tindakan}</strong>
                      <p>{selesai ? `Selesai${jejak ? ` oleh ${namaPelaku(jejak)}` : ''}.` : sekarang ? 'Sedang memeriksa.' : 'Belum sampai tahap ini.'}</p>
                      {jejak && <small>{formatWaktu(jejak.created_at)}</small>}
                    </div>
                  </li>
                )
              })}
            </ol>
            {persetujuan.length > 0 && (
              <details className="pimpinan-riwayat-paraf">
                <summary>Riwayat keputusan ({persetujuan.length})</summary>
                <ul>{persetujuan.map((p) => <li key={p.id}><strong>{namaPelaku(p)}</strong> · {KEPUTUSAN[p.status]} · {formatWaktu(p.created_at)}{p.catatan && <p>{p.catatan}</p>}</li>)}</ul>
              </details>
            )}
          </section>
        </aside>
      </div>

      {konfirmasi && (
        <div className="staff-editor-overlay">
          <section className="staff-config-delete pimpinan-konfirmasi" role="alertdialog" aria-modal="true" aria-labelledby="konfirmasi-judul">
            <span className={`staff-config-delete-icon${konfirmasi === 'setujui' ? ' setujui' : ''}`}>{konfirmasi === 'setujui' ? <PenLine size={17} /> : konfirmasi === 'kembalikan' ? <Undo2 size={17} /> : <X size={17} />}</span>
            <h2 id="konfirmasi-judul">{judulKonfirmasi[konfirmasi]}</h2>
            <p>{isiKonfirmasi[konfirmasi]}</p>
            <div className="staff-editor-actions">
              <button type="button" className="staff-editor-cancel" disabled={sending} onClick={() => setKonfirmasi(null)}><X size={13} /> Batal</button>
              <button type="button" className={konfirmasi === 'setujui' ? 'staff-editor-save' : 'staff-config-delete-confirm'} disabled={sending} onClick={kirim}>
                {sending ? 'Memproses...' : konfirmasi === 'setujui' ? (sayaPenandatangan ? 'Ya, Terbitkan' : 'Ya, Paraf') : konfirmasi === 'kembalikan' ? 'Ya, Kembalikan' : 'Ya, Tolak'}
              </button>
            </div>
          </section>
        </div>
      )}

      {pratinjau && <PratinjauBerkas berkas={pratinjau} onClose={tutupPratinjau} />}
    </>
  )
}
