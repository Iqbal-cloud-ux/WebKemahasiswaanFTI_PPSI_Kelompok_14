// Nomor telepon/WhatsApp: hanya angka, 10 sampai 15 digit (sama dengan server/src/utils/noHp.js; temuan uji T3).
// Huruf, spasi, tanda hubung, dan tanda + langsung dibuang saat diketik atau ditempel.
export const PANJANG_MAKS_HP = 15
export const hanyaAngkaHp = (nilai) => String(nilai || '').replace(/\D/g, '').slice(0, PANJANG_MAKS_HP)
