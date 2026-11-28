require('dotenv').config();
const app = require('./src/app');
const {
  sequelize,
  ensureDatabasesExist,
  ensurePedidoStatusEnum,
  initQuerySchema,
  testConnection
} = require('./src/config/database');
const Pedido = require('./src/models/Pedido');
const produtoService = require('./src/services/produtoService');
const querySyncService = require('./src/services/querySyncService');

const PORT = process.env.PORT || 3002;

// Proteção contra quedas em cascata por rejeições isoladas
process.on('unhandledRejection', (reason) => {
  console.error('[ms-pedidos] Rejeição assíncrona isolada:', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[ms-pedidos] Exceção capturada (serviço mantido ativo):', err);
});

async function startServer() {
  try {
    await ensureDatabasesExist();
    await testConnection();

    // Sincroniza banco principal
    try {
      await sequelize.sync({ alter: false });
      await ensurePedidoStatusEnum();
      console.log('[ms-pedidos] Banco principal (db_pedidos) sincronizado.');
    } catch (errDb) {
      console.error('[ms-pedidos] Aviso: db_pedidos indisponível na inicialização (fallback db_query ativo):', errDb.message);
    }

    // Sincroniza banco redundante e drena pendências (isolado de falhas parciais)
    try {
      await initQuerySchema();
      const syncInicial = await querySyncService.processarFilaPedidos(Pedido, produtoService);
      if (syncInicial.processados > 0) {
        console.log(`[ms-pedidos] 🔄 ${syncInicial.processados} operação(ões) offline sincronizada(s) na inicialização.`);
      }
      await querySyncService.reconciliarPedidosPendentesSync(Pedido, produtoService);
      await querySyncService.sincronizarTodosPedidosParaQuery(Pedido);
    } catch (errQuery) {
      console.warn('[ms-pedidos] Aviso ao inicializar db_query (rotas principais seguem ativas):', errQuery.message);
    }

    // Workers periódicos (a cada 4s) para drenar fila e reconciliar estoque com ms-produtos
    setInterval(async () => {
      try {
        await querySyncService.processarFilaPedidos(Pedido, produtoService);
        await querySyncService.reconciliarPedidosPendentesSync(Pedido, produtoService);
      } catch {
        // Isola falha de tick para não afetar o serviço
      }
    }, 4000);

    app.listen(PORT, () => {
      console.log(`====================================================`);
      console.log(`  🚀 ms-pedidos em execução na porta ${PORT}`);
      console.log(`  📖 Swagger UI disponível em: http://localhost:${PORT}/api-docs`);
      console.log(`  🩺 Health check: http://localhost:${PORT}/health`);
      console.log(`  🏆 Ranking Gamificado: http://localhost:${PORT}/pedidos/ranking`);
      console.log(`  🛡️ Banco Redundante (CQRS): db_query | Isolamento por rota ativo`);
      console.log(`  🔗 Conectado a ms-produtos: ${process.env.MS_PRODUTOS_URL || 'http://localhost:3001'}`);
      console.log(`====================================================`);
    });
  } catch (error) {
    console.error('[ms-pedidos] Falha crítica ao iniciar o servidor:', error);
    process.exit(1);
  }
}

startServer();
