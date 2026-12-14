const PENANDA = 'data-ditandai-salah'

export function tandaiSalah(kolom, fokus = true) {
  if (!kolom) return
  kolom.setAttribute('aria-invalid', 'true')
  kolom.setAttribute(PENANDA, '')
  if (fokus) {
    kolom.scrollIntoView({ behavior: 'smooth', block: 'center' })
    kolom.focus({ preventScroll: true })
  }
}

export function hapusTandaSalah(kolom) {
  if (!kolom?.hasAttribute?.(PENANDA)) return
  kolom.removeAttribute('aria-invalid')
  kolom.removeAttribute(PENANDA)
}

export function pasangValidasiForm() {
  let sudahFokus = false

  document.addEventListener('invalid', (event) => {
    event.preventDefault()
    tandaiSalah(event.target, !sudahFokus)
    if (!sudahFokus) {
      sudahFokus = true
      setTimeout(() => { sudahFokus = false }, 0)
    }
  }, true)

  const periksaUlang = (event) => {
    const kolom = event.target
    if (kolom?.hasAttribute?.(PENANDA) && (!kolom.validity || kolom.validity.valid)) hapusTandaSalah(kolom)
  }
  document.addEventListener('input', periksaUlang, true)
  document.addEventListener('change', periksaUlang, true)
}
