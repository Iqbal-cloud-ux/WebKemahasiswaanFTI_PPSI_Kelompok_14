import { useState } from 'react'
import { Archive, BarChart3, Bell, ChevronDown, FilePlus2, FileText, Home, Inbox, LogOut, Menu, UserRound, Users, X } from 'lucide-react'
import { useSidebarTersembunyi } from '../hooks/useSidebarTersembunyi.js'
import { useNotifikasi } from '../hooks/useNotifikasi.js'
import { DaftarNotifikasi } from '../components/DaftarNotifikasi.jsx'

// Kerangka halaman staf: sidebar kiri + bar atas. Gaya ada di layouts/portal.css.
const NAVIGATION = [
  { label: 'Beranda', icon: Home },
  { label: 'Daftar Pengajuan', icon: Inbox },
  { label: 'Draf Surat', icon: FileText },
  { label: 'Arsip Surat', icon: Archive },
  { label: 'Jenis Layanan & Template', icon: FilePlus2 },
  { label: 'Manajemen Akun', icon: Users },
]

// tugas = { periksa, draf } dari data pengajuan sungguhan (StafPortal), atau null selama belum dimuat.
// menuTambahan = [{ label, icon, jumlah? }] di bawah menu utama (misalnya menu pengganti/Plh. dari delegasi wewenang).
// Lonceng juga memuat notifikasi milik staf (misalnya ditunjuk atau dicabut sebagai Plh.); onBukaNotifikasi(notifikasi)
// membuka halaman tujuannya.
export function StaffLayout({ staffName, initials, photoUrl, activePage, sidebarOpen, setSidebarOpen, onOpenPage, onLogout, tugas, menuTambahan = [], onBukaNotifikasi, children }) {
  const notifikasi = useNotifikasi()
  const [profileOpen, setProfileOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [sidebarTersembunyi, setSidebarTersembunyi] = useSidebarTersembunyi()
  const totalTugas = tugas ? tugas.periksa + tugas.draf : 0
  const adaBaru = totalTugas > 0 || notifikasi.belumDibaca > 0
  const bukaTugas = (label, filter) => { setNotificationsOpen(false); onOpenPage(label, filter) }

  return (
    <main className={`staff-dashboard-page${activePage === 'Rekapitulasi & Laporan' ? ' staff-report-print-page' : ''}${sidebarTersembunyi ? ' sidebar-tersembunyi' : ''}`}>
      <aside className={`staff-sidebar${sidebarOpen ? ' is-open' : ''}`} aria-label="Navigasi staff akademik">
        <div className="staff-sidebar-brand">
          <img className="staff-brand-logo" src="/silma-ikon.png" alt="" />
          <strong>SILMA<small>Layanan Mahasiswa FTI Unand</small></strong>
          <button type="button" className="staff-sidebar-sembunyi" onClick={() => setSidebarTersembunyi(true)} aria-label="Sembunyikan menu" title="Sembunyikan menu"><Menu size={18} /></button>
          <button type="button" className="staff-sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Tutup menu"><X size={18} /></button>
        </div>
        <div className="staff-workspace-label">RUANG KERJA</div>
        <div className="staff-workspace-name">Staf Akademik</div>
        <nav className="staff-side-nav">
          {[...NAVIGATION, ...menuTambahan].map(({ label, icon: Icon, jumlah }) => (
            <button type="button" className={`staff-side-link${label === activePage ? ' active' : ''}`} key={label} onClick={() => onOpenPage(label)}>
              <Icon size={16} /><span>{label}</span>
              {jumlah > 0 && <b className="staff-side-badge" aria-label={`${jumlah} menunggu`}>{jumlah}</b>}
            </button>
          ))}
        </nav>
        <div className="staff-side-divider" />
        <button type="button" className={`staff-side-link${activePage === 'Rekapitulasi & Laporan' ? ' active' : ''}`} onClick={() => onOpenPage('Rekapitulasi & Laporan')}><BarChart3 size={16} /><span>Rekapitulasi &amp; Laporan</span></button>
        <button type="button" className="staff-side-link" onClick={() => onOpenPage('Profil')}><UserRound size={16} /><span>Profil</span></button>
        <div className="staff-sidebar-footer">Fakultas Teknologi Informasi<br />Universitas Andalas</div>
      </aside>
      {sidebarOpen && <button type="button" className="staff-sidebar-overlay" onClick={() => setSidebarOpen(false)} aria-label="Tutup menu navigasi" />}

      <div className="staff-workspace">
        <header className="staff-topbar">
          {sidebarTersembunyi && <button type="button" className="staff-sidebar-tampilkan" onClick={() => setSidebarTersembunyi(false)} aria-label="Tampilkan menu" title="Tampilkan menu"><Menu size={19} /></button>}
          <button type="button" className="staff-menu-toggle" onClick={() => setSidebarOpen(true)} aria-label="Buka menu"><Menu size={19} /></button>
          <div className="staff-topbar-title"><strong>{staffName}</strong><span>Staf Akademik</span></div>
          <div className="staff-topbar-actions">
            <div className="staff-popover-anchor">
              <button type="button" className={`staff-icon-button${notificationsOpen ? ' active' : ''}`} onClick={() => { setNotificationsOpen((open) => !open); setProfileOpen(false) }} aria-label={adaBaru ? `Notifikasi: ${totalTugas} tugas menunggu, ${notifikasi.belumDibaca} notifikasi belum dibaca` : 'Notifikasi'} aria-expanded={notificationsOpen}><Bell size={17} />{adaBaru && <i />}</button>
              {notificationsOpen && (
                <div className="staff-popover staff-notification-popover">
                  <strong>Tugas menunggu</strong>
                  {!tugas && <p>Memuat data pengajuan...</p>}
                  {tugas && totalTugas === 0 && <p>Tidak ada pengajuan yang menunggu tindakan Anda.</p>}
                  {tugas?.periksa > 0 && <button type="button" className="staff-notification-item" onClick={() => bukaTugas('Daftar Pengajuan', { tab: 'Perlu Diverifikasi' })}>{tugas.periksa} pengajuan menunggu pemeriksaan berkas</button>}
                  {tugas?.draf > 0 && <button type="button" className="staff-notification-item" onClick={() => bukaTugas('Draf Surat')}>{tugas.draf} pengajuan perlu disusun atau direvisi drafnya</button>}
                  <strong className="staff-notification-judul">Notifikasi</strong>
                  <DaftarNotifikasi notifikasi={notifikasi} onBacaSemua={notifikasi.bacaSemua} onBuka={(item) => { setNotificationsOpen(false); onBukaNotifikasi?.(item) }} />
                  <span>Diperbarui otomatis setiap menit</span>
                </div>
              )}
            </div>
            <div className="staff-popover-anchor">
              <button type="button" className="staff-profile-button" onClick={() => { setProfileOpen((open) => !open); setNotificationsOpen(false) }} aria-expanded={profileOpen}>
                {photoUrl
                  ? <img className="staff-avatar" src={photoUrl} alt="" />
                  : <span className="staff-avatar">{initials || 'SA'}</span>}<ChevronDown size={14} />
              </button>
              {profileOpen && <div className="staff-popover staff-profile-popover"><strong>{staffName}</strong><span>Staf Akademik</span><button type="button" aria-label="Lihat profil" onClick={(event) => { event.preventDefault(); event.stopPropagation(); setProfileOpen(false); onOpenPage('Profil') }}><UserRound size={14} /> Lihat Profil</button><button type="button" className="staff-profile-logout" onClick={onLogout}><LogOut size={14} /> Keluar</button></div>}
            </div>
          </div>
        </header>

        <section className="staff-dashboard-content">{children}</section>
        <footer className="staff-dashboard-footer">Fakultas Teknologi Informasi, Universitas Andalas. © 2026</footer>
      </div>
    </main>
  )
}
