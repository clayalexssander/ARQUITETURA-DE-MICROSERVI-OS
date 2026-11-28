const { QueryTypes } = require('sequelize');
const { querySequelize } = require('../config/database');
const { isRotaAtiva } = require('../middlewares/routeFaultGuard');

let processandoFila = false;
let reconciliandoPendentes = false;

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

// Replicação CQRS: pedido -> db_query.pedidos_query
async function replicarPedidoParaQuery(pedido) {
  try {
    const p = pedido.toJSON ? pedido.toJSON() : pedido;
    await querySequelize.query(
      `INSERT INTO pedidos_query
        (id, produtoId, nomeProduto, precoUnitario, quantidade, valorTotal, dataPedido, status, sincronizadoEm, createdAt, updatedAt)
       VALUES
        (:id, :produtoId, :nomeProduto, :precoUnitario, :quantidade, :valorTotal, :dataPedido, :status, NOW(), :createdAt, :updatedAt)
       ON DUPLICATE KEY UPDATE
        nomeProduto = VALUES(nomeProduto),
        precoUnitario = VALUES(precoUnitario),
        quantidade = VALUES(quantidade),
        valorTotal = VALUES(valorTotal),
        status = VALUES(status),
        sincronizadoEm = NOW(),
        updatedAt = VALUES(updatedAt)`,
      {
        replacements: {
          id: p.id,
          produtoId: Number(p.produtoId),
          nomeProduto: p.nomeProduto,
          precoUnitario: parseFloat(p.precoUnitario),
          quantidade: parseInt(p.quantidade, 10),
          valorTotal: parseFloat(p.valorTotal),
          dataPedido: p.dataPedido || p.createdAt || new Date(),
          status: p.status || 'REALIZADO',
          createdAt: p.createdAt || new Date(),
          updatedAt: p.updatedAt || new Date()
        },
        type: QueryTypes.INSERT
      }
    );
  } catch (error) {
    console.error('[ms-pedidos] Aviso: falha ao replicar pedido para db_query:', error.message);
  }
}

async function sincronizarTodosPedidosParaQuery(PedidoModel) {
  try {
    const pedidos = await PedidoModel.findAll({ order: [['id', 'ASC']] });
    for (const ped of pedidos) {
      await replicarPedidoParaQuery(ped);
    }
    console.log(`[ms-pedidos] Projeção CQRS sincronizada: ${pedidos.length} pedido(s) em db_query.`);
  } catch (error) {
    console.error('[ms-pedidos] Erro na sincronização inicial para db_query:', error.message);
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

async function ajustarEstoqueTentativoNaQuery(produtoId, delta) {
  try {
    await querySequelize.query(
      `UPDATE produtos_query
       SET estoque = GREATEST(0, estoque + :delta), sincronizadoEm = NOW()
       WHERE id = :produtoId`,
      {
        replacements: { produtoId: Number(produtoId), delta: parseInt(delta, 10) },
        type: QueryTypes.UPDATE
      }
    );
  } catch (error) {
    console.warn('[ms-pedidos] Aviso ao ajustar estoque tentativo em db_query:', error.message);
  }
}

async function buscarPedidosDaQuery() {
  return querySequelize.query('SELECT * FROM pedidos_query ORDER BY id DESC', {
    type: QueryTypes.SELECT
  });
}

async function buscarPedidoDaQueryPorId(id) {
  const rows = await querySequelize.query('SELECT * FROM pedidos_query WHERE id = :id LIMIT 1', {
    replacements: { id: Number(id) },
    type: QueryTypes.SELECT
  });
  return rows[0] || null;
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

async function registrarSyncConcluido({ syncId, destino, tipoOperacao, payload }) {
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
    console.warn('[ms-pedidos] Aviso ao registrar syncId:', err.message);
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

/**
 * Lógica central de criação de pedido com suporte a resiliência:
 * - Se ms-produtos está ONLINE -> valida síncronamente, abate estoque e grava REALIZADO.
 * - Se ms-produtos está OFFLINE -> valida via banco redundante (db_query.produtos_query),
 *   captura snapshot e grava pedido com status PENDENTE_SYNC para reconciliar quando ms-produtos voltar!
 */
async function criarPedidoComResiliencia({ produtoId, quantidade, PedidoModel, produtoService }) {
  const qtd = parseInt(quantidade, 10);
  let produto = null;
  let usouBancoRedundante = false;

  try {
    produto = await produtoService.buscarProdutoPorId(produtoId);
  } catch (errService) {
    if (errService.isOffline || errService.statusCode === 503) {
      console.warn('[ms-pedidos] ms-produtos offline — consultando banco redundante (db_query.produtos_query).');
      produto = await buscarProdutoDaQueryPorId(produtoId);
      usouBancoRedundante = true;
    } else {
      throw errService;
    }
  }

  if (!produto) {
    const err = new Error(`Produto com ID ${produtoId} não foi encontrado no catálogo.`);
    err.statusCode = 404;
    throw err;
  }

  if (Number(produto.estoque) < qtd) {
    const err = new Error(
      `Estoque insuficiente para o produto "${produto.nome}". Quantidade disponível: ${produto.estoque}, solicitada: ${qtd}.`
    );
    err.statusCode = 400;
    throw err;
  }

  const nomeProdutoSnapshot = produto.nome;
  const precoUnitarioSnapshot = parseFloat(produto.preco);
  const valorTotalCalculado = parseFloat((precoUnitarioSnapshot * qtd).toFixed(2));

  let statusFinal = 'REALIZADO';

  if (!usouBancoRedundante) {
    const resEstoque = await produtoService.atualizarEstoque(produtoId, -qtd);
    if (!resEstoque.ok) {
      if (resEstoque.isOffline) {
        usouBancoRedundante = true;
        statusFinal = 'PENDENTE_SYNC';
        await ajustarEstoqueTentativoNaQuery(produtoId, -qtd);
      } else {
        const err = new Error(resEstoque.message || 'Falha ao abater estoque do produto.');
        err.statusCode = resEstoque.status || 400;
        throw err;
      }
    }
  } else {
    statusFinal = 'PENDENTE_SYNC';
    await ajustarEstoqueTentativoNaQuery(produtoId, -qtd);
  }

  const novoPedido = await PedidoModel.create({
    produtoId: parseInt(produtoId, 10),
    nomeProduto: nomeProdutoSnapshot,
    precoUnitario: precoUnitarioSnapshot,
    quantidade: qtd,
    valorTotal: valorTotalCalculado,
    status: statusFinal
  });

  await replicarPedidoParaQuery(novoPedido);

  return {
    pedido: novoPedido,
    modoResiliencia: usouBancoRedundante,
    statusCode: usouBancoRedundante ? 202 : 201
  };
}

// Worker 1: Drena fila_sincronizacao (destino = 'ms-pedidos') quando ms-pedidos volta ao ar
async function processarFilaPedidos(PedidoModel, produtoService) {
  if (processandoFila) return { processados: 0 };
  processandoFila = true;

  let processados = 0;
  try {
    const pendentes = await querySequelize.query(
      `SELECT * FROM fila_sincronizacao
       WHERE destino = 'ms-pedidos' AND status = 'PENDENTE'
       ORDER BY id ASC`,
      { type: QueryTypes.SELECT }
    );

    for (const item of pendentes) {
      // Respeita isolamento por rota: mantém na fila enquanto a rota específica estiver fora do ar
      if (item.tipoOperacao === 'CRIAR_PEDIDO' && !isRotaAtiva('POST /pedidos')) {
        continue;
      }
      if (item.tipoOperacao === 'CANCELAR_PEDIDO' && !isRotaAtiva('PATCH /pedidos/:id/cancelar')) {
        continue;
      }

      const payload = typeof item.payload === 'string' ? JSON.parse(item.payload) : item.payload;

      try {
        if (item.tipoOperacao === 'CRIAR_PEDIDO') {
          await criarPedidoComResiliencia({
            produtoId: payload.produtoId,
            quantidade: payload.quantidade,
            PedidoModel,
            produtoService
          });
        } else if (item.tipoOperacao === 'CANCELAR_PEDIDO') {
          const pedido = await PedidoModel.findByPk(payload.pedidoId);
          if (pedido && pedido.status !== 'CANCELADO') {
            const eraRealizado = pedido.status === 'REALIZADO';
            pedido.status = 'CANCELADO';
            await pedido.save();
            await replicarPedidoParaQuery(pedido);
            if (eraRealizado) {
              const estorno = await produtoService.atualizarEstoque(pedido.produtoId, pedido.quantidade);
              if (!estorno.ok && estorno.isOffline) {
                await enfileirarOperacaoOffline({
                  syncId: `estorno-pedido-${pedido.id}`,
                  destino: 'ms-produtos',
                  tipoOperacao: 'ATUALIZAR_ESTOQUE',
                  payload: { produtoId: pedido.produtoId, quantidadeDelta: pedido.quantidade }
                });
                await ajustarEstoqueTentativoNaQuery(pedido.produtoId, pedido.quantidade);
              }
            } else {
              await ajustarEstoqueTentativoNaQuery(pedido.produtoId, pedido.quantidade);
            }
          }
        }

        await querySequelize.query(
          `UPDATE fila_sincronizacao
           SET status = 'SINCRONIZADO', tentativas = tentativas + 1, erroMensagem = NULL, sincronizadoEm = NOW()
           WHERE id = :id`,
          { replacements: { id: item.id }, type: QueryTypes.UPDATE }
        );
        processados += 1;
        console.log(`[ms-pedidos] ✅ Operação offline sincronizada (${item.tipoOperacao} | ${item.syncId}).`);
      } catch (errOp) {
        await querySequelize.query(
          `UPDATE fila_sincronizacao
           SET status = 'ERRO', tentativas = tentativas + 1, erroMensagem = :erro
           WHERE id = :id`,
          { replacements: { id: item.id, erro: errOp.message }, type: QueryTypes.UPDATE }
        );
        console.error(`[ms-pedidos] ❌ Erro ao sincronizar item ${item.syncId}:`, errOp.message);
      }
    }
  } catch (error) {
    console.error('[ms-pedidos] Erro no worker de fila:', error.message);
  } finally {
    processandoFila = false;
  }

  return { processados };
}

// Worker 2: Reconcilia pedidos criados com status PENDENTE_SYNC quando ms-produtos volta ao ar
async function reconciliarPedidosPendentesSync(PedidoModel, produtoService) {
  if (reconciliandoPendentes) return { reconciliados: 0 };
  reconciliandoPendentes = true;

  let reconciliados = 0;
  try {
    const pendentes = await PedidoModel.findAll({
      where: { status: 'PENDENTE_SYNC' },
      order: [['id', 'ASC']]
    });

    if (pendentes.length === 0) return { reconciliados: 0 };

    const produtosOnline = await produtoService.verificarSaudeProdutos();
    if (!produtosOnline) return { reconciliados: 0 };

    for (const pedido of pendentes) {
      const resEstoque = await produtoService.atualizarEstoque(pedido.produtoId, -pedido.quantidade);
      if (resEstoque.ok) {
        pedido.status = 'REALIZADO';
        await pedido.save();
        await replicarPedidoParaQuery(pedido);
        await registrarSyncConcluido({
          syncId: `reconciliacao-pedido-${pedido.id}`,
          destino: 'ms-produtos',
          tipoOperacao: 'ATUALIZAR_ESTOQUE',
          payload: {
            pedidoId: pedido.id,
            produtoId: pedido.produtoId,
            nomeProduto: pedido.nomeProduto,
            quantidadeDelta: -pedido.quantidade
          }
        });
        reconciliados += 1;
        console.log(`[ms-pedidos] 🔄 Pedido #${pedido.id} reconciliado com ms-produtos (status -> REALIZADO).`);
      } else if (!resEstoque.isOffline) {
        // Estoque tornou-se indisponível ou produto removido enquanto ms-produtos estava fora
        pedido.status = 'CANCELADO';
        await pedido.save();
        await replicarPedidoParaQuery(pedido);
        console.warn(`[ms-pedidos] ⚠️ Pedido #${pedido.id} cancelado na reconciliação: ${resEstoque.message}`);
      }
    }
  } catch (error) {
    console.error('[ms-pedidos] Erro ao reconciliar pedidos PENDENTE_SYNC:', error.message);
  } finally {
    reconciliandoPendentes = false;
  }

  return { reconciliados };
}

module.exports = {
  montarGamificacao,
  replicarPedidoParaQuery,
  sincronizarTodosPedidosParaQuery,
  buscarProdutosDaQuery,
  buscarProdutoDaQueryPorId,
  ajustarEstoqueTentativoNaQuery,
  buscarPedidosDaQuery,
  buscarPedidoDaQueryPorId,
  contarItensSincronizadosOffline,
  calcularRankingDaQuery,
  enfileirarOperacaoOffline,
  registrarSyncConcluido,
  listarFilaSincronizacao,
  criarPedidoComResiliencia,
  processarFilaPedidos,
  reconciliarPedidosPendentesSync
};
