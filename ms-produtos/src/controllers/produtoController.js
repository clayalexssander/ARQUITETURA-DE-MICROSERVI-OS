const Produto = require('../models/Produto');
const querySyncService = require('../services/querySyncService');

// POST /produtos - Cadastra um novo produto (com replicação para db_query e idempotência de sync)
exports.cadastrarProduto = async (req, res) => {
  try {
    const { nome, preco, descricao, estoque } = req.body;
    const syncId = req.headers['x-sync-id'] || req.body.syncId || null;

    if (!nome || preco === undefined || estoque === undefined) {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'Os campos nome, preco e estoque são obrigatórios.'
      });
    }

    if (parseFloat(preco) < 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'O preço do produto não pode ser negativo.'
      });
    }

    if (parseInt(estoque, 10) < 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'O estoque inicial não pode ser negativo.'
      });
    }

    if (syncId) {
      const check = await querySyncService.verificarERegistrarSyncDireto({
        syncId,
        destino: 'ms-produtos',
        tipoOperacao: 'CRIAR_PRODUTO',
        payload: { nome, preco: parseFloat(preco), descricao: descricao || '', estoque: parseInt(estoque, 10) }
      });
      if (check.jaProcessado) {
        return res.status(200).json({
          sucesso: true,
          duplicadoIgnorado: true,
          mensagem: 'Produto já sincronizado anteriormente (idempotência).'
        });
      }
    }

    const novoProduto = await Produto.create({
      nome,
      preco: parseFloat(preco),
      descricao: descricao || '',
      estoque: parseInt(estoque, 10)
    });

    // Replicação CQRS para o banco redundante db_query
    await querySyncService.replicarProdutoParaQuery(novoProduto);

    return res.status(201).json({
      sucesso: true,
      mensagem: 'Produto cadastrado com sucesso.',
      dados: novoProduto
    });
  } catch (error) {
    console.error('[ms-produtos] Erro ao cadastrar produto:', error);
    return res.status(500).json({
      sucesso: false,
      mensagem: 'Erro interno ao cadastrar produto.',
      erro: error.message
    });
  }
};

// GET /produtos - Lista todos os produtos (com fallback automático para db_query)
exports.listarProdutos = async (req, res) => {
  try {
    const produtos = await Produto.findAll({
      order: [['id', 'ASC']]
    });

    return res.status(200).json({
      sucesso: true,
      fonte: 'db_produtos',
      modoResiliencia: false,
      total: produtos.length,
      dados: produtos
    });
  } catch (error) {
    console.warn('[ms-produtos] Falha no banco principal db_produtos, acionando fallback db_query:', error.message);
    try {
      const produtosQuery = await querySyncService.buscarProdutosDaQuery();
      return res.status(200).json({
        sucesso: true,
        fonte: 'db_query',
        modoResiliencia: true,
        mensagem: 'Dados obtidos do banco redundante (db_query) devido à indisponibilidade temporária do banco principal.',
        total: produtosQuery.length,
        dados: produtosQuery
      });
    } catch (fallbackErr) {
      console.error('[ms-produtos] Erro ao listar produtos no fallback db_query:', fallbackErr);
      return res.status(500).json({
        sucesso: false,
        mensagem: 'Erro interno ao listar produtos.',
        erro: error.message
      });
    }
  }
};

// GET /produtos/:id - Busca detalhes de um produto específico (com fallback db_query)
exports.buscarPorId = async (req, res) => {
  try {
    const { id } = req.params;
    const produto = await Produto.findByPk(id);

    if (!produto) {
      return res.status(404).json({
        sucesso: false,
        mensagem: `Produto com ID ${id} não foi encontrado.`
      });
    }

    return res.status(200).json({
      sucesso: true,
      fonte: 'db_produtos',
      modoResiliencia: false,
      dados: produto
    });
  } catch (error) {
    console.warn('[ms-produtos] Falha no db_produtos ao buscar por ID, usando fallback db_query:', error.message);
    try {
      const produtoQuery = await querySyncService.buscarProdutoDaQueryPorId(req.params.id);
      if (!produtoQuery) {
        return res.status(404).json({
          sucesso: false,
          mensagem: `Produto com ID ${req.params.id} não foi encontrado.`
        });
      }
      return res.status(200).json({
        sucesso: true,
        fonte: 'db_query',
        modoResiliencia: true,
        dados: produtoQuery
      });
    } catch {
      return res.status(500).json({
        sucesso: false,
        mensagem: 'Erro interno ao buscar produto.',
        erro: error.message
      });
    }
  }
};

// PUT /produtos/:id - Atualiza dados cadastrais de um produto
exports.atualizarProduto = async (req, res) => {
  try {
    const { id } = req.params;
    const { nome, preco, descricao, estoque } = req.body;

    const produto = await Produto.findByPk(id);

    if (!produto) {
      return res.status(404).json({
        sucesso: false,
        mensagem: `Produto com ID ${id} não encontrado.`
      });
    }

    if (preco !== undefined && parseFloat(preco) < 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'O preço não pode ser negativo.'
      });
    }

    if (estoque !== undefined && parseInt(estoque, 10) < 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'O estoque não pode ser negativo.'
      });
    }

    await produto.update({
      nome: nome !== undefined ? nome : produto.nome,
      preco: preco !== undefined ? parseFloat(preco) : produto.preco,
      descricao: descricao !== undefined ? descricao : produto.descricao,
      estoque: estoque !== undefined ? parseInt(estoque, 10) : produto.estoque
    });

    await querySyncService.replicarProdutoParaQuery(produto);

    return res.status(200).json({
      sucesso: true,
      mensagem: 'Produto atualizado com sucesso.',
      dados: produto
    });
  } catch (error) {
    console.error('[ms-produtos] Erro ao atualizar produto:', error);
    return res.status(500).json({
      sucesso: false,
      mensagem: 'Erro interno ao atualizar produto.',
      erro: error.message
    });
  }
};

// PATCH /produtos/:id/estoque - Ajuste atômico de estoque
exports.atualizarEstoque = async (req, res) => {
  try {
    const { id } = req.params;
    const { quantidadeDelta } = req.body;

    if (quantidadeDelta === undefined || typeof quantidadeDelta !== 'number') {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'O campo quantidadeDelta (número inteiro) é obrigatório.'
      });
    }

    const produto = await Produto.findByPk(id);

    if (!produto) {
      return res.status(404).json({
        sucesso: false,
        mensagem: `Produto com ID ${id} não encontrado.`
      });
    }

    const novoEstoque = produto.estoque + quantidadeDelta;

    if (novoEstoque < 0) {
      return res.status(400).json({
        sucesso: false,
        mensagem: `Estoque insuficiente. Estoque atual: ${produto.estoque}, solicitado: ${Math.abs(quantidadeDelta)}.`
      });
    }

    produto.estoque = novoEstoque;
    await produto.save();

    await querySyncService.replicarProdutoParaQuery(produto);

    return res.status(200).json({
      sucesso: true,
      mensagem: 'Estoque atualizado com sucesso.',
      dados: {
        id: produto.id,
        nome: produto.nome,
        estoqueAnterior: produto.estoque - quantidadeDelta,
        estoqueAtual: produto.estoque
      }
    });
  } catch (error) {
    console.error('[ms-produtos] Erro ao alterar estoque:', error);
    return res.status(500).json({
      sucesso: false,
      mensagem: 'Erro interno ao alterar estoque.',
      erro: error.message
    });
  }
};

// DELETE /produtos/:id - Exclui um produto
exports.deletarProduto = async (req, res) => {
  try {
    const { id } = req.params;
    const produto = await Produto.findByPk(id);

    if (!produto) {
      return res.status(404).json({
        sucesso: false,
        mensagem: `Produto com ID ${id} não encontrado.`
      });
    }

    await produto.destroy();
    await querySyncService.removerProdutoDaQuery(id);

    return res.status(200).json({
      sucesso: true,
      mensagem: `Produto ${id} removido com sucesso.`
    });
  } catch (error) {
    console.error('[ms-produtos] Erro ao remover produto:', error);
    return res.status(500).json({
      sucesso: false,
      mensagem: 'Erro interno ao remover produto.',
      erro: error.message
    });
  }
};

// =========================================================================
// ROTAS RESILIENTES DE QUERY (CQRS db_query) E FILA DE SINCRONIZAÇÃO
// =========================================================================

// GET /query/produtos
exports.listarProdutosQuery = async (req, res) => {
  try {
    const dados = await querySyncService.buscarProdutosDaQuery();
    return res.status(200).json({
      sucesso: true,
      fonte: 'db_query (via ms-produtos)',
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
      fonte: 'db_query (via ms-produtos)',
      modoResiliencia: true,
      dados: dado
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao consultar produto em db_query.', erro: error.message });
  }
};

// GET /query/pedidos - Fallback quando ms-pedidos está fora do ar
exports.listarPedidosQuery = async (req, res) => {
  try {
    const dados = await querySyncService.buscarPedidosDaQuery();
    return res.status(200).json({
      sucesso: true,
      fonte: 'db_query (via ms-produtos)',
      modoResiliencia: true,
      total: dados.length,
      dados
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao consultar pedidos em db_query.', erro: error.message });
  }
};

// GET /query/ranking - Fallback do ranking gamificado quando ms-pedidos está fora do ar
exports.obterRankingQuery = async (req, res) => {
  try {
    const gamificacao = await querySyncService.calcularRankingDaQuery();
    return res.status(200).json({
      sucesso: true,
      fonte: 'db_query (via ms-produtos)',
      modoResiliencia: true,
      dados: gamificacao
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao calcular ranking em db_query.', erro: error.message });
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

// POST /sync/enfileirar - Armazena dados enquanto outro serviço (ex: ms-pedidos) está fora do ar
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
      mensagem: `Operação ${tipoOperacao} armazenada com segurança na fila redundante. Será registrada automaticamente quando ${destino} voltar ao ar.`,
      dados: resultado.item
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao enfileirar operação offline.', erro: error.message });
  }
};

// POST /sync/processar - Dispara sincronização imediata da fila de ms-produtos
exports.processarFilaSyncAgora = async (req, res) => {
  try {
    const result = await querySyncService.processarFilaProdutos(Produto);
    return res.status(200).json({
      sucesso: true,
      mensagem: `Sincronização executada. ${result.processados} item(ns) registrado(s) em db_produtos.`,
      ...result
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao processar fila.', erro: error.message });
  }
};
