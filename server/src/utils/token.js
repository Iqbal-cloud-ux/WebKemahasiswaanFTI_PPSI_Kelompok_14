const jwt = require('jsonwebtoken');

const MASA_SESI = process.env.JWT_EXPIRES_IN || '30m';

const buatToken = (user) => jwt.sign(
  { id: user.id, identifier: user.identifier, nama: user.nama, role: user.role, v: Number(user.versi_token || 0) },
  process.env.JWT_SECRET,
  { expiresIn: MASA_SESI }
);

module.exports = { buatToken };
