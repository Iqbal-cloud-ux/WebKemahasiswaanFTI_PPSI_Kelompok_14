const { sendError, sendSuccess } = require('../utils/responseHandler');
const { tanganiGalat } = require('../utils/galat');
const rekapService = require('../services/rekapService');

const bacaFilter = (query) => ({
  mulai: query.mulai,
  sampai: query.sampai,
  jenisLayananId: query.jenis_layanan_id,
  status: query.status,
  prodi: query.prodi,
});

const ambilRekap = async (req, res) => {
  try {
    const data = await rekapService.ambilRekap(
      bacaFilter(req.query),
      { id: req.user.id, role: req.user.role }
    );
    res.set({ 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' });
    return sendSuccess(res, 'Rekapitulasi berhasil dimuat', data);
  } catch (error) {
    return tanganiGalat(res, error, 'Rekapitulasi Laporan');
  }
};

// format=xlsx (Excel) atau csv. PDF dibuat di client lewat cetak browser.
const FORMAT_EKSPOR = {
  csv: { fungsi: 'eksporCsv', tipe: 'text/csv; charset=utf-8' },
  xlsx: { fungsi: 'eksporExcel', tipe: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' },
};

const eksporRekap = async (req, res) => {
  const format = FORMAT_EKSPOR[req.query.format];
  if (!format) return sendError(res, 'Format ekspor tidak didukung. Pilih Excel (.xlsx) atau CSV', 400);
  try {
    const { buffer, namaFile } = await rekapService[format.fungsi](
      bacaFilter(req.query),
      { id: req.user.id, role: req.user.role },
      req.ip
    );
    res.set({
      'Content-Type': format.tipe,
      'Content-Length': buffer.length,
      'Content-Disposition': `attachment; filename="${namaFile}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    });
    return res.end(buffer);
  } catch (error) {
    return tanganiGalat(res, error, 'Ekspor Rekapitulasi');
  }
};

module.exports = { ambilRekap, eksporRekap };
