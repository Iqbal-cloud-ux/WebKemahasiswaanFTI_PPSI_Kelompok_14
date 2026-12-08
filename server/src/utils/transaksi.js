const db = require('../config/db');

// Menjalankan fn(conn) dalam satu transaksi database. Bila fn melempar galat, semua perubahan
// dibatalkan (rollback) lalu galatnya diteruskan ke pemanggil.
// conn.setelahCommit: fungsi yang dijalankan hanya bila transaksi tersimpan (misalnya kirim email notifikasi);
// galatnya dicatat di konsol dan tidak memengaruhi hasil transaksi.
const denganTransaksi = async (fn) => {
  const conn = await db.getConnection();
  const setelahCommit = [];
  conn.setelahCommit = setelahCommit;
  try {
    await conn.beginTransaction();
    const hasil = await fn(conn);
    await conn.commit();
    for (const tugas of setelahCommit) {
      Promise.resolve().then(tugas).catch((error) => console.error('Tugas setelah transaksi gagal:', error.message));
    }
    return hasil;
  } catch (error) {
    await conn.rollback().catch(() => {});
    throw error;
  } finally {
    delete conn.setelahCommit;
    conn.release();
  }
};

module.exports = { denganTransaksi };
