// Indikator progres unggah berkas (KNF-05.c). persen = null: belum mengirim (tidak tampil).
// Setelah 100%, berkas sudah sampai dan server sedang menyimpan pengajuan.
export function ProgresUnggah({ persen }) {
  if (persen === null || persen === undefined) return null
  const selesai = persen >= 100
  return (
    <div className="progres-unggah" role="status" aria-live="polite">
      <div className="progres-unggah-teks">
        <span>{selesai ? 'Berkas terkirim. Menyimpan pengajuan...' : 'Mengunggah berkas...'}</span>
        <strong>{persen}%</strong>
      </div>
      <div className="progres-unggah-jalur" role="progressbar" aria-label="Progres unggah berkas" aria-valuemin={0} aria-valuemax={100} aria-valuenow={persen}>
        <div className={`progres-unggah-isi${selesai ? ' menyimpan' : ''}`} style={{ width: `${persen}%` }} />
      </div>
      {!selesai && <small>Jangan tutup atau pindah halaman sampai selesai.</small>}
    </div>
  )
}
