import { useMemo, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Eye, FileText, Pencil, Plus, RefreshCw, Save, Search, Trash2, X } from 'lucide-react'
import { useDataServer } from '../../hooks/useDataServer.js'
import {
  aturNomorUrutRequest, bacaHasil, hapusLayananRequest, kelolaLayananRequest, pratinjauTemplateRequest, simpanTemplateRequest, statusLayananRequest,
  tambahLayananRequest, ubahLayananRequest,
} from '../../services/api.js'
import { formatTanggal } from '../../utils/statusPengajuan.js'
import { usePesanOtomatis } from '../../hooks/usePesanOtomatis.js'
import { PenandaTanganTab } from './PenandaTanganTab.jsx'
import { tandaiSalah } from '../../utils/validasiForm.js'
import { PdfSematan } from '../../components/PdfSematan.jsx'

const ROMAWI = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII']
// Contoh nomor dari format, sama dengan aturan server (server/src/utils/nomorSurat.js).
const contohNomor = (format, urut) => {
  const sekarang = new Date()
  return String(format).replace(/\{(urut|tahun|bulan)\}/g, (_, nama) => (
    nama === 'urut' ? String(urut) : nama === 'tahun' ? String(sekarang.getFullYear()) : ROMAWI[sekarang.getMonth()]
  ))
}
// Template yang memakai {{no_surat}} wajib punya format nomor (server memeriksa ulang).
const POLA_NO_SURAT = /\{\{\s*no_surat\s*\}\}/
const pakaiNoSurat = (t) => [t.header_surat, t.body_template, t.footer_surat].some((teks) => POLA_NO_SURAT.test(teks || ''))
// Data template yang dikirim ke server untuk disimpan atau dipratinjau.
const dataTemplate = (t) => ({
  header_surat: t.header_surat,
  body_template: t.body_template,
  footer_surat: t.footer_surat,
  format_nomor: t.format_nomor,
  penandatangan: {
    penanda_tangan_id: t.penanda_tangan_id ? Number(t.penanda_tangan_id) : null,
    atas_nama: t.atas_nama,
    jenis_ttd: t.jenis_ttd,
  },
})
// Arti variabel isian dan variabel staf sudah dijelaskan judul kelompoknya; awalan ini dibuang di panel.
const artiSingkat = (arti = '') => arti.replace(/^(Isian mahasiswa|Diisi staf di isi draf):\s*/, '')
const NAMA_KOLOM = { header_surat: 'Kepala surat', body_template: 'Isi surat', footer_surat: 'Kaki surat' }
// Tanda format tata letak PDF (aturan lengkap di server/src/services/pdfService.js dan docs/data.md,
// "Aturan penulisan template"). sisip = [teks sebelum, teks sesudah] kursor/teks terpilih;
// awalBaris = disisipkan di awal baris tempat kursor berada.
const TANDA_FORMAT = [
  {
    judul: 'Semua bagian (per baris)',
    tanda: [
      { tanda: '[12]', arti: 'Ukuran huruf baris itu, angka 6 sampai 30. Contoh: [18] KEMENTERIAN ...', sisip: ['[12] ', ''], awalBaris: true },
      { tanda: '^', arti: 'Baris rata tengah', sisip: ['^ ', ''], awalBaris: true },
      { tanda: '>', arti: 'Baris rata kanan', sisip: ['> ', ''], awalBaris: true },
      { tanda: 'kiri >> kanan', arti: 'Teks sesudah >> dicetak rata kanan di baris yang sama, misalnya nomor dan tanggal', sisip: [' >> ', ''] },
      { tanda: 'Label :: nilai', arti: 'Baris "Label : nilai"; titik dua disejajarkan dengan baris :: di atas dan bawahnya', sisip: [' :: ', ''] },
      { tanda: '(4 spasi)', arti: 'Spasi di awal baris membuat baris menjorok; 4 spasi kira-kira 1 cm', sisip: ['    ', ''], awalBaris: true },
      { tanda: '| a | b |', arti: 'Baris tabel; baris pertama menjadi judul kolom (tebal)', sisip: ['| Kolom 1 | Kolom 2 |\n| isi | isi |', ''], awalBaris: true },
      { tanda: '|:--|:-:|--:|', arti: 'Baris opsional di bawah judul tabel: perataan kolom kiri, tengah, kanan', sisip: ['|:--|:-:|', ''], awalBaris: true },
      { tanda: '(baris kosong)', arti: 'Jarak antarparagraf', sisip: ['\n', ''] },
    ],
  },
  {
    judul: 'Di dalam teks (pilih teks dulu untuk membungkusnya)',
    tanda: [
      { tanda: '**teks**', arti: 'Huruf tebal', sisip: ['**', '**'] },
      { tanda: '*teks*', arti: 'Huruf miring', sisip: ['*', '*'] },
      { tanda: '__teks__', arti: 'Garis bawah; boleh digabung, misalnya __**JUDUL**__', sisip: ['__', '__'] },
    ],
  },
  {
    judul: 'Khusus kepala surat',
    tanda: [
      { tanda: '[[logo]]', arti: 'Baris sendiri: logo Unand di kiri; baris lain di tengah ruang sebelah kanannya', sisip: ['[[logo]]\n', ''], awalBaris: true },
    ],
  },
  {
    judul: 'Khusus isi surat',
    tanda: [
      { tanda: '[[huruf helvetica]]', arti: 'Baris sendiri: jenis huruf isi dan kaki menjadi Helvetica (bawaan Times)', sisip: ['[[huruf helvetica]]\n', ''], awalBaris: true },
      { tanda: '[[ukuran 11]]', arti: 'Baris sendiri: ukuran huruf bawaan isi dan kaki, 8 sampai 14 (bawaan 12)', sisip: ['[[ukuran 11]]\n', ''], awalBaris: true },
    ],
  },
  {
    judul: 'Khusus kaki surat',
    tanda: [
      { tanda: '(baris kosong pertama)', arti: 'Pemisah: baris sebelumnya = blok tanda tangan di kanan; sesudahnya = keterangan kecil di tengah', sisip: ['\n', ''] },
      { tanda: 'kiri || kanan', arti: 'Blok tanda tangan dua kolom, misalnya "Mengetahui" di kiri dan mahasiswa di kanan', sisip: [' || ', ''] },
      { tanda: '[[ttd]]', arti: 'Ruang tanda tangan; pada surat terbit diisi kode QR persetujuan elektronik', sisip: ['[[ttd]]', ''], awalBaris: true },
      { tanda: '[[foto]]', arti: 'Pas foto 3x4 mahasiswa di kiri blok tanda tangan', sisip: ['[[foto]]', ''], awalBaris: true },
      { tanda: '[[garis]]', arti: 'Garis tanda tangan di kolom itu; boleh di dua kolom: [[garis]] || [[garis]]', sisip: ['[[garis]]', ''], awalBaris: true },
    ],
  },
]

// Rantai persetujuan dari peran penandatangan (sama dengan server: utils/rantaiPersetujuan.js):
// pejabat dalam rantai Kepala Kantor -> Wakil Dekan I -> Dekan di bawah penandatangan memaraf lebih dulu.
// Wakil Dekan II (migrasi 015) setara Wakil Dekan I: diparaf Kepala Kantor (PEMARAF_KHUSUS).
const RANTAI_PARAF = ['kakor', 'wadek1', 'dekan']
const PEMARAF_KHUSUS = { wadek2: ['kakor'] }
const NAMA_PERAN = { kasi: 'Kepala Seksi Umum & Akademik', kakor: 'Kepala Kantor', wadek1: 'Wakil Dekan I', wadek2: 'Wakil Dekan II', dekan: 'Dekan' }
const teksRantai = (peran, jenisTtd) => {
  if (!peran) return 'Penanda tangan ini belum punya peran persetujuan; surat tidak bisa diteruskan.'
  const posisi = RANTAI_PARAF.indexOf(peran)
  const pemaraf = (PEMARAF_KHUSUS[peran] || (posisi > 0 ? RANTAI_PARAF.slice(0, posisi) : [])).map((p) => NAMA_PERAN[p])
  const akhir = `${jenisTtd === 'mengetahui' ? 'diketahui' : 'ditandatangani'} ${NAMA_PERAN[peran]}`
  return pemaraf.length ? `Alur: diparaf ${pemaraf.join(', lalu ')}, lalu ${akhir}.` : `Alur: langsung ${akhir}, tanpa paraf.`
}

// Kelola jenis layanan, syarat dokumen, dan template surat (#80). Satu layanan punya satu template.
// Data dari GET /api/layanan/kelola; perubahan langsung berlaku untuk formulir pengajuan mahasiswa.
export function LayananTemplatePage() {
  const [kelola, muat] = useDataServer(kelolaLayananRequest, { layanan: [], variabel: {}, penanda_nomor: {}, nomor_urut: null })
  const [activeTab, setActiveTab] = useState('services')
  const [search, setSearch] = useState('')
  const [serviceEditor, setServiceEditor] = useState(null)
  const [templateEditor, setTemplateEditor] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [previewTemplate, setPreviewTemplate] = useState(null)
  const [formError, setFormError] = useState('')
  const [notice, setNotice] = useState(null)
  usePesanOtomatis(notice, () => setNotice(null), notice?.type === 'success')
  const [saving, setSaving] = useState(false)
  const fokusTemplate = useRef({ field: 'body_template', el: null })
  // Kolom template yang terakhir difokuskan (untuk teks "disisipkan ke" di panel variabel).
  const [kolomAktif, setKolomAktif] = useState('body_template')
  // Panel samping editor template: tab Variabel atau Pratinjau (PDF), dan pencarian variabel.
  const [tabSamping, setTabSamping] = useState('variabel')
  const [cariVariabel, setCariVariabel] = useState('')
  // pratinjau = { muat, data }: muat stabil untuk PdfSematan, data = isi template saat pratinjau dibuat.
  const [pratinjau, setPratinjau] = useState(null)

  const layanan = kelola.data.layanan
  const variabel = kelola.data.variabel
  const penandaNomor = kelola.data.penanda_nomor || {}
  const daftarPejabat = kelola.data.penanda_tangan || []
  const nomorUrut = kelola.data.nomor_urut
  // Nomor urut per layanan (migrasi 011): isian "nomor urut terakhir" ada di editor template layanan itu.
  const [nomorTerakhir, setNomorTerakhir] = useState('')
  const urutBerikutnya = (templateEditor?.nomor_terakhir || 0) + 1
  // Layanan yang baru dibuat: tawarkan mengatur template sekarang atau nanti (layanan baru masih nonaktif).
  const [layananBaru, setLayananBaru] = useState(null)
  const itemLayananBaru = layananBaru && layanan.find((item) => item.id === layananBaru.id)
  // Kelompok variabel untuk panel editor; isian khusus hanya milik layanan yang sedang disunting.
  const grupVariabel = useMemo(() => {
    if (!templateEditor) return []
    const grup = [
      ...(kelola.data.grup_variabel || []).slice(0, 3),
      { judul: 'Isian khusus layanan ini (diisi mahasiswa)', variabel: templateEditor.isian_variabel },
      ...(kelola.data.grup_variabel || []).slice(3),
    ]
    const kata = cariVariabel.trim().toLowerCase()
    return grup
      .map((g) => ({ ...g, variabel: g.variabel.filter((nama) => !kata || `${nama} ${variabel[nama] || ''}`.toLowerCase().includes(kata)) }))
      .filter((g) => g.variabel.length > 0)
  }, [templateEditor, kelola.data.grup_variabel, cariVariabel, variabel])
  const muatLihat = useMemo(() => (previewTemplate
    ? () => pratinjauTemplateRequest(previewTemplate.id, {
      ...previewTemplate.template,
      penandatangan: previewTemplate.penandatangan || {},
    })
    : null), [previewTemplate])
  const grupFormat = useMemo(() => {
    const kata = cariVariabel.trim().toLowerCase()
    return TANDA_FORMAT
      .map((g) => ({ ...g, tanda: g.tanda.filter((t) => !kata || `${t.tanda} ${t.arti}`.toLowerCase().includes(kata)) }))
      .filter((g) => g.tanda.length > 0)
  }, [cariVariabel])
  const pratinjauUsang = Boolean(pratinjau && templateEditor && JSON.stringify(dataTemplate(templateEditor)) !== pratinjau.data)
  const filtered = layanan.filter((item) => `${item.nama_layanan} ${item.kode_layanan}`.toLowerCase().includes(search.trim().toLowerCase()))
  const activeCount = layanan.filter((item) => item.is_active).length

  // Menjalankan request, menampilkan pesan, lalu memuat ulang daftar. Mengembalikan pesan galat atau null.
  // setelah(data) menerima data dari server, misalnya id layanan yang baru dibuat.
  const jalankan = async (request, pesanSukses, setelah) => {
    setSaving(true)
    setFormError('')
    try {
      const data = await bacaHasil(await request())
      setNotice({ type: 'success', message: pesanSukses })
      setelah?.(data)
      muat()
      return null
    } catch (galat) {
      setFormError(galat.message)
      return galat.message
    } finally {
      setSaving(false)
    }
  }

  const openServiceEditor = (item = null) => {
    setFormError('')
    setServiceEditor(item
      ? { id: item.id, kode_layanan: item.kode_layanan, nama_layanan: item.nama_layanan, deskripsi: item.deskripsi || '', syarat: item.syarat.map((s) => ({ ...s })) }
      : { id: null, kode_layanan: '', nama_layanan: '', deskripsi: '', syarat: [{ nama_syarat: '', is_required: true, dipakai: 0 }] })
  }
  const ubahSyarat = (index, nilai) => setServiceEditor((current) => ({ ...current, syarat: current.syarat.map((s, i) => (i === index ? { ...s, ...nilai } : s)) }))

  const saveService = async (event) => {
    event.preventDefault()
    const data = {
      kode_layanan: serviceEditor.kode_layanan.trim().toUpperCase(),
      nama_layanan: serviceEditor.nama_layanan.trim(),
      deskripsi: serviceEditor.deskripsi.trim(),
      syarat: serviceEditor.syarat.map(({ id, nama_syarat, is_required }) => ({ id, nama_syarat: nama_syarat.trim(), is_required })),
    }
    // Kolom wajib yang kosong ditandai merah; kursor diletakkan di kolom kosong pertama.
    const kosong = [
      !data.nama_layanan && 'staff-service-name',
      !data.kode_layanan && 'staff-service-code',
      ...data.syarat.map((s, index) => !s.nama_syarat && `staff-service-syarat-${index}`),
    ].filter(Boolean)
    if (kosong.length > 0) {
      setFormError('')
      kosong.forEach((id, index) => tandaiSalah(document.getElementById(id), index === 0))
      return
    }
    const layananLama = Boolean(serviceEditor.id)
    await jalankan(
      () => (layananLama ? ubahLayananRequest(serviceEditor.id, data) : tambahLayananRequest(data)),
      `Layanan ${data.nama_layanan} tersimpan.${layananLama ? '' : ' Layanan masih nonaktif sampai template suratnya diatur.'}`,
      (hasil) => {
        setServiceEditor(null)
        if (!layananLama && hasil?.id) setLayananBaru({ id: hasil.id, nama_layanan: data.nama_layanan })
      },
    )
  }

  // Layanan baru: buka editor template sekarang (dari dialog "Atur sekarang atau nanti").
  const aturTemplateLayananBaru = () => {
    if (!itemLayananBaru) return
    setLayananBaru(null)
    setActiveTab('templates')
    openTemplateEditor(itemLayananBaru)
  }

  const toggleService = (item) => {
    setNotice(null)
    jalankan(() => statusLayananRequest(item.id, !item.is_active), `Layanan ${item.nama_layanan} ${item.is_active ? 'dinonaktifkan; tidak menerima pengajuan baru' : 'diaktifkan'}.`)
      .then((galat) => { if (galat) setNotice({ type: 'error', message: galat }) })
  }

  const confirmDelete = () => jalankan(() => hapusLayananRequest(deleteTarget.id), `Layanan ${deleteTarget.nama_layanan} dihapus.`, () => setDeleteTarget(null))

  const openTemplateEditor = (item) => {
    setFormError('')
    setNomorTerakhir('')
    setPratinjau(null)
    setTabSamping('variabel')
    setCariVariabel('')
    setKolomAktif('body_template')
    fokusTemplate.current = { field: 'body_template', el: null }
    setTemplateEditor({
      id: item.id,
      isian_variabel: item.isian_variabel || [],
      nama_layanan: item.nama_layanan,
      is_active: item.is_active,
      // false = layanan baru yang template-nya masih bawaan; layanan baru bisa diaktifkan setelah disimpan.
      template_diatur: item.template?.is_diatur !== false,
      nomor_terakhir: item.nomor_terakhir || 0,
      header_surat: item.template?.header_surat || '',
      body_template: item.template?.body_template || '',
      footer_surat: item.template?.footer_surat || '',
      format_nomor: item.template?.format_nomor || '',
      tanpa_nomor: Boolean(item.tanpa_nomor),
      penanda_tangan_id: item.penandatangan?.penanda_tangan_id ? String(item.penandatangan.penanda_tangan_id) : '',
      atas_nama: item.penandatangan?.atas_nama || '',
      jenis_ttd: item.penandatangan?.jenis_ttd || 'menandatangani',
    })
  }

  // Menyisipkan {penanda} di akhir format nomor surat.
  const sisipkanPenandaNomor = (nama) => setTemplateEditor((current) => ({ ...current, format_nomor: `${current.format_nomor}{${nama}}` }))

  // Nomor urut terakhir layanan yang sedang disunting (tombol terpisah dari Simpan Template).
  const saveNomorUrut = async () => {
    const nilai = nomorTerakhir.trim()
    if (!/^\d{1,6}$/.test(nilai)) { setFormError(''); return tandaiSalah(document.getElementById('staff-nomor-urut')) }
    await jalankan(
      () => aturNomorUrutRequest(templateEditor.id, Number(nilai)),
      `Nomor urut terakhir ${templateEditor.nama_layanan} tahun ${nomorUrut?.tahun} disimpan. Surat berikutnya bernomor urut ${Number(nilai) + 1}.`,
      () => {
        setNomorTerakhir('')
        setTemplateEditor((current) => (current ? { ...current, nomor_terakhir: Number(nilai) } : current))
      },
    )
  }

  // Menyisipkan teks di posisi kursor pada kolom template yang terakhir difokuskan. Teks yang sedang dipilih
  // dibungkus (awal + pilihan + akhir), misalnya **tebal**; awalBaris = sisipkan di awal baris kursor.
  // Kursor lalu dikembalikan ke kolom itu: di antara awal dan akhir bila tidak ada teks terpilih.
  const sisipkanTeks = (awal, akhir = '', awalBaris = false) => {
    const { field, el } = fokusTemplate.current
    const teks = templateEditor[field] || ''
    let mulai = el?.selectionStart ?? teks.length
    let selesai = el?.selectionEnd ?? teks.length
    if (awalBaris) {
      mulai = mulai > 0 ? teks.lastIndexOf('\n', mulai - 1) + 1 : 0
      selesai = mulai
    }
    const terpilih = teks.slice(mulai, selesai)
    setTemplateEditor((current) => ({ ...current, [field]: teks.slice(0, mulai) + awal + terpilih + akhir + teks.slice(selesai) }))
    if (el) {
      const kursor = mulai + awal.length + terpilih.length + (terpilih ? akhir.length : 0)
      requestAnimationFrame(() => {
        el.focus()
        el.setSelectionRange(kursor, kursor)
      })
    }
  }

  // Membuat (ulang) PDF pratinjau dari isi editor saat ini.
  const perbaruiPratinjau = () => {
    const data = dataTemplate(templateEditor)
    const id = templateEditor.id
    setPratinjau({ muat: () => pratinjauTemplateRequest(id, data), data: JSON.stringify(data) })
    setTabSamping('pratinjau')
  }

  const saveTemplate = async (event) => {
    event.preventDefault()
    // Semua bagian wajib diisi sebelum disimpan (keputusan 7 Desember 2026), kecuali format nomor (ada surat
    // tanpa nomor) dan tulisan "a.n." (kosong bila pejabat menandatangani langsung). Server memeriksa ulang.
    const kosong = [
      ['staff-template-penanda_tangan', !templateEditor.penanda_tangan_id, 'penanda tangan surat'],
      ['staff-template-header_surat', !templateEditor.header_surat.trim(), 'kepala surat'],
      ['staff-template-body_template', !templateEditor.body_template.trim(), 'isi surat'],
      ['staff-template-footer_surat', !templateEditor.footer_surat.trim(), 'kaki surat'],
    ].filter(([, kurang]) => kurang)
    if (kosong.length > 0) {
      setFormError(`Template belum lengkap. Lengkapi dulu: ${kosong.map(([, , nama]) => nama).join(', ')}.`)
      kosong.forEach(([id], index) => tandaiSalah(document.getElementById(id), index === 0))
      return
    }
    if (!templateEditor.tanpa_nomor && !templateEditor.format_nomor.trim() && pakaiNoSurat(templateEditor)) {
      setFormError('Template memakai {{no_surat}}, jadi format nomor surat wajib diisi. Isi format nomor, atau hapus {{no_surat}} bila surat ini memang tanpa nomor.')
      tandaiSalah(document.getElementById('staff-template-format_nomor'))
      return
    }
    await jalankan(
      () => simpanTemplateRequest(templateEditor.id, dataTemplate(templateEditor)),
      templateEditor.is_active
        ? `Template ${templateEditor.nama_layanan} tersimpan. Draf baru akan memakai template ini.`
        : `Template ${templateEditor.nama_layanan} tersimpan. Layanan masih nonaktif; aktifkan di tab Jenis Layanan agar mahasiswa bisa mengajukan.`,
      () => setTemplateEditor(null),
    )
  }

  const templateField = (field, label, rows) => (
    <>
      <label htmlFor={`staff-template-${field}`}>{label}</label>
      <textarea
        id={`staff-template-${field}`}
        rows={rows}
        value={templateEditor[field]}
        onFocus={(event) => { fokusTemplate.current = { field, el: event.target }; setKolomAktif(field) }}
        onChange={(event) => setTemplateEditor((current) => ({ ...current, [field]: event.target.value }))}
      />
    </>
  )

  return (
    <>
      <div className="staff-service-config-heading">
        <div className="staff-breadcrumb">Layanan Kemahasiswaan FTI <span>/</span> Jenis Layanan &amp; Template</div>
        <h1>Jenis Layanan &amp; Template</h1>
        <p>Kelola layanan mahasiswa, persyaratan dokumen, dan template surat fakultas.</p>
      </div>

      {notice && <div className={`staff-notice ${notice.type} staff-service-notice`} role="status">{notice.type === 'error' ? <AlertCircle size={16} /> : <CheckCircle2 size={16} />}<span>{notice.message}</span><button type="button" onClick={() => setNotice(null)} aria-label="Tutup pesan"><X size={15} /></button></div>}
      {kelola.status === 'galat' && <div className="staff-notice error" role="alert"><AlertCircle size={16} /><span>{kelola.pesan}</span></div>}

      <div className="staff-service-tabs" role="tablist" aria-label="Pengaturan layanan dan template">
        <button type="button" role="tab" aria-selected={activeTab === 'services'} className={activeTab === 'services' ? 'active' : ''} onClick={() => setActiveTab('services')}>Jenis Layanan</button>
        <button type="button" role="tab" aria-selected={activeTab === 'templates'} className={activeTab === 'templates' ? 'active' : ''} onClick={() => setActiveTab('templates')}>Template Surat</button>
        <button type="button" role="tab" aria-selected={activeTab === 'signers'} className={activeTab === 'signers' ? 'active' : ''} onClick={() => setActiveTab('signers')}>Penanda Tangan</button>
      </div>

      {activeTab !== 'signers' && <div className="staff-service-toolbar">
        <label htmlFor="staff-service-search">
          <span>Cari jenis layanan</span>
          <span className="staff-service-search-control">
            <input id="staff-service-search" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Nama atau kode layanan" />
            <Search size={16} />
          </span>
        </label>
        {activeTab === 'services' && <button type="button" className="staff-service-add-button" onClick={() => openServiceEditor()}><Plus size={15} /> Tambah Layanan</button>}
      </div>}

      {activeTab === 'signers' ? (
        <PenandaTanganTab onPesan={setNotice} onBerubah={muat} />
      ) : activeTab === 'services' ? (
        <section className="staff-panel staff-service-config-panel">
          <div className="staff-service-panel-heading">
            <div>
              <h2>Jenis Layanan · {filtered.length} layanan</h2>
              <p>Perubahan langsung berlaku untuk formulir pengajuan mahasiswa. Layanan yang sudah punya pengajuan tidak bisa dihapus, hanya dinonaktifkan.</p>
            </div>
          </div>
          <div className="staff-table-wrap">
            <table className="staff-service-config-table">
              <thead><tr><th>Layanan / Kode</th><th>Dokumen Persyaratan</th><th>Pengajuan</th><th>Status Layanan</th><th>Aksi</th></tr></thead>
              <tbody>
                {filtered.map((item) => {
                  // Layanan baru dengan template bawaan belum bisa diaktifkan (migrasi 012).
                  const templateBelumDiatur = !item.template || item.template.is_diatur === false
                  const terkunci = !item.is_active && templateBelumDiatur
                  return (
                  <tr key={item.id}>
                    <td><strong>{item.nama_layanan}</strong><span>{item.kode_layanan}</span></td>
                    <td>{item.syarat.length === 0 ? 'Tidak ada' : `${item.syarat.length} dokumen (${item.syarat.filter((s) => s.is_required).length} wajib)`}</td>
                    <td>{item.jumlah_pengajuan}</td>
                    <td>
                      <div className="staff-service-state">
                        <button type="button" role="switch" aria-checked={item.is_active} disabled={saving || terkunci} title={terkunci ? 'Atur template surat dulu, baru layanan bisa diaktifkan' : undefined} aria-label={`${item.is_active ? 'Nonaktifkan' : 'Aktifkan'} layanan ${item.nama_layanan}`} className={`staff-switch${item.is_active ? ' on' : ''}`} onClick={() => toggleService(item)}><i /></button>
                        <span>{item.is_active ? 'Aktif' : 'Nonaktif'}</span>
                      </div>
                      {terkunci
                        ? <button type="button" className="staff-service-state-note staff-atur-template" onClick={() => { setActiveTab('templates'); openTemplateEditor(item) }}>Atur template untuk mengaktifkan</button>
                        : <small className="staff-service-state-note">{item.is_active ? 'Menerima pengajuan' : 'Pengajuan ditutup'}</small>}
                    </td>
                    <td><div className="staff-service-row-actions">
                      <button type="button" className="staff-service-edit" onClick={() => openServiceEditor(item)}><Pencil size={13} /> Edit</button>
                      <button type="button" className="staff-service-delete" disabled={item.jumlah_pengajuan > 0} title={item.jumlah_pengajuan > 0 ? 'Sudah punya pengajuan; nonaktifkan saja' : undefined} onClick={() => { setFormError(''); setDeleteTarget(item) }}><Trash2 size={13} /> Hapus</button>
                    </div></td>
                  </tr>
                  )
                })}
                {kelola.status === 'memuat' && <tr><td className="staff-empty-results" colSpan="5">Memuat layanan...</td></tr>}
                {kelola.status === 'siap' && filtered.length === 0 && <tr><td className="staff-empty-results" colSpan="5">Tidak ada jenis layanan yang cocok dengan pencarian.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="staff-service-config-footnote">{activeCount} dari {layanan.length} layanan aktif.</p>
        </section>
      ) : (
        <section className="staff-panel staff-service-config-panel">
          <div className="staff-service-panel-heading">
            <div>
              <h2>Template Surat · {filtered.length} template</h2>
              <p>Satu template untuk setiap layanan. Template dipakai saat staf membuat draf surat; draf yang sudah tersimpan tidak ikut berubah. Setiap layanan punya nomor urut surat sendiri, diatur di Edit template.</p>
            </div>
          </div>
          <div className="staff-table-wrap">
            <table className="staff-service-config-table staff-template-config-table">
              <thead><tr><th>Template / Layanan</th><th>Kode</th><th>Diperbarui</th><th>Status</th><th>Aksi</th></tr></thead>
              <tbody>
                {filtered.map((item) => (
                  <tr key={item.id}>
                    <td><strong>Template {item.nama_layanan}</strong><span>{item.template ? `${item.template.body_template.split('\n')[0]}` : 'Belum ada template'}</span></td>
                    <td>{item.kode_layanan}</td>
                    <td>{item.template ? formatTanggal(item.template.updated_at) : '-'}</td>
                    <td><span className={`staff-template-status${item.template?.is_diatur ? '' : ' inactive'}`}>{!item.template ? 'Belum ada' : item.template.is_diatur ? 'Tersedia' : 'Belum diatur'}</span></td>
                    <td><div className="staff-service-row-actions">
                      {item.template && <button type="button" className="staff-template-view" onClick={() => setPreviewTemplate(item)}><Eye size={13} /> Lihat</button>}
                      <button type="button" className="staff-service-edit" onClick={() => openTemplateEditor(item)}><Pencil size={13} /> {item.template?.is_diatur ? 'Edit' : 'Atur'}</button>
                    </div></td>
                  </tr>
                ))}
                {kelola.status === 'siap' && filtered.length === 0 && <tr><td className="staff-empty-results" colSpan="5">Tidak ada template yang cocok dengan pencarian.</td></tr>}
              </tbody>
            </table>
          </div>
          <p className="staff-service-config-footnote">Variabel seperti {'{{nama}}'} diganti otomatis dari data pengajuan. {'{{no_surat}}'} dan {'{{tanggal}}'} baru diisi saat surat terbit.</p>
        </section>
      )}

      {serviceEditor && (
        <div className="staff-editor-overlay">
          <section className="staff-config-editor" role="dialog" aria-modal="true" aria-labelledby="staff-service-editor-title">
            <header><div><span>PENGELOLAAN LAYANAN</span><h2 id="staff-service-editor-title">{serviceEditor.id ? 'Edit Jenis Layanan' : 'Tambah Jenis Layanan'}</h2></div><button type="button" onClick={() => setServiceEditor(null)} aria-label="Tutup form layanan"><X size={18} /></button></header>
            <form onSubmit={saveService}>
              <label htmlFor="staff-service-name">Nama layanan</label>
              <input id="staff-service-name" maxLength={100} value={serviceEditor.nama_layanan} onChange={(event) => setServiceEditor((current) => ({ ...current, nama_layanan: event.target.value }))} autoFocus />
              <label htmlFor="staff-service-code">Kode layanan (huruf besar, angka, tanda hubung)</label>
              <input id="staff-service-code" maxLength={20} value={serviceEditor.kode_layanan} onChange={(event) => setServiceEditor((current) => ({ ...current, kode_layanan: event.target.value.toUpperCase() }))} placeholder="Contoh: AKTIF-PRIBADI" />
              <label htmlFor="staff-service-desc">Deskripsi untuk mahasiswa</label>
              <textarea id="staff-service-desc" rows="2" maxLength={1000} value={serviceEditor.deskripsi} onChange={(event) => setServiceEditor((current) => ({ ...current, deskripsi: event.target.value }))} />
              <fieldset className="staff-syarat-fieldset">
                <legend>Dokumen persyaratan</legend>
                {serviceEditor.syarat.length === 0 && <p className="staff-config-helper">Tidak ada dokumen yang perlu diunggah mahasiswa.</p>}
                {serviceEditor.syarat.map((s, index) => (
                  <div className="staff-syarat-row" key={s.id || `baru-${index}`}>
                    <input id={`staff-service-syarat-${index}`} aria-label={`Nama dokumen ${index + 1}`} maxLength={150} value={s.nama_syarat} onChange={(event) => ubahSyarat(index, { nama_syarat: event.target.value })} placeholder="Nama dokumen" />
                    <label><input type="checkbox" checked={Boolean(s.is_required)} onChange={(event) => ubahSyarat(index, { is_required: event.target.checked })} /> Wajib</label>
                    <button type="button" disabled={s.dipakai > 0} title={s.dipakai > 0 ? 'Sudah dipakai berkas pengajuan; tidak bisa dihapus' : 'Hapus dokumen'} aria-label={`Hapus dokumen ${index + 1}`} onClick={() => setServiceEditor((current) => ({ ...current, syarat: current.syarat.filter((_, i) => i !== index) }))}><X size={14} /></button>
                  </div>
                ))}
                <button type="button" className="staff-syarat-add" onClick={() => setServiceEditor((current) => ({ ...current, syarat: [...current.syarat, { nama_syarat: '', is_required: true, dipakai: 0 }] }))}><Plus size={13} /> Tambah dokumen</button>
              </fieldset>
              {formError && <p className="staff-editor-error" role="alert">{formError}</p>}
              <div className="staff-editor-actions"><button type="button" className="staff-editor-cancel" onClick={() => setServiceEditor(null)}>Batal</button><button type="submit" className="staff-editor-save" disabled={saving}>Simpan Layanan</button></div>
            </form>
          </section>
        </div>
      )}

      {templateEditor && (
        <div className="staff-editor-overlay">
          <section className="staff-config-editor staff-template-editor" role="dialog" aria-modal="true" aria-labelledby="staff-template-editor-title">
            <header><div><span>TEMPLATE SURAT</span><h2 id="staff-template-editor-title">{templateEditor.nama_layanan}</h2></div><button type="button" onClick={() => setTemplateEditor(null)} aria-label="Tutup form template"><X size={18} /></button></header>
            <form onSubmit={saveTemplate}>
              <div className="staff-template-tata">
              <div className="staff-template-kolom">
              {!templateEditor.template_diatur && (
                <div className="staff-notice info staff-template-baru" role="status">
                  <AlertCircle size={16} />
                  <span>Layanan ini baru dan belum aktif. Isinya masih template bawaan sistem. Sesuaikan lalu tekan <b>Simpan Template</b>; setelah itu layanan bisa diaktifkan di tab Jenis Layanan. Belum sempat? Pilih <b>Atur nanti</b>.</span>
                </div>
              )}
              <label htmlFor="staff-template-penanda_tangan">Penanda tangan surat (wajib)</label>
              <select
                id="staff-template-penanda_tangan"
                value={templateEditor.penanda_tangan_id}
                onChange={(event) => setTemplateEditor((current) => ({ ...current, penanda_tangan_id: event.target.value }))}
              >
                <option value="">Pilih penanda tangan</option>
                {daftarPejabat.map((pejabat) => (
                  <option key={pejabat.id} value={String(pejabat.id)} disabled={!pejabat.peran}>
                    {pejabat.jabatan} · {pejabat.nama}{pejabat.peran ? '' : ' (belum punya peran persetujuan)'}
                  </option>
                ))}
              </select>
              <label htmlFor="staff-template-atas_nama">Tulisan &quot;atas nama&quot; (kosongkan bila pejabat menandatangani langsung)</label>
              <input
                id="staff-template-atas_nama"
                maxLength={150}
                value={templateEditor.atas_nama}
                onChange={(event) => setTemplateEditor((current) => ({ ...current, atas_nama: event.target.value }))}
                placeholder="Contoh: a.n. Wakil Dekan I"
              />
              <label htmlFor="staff-template-jenis_ttd">Jenis tanda tangan pejabat</label>
              <select
                id="staff-template-jenis_ttd"
                value={templateEditor.jenis_ttd}
                onChange={(event) => setTemplateEditor((current) => ({ ...current, jenis_ttd: event.target.value }))}
              >
                <option value="menandatangani">Menandatangani</option>
                <option value="mengetahui">Mengetahui (surat pernyataan mahasiswa)</option>
              </select>
              <p className="staff-config-helper">
                {templateEditor.penanda_tangan_id
                  ? teksRantai(daftarPejabat.find((p) => String(p.id) === templateEditor.penanda_tangan_id)?.peran, templateEditor.jenis_ttd)
                  : 'Pilih penanda tangan agar draf layanan ini bisa diteruskan.'}
                {' '}Draf yang sudah tersimpan tetap memakai penanda tangan lama sampai draf disimpan ulang.
              </p>
              {templateEditor.tanpa_nomor ? (
                <p className="staff-config-helper">Format nomor surat: layanan ini tidak memakai nomor surat, mengikuti contoh surat resmi.</p>
              ) : (
                <>
                  <label htmlFor="staff-template-format_nomor">Format nomor surat {pakaiNoSurat(templateEditor) ? '(wajib, karena template memakai {{no_surat}})' : '(boleh kosong bila surat tidak memakai {{no_surat}})'}</label>
                  <input
                    id="staff-template-format_nomor"
                    maxLength={150}
                    value={templateEditor.format_nomor}
                    onChange={(event) => setTemplateEditor((current) => ({ ...current, format_nomor: event.target.value }))}
                    placeholder="Contoh: B/{urut}/UN.16.15/KM.00.00/{tahun}"
                  />
                  <div className="staff-variabel-chips" aria-label="Sisipkan penanda nomor surat">
                    <span>Penanda:</span>
                    {Object.entries(penandaNomor).map(([nama, arti]) => <button type="button" key={nama} title={arti} onClick={() => sisipkanPenandaNomor(nama)}>{`{${nama}}`}</button>)}
                  </div>
                  <p className="staff-config-helper">
                    {templateEditor.format_nomor.trim()
                      ? <>Contoh nomor surat berikutnya: <b>{contohNomor(templateEditor.format_nomor.trim(), urutBerikutnya)}</b>. Wajib memuat {'{urut}'}.</>
                      : pakaiNoSurat(templateEditor)
                        ? 'Template memakai {{no_surat}}: isi format nomor surat, atau hapus {{no_surat}} bila surat ini memang tanpa nomor.'
                        : 'Kosong: surat layanan ini terbit tanpa nomor, dan kode QR memakai nomor pengajuan. Isi format nomor bila surat ini perlu bernomor.'}
                  </p>
                  {/* Nomor urut per layanan (migrasi 011); disimpan terpisah dari template. */}
                  <div className="staff-nomor-urut">
                    <div>
                      <strong>Nomor urut surat {templateEditor.nama_layanan} {nomorUrut ? `tahun ${nomorUrut.tahun}` : ''}</strong>
                      <span>
                        Urutan sendiri untuk layanan ini, mulai dari 1 setiap tahun. Nomor terakhir yang terpakai: <b>{templateEditor.nomor_terakhir}</b>; surat berikutnya bernomor urut <b>{urutBerikutnya}</b>.
                        Ubah hanya untuk melanjutkan nomor dari buku agenda; nomor yang lebih kecil dari yang sudah dipakai bisa membuat penerbitan gagal karena nomor surat kembar.
                      </span>
                    </div>
                    <label htmlFor="staff-nomor-urut">Nomor urut terakhir</label>
                    <input id="staff-nomor-urut" inputMode="numeric" value={nomorTerakhir} onChange={(event) => setNomorTerakhir(event.target.value)} placeholder={String(templateEditor.nomor_terakhir)} />
                    <button type="button" className="staff-editor-save" disabled={saving || !nomorUrut} onClick={saveNomorUrut}><Save size={13} /> Simpan Nomor</button>
                  </div>
                </>
              )}
              {templateField('header_surat', 'Kepala surat (wajib; setiap baris di tengah, baris pertama tebal)', 3)}
              {templateField('body_template', 'Isi surat (wajib; baris pertama berhuruf kapital = judul)', 10)}
              {templateField('footer_surat', 'Kaki surat (wajib; sebelum baris kosong = blok tanda tangan, sesudahnya = keterangan kecil)', 5)}
              </div>
              {/* Panel samping yang tetap terlihat saat formulir digulir: daftar variabel dan pratinjau PDF. */}
              <aside className="staff-template-samping" aria-label="Variabel, tanda format, dan pratinjau template">
                <div className="staff-template-tab" role="tablist">
                  <button type="button" role="tab" aria-selected={tabSamping === 'variabel'} className={tabSamping === 'variabel' ? 'active' : ''} onClick={() => setTabSamping('variabel')}>Variabel</button>
                  <button type="button" role="tab" aria-selected={tabSamping === 'format'} className={tabSamping === 'format' ? 'active' : ''} onClick={() => setTabSamping('format')}>Tanda Format</button>
                  <button type="button" role="tab" aria-selected={tabSamping === 'pratinjau'} className={tabSamping === 'pratinjau' ? 'active' : ''} onClick={() => (pratinjau ? setTabSamping('pratinjau') : perbaruiPratinjau())}>Pratinjau PDF</button>
                </div>
                {tabSamping !== 'pratinjau' ? (
                  <div className="staff-template-variabel">
                    <label className="staff-template-cari">
                      <Search size={13} />
                      <input type="search" value={cariVariabel} onChange={(event) => setCariVariabel(event.target.value)} placeholder={tabSamping === 'format' ? 'Cari tanda format atau artinya' : 'Cari variabel atau artinya'} aria-label={tabSamping === 'format' ? 'Cari tanda format' : 'Cari variabel'} />
                    </label>
                    {tabSamping === 'format' ? (
                      <p className="staff-config-helper">Tanda format mengatur tata letak PDF dan tidak ikut tercetak. Klik untuk menyisipkan pada <b>{NAMA_KOLOM[kolomAktif]}</b>; cek hasilnya di Pratinjau PDF.</p>
                    ) : (
                      <p className="staff-config-helper">Klik variabel untuk menyisipkannya di posisi kursor pada <b>{NAMA_KOLOM[kolomAktif]}</b>. Variabel diganti data asli saat draf dibuat.</p>
                    )}
                    <div className="staff-template-variabel-daftar">
                      {tabSamping === 'format' && grupFormat.length === 0 && <p className="staff-config-helper">Tidak ada tanda format yang cocok.</p>}
                      {tabSamping === 'format' && grupFormat.map((grup) => (
                        <section key={grup.judul}>
                          <h3>{grup.judul}</h3>
                          {grup.tanda.map((t) => (
                            <button type="button" key={t.tanda} onClick={() => sisipkanTeks(t.sisip[0], t.sisip[1], t.awalBaris)}>
                              <code>{t.tanda}</code>
                              <span>{t.arti}</span>
                            </button>
                          ))}
                        </section>
                      ))}
                      {tabSamping === 'variabel' && grupVariabel.length === 0 && <p className="staff-config-helper">Tidak ada variabel yang cocok.</p>}
                      {tabSamping === 'variabel' && grupVariabel.map((grup) => (
                        <section key={grup.judul}>
                          <h3>{grup.judul}</h3>
                          {grup.variabel.map((nama) => (
                            <button type="button" key={nama} onClick={() => sisipkanTeks(`{{${nama}}}`)}>
                              <code>{`{{${nama}}}`}</code>
                              <span>{artiSingkat(variabel[nama])}</span>
                            </button>
                          ))}
                        </section>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div className="staff-template-pratinjau">
                    <div className="staff-template-pratinjau-bar">
                      <span>{pratinjauUsang ? 'Ada perubahan yang belum tampil di pratinjau.' : 'Data contoh palsu, bertanda air DRAF.'}</span>
                      <button type="button" className={pratinjauUsang ? 'usang' : ''} onClick={perbaruiPratinjau}><RefreshCw size={12} /> Perbarui pratinjau</button>
                    </div>
                    {pratinjau && <PdfSematan muat={pratinjau.muat} judul={`Pratinjau template ${templateEditor.nama_layanan}`} />}
                  </div>
                )}
              </aside>
              </div>
              {formError && <p className="staff-editor-error" role="alert">{formError}</p>}
              <div className="staff-editor-actions"><button type="button" className="staff-editor-cancel" onClick={() => setTemplateEditor(null)}>{templateEditor.template_diatur ? 'Batal' : 'Atur nanti'}</button><button type="submit" className="staff-editor-save" disabled={saving}>Simpan Template</button></div>
            </form>
          </section>
        </div>
      )}

      {layananBaru && (
        <div className="staff-editor-overlay">
          <section className="staff-config-delete staff-layanan-baru" role="alertdialog" aria-modal="true" aria-labelledby="staff-layanan-baru-title">
            <span className="staff-config-delete-icon staff-layanan-baru-icon"><CheckCircle2 size={17} /></span>
            <h2 id="staff-layanan-baru-title">Layanan dibuat. Atur template suratnya?</h2>
            <p><strong>{layananBaru.nama_layanan}</strong> sudah dibuat dan masih <b>nonaktif</b>. Mahasiswa baru bisa mengajukan layanan ini setelah template suratnya diatur dan layanan diaktifkan.</p>
            <div className="staff-editor-actions">
              <button type="button" className="staff-editor-cancel" onClick={() => setLayananBaru(null)}>Nanti saja</button>
              <button type="button" className="staff-editor-save" disabled={!itemLayananBaru} onClick={aturTemplateLayananBaru}><Pencil size={13} /> {itemLayananBaru ? 'Atur Template Sekarang' : 'Memuat...'}</button>
            </div>
          </section>
        </div>
      )}

      {deleteTarget && (
        <div className="staff-editor-overlay">
          <section className="staff-config-delete" role="alertdialog" aria-modal="true" aria-labelledby="staff-config-delete-title">
            <span className="staff-config-delete-icon"><Trash2 size={17} /></span>
            <h2 id="staff-config-delete-title">Hapus layanan?</h2>
            <p><strong>{deleteTarget.nama_layanan}</strong> beserta syarat dan templatenya akan dihapus permanen. Mahasiswa tidak bisa lagi mengajukan layanan ini.</p>
            {formError && <p className="staff-editor-error" role="alert">{formError}</p>}
            <div className="staff-editor-actions"><button type="button" className="staff-editor-cancel" onClick={() => setDeleteTarget(null)}>Batal</button><button type="button" className="staff-config-delete-confirm" disabled={saving} onClick={confirmDelete}>Hapus</button></div>
          </section>
        </div>
      )}

      {previewTemplate && (
        <div className="staff-editor-overlay">
          <section className="staff-config-editor staff-template-preview" role="dialog" aria-modal="true" aria-labelledby="staff-template-preview-title">
            <header><div><span>PRATINJAU TEMPLATE</span><h2 id="staff-template-preview-title">{previewTemplate.nama_layanan}</h2></div><button type="button" onClick={() => setPreviewTemplate(null)} aria-label="Tutup pratinjau template"><X size={18} /></button></header>
            {muatLihat && <PdfSematan muat={muatLihat} judul={`Pratinjau template ${previewTemplate.nama_layanan}`} />}
            <p className="staff-config-helper"><FileText size={11} /> Pratinjau template tersimpan dengan data contoh (palsu), bertanda air DRAF.</p>
            <div className="staff-editor-actions"><button type="button" className="staff-editor-cancel" onClick={() => setPreviewTemplate(null)}>Tutup</button><button type="button" className="staff-editor-save" onClick={() => { setPreviewTemplate(null); openTemplateEditor(previewTemplate) }}><Pencil size={13} /> Edit Template</button></div>
          </section>
        </div>
      )}
    </>
  )
}
