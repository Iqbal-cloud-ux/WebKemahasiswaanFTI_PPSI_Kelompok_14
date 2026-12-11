// Semua panggilan ke server ditulis di sini agar halaman tidak menulis ulang fetch dan token.
// Alamat /api diteruskan ke server Express oleh proxy di vite.config.js.

export const authHeader = () => ({ Authorization: `Bearer ${localStorage.getItem('token') || ''}` })

export const loginRequest = (identifier, password) => fetch('/api/auth/login', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ identifier, password }),
})

export const logoutRequest =() => fetch('/api/auth/logout', { method: 'POST', headers: authHeader(), keepalive: true })

export const refreshRequest = () => fetch('/api/auth/refresh', { method: 'POST', headers: authHeader() })

export const sessionCheckRequest = () => fetch('/api/auth/me', { headers: authHeader() })

export const checkStaffAccess = () => fetch('/api/auth/khusus-staf', { headers: authHeader() })

// Nama peristiwa window saat server menolak sesi (401). hooks/useSession.js mendengarnya lalu mengakhiri sesi.
export const PERISTIWA_SESI_DITOLAK = 'sesi-ditolak'

// Membaca respons JSON server. Bila gagal, melempar Error berisi pesan dari server
// (status HTTP di error.status, rincian di error.rincian) agar halaman bisa menampilkannya.
// Respons 401 juga mengakhiri sesi di semua halaman lewat PERISTIWA_SESI_DITOLAK.
export const bacaHasil = async (response) => {
  const hasil = await response.json().catch(() => null)
  if (response.status === 401) {
    window.dispatchEvent(new CustomEvent(PERISTIWA_SESI_DITOLAK, { detail: hasil?.message || null }))
  }
  if (!response.ok || !hasil?.success) {
    const galat = new Error(response.status === 401
      ? 'Sesi Anda sudah berakhir. Silakan masuk kembali.'
      : hasil?.message || 'Server tidak dapat dihubungi. Coba lagi beberapa saat lagi.')
    galat.status = response.status
    galat.rincian = hasil?.errors || null
    throw galat
  }
  return hasil.data
}

// Mahasiswa: formulir terisi data (PDF) untuk layanan yang memakai formulir unduhan. Respons berupa berkas PDF;
// bila gagal, respons JSON dibaca lewat bacaHasil.
export const unduhFormulirRequest = (layananId, dataIsian, noHp) => fetch(`/api/layanan/${encodeURIComponent(layananId)}/formulir`, {
  method: 'POST',
  headers: { ...authHeader(), 'Content-Type': 'application/json' },
  body: JSON.stringify({ data_isian: dataIsian, no_hp: noHp }),
})

// Layanan aktif beserta syarat dokumen (untuk mahasiswa juga berisi kelayakan tiap layanan).
export const daftarLayananRequest = () => fetch('/api/layanan', { headers: authHeader() })

// Kirim FormData berisi berkas sambil melaporkan progres unggah (KNF-05.c). fetch belum bisa melaporkan progres
// unggah, jadi dipakai XMLHttpRequest. onProgres(persen 0-100) dipanggil selama berkas terkirim. Hasilnya Response
// biasa, sehingga tetap dibaca dengan bacaHasil(). Content-Type multipart diisi otomatis oleh peramban.
const kirimFormDenganProgres = (url, method, formData, onProgres) => new Promise((selesai, gagal) => {
  const xhr = new XMLHttpRequest()
  xhr.open(method, url)
  Object.entries(authHeader()).forEach(([nama, nilai]) => xhr.setRequestHeader(nama, nilai))
  if (onProgres) {
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgres(Math.min(100, Math.round((event.loaded / event.total) * 100)))
    }
    xhr.upload.onload = () => onProgres(100)
  }
  xhr.onload = () => selesai(new Response(xhr.status === 204 ? null : xhr.responseText, {
    status: xhr.status,
    headers: { 'Content-Type': xhr.getResponseHeader('Content-Type') || 'application/json' },
  }))
  xhr.onerror = () => gagal(new Error('Koneksi terputus saat mengunggah berkas. Periksa internet Anda lalu coba lagi.'))
  xhr.onabort = xhr.onerror
  xhr.send(formData)
})

// formData: jenis_layanan_id, keperluan, no_hp, berkas_<id syarat>.
export const kirimPengajuanRequest = (formData, onProgres) => kirimFormDenganProgres('/api/pengajuan', 'POST', formData, onProgres)

export const pengajuanSayaRequest = () => fetch('/api/pengajuan/saya', { headers: authHeader() })

const kirimJson = (url, method, data) => fetch(url, {
  method,
  headers: { ...authHeader(), 'Content-Type': 'application/json' },
  body: JSON.stringify(data),
})

// Profil milik pengguna yang login: ubah kontak (email, no_hp) dan ganti kata sandi.
// email_notifikasi hanya dikirim mahasiswa (migrasi 013); undefined = tidak diubah.
export const ubahKontakRequest = ({ email, no_hp, email_notifikasi }) => kirimJson('/api/profil', 'PATCH', { email, no_hp, email_notifikasi })

// Khusus Dekan: nama dan NIP akun sendiri (akun Dekan yang diwariskan). Hasil: { profil, token }.
export const ubahIdentitasRequest = ({ nama, identifier }) => kirimJson('/api/profil/identitas', 'PATCH', { nama, identifier })

// email_notifikasi wajib bagi mahasiswa yang mengganti kata sandi awal (migrasi 013).
export const ubahKataSandiRequest = ({ kata_sandi_lama, kata_sandi_baru, email_notifikasi }) => kirimJson('/api/profil/kata-sandi', 'PUT', { kata_sandi_lama, kata_sandi_baru, email_notifikasi })

// Ganti kata sandi mencabut semua token lama di server; simpan token baru dari respons agar sesi ini tetap berjalan.
export const simpanTokenBaru = (data) => {
  if (data?.token) localStorage.setItem('token', data.token)
  return data
}

export const ubahFotoProfilRequest = (foto_profil) => kirimJson('/api/profil/foto', 'PUT', { foto_profil })

export const hapusFotoProfilRequest = () => fetch('/api/profil/foto', { method: 'DELETE', headers: authHeader() })

// Staf: seluruh pengajuan, dan hasil pemeriksaan { keputusan, catatan, berkas: [{ id, status_verifikasi, catatan }] }.
export const daftarSemuaPengajuanRequest = () => fetch('/api/pengajuan', { headers: authHeader() })

export const periksaPengajuanRequest = (id, data) => kirimJson(`/api/pengajuan/${encodeURIComponent(id)}/pemeriksaan`, 'POST', data)

// Mahasiswa: kirim perbaikan (formData berisi berkas_<id syarat> pengganti dan keperluan bila diubah).
export const ajukanUlangRequest = (id, formData, onProgres) => kirimFormDenganProgres(`/api/pengajuan/${encodeURIComponent(id)}/ajukan-ulang`, 'PUT', formData, onProgres)

// Berkas persyaratan lewat endpoint yang memeriksa hak akses (bukan URL file langsung).
export const ambilBerkasRequest = (id) => fetch(`/api/berkas/${encodeURIComponent(id)}`, { headers: authHeader() })

// Notifikasi milik pengguna yang login.
export const notifikasiRequest = () => fetch('/api/notifikasi', { headers: authHeader() })

export const bacaNotifikasiRequest = (id) => fetch(`/api/notifikasi/${encodeURIComponent(id)}/baca`, { method: 'PATCH', headers: authHeader() })

export const bacaSemuaNotifikasiRequest = () => fetch('/api/notifikasi/baca-semua', { method: 'PATCH', headers: authHeader() })

// Staf: kelola jenis layanan, syarat, dan template surat (#79, #80).
export const kelolaLayananRequest = () => fetch('/api/layanan/kelola', { headers: authHeader() })

export const tambahLayananRequest = (data) => kirimJson('/api/layanan', 'POST', data)

export const ubahLayananRequest = (id, data) => kirimJson(`/api/layanan/${encodeURIComponent(id)}`, 'PUT', data)

export const statusLayananRequest = (id, aktif) => kirimJson(`/api/layanan/${encodeURIComponent(id)}/status`, 'PATCH', { is_active: aktif })

export const hapusLayananRequest = (id) => fetch(`/api/layanan/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeader() })

export const simpanTemplateRequest = (id, data) => kirimJson(`/api/layanan/${encodeURIComponent(id)}/template`, 'PUT', data)

// Staf: PDF pratinjau template yang sedang disunting (data contoh palsu, tanda air DRAF). Body sama dengan simpan template.
export const pratinjauTemplateRequest = (id, data) => kirimJson(`/api/layanan/${encodeURIComponent(id)}/pratinjau-template`, 'POST', data)

// Staf: kelola pejabat penanda tangan surat. data = { nama, nip, pangkat_golongan, jabatan, peran }
export const daftarPenandaTanganRequest = () => fetch('/api/layanan/penanda-tangan', { headers: authHeader() })

export const tambahPenandaTanganRequest = (data) => kirimJson('/api/layanan/penanda-tangan', 'POST', data)

export const ubahPenandaTanganRequest = (id, data) => kirimJson(`/api/layanan/penanda-tangan/${encodeURIComponent(id)}`, 'PUT', data)

export const statusPenandaTanganRequest = (id, aktif) => kirimJson(`/api/layanan/penanda-tangan/${encodeURIComponent(id)}/status`, 'PATCH', { is_active: aktif })
// Nomor urut surat terakhir satu layanan tahun berjalan (urutan per layanan, migrasi 011). Surat berikutnya = nomor ini + 1.
export const aturNomorUrutRequest = (layananId, nomorTerakhir) => kirimJson(`/api/layanan/${encodeURIComponent(layananId)}/nomor-surat`, 'PUT', { nomor_terakhir: nomorTerakhir })

// Staf: draf surat (#81, #82). Pratinjau dan PDF draf mengembalikan berkas PDF, bukan JSON.
export const daftarDrafRequest = () => fetch('/api/draf', { headers: authHeader() })

export const detailDrafRequest = (pengajuanId) => fetch(`/api/draf/${encodeURIComponent(pengajuanId)}`, { headers: authHeader() })

export const simpanDrafRequest = (pengajuanId, isi) => kirimJson(`/api/draf/${encodeURIComponent(pengajuanId)}`, 'PUT', { isi_draf: isi })

export const pratinjauDrafRequest = (pengajuanId, isi) => kirimJson(`/api/draf/${encodeURIComponent(pengajuanId)}/pratinjau`, 'POST', { isi_draf: isi })

export const teruskanDrafRequest = (pengajuanId) => fetch(`/api/draf/${encodeURIComponent(pengajuanId)}/teruskan`, { method: 'POST', headers: authHeader() })

// Kembalikan pengajuan diverifikasi (draf belum diteruskan) ke mahasiswa: { catatan, berkas: [id berkas yang harus diganti] }.
export const mintaPerbaikanDrafRequest = (pengajuanId, catatan, berkas) => kirimJson(`/api/draf/${encodeURIComponent(pengajuanId)}/minta-perbaikan`, 'POST', { catatan, berkas })

export const pdfDrafRequest = (pengajuanId) => fetch(`/api/draf/${encodeURIComponent(pengajuanId)}/pdf`, { headers: authHeader() })

// Kepala Seksi Umum & Akademik, Kepala Kantor, dan Wakil Dekan I: paraf atau tanda tangan menurut rantai surat (#88, #89).
export const antreanParafRequest = () => fetch('/api/paraf/antrean', { headers: authHeader() })

export const riwayatParafRequest = () => fetch('/api/paraf/riwayat', { headers: authHeader() })

// Delegasi wewenang sementara (migrasi 016). Daftar: { delegasi, tingkat, masa_maks_hari, hak }.
// Buat: { peran?, pemberi_id?, induk_id?, penerima_id, alasan, mulai, selesai } (waktu "YYYY-MM-DDTHH:MM").
export const daftarDelegasiRequest = () => fetch('/api/delegasi', { headers: authHeader() })
export const penggunaDelegasiRequest = () => fetch('/api/delegasi/pengguna', { headers: authHeader() })
export const buatDelegasiRequest = (data) => kirimJson('/api/delegasi', 'POST', data)
export const cabutDelegasiRequest = (id) => fetch(`/api/delegasi/${encodeURIComponent(id)}/cabut`, { method: 'POST', headers: authHeader() })

export const detailParafRequest = (pengajuanId) => fetch(`/api/paraf/${encodeURIComponent(pengajuanId)}`, { headers: authHeader() })

// posisiQr (opsional, hanya untuk penandatangan) = { halaman, x, y, ukuran } dari editor posisi QR.
export const setujuiParafRequest = (pengajuanId, catatan, posisiQr = null) => kirimJson(`/api/paraf/${encodeURIComponent(pengajuanId)}/setujui`, 'POST', { catatan, posisi_qr: posisiQr })

// PDF draf dengan QR contoh di posisi itu. Header X-Jumlah-Halaman dan X-Posisi-Qr (posisi yang dipakai).
export const pratinjauQrParafRequest = (pengajuanId, posisi = null) => kirimJson(`/api/paraf/${encodeURIComponent(pengajuanId)}/pratinjau-qr`, 'POST', { posisi })

export const kembalikanParafRequest = (pengajuanId, catatan) => kirimJson(`/api/paraf/${encodeURIComponent(pengajuanId)}/kembalikan`, 'POST', { catatan })

// Hanya penandatangan surat yang boleh menolak (server menolak pemaraf).
export const tolakParafRequest = (pengajuanId, catatan) => kirimJson(`/api/paraf/${encodeURIComponent(pengajuanId)}/tolak`, 'POST', { catatan })

export const detailPengajuanRequest = (id) => fetch(`/api/pengajuan/${encodeURIComponent(id)}`, { headers: authHeader() })

// Dekan: antrean keputusan akhir, riwayat, dan tindakan penerbitan surat.
export const antreanDekanRequest = () => fetch('/api/dekan/antrean', { headers: authHeader() })

export const riwayatDekanRequest = () => fetch('/api/dekan/riwayat', { headers: authHeader() })

export const detailDekanRequest = (pengajuanId) => fetch(`/api/dekan/${encodeURIComponent(pengajuanId)}`, { headers: authHeader() })

export const setujuiKeputusanDekanRequest = (pengajuanId, catatan, posisiQr = null) => kirimJson(`/api/dekan/${encodeURIComponent(pengajuanId)}/setujui`, 'POST', { catatan, posisi_qr: posisiQr })

export const pratinjauQrDekanRequest = (pengajuanId, posisi = null) => kirimJson(`/api/dekan/${encodeURIComponent(pengajuanId)}/pratinjau-qr`, 'POST', { posisi })

export const kembalikanKeputusanDekanRequest = (pengajuanId, catatan) => kirimJson(`/api/dekan/${encodeURIComponent(pengajuanId)}/kembalikan`, 'POST', { catatan })

export const tolakKeputusanDekanRequest = (pengajuanId, catatan) => kirimJson(`/api/dekan/${encodeURIComponent(pengajuanId)}/tolak`, 'POST', { catatan })

// Dekan: konfigurasi provider TTE. Kunci rahasia hanya dikirim saat diganti dan tidak pernah dikirim balik.
export const pengaturanTteRequest = () => fetch('/api/dekan/pengaturan-tte', { headers: authHeader() })

export const simpanPengaturanTteRequest = (data) => kirimJson('/api/dekan/pengaturan-tte', 'PUT', data)

// Kepala Seksi, Kepala Kantor, dan Wakil Dekan I: konfigurasi TTE milik akun sendiri (migrasi 010).
export const pengaturanTtePimpinanRequest = () => fetch('/api/paraf/pengaturan-tte', { headers: authHeader() })

export const simpanPengaturanTtePimpinanRequest = (data) => kirimJson('/api/paraf/pengaturan-tte', 'PUT', data)

// Surat final ber-QR hanya tersedia setelah disetujui penandatangan surat.
export const pdfSuratTerbitRequest = (pengajuanId) => fetch(`/api/surat/${encodeURIComponent(pengajuanId)}/pdf`, { headers: authHeader() })

export const pratinjauSuratTerbitRequest = (pengajuanId) => fetch(`/api/surat/${encodeURIComponent(pengajuanId)}/pdf?mode=pratinjau`, { headers: authHeader() })

// Staf: daftar arsip surat terbit dan kode QR privat untuk detail arsip.
export const daftarArsipSuratRequest = () => fetch('/api/surat/arsip', { headers: authHeader() })

export const qrSuratTerbitRequest = (pengajuanId) => fetch(`/api/surat/arsip/${encodeURIComponent(pengajuanId)}/qr`, { headers: authHeader() })

// Staf: laporan agregat dan ekspor Excel (.xlsx) atau CSV.
const parameterRekap = ({ mulai, sampai, jenisLayananId, status, prodi } = {}) => {
  const params = new URLSearchParams()
  if (mulai) params.set('mulai', mulai)
  if (sampai) params.set('sampai', sampai)
  if (jenisLayananId) params.set('jenis_layanan_id', jenisLayananId)
  if (status) params.set('status', status)
  if (prodi) params.set('prodi', prodi)
  return params.toString()
}

export const rekapRequest = (filter) => fetch(`/api/rekap?${parameterRekap(filter)}`, { headers: authHeader() })

// format: 'xlsx' (Excel) atau 'csv'.
export const eksporRekapRequest = (format, filter) => fetch(`/api/rekap/ekspor?format=${format}&${parameterRekap(filter)}`, { headers: authHeader() })

// Staf: perpindahan status pengajuan terbaru untuk "Aktivitas Terbaru" di Beranda Staf.
export const aktivitasStafRequest = () => fetch('/api/pengajuan/aktivitas?jumlah=6', { headers: authHeader() })

// Dekan: log aktivitas seluruh sistem, hanya baca.
// filter = { cari, peran, aksi, mulai, sampai, halaman }. Hasil: { log, total, halaman, per_halaman, daftar_aksi }.
export const logAktivitasRequest = (filter = {}) => {
  const params = new URLSearchParams()
  Object.entries(filter).forEach(([kunci, nilai]) => { if (nilai) params.set(kunci, nilai) })
  return fetch(`/api/log?${params.toString()}`, { headers: authHeader() })
}

// Staf: Manajemen Data dan Akun (#131). Data hanya bisa diubah dan diaktifkan untuk akun mahasiswa.
export const daftarAkunRequest = () => fetch('/api/akun', { headers: authHeader() })

// Tambah satu akun mahasiswa. data = { identifier, nama, email, no_hp, jenjang }
// Hasil: { akun, kata_sandi_sementara }. Kata sandi sementara hanya ada di respons ini.
export const tambahAkunRequest = (data) => kirimJson('/api/akun', 'POST', data)

// data = { identifier, nama, email, no_hp, prodi, jenjang, angkatan }
export const ubahAkunRequest = (id, data) => kirimJson(`/api/akun/${encodeURIComponent(id)}`, 'PUT', data)

export const aktifkanAkunRequest = (id) => fetch(`/api/akun/${encodeURIComponent(id)}/aktifkan`, { method: 'PATCH', headers: authHeader() })

// Hasil: { akun, kata_sandi_sementara }. Kata sandi sementara hanya ada di respons ini.
export const resetSandiAkunRequest = (id) => fetch(`/api/akun/${encodeURIComponent(id)}/reset-sandi`, { method: 'POST', headers: authHeader() })

// Dekan dan admin (server/src/config/aksesAkunPejabat.js): akun Staf Akademik dan pejabat (kasi, kakor, wadek1,
// wadek2). Hasil daftar: { akun, peringatan, hak: { ubah, hapus } }. Tambah dan reset sandi
// mengembalikan kata_sandi_sementara satu kali; peran tidak bisa diubah. Ubah dan Hapus khusus Dekan.
export const daftarAkunPejabatRequest = () => fetch('/api/akun-pejabat', { headers: authHeader() })
export const tambahAkunPejabatRequest = (data) => kirimJson('/api/akun-pejabat', 'POST', data)
export const ubahAkunPejabatRequest = (id, data) => kirimJson(`/api/akun-pejabat/${encodeURIComponent(id)}`, 'PUT', data)
export const statusAkunPejabatRequest = (id, aktif) => kirimJson(`/api/akun-pejabat/${encodeURIComponent(id)}/status`, 'PATCH', { is_active: aktif })
// Hapus permanen hanya untuk akun tanpa jejak (server menolak bila ada paraf, riwayat status, atau log).
export const hapusAkunPejabatRequest = (id) => fetch(`/api/akun-pejabat/${encodeURIComponent(id)}`, { method: 'DELETE', headers: authHeader() })
export const resetSandiAkunPejabatRequest = (id) => fetch(`/api/akun-pejabat/${encodeURIComponent(id)}/reset-sandi`, { method: 'POST', headers: authHeader() })

export const unduhTemplateAkunRequest = () => fetch('/api/akun/template-impor', { headers: authHeader() })

export const imporAkunRequest = (file) => {
  const formData = new FormData()
  formData.append('file', file)
  return fetch('/api/akun/impor', { method: 'POST', headers: authHeader(), body: formData })
}

export const unduhHasilImporAkunRequest = (rows) => kirimJson('/api/akun/impor/hasil', 'POST', { rows })

// Verifikasi keaslian surat dapat digunakan publik tanpa token login.
export const verifikasiSuratRequest = (payload) => fetch('/api/verifikasi', {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(payload),
})
