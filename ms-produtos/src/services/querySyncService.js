const { QueryTypes } = require('sequelize');
const { querySequelize } = require('../config/database');
const { isRotaAtiva } = require('../middlewares/routeFaultGuard');

let processandoFila = false;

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

// Replicação CQRS: produto -> db_query.produtos_query
async function replicarProdutoParaQuery(produto) {
  try {
    const p = produto.toJSON ? produto.toJSON() : produto;
    await querySequelize.query(
      `INSERT INTO produtos_query (id, nome, preco, descricao, estoque, sincronizadoEm, createdAt, updatedAt)
       VALUES (:id, :nome, :preco, :descricao, :estoque, NOW(), :createdAt, :updatedAt)
       ON DUPLICATE KEY UPDATE
         nome = VALUES(nome),
         preco = VALUES(preco),
         descricao = VALUES(descricao),
         estoque = VALUES(estoque),
         sincronizadoEm = NOW(),
         updatedAt = VALUES(updatedAt)`,
      {
        replacements: {
          id: p.id,
          nome: p.nome,
          preco: parseFloat(p.preco),
          descricao: p.descricao || '',
          estoque: parseInt(p.estoque, 10),
          createdAt: p.createdAt || new Date(),
          updatedAt: p.updatedAt || new Date()
        },
        type: QueryTypes.INSERT
      }
    );
  } catch (error) {
    console.error('[ms-produtos] Aviso: falha ao replicar produto para db_query:', error.message);
  }
}

async function removerProdutoDaQuery(id) {
  try {
    await querySequelize.query('DELETE FROM produtos_query WHERE id = :id', {
      replacements: { id: Number(id) },
      type: QueryTypes.DELETE
    });
  } catch (error) {
    console.error('[ms-produtos] Aviso: falha ao remover produto de db_query:', error.message);
  }
}

async function sincronizarTodosProdutosParaQuery(ProdutoModel) {
  try {
    const produtos = await ProdutoModel.findAll({ order: [['id', 'ASC']] });
    const idsAtivos = produtos.map((p) => p.id);

    for (const prod of produtos) {
      await replicarProdutoParaQuery(prod);
    }

    if (idsAtivos.length > 0) {
      await querySequelize.query(
        `DELETE FROM produtos_query WHERE id NOT IN (${idsAtivos.map(() => '?').join(',')})`,
        { replacements: idsAtivos, type: QueryTypes.DELETE }
      );
    }
    console.log(`[ms-produtos] Projeção CQRS sincronizada: ${produtos.length} produto(s) em db_query.`);
  } catch (error) {
    console.error('[ms-produtos] Erro na sincronização inicial para db_query:', error.message);
  }
}

// Consultas no Banco Redundante (db_query)
async function buscarProdutosDaQuery() {
  return querySequelize.query('SELECT * FROM produtos_query ORDER BY id ASC', {
    type: QueryTypes.SELECT
  });
}

async function buscarProdutoDaQueryPorId(id) {
  const rows = await querySequelize.query('SELECT * FROM produtos_query WHERE id = :id LIMIT 1', {
    replacements: { id: Number(id) },
    type: QueryTypes.SELECT
  });
  return rows[0] || null;
}

async function buscarPedidosDaQuery() {
  return querySequelize.query('SELECT * FROM pedidos_query ORDER BY id DESC', {
    type: QueryTypes.SELECT
  });
}

async function contarItensSincronizadosOffline() {
  try {
    const rows = await querySequelize.query(
      "SELECT COUNT(*) AS total FROM fila_sincronizacao WHERE status = 'SINCRONIZADO'",
      { type: QueryTypes.SELECT }
    );
    return Number(rows[0]?.total || 0);
  } catch {
    return 0;
  }
}

async function calcularRankingDaQuery() {
  const pedidos = await buscarPedidosDaQuery();
  const synced = await contarItensSincronizadosOffline();
  return montarGamificacao(pedidos, synced);
}

// Fila Store-and-Forward (db_query.fila_sincronizacao)
async function enfileirarOperacaoOffline({ syncId, destino, tipoOperacao, payload }) {
  const idFinal = syncId || `sync-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const existente = await querySequelize.query(
    'SELECT * FROM fila_sincronizacao WHERE syncId = :syncId LIMIT 1',
    { replacements: { syncId: idFinal }, type: QueryTypes.SELECT }
  );

  if (existente.length > 0) {
    return { duplicado: true, item: existente[0] };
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

  return { duplicado: false, item: criado };
}

async function verificarERegistrarSyncDireto({ syncId, destino, tipoOperacao, payload }) {
  if (!syncId) return { jaProcessado: false };
  try {
    const existente = await querySequelize.query(
      'SELECT * FROM fila_sincronizacao WHERE syncId = :syncId LIMIT 1',
      { replacements: { syncId }, type: QueryTypes.SELECT }
    );
    if (existente.length > 0 && existente[0].status === 'SINCRONIZADO') {
      return { jaProcessado: true };
    }
    if (existente.length === 0) {
      await querySequelize.query(
        `INSERT INTO fila_sincronizacao (syncId, destino, tipoOperacao, payload, status, tentativas, sincronizadoEm)
         VALUES (:syncId, :destino, :tipoOperacao, :payload, 'SINCRONIZADO', 1, NOW())`,
        {
          replacements: {
            syncId,
            destino,
            tipoOperacao,
            payload: JSON.stringify(payload)
          },
          type: QueryTypes.INSERT
        }
      );
    } else {
      await querySequelize.query(
        `UPDATE fila_sincronizacao SET status = 'SINCRONIZADO', tentativas = tentativas + 1, sincronizadoEm = NOW() WHERE syncId = :syncId`,
        { replacements: { syncId }, type: QueryTypes.UPDATE }
      );
    }
    return { jaProcessado: false };
  } catch (err) {
    console.warn('[ms-produtos] Aviso ao registrar syncId direto:', err.message);
    return { jaProcessado: false };
  }
}

async function listarFilaSincronizacao() {
  const itens = await querySequelize.query(
    'SELECT * FROM fila_sincronizacao ORDER BY id DESC LIMIT 50',
    { type: QueryTypes.SELECT }
  );

  const parsePayload = (val) => {
    if (typeof val === 'string') {
      try {
        return JSON.parse(val);
      } catch {
        return {};
      }
    }
    return val;
  };

  const normalizados = itens.map((item) => ({
    ...item,
    payload: parsePayload(item.payload)
  }));

  const pendentes = normalizados.filter((i) => i.status === 'PENDENTE').length;
  const sincronizados = normalizados.filter((i) => i.status === 'SINCRONIZADO').length;
  const erros = normalizados.filter((i) => i.status === 'ERRO').length;

  return {
    resumo: { pendentes, sincronizados, erros, total: normalizados.length },
    dados: normalizados
  };
}

// Worker de recuperação: drena fila para ms-produtos quando volta ao ar
async function processarFilaProdutos(ProdutoModel) {
  if (processandoFila) return { processados: 0 };
  processandoFila = true;

  let processados = 0;
  try {
    const pendentes = await querySequelize.query(
      `SELECT * FROM fila_sincronizacao
       WHERE destino = 'ms-produtos' AND status = 'PENDENTE'
       ORDER BY id ASC`,
      { type: QueryTypes.SELECT }
    );

    for (const item of pendentes) {
      // Respeita isolamento por rota: se a rota responsável estiver fora do ar, mantém na fila até voltar!
      if (item.tipoOperacao === 'CRIAR_PRODUTO' && !isRotaAtiva('POST /produtos')) {
        continue;
      }
      if (item.tipoOperacao === 'ATUALIZAR_ESTOQUE' && !isRotaAtiva('PATCH /produtos/:id/estoque')) {
        continue;
      }

      const payload = typeof item.payload === 'string' ? JSON.parse(item.payload) : item.payload;

      try {
        if (item.tipoOperacao === 'CRIAR_PRODUTO') {
          const novoProduto = await ProdutoModel.create({
            nome: payload.nome,
            preco: parseFloat(payload.preco),
            descricao: payload.descricao || '',
            estoque: parseInt(payload.estoque, 10)
          });
          await replicarProdutoParaQuery(novoProduto);
        } else if (item.tipoOperacao === 'ATUALIZAR_ESTOQUE') {
          const produto = await ProdutoModel.findByPk(payload.produtoId);
          if (!produto) {
            throw new Error(`Produto #${payload.produtoId} não encontrado para ajuste de estoque.`);
          }
          const novoEstoque = produto.estoque + parseInt(payload.quantidadeDelta, 10);
          if (novoEstoque < 0) {
            throw new Error(`Estoque insuficiente para ajuste offline (atual: ${produto.estoque}, delta: ${payload.quantidadeDelta}).`);
          }
          produto.estoque = novoEstoque;
          await produto.save();
          await replicarProdutoParaQuery(produto);
        }

        await querySequelize.query(
          `UPDATE fila_sincronizacao
           SET status = 'SINCRONIZADO', tentativas = tentativas + 1, erroMensagem = NULL, sincronizadoEm = NOW()
           WHERE id = :id`,
          { replacements: { id: item.id }, type: QueryTypes.UPDATE }
        );
        processados += 1;
        console.log(`[ms-produtos] ✅ Operação offline sincronizada (${item.tipoOperacao} | ${item.syncId}).`);
      } catch (errOp) {
        await querySequelize.query(
          `UPDATE fila_sincronizacao
           SET status = 'ERRO', tentativas = tentativas + 1, erroMensagem = :erro
           WHERE id = :id`,
          { replacements: { id: item.id, erro: errOp.message }, type: QueryTypes.UPDATE }
        );
        console.error(`[ms-produtos] ❌ Erro ao sincronizar item ${item.syncId}:`, errOp.message);
      }
    }
  } catch (error) {
    console.error('[ms-produtos] Erro no worker de sincronização:', error.message);
  } finally {
    processandoFila = false;
  }

  return { processados };
}

module.exports = {
  replicarProdutoParaQuery,
  removerProdutoDaQuery,
  sincronizarTodosProdutosParaQuery,
  buscarProdutosDaQuery,
  buscarProdutoDaQueryPorId,
  buscarPedidosDaQuery,
  calcularRankingDaQuery,
  enfileirarOperacaoOffline,
  verificarERegistrarSyncDireto,
  listarFilaSincronizacao,
  processarFilaProdutos
};
