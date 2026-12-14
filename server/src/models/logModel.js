const db = require('../config/db');

const LogAktivitas = {
  create: async ({ userId = null, action, description, ipAddress = null }, executor = db) => {
    const query = `
      INSERT INTO log_aktivitas (user_id, action, description, ip_address)
      VALUES (?, ?, ?, ?)
    `;
    await executor.query(query, [userId, action, description, ipAddress]);
  }
};

const catatAktivitas = async (data) => {
  try {
    await LogAktivitas.create(data);
  } catch (error) {
    console.error('Gagal menulis log_aktivitas:', error.message);
  }
};

module.exports = { LogAktivitas, catatAktivitas };
