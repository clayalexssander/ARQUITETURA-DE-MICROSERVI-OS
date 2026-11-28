const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'API Microserviço Redundante de Query & Sync (ms-query)',
    version: '1.0.0',
    description: 'Serviço CQRS de leitura redundante (db_query) e fila Store-and-Forward para alta disponibilidade - DSW 3 (IFSP).'
  },
  servers: [{ url: 'http://localhost:3003', description: 'Servidor Local' }],
  paths: {
    '/health': {
      get: { summary: 'Health check do ms-query', responses: { 200: { description: 'Serviço operacional' } } }
    },
    '/query/produtos': {
      get: { summary: 'Lista catálogo redundante (db_query.produtos_query)', responses: { 200: { description: 'OK' } } }
    },
    '/query/pedidos': {
      get: { summary: 'Lista histórico redundante (db_query.pedidos_query)', responses: { 200: { description: 'OK' } } }
    },
    '/query/ranking': {
      get: { summary: 'Ranking gamificado e conquistas a partir de db_query', responses: { 200: { description: 'OK' } } }
    },
    '/sync/fila': {
      get: { summary: 'Lista fila de operações offline pendentes/sincronizadas', responses: { 200: { description: 'OK' } } }
    },
    '/sync/enfileirar': {
      post: { summary: 'Armazena operação offline para sincronização posterior', responses: { 202: { description: 'Enfileirado' } } }
    }
  }
};

module.exports = swaggerDocument;
