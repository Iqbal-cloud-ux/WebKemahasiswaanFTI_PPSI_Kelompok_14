export const STATUS_MAHASISWA = {
  diajukan: { label: 'Diajukan', tone: 'blue' },
  perlu_perbaikan: { label: 'Perlu Perbaikan', tone: 'orange' },
  diverifikasi: { label: 'Diverifikasi', tone: 'teal' },
  pending_kasi: { label: 'Menunggu Persetujuan', tone: 'amber' },
  pending_kakor: { label: 'Menunggu Persetujuan', tone: 'amber' },
  pending_wadek1: { label: 'Menunggu Persetujuan', tone: 'amber' },
  pending_wadek2: { label: 'Menunggu Persetujuan', tone: 'amber' },
  pending_dekan: { label: 'Menunggu Persetujuan', tone: 'amber' },
  disetujui: { label: 'Selesai', tone: 'green' },
  ditolak: { label: 'Ditolak', tone: 'red' },
}

export const statusMahasiswa = (status) => STATUS_MAHASISWA[status] || { label: status, tone: 'blue' }

export const toneDariLabel = (label) => Object.values(STATUS_MAHASISWA).find((item) => item.label === label)?.tone || 'blue'

export const STATUS_STAF = {
  diajukan: { label: 'Diajukan', kelas: 'diajukan' },
  perlu_perbaikan: { label: 'Perlu Perbaikan', kelas: 'perlu-perbaikan' },
  diverifikasi: { label: 'Diverifikasi', kelas: 'diverifikasi' },
  pending_kasi: { label: 'Menunggu Kepala Seksi Umum & Akademik', kelas: 'menunggu-persetujuan' },
  pending_kakor: { label: 'Menunggu Kepala Kantor', kelas: 'menunggu-persetujuan' },
  pending_wadek1: { label: 'Menunggu Wakil Dekan I', kelas: 'menunggu-persetujuan' },
  pending_wadek2: { label: 'Menunggu Wakil Dekan II', kelas: 'menunggu-persetujuan' },
  pending_dekan: { label: 'Menunggu Dekan', kelas: 'menunggu-persetujuan' },
  disetujui: { label: 'Selesai', kelas: 'selesai' },
  ditolak: { label: 'Ditolak', kelas: 'ditolak' },
}

export const statusStaf = (status) => STATUS_STAF[status] || { label: status, kelas: 'diajukan' }

export const NAMA_PEJABAT = { kasi: 'Kepala Seksi Umum & Akademik', kakor: 'Kepala Kantor', wadek1: 'Wakil Dekan I', wadek2: 'Wakil Dekan II', dekan: 'Dekan' }
export const STATUS_TUNGGU = { kasi: 'pending_kasi', kakor: 'pending_kakor', wadek1: 'pending_wadek1', wadek2: 'pending_wadek2', dekan: 'pending_dekan' }

export const namaPelaku = (p) => (p?.delegasi_id ? `${p.pimpinan_nama} (Plh. ${NAMA_PEJABAT[p.role_pimpinan] || p.role_pimpinan})` : p?.pimpinan_nama)

export const TINDAKAN = {
  paraf: { label: 'Paraf', tombol: 'Setujui dan Paraf' },
  tanda_tangan: { label: 'Tanda Tangan', tombol: 'Setujui dan Terbitkan' },
  mengetahui: { label: 'Mengetahui', tombol: 'Mengetahui dan Terbitkan' },
}

export const hariSejak = (nilai) => {
  const tanggal = new Date(nilai)
  if (Number.isNaN(tanggal.getTime())) return 0
  return Math.max(0, Math.floor((Date.now() - tanggal.getTime()) / (24 * 60 * 60 * 1000)))
}

export const formatWaktu = (nilai) => {
  const tanggal = new Date(nilai)
  return Number.isNaN(tanggal.getTime())
    ? '-'
    : tanggal.toLocaleString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

export const sedangDiproses = (status) => !['perlu_perbaikan', 'disetujui', 'ditolak'].includes(status)

export const formatTanggal = (nilai) => {
  const tanggal = new Date(nilai)
  return Number.isNaN(tanggal.getTime())
    ? '-'
    : tanggal.toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' })
}

export const tanggalIso = (nilai) => {
  const tanggal = new Date(nilai)
  if (Number.isNaN(tanggal.getTime())) return ''
  const dua = (angka) => String(angka).padStart(2, '0')
  return `${tanggal.getFullYear()}-${dua(tanggal.getMonth() + 1)}-${dua(tanggal.getDate())}`
}

export const keBarisStaf = (item) => ({
  id: item.id,
  no: item.no_referensi,
  name: item.mahasiswa.nama,
  nim: item.mahasiswa.nim,
  service: item.layanan.nama_layanan,
  date: formatTanggal(item.created_at),
  dateValue: tanggalIso(item.created_at),
  createdAt: item.created_at,
  statusKode: item.status,
  status: statusStaf(item.status).label,
  kelas: statusStaf(item.status).kelas,
})
