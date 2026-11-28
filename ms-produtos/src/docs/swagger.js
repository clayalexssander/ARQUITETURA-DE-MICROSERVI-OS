const swaggerDocument = {
  openapi: '3.0.0',
  info: {
    title: 'API Microserviço de Produtos (ms-produtos)',
    version: '2.0.0',
    description: 'Microsserviço responsável pelo catálogo, inventário, replicação CQRS (db_query) e sincronização offline - DSW 3 (IFSP).'
  },
  servers: [
    {
      url: 'http://localhost:3001',
      description: 'Servidor Local'
    }
  ],
  tags: [
    { name: 'Produtos', description: 'Operações de catálogo e estoque (db_produtos + réplica db_query)' },
    { name: 'Resiliência & Query', description: 'Consultas no banco redundante (db_query) e fila de sincronização offline' }
  ],
  paths: {
    '/health': {
      get: {
        tags: ['Sistema'],
        summary: 'Verificação de saúde do serviço',
        responses: { 200: { description: 'Serviço operacional' } }
      }
    },
    '/produtos': {
      post: {
        tags: ['Produtos'],
        summary: 'Cadastra um novo produto e replica para db_query',
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['nome', 'preco', 'estoque'],
                properties: {
                  nome: { type: 'string', example: 'Teclado Mecânico Keychron K2' },
                  preco: { type: 'number', format: 'float', example: 650.00 },
                  descricao: { type: 'string', example: 'Switches Gateron Brown sem fio' },
                  estoque: { type: 'integer', example: 15 }
                }
              }
            }
          }
        },
        responses: {
          201: { description: 'Produto cadastrado com sucesso' },
          400: { description: 'Dados inválidos' }
        }
      },
      get: {
        tags: ['Produtos'],
        summary: 'Lista todos os produtos (com fallback automático para db_query)',
        responses: { 200: { description: 'Lista de produtos retornada com sucesso' } }
      }
    },
    '/produtos/{id}': {
      get: {
        tags: ['Produtos'],
        summary: 'Busca detalhes de um produto específico',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Detalhes do produto' }, 404: { description: 'Produto não encontrado' } }
      },
      put: {
        tags: ['Produtos'],
        summary: 'Atualiza um produto existente e replica para db_query',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          content: {
            'application/json': {
              schema: {
                type: 'object',
                properties: {
                  nome: { type: 'string' },
                  preco: { type: 'number' },
                  descricao: { type: 'string' },
                  estoque: { type: 'integer' }
                }
              }
            }
          }
        },
        responses: { 200: { description: 'Produto atualizado' }, 404: { description: 'Produto não encontrado' } }
      },
      delete: {
        tags: ['Produtos'],
        summary: 'Remove um produto de db_produtos e db_query',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        responses: { 200: { description: 'Produto excluído' }, 404: { description: 'Produto não encontrado' } }
      }
    },
    '/produtos/{id}/estoque': {
      patch: {
        tags: ['Produtos'],
        summary: 'Atualiza a quantidade de estoque por delta (+ ou -)',
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'integer' } }],
        requestBody: {
          required: true,
          content: {
            'application/json': {
              schema: {
                type: 'object',
                required: ['quantidadeDelta'],
                properties: {
                  quantidadeDelta: { type: 'integer', example: -1 }
                }
              }
            }
          }
        },
        responses: { 200: { description: 'Estoque atualizado' }, 400: { description: 'Estoque insuficiente' } }
      }
    },
    '/query/produtos': {
      get: {
        tags: ['Resiliência & Query'],
        summary: 'Lista produtos diretamente do banco redundante (db_query)',
        responses: { 200: { description: 'Catálogo redundante retornado' } }
      }
    },
    '/query/pedidos': {
      get: {
        tags: ['Resiliência & Query'],
        summary: 'Lista pedidos do banco redundante (db_query) caso ms-pedidos esteja fora do ar',
        responses: { 200: { description: 'Histórico redundante retornado' } }
      }
    },
    '/query/ranking': {
      get: {
        tags: ['Resiliência & Query'],
        summary: 'Ranking gamificado e conquistas a partir do banco redundante (db_query)',
        responses: { 200: { description: 'Ranking retornado' } }
      }
    },
    '/sync/fila': {
      get: {
        tags: ['Resiliência & Query'],
        summary: 'Lista operações na fila de sincronização offline',
        responses: { 200: { description: 'Fila retornada' } }
      }
    },
    '/sync/enfileirar': {
      post: {
        tags: ['Resiliência & Query'],
        summary: 'Enfileira operação offline na fila Store-and-Forward (db_query)',
        responses: { 202: { description: 'Operação armazenada para sincronização futura' } }
      }
    },
    '/sync/processar': {
      post: {
        tags: ['Resiliência & Query'],
        summary: 'Força processamento imediato das operações pendentes de ms-produtos',
        responses: { 200: { description: 'Fila processada' } }
      }
    }
  }
};

module.exports = swaggerDocument;
