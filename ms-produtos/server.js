require('dotenv').config();
const app = require('./src/app');
const {
  sequelize,
  ensureDatabasesExist,
  initQuerySchema,
  testConnection
} = require('./src/config/database');
const Produto = require('./src/models/Produto');
const querySyncService = require('./src/services/querySyncService');

const PORT = process.env.PORT || 3001;

// Proteção contra quedas em cascata por rejeições isoladas
process.on('unhandledRejection', (reason) => {
  console.error('[ms-produtos] Rejeição assíncrona isolada:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[ms-produtos] Exceção capturada (serviço mantido ativo):', err);
});

async function startServer() {
  try {
    await ensureDatabasesExist();
    await testConnection();

    // Sincroniza banco principal
    try {
      await sequelize.sync({ alter: false });
      console.log('[ms-produtos] Banco principal (db_produtos) sincronizado.');
    } catch (errDb) {
      console.error('[ms-produtos] Aviso: db_produtos indisponível na inicialização (fallback db_query ativo):', errDb.message);
    }

    // Sincroniza banco redundante (isolado para não impedir subida se houver falha parcial)
    try {
      await initQuerySchema();
      const syncInicial = await querySyncService.processarFilaProdutos(Produto);
      if (syncInicial.processados > 0) {
        console.log(`[ms-produtos] 🔄 ${syncInicial.processados} operação(ões) offline sincronizada(s) na inicialização.`);
      }
      await querySyncService.sincronizarTodosProdutosParaQuery(Produto);
    } catch (errQuery) {
      console.warn('[ms-produtos] Aviso ao inicializar db_query (rotas principais seguem ativas):', errQuery.message);
    }

    // Worker periódico (a cada 4s) para drenar fila de sincronização
    setInterval(() => {
      querySyncService.processarFilaProdutos(Produto).catch(() => {});
    }, 4000);

    app.listen(PORT, () => {
      console.log(`====================================================`);
      console.log(`  🚀 ms-produtos em execução na porta ${PORT}`);
      console.log(`  📖 Swagger UI disponível em: http://localhost:${PORT}/api-docs`);
      console.log(`  🩺 Health check: http://localhost:${PORT}/health`);
      console.log(`  🛡️ Banco Redundante (CQRS): db_query | Isolamento por rota ativo`);
      console.log(`====================================================`);
    });
  } catch (error) {
    console.error('[ms-produtos] Falha crítica ao iniciar o servidor:', error);
    process.exit(1);
  }
}

startServer();
