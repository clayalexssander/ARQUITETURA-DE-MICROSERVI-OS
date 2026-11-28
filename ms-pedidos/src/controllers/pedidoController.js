const Pedido = require('../models/Pedido');
const produtoService = require('../services/produtoService');
const querySyncService = require('../services/querySyncService');

// POST /pedidos - Criação de novo pedido (síncrono com ms-produtos OU resiliente via db_query)
exports.criarPedido = async (req, res) => {
  try {
    const { produtoId, quantidade } = req.body;
    const syncId = req.headers['x-sync-id'] || req.body.syncId || null;

    if (!produtoId || quantidade === undefined) {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'Os campos produtoId e quantidade são obrigatórios.'
      });
    }

    const qtd = parseInt(quantidade, 10);
    if (isNaN(qtd) || qtd <= 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'A quantidade solicitada deve ser um número inteiro maior que zero.'
      });
    }

    if (syncId) {
      const check = await querySyncService.registrarSyncConcluido({
        syncId,
        destino: 'ms-pedidos',
        tipoOperacao: 'CRIAR_PEDIDO',
        payload: { produtoId: parseInt(produtoId, 10), quantidade: qtd }
      });
      if (check.jaProcessado) {
        return res.status(200).json({
          sucesso: true,
          duplicadoIgnorado: true,
          mensagem: 'Pedido já sincronizado anteriormente (idempotência).'
        });
      }
    }

    const resultado = await querySyncService.criarPedidoComResiliencia({
      produtoId,
      quantidade: qtd,
      PedidoModel: Pedido,
      produtoService
    });

    const mensagem = resultado.modoResiliencia
      ? 'ms-produtos está offline! Pedido gravado com snapshot do Banco Redundante (db_query) e marcado como PENDENTE_SYNC. O estoque será reconciliado automaticamente quando o serviço voltar.'
      : 'Pedido realizado com sucesso!';

    return res.status(resultado.statusCode).json({
      sucesso: true,
      modoResiliencia: resultado.modoResiliencia,
      pendenteSync: resultado.modoResiliencia,
      fonteValidacao: resultado.modoResiliencia ? 'db_query' : 'ms-produtos',
      mensagem,
      dados: resultado.pedido
    });
  } catch (error) {
    if (error.statusCode === 400 || error.statusCode === 404 || error.statusCode === 503) {
      return res.status(error.statusCode).json({
        sucesso: false,
        mensagem: error.message
      });
    }
    console.error('[ms-pedidos] Erro ao processar criação de pedido:', error);
    return res.status(500).json({
      sucesso: false,
      mensagem: 'Erro interno ao processar criação do pedido.',
      erro: error.message
    });
  }
};

// GET /pedidos - Lista histórico de pedidos (com fallback para db_query)
exports.listarPedidos = async (req, res) => {
  try {
    const pedidos = await Pedido.findAll({
      order: [['id', 'DESC']]
    });

    return res.status(200).json({
      sucesso: true,
      fonte: 'db_pedidos',
      modoResiliencia: false,
      total: pedidos.length,
      dados: pedidos
    });
  } catch (error) {
    console.warn('[ms-pedidos] Falha no banco principal db_pedidos, acionando fallback db_query:', error.message);
    try {
      const pedidosQuery = await querySyncService.buscarPedidosDaQuery();
      return res.status(200).json({
        sucesso: true,
        fonte: 'db_query',
        modoResiliencia: true,
        mensagem: 'Histórico carregado do banco redundante (db_query).',
        total: pedidosQuery.length,
        dados: pedidosQuery
      });
    } catch {
      return res.status(500).json({
        sucesso: false,
        mensagem: 'Erro interno ao listar pedidos.',
        erro: error.message
      });
    }
  }
};

// GET /pedidos/ranking - Ranking gamificado de produtos mais pedidos, XP e Conquistas
exports.obterRankingGamificado = async (req, res) => {
  try {
    const pedidos = await Pedido.findAll({ order: [['id', 'DESC']] });
    const synced = await querySyncService.contarItensSincronizadosOffline();
    const dados = querySyncService.montarGamificacao(
      pedidos.map((p) => p.toJSON()),
      synced
    );

    return res.status(200).json({
      sucesso: true,
      fonte: 'db_pedidos',
      modoResiliencia: false,
      dados
    });
  } catch (error) {
    console.warn('[ms-pedidos] Falha ao calcular ranking em db_pedidos, usando fallback db_query:', error.message);
    try {
      const dados = await querySyncService.calcularRankingDaQuery();
      return res.status(200).json({
        sucesso: true,
        fonte: 'db_query',
        modoResiliencia: true,
        dados
      });
    } catch (fallbackErr) {
      return res.status(500).json({
        sucesso: false,
        mensagem: 'Erro interno ao calcular ranking gamificado.',
        erro: fallbackErr.message
      });
    }
  }
};

// GET /pedidos/:id - Detalhes de um pedido específico (com fallback db_query)
exports.buscarPorId = async (req, res) => {
  try {
    const { id } = req.params;
    const pedido = await Pedido.findByPk(id);

    if (!pedido) {
      return res.status(404).json({
        sucesso: false,
        mensagem: `Pedido com ID ${id} não foi encontrado.`
      });
    }

    return res.status(200).json({
      sucesso: true,
      fonte: 'db_pedidos',
      modoResiliencia: false,
      dados: pedido
    });
  } catch (error) {
    console.warn('[ms-pedidos] Falha em db_pedidos ao buscar pedido por ID, usando fallback db_query:', error.message);
    try {
      const pedidoQuery = await querySyncService.buscarPedidoDaQueryPorId(req.params.id);
      if (!pedidoQuery) {
        return res.status(404).json({
          sucesso: false,
          mensagem: `Pedido com ID ${req.params.id} não foi encontrado.`
        });
      }
      return res.status(200).json({
        sucesso: true,
        fonte: 'db_query',
        modoResiliencia: true,
        dados: pedidoQuery
      });
    } catch {
      return res.status(500).json({
        sucesso: false,
        mensagem: 'Erro interno ao buscar pedido.',
        erro: error.message
      });
    }
  }
};

// PATCH /pedidos/:id/cancelar - Cancelar pedido e devolver estoque (com resiliência se ms-produtos offline)
exports.cancelarPedido = async (req, res) => {
  try {
    const { id } = req.params;
    const pedido = await Pedido.findByPk(id);

    if (!pedido) {
      return res.status(404).json({
        sucesso: false,
        mensagem: `Pedido com ID ${id} não encontrado.`
      });
    }

    if (pedido.status === 'CANCELADO') {
      return res.status(400).json({
        sucesso: false,
        mensagem: `O pedido ${id} já se encontra cancelado.`
      });
    }

    const eraRealizado = pedido.status === 'REALIZADO';
    pedido.status = 'CANCELADO';
    await pedido.save();
    await querySyncService.replicarPedidoParaQuery(pedido);

    let estornoEnfileirado = false;
    if (eraRealizado) {
      const resEstoque = await produtoService.atualizarEstoque(pedido.produtoId, pedido.quantidade);
      if (!resEstoque.ok && resEstoque.isOffline) {
        estornoEnfileirado = true;
        await querySyncService.enfileirarOperacaoOffline({
          syncId: `estorno-pedido-${pedido.id}`,
          destino: 'ms-produtos',
          tipoOperacao: 'ATUALIZAR_ESTOQUE',
          payload: {
            pedidoId: pedido.id,
            produtoId: pedido.produtoId,
            nomeProduto: pedido.nomeProduto,
            quantidadeDelta: pedido.quantidade
          }
        });
        await querySyncService.ajustarEstoqueTentativoNaQuery(pedido.produtoId, pedido.quantidade);
      }
    } else {
      // Estoque só havia sido abatido tentativamente na projeção db_query
      await querySyncService.ajustarEstoqueTentativoNaQuery(pedido.produtoId, pedido.quantidade);
    }

    return res.status(200).json({
      sucesso: true,
      estornoEnfileirado,
      mensagem: estornoEnfileirado
        ? `Pedido ${id} cancelado. Como ms-produtos está offline, o estorno de estoque foi enfileirado para sincronização automática.`
        : `Pedido ${id} cancelado com sucesso. Estoque do item devolvido ao catálogo.`,
      dados: pedido
    });
  } catch (error) {
    console.error('[ms-pedidos] Erro ao cancelar pedido:', error);
    return res.status(500).json({
      sucesso: false,
      mensagem: 'Erro interno ao cancelar pedido.',
      erro: error.message
    });
  }
};

// =========================================================================
// ROTAS RESILIENTES DE QUERY (CQRS db_query) E FILA DE SINCRONIZAÇÃO
// =========================================================================

// GET /query/produtos - Fallback quando ms-produtos está fora do ar
exports.listarProdutosQuery = async (req, res) => {
  try {
    const dados = await querySyncService.buscarProdutosDaQuery();
    return res.status(200).json({
      sucesso: true,
      fonte: 'db_query (via ms-pedidos)',
      modoResiliencia: true,
      total: dados.length,
      dados
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao consultar produtos em db_query.', erro: error.message });
  }
};

// GET /query/produtos/:id
exports.buscarProdutoQueryPorId = async (req, res) => {
  try {
    const dado = await querySyncService.buscarProdutoDaQueryPorId(req.params.id);
    if (!dado) {
      return res.status(404).json({ sucesso: false, mensagem: `Produto ${req.params.id} não encontrado em db_query.` });
    }
    return res.status(200).json({
      sucesso: true,
      fonte: 'db_query (via ms-pedidos)',
      modoResiliencia: true,
      dados: dado
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao consultar produto em db_query.', erro: error.message });
  }
};

// GET /query/pedidos
exports.listarPedidosQuery = async (req, res) => {
  try {
    const dados = await querySyncService.buscarPedidosDaQuery();
    return res.status(200).json({
      sucesso: true,
      fonte: 'db_query (via ms-pedidos)',
      modoResiliencia: true,
      total: dados.length,
      dados
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao consultar pedidos em db_query.', erro: error.message });
  }
};

// GET /query/ranking
exports.obterRankingQuery = async (req, res) => {
  try {
    const dados = await querySyncService.calcularRankingDaQuery();
    return res.status(200).json({
      sucesso: true,
      fonte: 'db_query (via ms-pedidos)',
      modoResiliencia: true,
      dados
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao consultar ranking em db_query.', erro: error.message });
  }
};

// GET /sync/fila
exports.listarFilaSync = async (req, res) => {
  try {
    const fila = await querySyncService.listarFilaSincronizacao();
    return res.status(200).json({
      sucesso: true,
      ...fila
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao consultar fila de sincronização.', erro: error.message });
  }
};

// POST /sync/enfileirar - Armazena dados enquanto outro serviço (ex: ms-produtos) está offline
exports.enfileirarSync = async (req, res) => {
  try {
    const { syncId, destino, tipoOperacao, payload } = req.body;
    if (!destino || !tipoOperacao || !payload) {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'Campos destino, tipoOperacao e payload são obrigatórios.'
      });
    }

    const resultado = await querySyncService.enfileirarOperacaoOffline({
      syncId,
      destino,
      tipoOperacao,
      payload
    });

    return res.status(202).json({
      sucesso: true,
      enfileirado: true,
      camadaArmazenamento: 'db_query.fila_sincronizacao',
      mensagem: `Operação ${tipoOperacao} armazenada na fila redundante. Será sincronizada assim que ${destino} voltar ao ar.`,
      dados: resultado.item
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao enfileirar operação offline.', erro: error.message });
  }
};

// POST /sync/processar - Dispara sincronização imediata da fila de pedidos e reconciliação
exports.processarFilaSyncAgora = async (req, res) => {
  try {
    const filaRes = await querySyncService.processarFilaPedidos(Pedido, produtoService);
    const reconRes = await querySyncService.reconciliarPedidosPendentesSync(Pedido, produtoService);
    return res.status(200).json({
      sucesso: true,
      processados: filaRes.processados,
      reconciliados: reconRes.reconciliados,
      mensagem: `Sincronização concluída: ${filaRes.processados} item(ns) da fila e ${reconRes.reconciliados} pedido(s) reconciliado(s).`
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao processar sincronização.', erro: error.message });
  }
};
