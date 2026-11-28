require('dotenv').config();
const app = require('./src/app');
const {
  ensureQueryDatabase,
  initQuerySchema,
  testConnection
} = require('./src/config/database');

const PORT = process.env.PORT || 3003;

async function startServer() {
  try {
    await ensureQueryDatabase();
    await testConnection();
    await initQuerySchema();

    app.listen(PORT, () => {
      console.log(`====================================================`);
      console.log(`  🛡️ ms-query (CQRS Redundante) rodando na porta ${PORT}`);
      console.log(`  📖 Swagger UI: http://localhost:${PORT}/api-docs`);
      console.log(`  🩺 Health check: http://localhost:${PORT}/health`);
      console.log(`====================================================`);
    });
  } catch (error) {
    console.error('[ms-query] Falha ao iniciar o servidor:', error);
    process.exit(1);
  }
}

startServer();
