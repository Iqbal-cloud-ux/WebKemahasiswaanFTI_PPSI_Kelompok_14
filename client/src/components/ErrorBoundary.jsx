import { Component } from 'react'
import { AlertTriangle } from 'lucide-react'
import { KartuPesanPenuh, KartuPesanPortal } from './KartuPesan.jsx'

const PESAN = 'Terjadi kesalahan saat menampilkan halaman ini. Coba muat ulang halaman; bila masih terjadi, laporkan ke tim pengembang.'

const muatUlang = () => window.location.reload()

const GalatHalaman = () => <KartuPesanPortal ikon={AlertTriangle} pesan={PESAN} tombol="Muat ulang halaman" onTombol={muatUlang} />

const GalatPenuh = () => <KartuPesanPenuh alert judul="Terjadi kesalahan" pesan={PESAN} tombol="Muat ulang halaman" onTombol={muatUlang} />

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null, resetKey: props.resetKey }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  static getDerivedStateFromProps(props, state) {
    return props.resetKey !== state.resetKey ? { error: null, resetKey: props.resetKey } : null
  }

  componentDidCatch(error, info) {
    console.error('Galat tampilan:', error, info.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return this.props.penuh ? <GalatPenuh /> : <GalatHalaman />
  }
}
