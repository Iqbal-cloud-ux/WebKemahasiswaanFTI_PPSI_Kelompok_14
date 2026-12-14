export const PANJANG_MAKS_HP = 15
export const hanyaAngkaHp = (nilai) => String(nilai || '').replace(/\D/g, '').slice(0, PANJANG_MAKS_HP)
