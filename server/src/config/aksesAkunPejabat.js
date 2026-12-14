const PERAN_ADMIN_AKUN_PEJABAT = ['kasi'];

const PERAN_PENGELOLA_AKUN_PEJABAT = ['dekan', ...PERAN_ADMIN_AKUN_PEJABAT.filter((peran) => !['dekan', 'mahasiswa'].includes(peran))];

const bolehKelolaAkunPejabat = (peran) => PERAN_PENGELOLA_AKUN_PEJABAT.includes(peran);

module.exports = { PERAN_ADMIN_AKUN_PEJABAT, PERAN_PENGELOLA_AKUN_PEJABAT, bolehKelolaAkunPejabat };
