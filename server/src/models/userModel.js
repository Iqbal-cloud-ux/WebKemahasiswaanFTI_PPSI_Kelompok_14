const db = require('../config/db');

const User = {
  findByIdentifierOrEmail: async (identifierOrEmail) => {
    const query = `
      SELECT * FROM users 
      WHERE identifier = ? OR email = ? 
      LIMIT 1
    `;
    const [rows] = await db.query(query, [identifierOrEmail, identifierOrEmail]);
    return rows[0];
  },

  findById: async (id) => {
    const query = `SELECT * FROM users WHERE id = ?`;
    const [rows] = await db.query(query, [id]);
    return rows[0];
  },

  statusAkses: async (id) => {
    const daftarKolom = [
      'role, is_active, angkatan, tgl_lulus, tambahan_semester, versi_token, wajib_ganti_sandi',
      'role, is_active, angkatan, tgl_lulus, tambahan_semester',
      'role, is_active',
      'role',
    ];
    for (const [urutan, kolom] of daftarKolom.entries()) {
      try {
        const [rows] = await db.query(`SELECT ${kolom} FROM users WHERE id = ?`, [id]);
        return rows[0] && { is_active: 1, ...rows[0] };
      } catch (error) {
        if (error.code !== 'ER_BAD_FIELD_ERROR' || urutan === daftarKolom.length - 1) throw error;
      }
    }
    return undefined;
  },

  emailDipakaiAkunLain: async (email, id) => {
    const [rows] = await db.query('SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1', [email, id]);
    return rows.length > 0;
  },

  identifierDipakaiAkunLain: async (identifier, id) => {
    const [rows] = await db.query('SELECT id FROM users WHERE identifier = ? AND id <> ? LIMIT 1', [identifier, id]);
    return rows.length > 0;
  },

  ubahIdentitas: async (id, { nama, identifier }) => {
    await db.query('UPDATE users SET nama = ?, identifier = ? WHERE id = ?', [nama, identifier, id]);
  },

  ubahKontak: async (id, { email, noHp, emailNotifikasi }) => {
    if (emailNotifikasi === undefined) {
      await db.query('UPDATE users SET email = ?, no_hp = ? WHERE id = ?', [email, noHp, id]);
      return;
    }
    await db.query('UPDATE users SET email = ?, no_hp = ?, email_notifikasi = ? WHERE id = ?', [email, noHp, emailNotifikasi, id]);
  },

  ubahFotoProfil: async (id, fotoProfil) => {
    await db.query('UPDATE users SET foto_profil = ? WHERE id = ?', [fotoProfil, id]);
  },

  ubahPassword: async (id, passwordHash, emailNotifikasi) => {
    if (emailNotifikasi !== undefined) {
      await db.query(
        `UPDATE users SET password = ?, email_notifikasi = ?, wajib_ganti_sandi = 0, sandi_awal_kedaluwarsa = NULL,
           versi_token = versi_token + 1 WHERE id = ?`,
        [passwordHash, emailNotifikasi, id]
      );
      return;
    }
    try {
      await db.query(
        'UPDATE users SET password = ?, wajib_ganti_sandi = 0, sandi_awal_kedaluwarsa = NULL, versi_token = versi_token + 1 WHERE id = ?',
        [passwordHash, id]
      );
    } catch (error) {
      if (error.code !== 'ER_BAD_FIELD_ERROR') throw error;
      await db.query('UPDATE users SET password = ? WHERE id = ?', [passwordHash, id]);
    }
  },

  naikkanVersiToken: async (id) => {
    try {
      await db.query('UPDATE users SET versi_token = versi_token + 1 WHERE id = ?', [id]);
    } catch (error) {
      if (error.code !== 'ER_BAD_FIELD_ERROR') throw error;
    }
  },
};

module.exports = User;