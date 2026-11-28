const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'API Microserviço de Pedidos (ms-pedidos)',
    version: '2.0.0',
    description: 'Microsserviço responsável pelo ciclo de vida dos pedidos com Snapshot Pattern, resiliência CQRS (db_query), sincronização offline e Ranking Gamificado - DSW 3 (IFSP).'
  },
  servers: [
    {
      url: 'http://localhost:3002',
      description: 'Servidor Local'
    }
  ],
  tags: [
    { name: 'Pedidos', description: 'Operações de pedidos de clientes (db_pedidos + réplica db_query)' },
    { name: 'Gamificação', description: 'Ranking de produtos mais pedidos, XP da loja e conquistas' },
    { name: 'Resiliência & Query', description: 'Consultas no banco redundante (db_query) e fila Store-and-Forward' }
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Sistema'],
        summary: 'Verificação de saúde do serviço',
        responses: { 200: { description: 'Serviço operacional' } }
      }
    },
    '/pedidos': {
      post: {
        tags: ['Pedidos'],
        summary: 'Cria um novo pedido (com fallback para db_query e PENDENTE_SYNC se ms-produtos estiver offline)',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['produtoId', 'quantidade'],
                properties: {
                  produtoId: { type: 'integer', example: 1 },
                  quantidade: { type: 'integer', example: 2 }
                }
              }
            }
          }
        },
        responses: {
          201: { description: 'Pedido criado com sucesso (REALIZADO)' },
          202: { description: 'ms-produtos offline: pedido salvo com snapshot de db_query (PENDENTE_SYNC)' },
          400: { description: 'Estoque insuficiente ou dados inválidos' },
          404: { description: 'Produto não encontrado' }
        }
      },
      get: {
        tags: ['Pedidos'],
        summary: 'Lista histórico de todos os pedidos (com fallback para db_query)',
        responses: { 200: { description: 'Lista de pedidos' } }
      }
    },
    '/pedidos/ranking': {
      get: {
        tags: ['Gamificação'],
        summary: 'Retorna ranking gamificado dos produtos mais pedidos, nível XP da loja e conquistas',
        responses: { 200: { description: 'Ranking e conquistas retornados com sucesso' } }
      }
    },
    '/pedidos/{id}': {
      get: {
        tags: ['Pedidos'],
        summary: 'Busca detalhes de um pedido específico',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Detalhes do pedido' }, 404: { description: 'Pedido não encontrado' } }
      }
    },
    '/pedidos/{id}/cancelar': {
      patch: {
        tags: ['Pedidos'],
        summary: 'Cancela um pedido e devolve o estoque (enfileira estorno se ms-produtos estiver offline)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: {
          200: { description: 'Pedido cancelado com sucesso' },
          400: { description: 'Pedido já se encontra cancelado' },
          404: { description: 'Pedido não encontrado' }
        }
      }
    },
    '/query/produtos': {
      get: {
        tags: ['Resiliência & Query'],
        summary: 'Lista produtos do banco redundante (db_query) caso ms-produtos esteja fora do ar',
        responses: { 200: { description: 'Catálogo redundante retornado' } }
      }
    },
    '/query/pedidos': {
      get: {
        tags: ['Resiliência & Query'],
        summary: 'Lista pedidos diretamente do banco redundante (db_query)',
        responses: { 200: { description: 'Pedidos redundantes retornados' } }
      }
    },
    '/sync/fila': {
      get: {
        tags: ['Resiliência & Query'],
        summary: 'Lista fila de operações offline pendentes e sincronizadas',
        responses: { 200: { description: 'Fila retornada' } }
      }
    },
    '/sync/enfileirar': {
      post: {
        tags: ['Resiliência & Query'],
        summary: 'Armazena operação offline (ex: novo produto com ms-produtos fora do ar)',
        responses: { 202: { description: 'Operação armazenada na fila redundante' } }
      }
    },
    '/sync/processar': {
      post: {
        tags: ['Resiliência & Query'],
        summary: 'Força drenagem da fila de pedidos e reconciliação de PENDENTE_SYNC',
        responses: { 200: { description: 'Sincronização concluída' } }
      }
    }
  }
};

module.exports = swaggerDocument;
