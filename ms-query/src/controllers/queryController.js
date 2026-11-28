const { QueryTypes } = require('sequelize');
const { querySequelize } = require('../config/database');

function calcularPatente(xp) {
  if (xp >= 1000) return { patente: 'Lendário', icone: '💎', cor: '#8b5cf6' };
  if (xp >= 500) return { patente: 'Ouro', icone: '🏆', cor: '#f59e0b' };
  if (xp >= 250) return { patente: 'Prata', icone: '🥈', cor: '#64748b' };
  return { patente: 'Bronze', icone: '🥉', cor: '#b45309' };
}

function calcularNivelLoja(xpTotal) {
  const niveis = [
    { nivel: 1, titulo: 'Startup de Garagem', minXp: 0, proxXp: 400 },
    { nivel: 2, titulo: 'Loja em Ascensão', minXp: 400, proxXp: 1000 },
    { nivel: 3, titulo: 'E-commerce Consolidado', minXp: 1000, proxXp: 2000 },
    { nivel: 4, titulo: 'Gigante do Varejo', minXp: 2000, proxXp: 3500 },
    { nivel: 5, titulo: 'Unicórnio Microserviços', minXp: 3500, proxXp: 5000 }
  ];

  let atual = niveis[0];
  for (const n of niveis) {
    if (xpTotal >= n.minXp) atual = n;
  }

  const faixa = Math.max(1, atual.proxXp - atual.minXp);
  const progresso = Math.min(100, Math.round(((xpTotal - atual.minXp) / faixa) * 100));

  return {
    nivel: atual.nivel,
    tituloNivel: atual.titulo,
    xpTotal,
    xpNivelAtual: atual.minXp,
    xpProximoNivel: atual.proxXp,
    progressoNivel: progresso
  };
}

function montarGamificacao(pedidosRows, itensSincronizadosOffline = 0) {
  const validos = pedidosRows.filter((p) => p.status !== 'CANCELADO');
  const mapa = new Map();

  let totalUnidadesGeral = 0;
  let faturamentoGeral = 0;
  let maiorQtdPedido = 0;

  for (const ped of validos) {
    const prodId = Number(ped.produtoId);
    const qtd = Number(ped.quantidade) || 0;
    const total = Number(ped.valorTotal) || 0;

    totalUnidadesGeral += qtd;
    faturamentoGeral += total;
    if (qtd > maiorQtdPedido) maiorQtdPedido = qtd;

    if (!mapa.has(prodId)) {
      mapa.set(prodId, {
        produtoId: prodId,
        nomeProduto: ped.nomeProduto,
        totalPedidos: 0,
        totalUnidadesVendidas: 0,
        faturamentoTotal: 0
      });
    }

    const item = mapa.get(prodId);
    item.nomeProduto = ped.nomeProduto;
    item.totalPedidos += 1;
    item.totalUnidadesVendidas += qtd;
    item.faturamentoTotal = Number((item.faturamentoTotal + total).toFixed(2));
  }

  const lista = Array.from(mapa.values()).map((item) => {
    const pontuacaoXP = item.totalUnidadesVendidas * 100 + item.totalPedidos * 50;
    const { patente, icone, cor } = calcularPatente(pontuacaoXP);
    return {
      ...item,
      pontuacaoXP,
      patente,
      iconePatente: icone,
      corPatente: cor,
      badges: []
    };
  });

  lista.sort((a, b) => {
    if (b.totalUnidadesVendidas !== a.totalUnidadesVendidas) {
      return b.totalUnidadesVendidas - a.totalUnidadesVendidas;
    }
    return b.faturamentoTotal - a.faturamentoTotal;
  });

  const maxUnidades = lista.length > 0 ? Math.max(1, lista[0].totalUnidadesVendidas) : 1;
  let liderFaturamentoId = null;
  let maxFat = -1;
  for (const item of lista) {
    if (item.faturamentoTotal > maxFat) {
      maxFat = item.faturamentoTotal;
      liderFaturamentoId = item.produtoId;
    }
  }

  const ranking = lista.map((item, idx) => {
    const badges = [];
    if (idx === 0) badges.push('Mais Pedido');
    if (item.produtoId === liderFaturamentoId && item.faturamentoTotal > 0) badges.push('Líder de Faturamento');
    if (item.totalPedidos >= 2) badges.push('Alta Recorrência');
    if (item.totalUnidadesVendidas >= 5) badges.push('Campeão de Vendas');

    return {
      posicao: idx + 1,
      ...item,
      badges,
      percentualLider: Math.round((item.totalUnidadesVendidas / maxUnidades) * 100)
    };
  });

  const conquistas = [
    {
      id: 'primeira_venda',
      titulo: 'Primeira Venda',
      descricao: 'Realize o primeiro pedido válido no sistema.',
      icone: 'target',
      desbloqueada: validos.length >= 1,
      progresso: Math.min(validos.length, 1),
      meta: 1,
      xpBonus: 100
    },
    {
      id: 'combo_master',
      titulo: 'Combo Master',
      descricao: 'Faça um único pedido com 3 ou mais unidades.',
      icone: 'flame',
      desbloqueada: maiorQtdPedido >= 3,
      progresso: Math.min(maiorQtdPedido, 3),
      meta: 3,
      xpBonus: 150
    },
    {
      id: 'grande_negocio',
      titulo: 'Grande Negócio',
      descricao: 'Ultrapasse R$ 5.000,00 em faturamento acumulado.',
      icone: 'gem',
      desbloqueada: faturamentoGeral >= 5000,
      progresso: Math.min(Math.round(faturamentoGeral), 5000),
      meta: 5000,
      xpBonus: 250
    },
    {
      id: 'catalogo_diverso',
      titulo: 'Catálogo Diverso',
      descricao: 'Tenha pedidos em pelo menos 3 produtos distintos.',
      icone: 'layers',
      desbloqueada: ranking.length >= 3,
      progresso: Math.min(ranking.length, 3),
      meta: 3,
      xpBonus: 200
    },
    {
      id: 'mestre_resiliencia',
      titulo: 'Mestre da Resiliência',
      descricao: 'Sincronize no banco pelo menos 1 dado criado em modo offline.',
      icone: 'shield',
      desbloqueada: itensSincronizadosOffline >= 1,
      progresso: Math.min(itensSincronizadosOffline, 1),
      meta: 1,
      xpBonus: 300
    },
    {
      id: 'top_seller',
      titulo: 'Top Seller 10+',
      descricao: 'Atinja 10 ou mais unidades vendidas no total.',
      icone: 'crown',
      desbloqueada: totalUnidadesGeral >= 10,
      progresso: Math.min(totalUnidadesGeral, 10),
      meta: 10,
      xpBonus: 350
    }
  ];

  const xpConquistas = conquistas.reduce((acc, c) => acc + (c.desbloqueada ? c.xpBonus : 0), 0);
  const xpProdutos = ranking.reduce((acc, r) => acc + r.pontuacaoXP, 0);
  const xpTotal = xpProdutos + xpConquistas;

  return {
    ranking,
    estatisticasLoja: {
      ...calcularNivelLoja(xpTotal),
      totalPedidosRealizados: validos.length,
      totalUnidadesVendidas: totalUnidadesGeral,
      faturamentoTotal: Number(faturamentoGeral.toFixed(2)),
      produtosDistintos: ranking.length,
      itensSincronizadosOffline
    },
    conquistas
  };
}

exports.listarProdutos = async (req, res) => {
  try {
    const dados = await querySequelize.query('SELECT * FROM produtos_query ORDER BY id ASC', {
      type: QueryTypes.SELECT
    });
    return res.status(200).json({
      sucesso: true,
      fonte: 'db_query (via ms-query)',
      modoResiliencia: true,
      total: dados.length,
      dados
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao consultar produtos_query.', erro: error.message });
  }
};

exports.buscarProdutoPorId = async (req, res) => {
  try {
    const rows = await querySequelize.query('SELECT * FROM produtos_query WHERE id = :id LIMIT 1', {
      replacements: { id: Number(req.params.id) },
      type: QueryTypes.SELECT
    });
    if (!rows[0]) {
      return res.status(404).json({ sucesso: false, mensagem: `Produto ${req.params.id} não encontrado em db_query.` });
    }
    return res.status(200).json({
      sucesso: true,
      fonte: 'db_query (via ms-query)',
      modoResiliencia: true,
      dados: rows[0]
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao consultar produto.', erro: error.message });
  }
};

exports.listarPedidos = async (req, res) => {
  try {
    const dados = await querySequelize.query('SELECT * FROM pedidos_query ORDER BY id DESC', {
      type: QueryTypes.SELECT
    });
    return res.status(200).json({
      sucesso: true,
      fonte: 'db_query (via ms-query)',
      modoResiliencia: true,
      total: dados.length,
      dados
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao consultar pedidos_query.', erro: error.message });
  }
};

exports.buscarPedidoPorId = async (req, res) => {
  try {
    const rows = await querySequelize.query('SELECT * FROM pedidos_query WHERE id = :id LIMIT 1', {
      replacements: { id: Number(req.params.id) },
      type: QueryTypes.SELECT
    });
    if (!rows[0]) {
      return res.status(404).json({ sucesso: false, mensagem: `Pedido ${req.params.id} não encontrado em db_query.` });
    }
    return res.status(200).json({
      sucesso: true,
      fonte: 'db_query (via ms-query)',
      modoResiliencia: true,
      dados: rows[0]
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao consultar pedido.', erro: error.message });
  }
};

exports.obterRanking = async (req, res) => {
  try {
    const pedidos = await querySequelize.query('SELECT * FROM pedidos_query ORDER BY id DESC', {
      type: QueryTypes.SELECT
    });
    const syncedRows = await querySequelize.query(
      "SELECT COUNT(*) AS total FROM fila_sincronizacao WHERE status = 'SINCRONIZADO'",
      { type: QueryTypes.SELECT }
    );
    const synced = Number(syncedRows[0]?.total || 0);

    return res.status(200).json({
      sucesso: true,
      fonte: 'db_query (via ms-query)',
      modoResiliencia: true,
      dados: montarGamificacao(pedidos, synced)
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao calcular ranking em db_query.', erro: error.message });
  }
};

exports.listarFila = async (req, res) => {
  try {
    const itens = await querySequelize.query(
      'SELECT * FROM fila_sincronizacao ORDER BY id DESC LIMIT 50',
      { type: QueryTypes.SELECT }
    );

    const normalizados = itens.map((item) => ({
      ...item,
      payload: typeof item.payload === 'string' ? JSON.parse(item.payload) : item.payload
    }));

    return res.status(200).json({
      sucesso: true,
      resumo: {
        pendentes: normalizados.filter((i) => i.status === 'PENDENTE').length,
        sincronizados: normalizados.filter((i) => i.status === 'SINCRONIZADO').length,
        erros: normalizados.filter((i) => i.status === 'ERRO').length,
        total: normalizados.length
      },
      dados: normalizados
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao listar fila de sincronização.', erro: error.message });
  }
};

exports.enfileirar = async (req, res) => {
  try {
    const { syncId, destino, tipoOperacao, payload } = req.body;
    if (!destino || !tipoOperacao || !payload) {
      return res.status(400).json({
        sucesso: false,
        mensagem: 'Campos destino, tipoOperacao e payload são obrigatórios.'
      });
    }

    const idFinal = syncId || `sync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

    const existente = await querySequelize.query(
      'SELECT * FROM fila_sincronizacao WHERE syncId = :syncId LIMIT 1',
      { replacements: { syncId: idFinal }, type: QueryTypes.SELECT }
    );

    if (existente.length > 0) {
      return res.status(202).json({
        sucesso: true,
        enfileirado: true,
        duplicado: true,
        camadaArmazenamento: 'db_query.fila_sincronizacao (ms-query)',
        dados: existente[0]
      });
    }

    await querySequelize.query(
      `INSERT INTO fila_sincronizacao (syncId, destino, tipoOperacao, payload, status)
       VALUES (:syncId, :destino, :tipoOperacao, :payload, 'PENDENTE')`,
      {
        replacements: {
          syncId: idFinal,
          destino,
          tipoOperacao,
          payload: JSON.stringify(payload)
        },
        type: QueryTypes.INSERT
      }
    );

    const [criado] = await querySequelize.query(
      'SELECT * FROM fila_sincronizacao WHERE syncId = :syncId LIMIT 1',
      { replacements: { syncId: idFinal }, type: QueryTypes.SELECT }
    );

    return res.status(202).json({
      sucesso: true,
      enfileirado: true,
      camadaArmazenamento: 'db_query.fila_sincronizacao (ms-query)',
      mensagem: `Operação ${tipoOperacao} salva no banco de contingência (db_query). Será gravada automaticamente quando ${destino} retornar.`,
      dados: criado
    });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao enfileirar operação.', erro: error.message });
  }
};

exports.removerItemFila = async (req, res) => {
  try {
    await querySequelize.query('DELETE FROM fila_sincronizacao WHERE syncId = :syncId', {
      replacements: { syncId: req.params.syncId },
      type: QueryTypes.DELETE
    });
    return res.status(200).json({ sucesso: true, mensagem: 'Item removido da fila.' });
  } catch (error) {
    return res.status(500).json({ sucesso: false, mensagem: 'Erro ao remover item da fila.', erro: error.message });
  }
};
