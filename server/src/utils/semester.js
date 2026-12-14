const BULAN_MULAI_GANJIL = 8;

const hitungSemester = (angkatan, tanggal = new Date()) => {
  const tahunMasuk = Number(angkatan);
  if (!Number.isInteger(tahunMasuk) || tahunMasuk <= 0) return null;
  const selisihTahun = tanggal.getFullYear() - tahunMasuk;
  const semester = tanggal.getMonth() + 1 >= BULAN_MULAI_GANJIL ? selisihTahun * 2 + 1 : selisihTahun * 2;
  return semester > 0 ? semester : null;
};

const semesterAkademik = (tanggal = new Date()) => {
  const tahun = tanggal.getFullYear();
  const ganjil = tanggal.getMonth() + 1 >= BULAN_MULAI_GANJIL;
  const awal = ganjil ? tahun : tahun - 1;
  return { semester: ganjil ? 'Ganjil' : 'Genap', tahunAkademik: `${awal}/${awal + 1}` };
};

module.exports = { hitungSemester, semesterAkademik };
