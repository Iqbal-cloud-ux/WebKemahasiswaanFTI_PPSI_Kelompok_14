const db = require('../config/db');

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
