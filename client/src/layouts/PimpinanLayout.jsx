import { useState } from 'react'
import { Bell, ChevronDown, LogOut, Menu, UserRound, X } from 'lucide-react'
import { useSidebarTersembunyi } from '../hooks/useSidebarTersembunyi.js'
import { useNotifikasi } from '../hooks/useNotifikasi.js'
import { DaftarNotifikasi } from '../components/DaftarNotifikasi.jsx'

// Kerangka halaman pimpinan (Kepala Seksi Umum & Akademik, Kepala Kantor, Wakil Dekan I): sidebar kiri + bar atas.
// Memakai gaya yang sama dengan portal staf (layouts/portal.css, pages/staf/staf.css).
// navigasi = [{ kunci, label, icon }], activePage = kunci menu yang aktif.
// jumlah = { [kunci]: angka } untuk angka di menu (misalnya surat di antrean); 0 atau null tidak ditampilkan.
// onBukaNotifikasi(notifikasi) = membuka halaman tujuan notifikasi lonceng (surat atau Delegasi Wewenang).
export function PimpinanLayout({ nama, peranLabel, photoUrl, navigasi, activePage, sidebarOpen, setSidebarOpen, onOpenPage, onLogout, jumlah = {}, onBukaNotifikasi, children }) {
  const [profileOpen, setProfileOpen] = useState(false)
  const [notifikasiOpen, setNotifikasiOpen] = useState(false)
  const notifikasi = useNotifikasi()
  const [sidebarTersembunyi, setSidebarTersembunyi] = useSidebarTersembunyi()
  const initials = (nama || peranLabel).split(/\s+/).slice(0, 2).map((part) => part.charAt(0)).join('').toUpperCase()

  return (
    <main className={`staff-dashboard-page${sidebarTersembunyi ? ' sidebar-tersembunyi' : ''}`}>
      <aside className={`staff-sidebar${sidebarOpen ? ' is-open' : ''}`} aria-label={`Navigasi ${peranLabel}`}>
        <div className="staff-sidebar-brand">
          <img className="staff-brand-logo" src="/silma-ikon.png" alt="" />
          <strong>SILMA<small>Layanan Mahasiswa FTI Unand</small></strong>
          <button type="button" className="staff-sidebar-sembunyi" onClick={() => setSidebarTersembunyi(true)} aria-label="Sembunyikan menu" title="Sembunyikan menu"><Menu size={18} /></button>
          <button type="button" className="staff-sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="Tutup menu"><X size={18} /></button>
        </div>
        <div className="staff-workspace-label">RUANG KERJA</div>
        <div className="staff-workspace-name">{peranLabel}</div>
        <nav className="staff-side-nav">
          {navigasi.map(({ kunci, label, icon: Icon }) => (
            <button type="button" className={`staff-side-link${kunci === activePage ? ' active' : ''}`} key={kunci} onClick={() => onOpenPage(kunci)}>
              <Icon size={16} /><span>{label}</span>
              {jumlah[kunci] > 0 && <b className="staff-side-badge" aria-label={`${jumlah[kunci]} menunggu`}>{jumlah[kunci]}</b>}
            </button>
          ))}
        </nav>
        <div className="staff-side-divider" />
        <button type="button" className={`staff-side-link${activePage === 'profil' ? ' active' : ''}`} onClick={() => onOpenPage('profil')}><UserRound size={16} /><span>Profil</span></button>
        <div className="staff-sidebar-footer">Fakultas Teknologi Informasi<br />Universitas Andalas</div>
      </aside>
      {sidebarOpen && <button type="button" className="staff-sidebar-overlay" onClick={() => setSidebarOpen(false)} aria-label="Tutup menu navigasi" />}

      <div className="staff-workspace">
        <header className="staff-topbar">
          {sidebarTersembunyi && <button type="button" className="staff-sidebar-tampilkan" onClick={() => setSidebarTersembunyi(false)} aria-label="Tampilkan menu" title="Tampilkan menu"><Menu size={19} /></button>}
          <button type="button" className="staff-menu-toggle" onClick={() => setSidebarOpen(true)} aria-label="Buka menu"><Menu size={19} /></button>
          <div className="staff-topbar-title"><strong>{nama}</strong><span>{peranLabel}</span></div>
          <div className="staff-topbar-actions">
            <div className="staff-popover-anchor">
              <button type="button" className={`staff-icon-button${notifikasiOpen ? ' active' : ''}`} onClick={() => { setNotifikasiOpen((open) => !open); setProfileOpen(false) }} aria-label={notifikasi.belumDibaca ? `Notifikasi: ${notifikasi.belumDibaca} belum dibaca` : 'Notifikasi'} aria-expanded={notifikasiOpen}><Bell size={17} />{notifikasi.belumDibaca > 0 && <i />}</button>
              {notifikasiOpen && (
                <div className="staff-popover staff-notification-popover">
                  <strong>Notifikasi</strong>
                  <DaftarNotifikasi notifikasi={notifikasi} onBacaSemua={notifikasi.bacaSemua} onBuka={(item) => { setNotifikasiOpen(false); onBukaNotifikasi?.(item) }} />
                  <span>Diperbarui otomatis setiap menit</span>
                </div>
              )}
            </div>
            <div className="staff-popover-anchor">
              <button type="button" className="staff-profile-button" onClick={() => { setProfileOpen((open) => !open); setNotifikasiOpen(false) }} aria-expanded={profileOpen}>
                {photoUrl
                  ? <img className="staff-avatar" src={photoUrl} alt="" />
                  : <span className="staff-avatar">{initials}</span>}<ChevronDown size={14} />
              </button>
              {profileOpen && <div className="staff-popover staff-profile-popover"><strong>{nama}</strong><span>{peranLabel}</span><button type="button" aria-label="Lihat profil" onClick={(event) => { event.preventDefault(); event.stopPropagation(); setProfileOpen(false); onOpenPage('profil') }}><UserRound size={14} /> Lihat Profil</button><button type="button" className="staff-profile-logout" onClick={onLogout}><LogOut size={14} /> Keluar</button></div>}
            </div>
          </div>
        </header>

        <section className="staff-dashboard-content">{children}</section>
        <footer className="staff-dashboard-footer">Fakultas Teknologi Informasi, Universitas Andalas. © 2026</footer>
      </div>
    </main>
  )
}
