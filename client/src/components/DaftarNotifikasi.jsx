import { formatWaktu } from '../utils/statusPengajuan.js'

// Isi lonceng notifikasi di bar atas staf dan pejabat (hooks/useNotifikasi.js).
// onBuka(notifikasi) dipanggil saat satu notifikasi diklik; yang belum dibaca ditandai dibaca lebih dulu.
export function DaftarNotifikasi({ notifikasi, onBuka, onBacaSemua }) {
  const { daftar, belumDibaca, baca } = notifikasi
  if (!daftar.length) return <p>Belum ada notifikasi.</p>
  return (
    <>
      {belumDibaca > 0 && <button type="button" className="staff-notification-baca-semua" onClick={onBacaSemua}>Tandai semua dibaca</button>}
      <div className="staff-notification-list">
        {daftar.slice(0, 10).map((item) => (
          <button
            type="button"
            key={item.id}
            className={`staff-notification-item${item.is_read ? '' : ' belum-dibaca'}`}
            onClick={() => { if (!item.is_read) baca(item.id); onBuka(item) }}
          >
            <b>{item.judul}</b>
            <small>{item.pesan}</small>
            <em>{formatWaktu(item.created_at)}</em>
          </button>
        ))}
      </div>
    </>
  )
}
