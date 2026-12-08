const app = require('./src/app');
const { mulaiPekerjaEmail } = require('./src/services/emailService');
const { mulaiCadanganHarian } = require('./src/services/cadanganHarianService');
const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
  console.log(`Server Backend berjalan di http://localhost:${PORT}`);
  mulaiPekerjaEmail();
  mulaiCadanganHarian();
});