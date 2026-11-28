import axios from 'axios';

const PRODUTOS_BASE_URL = import.meta.env.VITE_PRODUTOS_API || 'http://localhost:3001';
const PEDIDOS_BASE_URL = import.meta.env.VITE_PEDIDOS_API || 'http://localhost:3002';
const QUERY_BASE_URL = import.meta.env.VITE_QUERY_API || 'http://localhost:3003';

const CACHE_PRODUTOS_KEY = 'dsw3_cache_produtos';
const CACHE_PEDIDOS_KEY = 'dsw3_cache_pedidos';
const LOCAL_QUEUE_KEY = 'dsw3_local_sync_queue';

export const produtosApi = axios.create({
  baseURL: PRODUTOS_BASE_URL,
  timeout: 4000,
  headers: { 'Content-Type': 'application/json' }
});

export const pedidosApi = axios.create({
  baseURL: PEDIDOS_BASE_URL,
  timeout: 5000,
  headers: { 'Content-Type': 'application/json' }
});

export const queryApi = axios.create({
  baseURL: QUERY_BASE_URL,
  timeout: 4000,
  headers: { 'Content-Type': 'application/json' }
});

// ---------------------------------------------------------------------------
// Helpers de Cache Local e Fila Local (3ª Camada de Contingência Total)
// ---------------------------------------------------------------------------
function salvarCache(chave, dados) {
  try {
    localStorage.setItem(chave, JSON.stringify({ atualizadoEm: new Date().toISOString(), dados }));
  } catch {
    // Ignora quota errors
  }
}

function lerCache(chave) {
  try {
    const raw = localStorage.getItem(chave);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed.dados) ? parsed.dados : [];
  } catch {
    return [];
  }
}

export function lerFilaLocal() {
  try {
    const raw = localStorage.getItem(LOCAL_QUEUE_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function salvarFilaLocal(lista) {
  try {
    localStorage.setItem(LOCAL_QUEUE_KEY, JSON.stringify(lista));
  } catch {
    // Ignora
  }
}

function adicionarFilaLocal(item) {
  const atual = lerFilaLocal();
  if (!atual.some((x) => x.syncId === item.syncId)) {
    atual.push(item);
    salvarFilaLocal(atual);
  }
}

function removerDaFilaLocal(syncId) {
  const atual = lerFilaLocal().filter((x) => x.syncId !== syncId);
  salvarFilaLocal(atual);
}

function gerarSyncId(prefixo) {
  return `${prefixo}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function isServiceUnavailableError(error) {
  if (!error) return false;
  if (!error.response) return true; // ECONNREFUSED, timeout, ERR_NETWORK
  const { status, data } = error.response;
  // Trata qualquer 5xx (500, 502, 503, 504), falha simulada de rota ou rota removida/inexistente (404 rotaInexistente)
  if (status >= 500) return true;
  if (data?.rotaForaDoAr === true || data?.rotaInexistente === true) return true;
  if (status === 404 && typeof data?.mensagem === 'string' && data.mensagem.startsWith('Rota não encontrada')) {
    return true;
  }
  return false;
}

function calcularGamificacaoLocal(pedidos) {
  const validos = pedidos.filter((p) => p.status !== 'CANCELADO');
  const mapa = new Map();
  let totalUnidades = 0;
  let faturamento = 0;
  let maiorQtd = 0;

  for (const ped of validos) {
    const pid = Number(ped.produtoId);
    const qtd = Number(ped.quantidade) || 0;
    const total = Number(ped.valorTotal) || 0;
    totalUnidades += qtd;
    faturamento += total;
    if (qtd > maiorQtd) maiorQtd = qtd;
    if (!mapa.has(pid)) {
      mapa.set(pid, {
        produtoId: pid,
        nomeProduto: ped.nomeProduto,
        totalPedidos: 0,
        totalUnidadesVendidas: 0,
        faturamentoTotal: 0
      });
    }
    const item = mapa.get(pid);
    item.totalPedidos += 1;
    item.totalUnidadesVendidas += qtd;
    item.faturamentoTotal = Number((item.faturamentoTotal + total).toFixed(2));
  }

  const lista = Array.from(mapa.values())
    .map((item) => {
      const xp = item.totalUnidadesVendidas * 100 + item.totalPedidos * 50;
      const patente =
        xp >= 1000 ? { patente: 'Lendário', iconePatente: '💎', corPatente: '#8b5cf6' }
          : xp >= 500 ? { patente: 'Ouro', iconePatente: '🏆', corPatente: '#f59e0b' }
            : xp >= 250 ? { patente: 'Prata', iconePatente: '🥈', corPatente: '#64748b' }
              : { patente: 'Bronze', iconePatente: '🥉', corPatente: '#b45309' };
      return { ...item, pontuacaoXP: xp, ...patente, badges: [] };
    })
    .sort((a, b) => b.totalUnidadesVendidas - a.totalUnidadesVendidas || b.faturamentoTotal - a.faturamentoTotal);

  const maxUn = lista.length > 0 ? Math.max(1, lista[0].totalUnidadesVendidas) : 1;
  const ranking = lista.map((item, idx) => ({
    posicao: idx + 1,
    ...item,
    badges: idx === 0 ? ['Mais Pedido'] : [],
    percentualLider: Math.round((item.totalUnidadesVendidas / maxUn) * 100)
  }));

  const xpTotal = ranking.reduce((acc, r) => acc + r.pontuacaoXP, 0);
  return {
    ranking,
    estatisticasLoja: {
      nivel: xpTotal >= 1000 ? 3 : xpTotal >= 400 ? 2 : 1,
      tituloNivel: xpTotal >= 1000 ? 'E-commerce Consolidado' : xpTotal >= 400 ? 'Loja em Ascensão' : 'Startup de Garagem',
      xpTotal,
      xpNivelAtual: 0,
      xpProximoNivel: Math.max(400, xpTotal + 200),
      progressoNivel: Math.min(100, Math.round((xpTotal / Math.max(400, xpTotal + 200)) * 100)),
      totalPedidosRealizados: validos.length,
      totalUnidadesVendidas: totalUnidades,
      faturamentoTotal: Number(faturamento.toFixed(2)),
      produtosDistintos: ranking.length,
      itensSincronizadosOffline: 0
    },
    conquistas: [
      { id: 'primeira_venda', titulo: 'Primeira Venda', descricao: 'Realize o primeiro pedido válido no sistema.', icone: 'target', desbloqueada: validos.length >= 1, progresso: Math.min(validos.length, 1), meta: 1, xpBonus: 100 },
      { id: 'combo_master', titulo: 'Combo Master', descricao: 'Faça um único pedido com 3 ou mais unidades.', icone: 'flame', desbloqueada: maiorQtd >= 3, progresso: Math.min(maiorQtd, 3), meta: 3, xpBonus: 150 },
      { id: 'grande_negocio', titulo: 'Grande Negócio', descricao: 'Ultrapasse R$ 5.000,00 em faturamento acumulado.', icone: 'gem', desbloqueada: faturamento >= 5000, progresso: Math.min(Math.round(faturamento), 5000), meta: 5000, xpBonus: 250 }
    ]
  };
}

// ---------------------------------------------------------------------------
// LEITURAS RESILIENTES (Camada 1: Principal -> Camada 2: db_query -> Camada 3: Cache)
// ---------------------------------------------------------------------------
export const getProdutos = async () => {
  // 1. Tenta ms-produtos (db_produtos)
  try {
    const res = await produtosApi.get('/produtos');
    if (res.data?.dados) {
      salvarCache(CACHE_PRODUTOS_KEY, res.data.dados);
    }
    return {
      ...res.data,
      fonte: res.data?.fonte || 'db_produtos (ms-produtos)',
      modoResiliencia: Boolean(res.data?.modoResiliencia)
    };
  } catch (errPrimary) {
    console.warn('[Resiliência] ms-produtos indisponível. Acionando banco redundante (db_query)...', errPrimary.message);
  }

  // 2. Fallback para ms-query (db_query)
  try {
    const res = await queryApi.get('/query/produtos');
    if (res.data?.dados) salvarCache(CACHE_PRODUTOS_KEY, res.data.dados);
    return {
      ...res.data,
      fonte: 'Banco Redundante (db_query via ms-query)',
      modoResiliencia: true
    };
  } catch {
    // 3. Fallback cruzado via ms-pedidos (também conectado ao db_query)
    try {
      const res = await pedidosApi.get('/query/produtos');
      if (res.data?.dados) salvarCache(CACHE_PRODUTOS_KEY, res.data.dados);
      return {
        ...res.data,
        fonte: 'Banco Redundante (db_query via ms-pedidos)',
        modoResiliencia: true
      };
    } catch {
      // 4. Contingência total via cache local do navegador
      const cached = lerCache(CACHE_PRODUTOS_KEY);
      return {
        sucesso: true,
        dados: cached,
        total: cached.length,
        fonte: 'Cache Local (Contingência Offline Total)',
        modoResiliencia: true
      };
    }
  }
};

export const getPedidos = async () => {
  // 1. Tenta ms-pedidos (db_pedidos)
  try {
    const res = await pedidosApi.get('/pedidos');
    if (res.data?.dados) {
      salvarCache(CACHE_PEDIDOS_KEY, res.data.dados);
    }
    return {
      ...res.data,
      fonte: res.data?.fonte || 'db_pedidos (ms-pedidos)',
      modoResiliencia: Boolean(res.data?.modoResiliencia)
    };
  } catch (errPrimary) {
    console.warn('[Resiliência] ms-pedidos indisponível. Acionando banco redundante (db_query)...', errPrimary.message);
  }

  // 2. Fallback para ms-query (db_query)
  try {
    const res = await queryApi.get('/query/pedidos');
    if (res.data?.dados) salvarCache(CACHE_PEDIDOS_KEY, res.data.dados);
    return {
      ...res.data,
      fonte: 'Banco Redundante (db_query via ms-query)',
      modoResiliencia: true
    };
  } catch {
    // 3. Fallback cruzado via ms-produtos (conectado ao db_query)
    try {
      const res = await produtosApi.get('/query/pedidos');
      if (res.data?.dados) salvarCache(CACHE_PEDIDOS_KEY, res.data.dados);
      return {
        ...res.data,
        fonte: 'Banco Redundante (db_query via ms-produtos)',
        modoResiliencia: true
      };
    } catch {
      // 4. Contingência total via cache local
      const cached = lerCache(CACHE_PEDIDOS_KEY);
      return {
        sucesso: true,
        dados: cached,
        total: cached.length,
        fonte: 'Cache Local (Contingência Offline Total)',
        modoResiliencia: true
      };
    }
  }
};

export const getRanking = async () => {
  // 1. Tenta ms-pedidos (/pedidos/ranking)
  try {
    const res = await pedidosApi.get('/pedidos/ranking');
    return {
      ...res.data,
      fonte: res.data?.fonte || 'db_pedidos (ms-pedidos)',
      modoResiliencia: Boolean(res.data?.modoResiliencia)
    };
  } catch {
    // 2. Fallback via ms-query
    try {
      const res = await queryApi.get('/query/ranking');
      return {
        ...res.data,
        fonte: 'Banco Redundante (db_query via ms-query)',
        modoResiliencia: true
      };
    } catch {
      // 3. Fallback via ms-produtos
      try {
        const res = await produtosApi.get('/query/ranking');
        return {
          ...res.data,
          fonte: 'Banco Redundante (db_query via ms-produtos)',
          modoResiliencia: true
        };
      } catch {
        // 4. Fallback local calculado a partir do cache
        const cached = lerCache(CACHE_PEDIDOS_KEY);
        return {
          sucesso: true,
          dados: calcularGamificacaoLocal(cached),
          fonte: 'Cache Local (Contingência Offline Total)',
          modoResiliencia: true
        };
      }
    }
  }
};

// ---------------------------------------------------------------------------
// ESCRITAS RESILIENTES (Store-and-Forward quando serviço estiver offline)
// ---------------------------------------------------------------------------
async function enfileirarNoBackendOuLocal({ syncId, destino, tipoOperacao, payload }) {
  const body = { syncId, destino, tipoOperacao, payload };

  // Tenta persistir na tabela db_query.fila_sincronizacao via qualquer serviço ativo
  const clientes = [
    { nome: 'db_query (via ms-query)', api: queryApi },
    { nome: 'db_query (via ms-pedidos)', api: pedidosApi },
    { nome: 'db_query (via ms-produtos)', api: produtosApi }
  ];

  for (const cliente of clientes) {
    try {
      const res = await cliente.api.post('/sync/enfileirar', body);
      return {
        sucesso: true,
        enfileirado: true,
        syncId,
        camadaArmazenamento: cliente.nome,
        mensagem: res.data?.mensagem || `Dados armazenados em ${cliente.nome} para sincronização automática.`,
        dados: res.data?.dados
      };
    } catch {
      // Tenta próximo nó disponível
    }
  }

  // Se TODOS os serviços backend estiverem offline, armazena no localStorage do navegador
  const itemLocal = {
    syncId,
    destino,
    tipoOperacao,
    payload,
    status: 'PENDENTE',
    camadaArmazenamento: 'localStorage (Navegador)',
    criadoEm: new Date().toISOString()
  };
  adicionarFilaLocal(itemLocal);

  return {
    sucesso: true,
    enfileirado: true,
    syncId,
    camadaArmazenamento: 'localStorage (Navegador)',
    mensagem: 'Todos os serviços estão offline. Os dados foram armazenados localmente e serão gravados no banco assim que voltarem ao ar!',
    dados: itemLocal
  };
}

export const createProduto = async (produto) => {
  try {
    const response = await produtosApi.post('/produtos', produto);
    return { ...response.data, enfileirado: false };
  } catch (error) {
    if (!isServiceUnavailableError(error)) {
      throw error; // Erros de validação (400) são exibidos normalmente ao usuário
    }

    const syncId = gerarSyncId('prod');
    return enfileirarNoBackendOuLocal({
      syncId,
      destino: 'ms-produtos',
      tipoOperacao: 'CRIAR_PRODUTO',
      payload: {
        nome: produto.nome,
        preco: parseFloat(produto.preco),
        descricao: produto.descricao || '',
        estoque: parseInt(produto.estoque, 10)
      }
    });
  }
};

export const deleteProduto = async (id) => {
  const response = await produtosApi.delete(`/produtos/${id}`);
  return response.data;
};

export const createPedido = async (dadosPedido, produtoPreview = null) => {
  try {
    const response = await pedidosApi.post('/pedidos', dadosPedido);
    return { ...response.data, enfileirado: false };
  } catch (error) {
    if (!isServiceUnavailableError(error)) {
      throw error; // Erros 400/404 (ex: sem estoque) não devem ser enfileirados
    }

    const syncId = gerarSyncId('ped');
    const precoUnitario = produtoPreview ? parseFloat(produtoPreview.preco) : 0;
    const qtd = parseInt(dadosPedido.quantidade, 10);

    return enfileirarNoBackendOuLocal({
      syncId,
      destino: 'ms-pedidos',
      tipoOperacao: 'CRIAR_PEDIDO',
      payload: {
        produtoId: parseInt(dadosPedido.produtoId, 10),
        quantidade: qtd,
        nomeProduto: produtoPreview?.nome || `Produto #${dadosPedido.produtoId}`,
        precoUnitario,
        valorTotal: Number((precoUnitario * qtd).toFixed(2))
      }
    });
  }
};

export const cancelarPedido = async (id, pedidoPreview = null) => {
  try {
    const response = await pedidosApi.patch(`/pedidos/${id}/cancelar`);
    return { ...response.data, enfileirado: false };
  } catch (error) {
    if (!isServiceUnavailableError(error)) {
      throw error;
    }

    const syncId = gerarSyncId('cancel');
    return enfileirarNoBackendOuLocal({
      syncId,
      destino: 'ms-pedidos',
      tipoOperacao: 'CANCELAR_PEDIDO',
      payload: {
        pedidoId: id,
        nomeProduto: pedidoPreview?.nomeProduto || `Pedido #${id}`
      }
    });
  }
};

// ---------------------------------------------------------------------------
// FILA DE SINCRONIZAÇÃO & RECUPERAÇÃO AUTOMÁTICA
// ---------------------------------------------------------------------------
export const getFilaSincronizacao = async () => {
  let backendItens = [];
  const clientes = [queryApi, produtosApi, pedidosApi];

  for (const api of clientes) {
    try {
      const res = await api.get('/sync/fila');
      if (res.data?.dados) {
        backendItens = res.data.dados.map((item) => ({
          ...item,
          camadaArmazenamento: 'db_query.fila_sincronizacao'
        }));
        break;
      }
    } catch {
      // Tenta próximo nó
    }
  }

  const localItens = lerFilaLocal().map((item) => ({
    ...item,
    camadaArmazenamento: 'localStorage (Navegador)'
  }));

  // Evita duplicação caso um syncId já conste no backend
  const idsBackend = new Set(backendItens.map((i) => i.syncId));
  const combinados = [
    ...localItens.filter((i) => !idsBackend.has(i.syncId)),
    ...backendItens
  ];

  return {
    resumo: {
      pendentes: combinados.filter((i) => i.status === 'PENDENTE').length,
      sincronizados: combinados.filter((i) => i.status === 'SINCRONIZADO').length,
      erros: combinados.filter((i) => i.status === 'ERRO').length,
      total: combinados.length
    },
    dados: combinados
  };
};

export const sincronizarPendentes = async (health) => {
  let sincronizadosLocal = 0;
  let sincronizadosBackend = 0;

  // 1. Drena fila localStorage (produtos primeiro, depois pedidos)
  const filaLocal = lerFilaLocal();
  const ordenados = [
    ...filaLocal.filter((i) => i.destino === 'ms-produtos'),
    ...filaLocal.filter((i) => i.destino === 'ms-pedidos')
  ];

  for (const item of ordenados) {
    if (item.destino === 'ms-produtos' && health.produtos) {
      try {
        if (item.tipoOperacao === 'CRIAR_PRODUTO') {
          await produtosApi.post('/produtos', item.payload, {
            headers: { 'X-Sync-Id': item.syncId }
          });
        }
        removerDaFilaLocal(item.syncId);
        sincronizadosLocal += 1;
      } catch (err) {
        if (!isServiceUnavailableError(err)) {
          removerDaFilaLocal(item.syncId);
        }
      }
    } else if (item.destino === 'ms-pedidos' && health.pedidos) {
      try {
        if (item.tipoOperacao === 'CRIAR_PEDIDO') {
          await pedidosApi.post(
            '/pedidos',
            { produtoId: item.payload.produtoId, quantidade: item.payload.quantidade },
            { headers: { 'X-Sync-Id': item.syncId } }
          );
        } else if (item.tipoOperacao === 'CANCELAR_PEDIDO') {
          await pedidosApi.patch(`/pedidos/${item.payload.pedidoId}/cancelar`);
        }
        removerDaFilaLocal(item.syncId);
        sincronizadosLocal += 1;
      } catch (err) {
        if (!isServiceUnavailableError(err)) {
          removerDaFilaLocal(item.syncId);
        }
      }
    }
  }

  // 2. Dispara processamento imediato da fila em db_query nos serviços que estiverem online
  if (health.produtos) {
    try {
      const res = await produtosApi.post('/sync/processar');
      sincronizadosBackend += Number(res.data?.processados || 0);
    } catch {
      // Ignora
    }
  }

  if (health.pedidos) {
    try {
      const res = await pedidosApi.post('/sync/processar');
      sincronizadosBackend += Number(res.data?.processados || 0) + Number(res.data?.reconciliados || 0);
    } catch {
      // Ignora
    }
  }

  return {
    totalSincronizados: sincronizadosLocal + sincronizadosBackend,
    sincronizadosLocal,
    sincronizadosBackend
  };
};

// ---------------------------------------------------------------------------
// HEALTH CHECK E INSPEÇÃO/SIMULAÇÃO DE FALHA ISOLADA POR ROTA
// ---------------------------------------------------------------------------
async function medirHealth(api) {
  const inicio = performance.now();
  try {
    const r = await api.get('/health');
    const latenciaMs = Math.max(1, Math.round(performance.now() - inicio));
    return { ok: true, data: r.data, latenciaMs, erro: null };
  } catch (err) {
    const latenciaMs = Math.max(1, Math.round(performance.now() - inicio));
    return {
      ok: false,
      data: null,
      latenciaMs,
      erro: err.code === 'ECONNABORTED' ? 'Timeout na resposta' : 'Serviço inacessível (Offline)'
    };
  }
}

export const checkHealth = async () => {
  const [prodRes, pedRes, queryRes] = await Promise.all([
    medirHealth(produtosApi),
    medirHealth(pedidosApi),
    medirHealth(queryApi)
  ]);

  return {
    produtos: prodRes.ok,
    pedidos: pedRes.ok,
    query: queryRes.ok,
    dbQueryDisponivel: queryRes.ok || prodRes.ok || pedRes.ok,
    rotasDesativadasProdutos: prodRes.data?.rotasDesativadas || [],
    rotasDesativadasPedidos: pedRes.data?.rotasDesativadas || [],
    verificadoEm: new Date().toISOString(),
    detalhes: {
      produtos: {
        nome: 'ms-produtos',
        titulo: 'Microserviço de Produtos',
        porta: 3001,
        url: PRODUTOS_BASE_URL,
        banco: 'db_produtos',
        online: prodRes.ok,
        latenciaMs: prodRes.latenciaMs,
        erro: prodRes.erro,
        rotasDesativadas: prodRes.data?.rotasDesativadas || []
      },
      pedidos: {
        nome: 'ms-pedidos',
        titulo: 'Microserviço de Pedidos & Ranking',
        porta: 3002,
        url: PEDIDOS_BASE_URL,
        banco: 'db_pedidos',
        online: pedRes.ok,
        latenciaMs: pedRes.latenciaMs,
        erro: pedRes.erro,
        rotasDesativadas: pedRes.data?.rotasDesativadas || []
      },
      query: {
        nome: 'ms-query',
        titulo: 'Microserviço CQRS (Banco Redundante)',
        porta: 3003,
        url: QUERY_BASE_URL,
        banco: 'db_query',
        online: queryRes.ok,
        latenciaMs: queryRes.latenciaMs,
        erro: queryRes.erro,
        rotasDesativadas: []
      }
    }
  };
};

export const getStatusRotas = async () => {
  const [prod, ped] = await Promise.all([
    produtosApi.get('/admin/rotas').then((r) => ({ online: true, rotas: r.data?.rotas || [] })).catch(() => ({ online: false, rotas: [] })),
    pedidosApi.get('/admin/rotas').then((r) => ({ online: true, rotas: r.data?.rotas || [] })).catch(() => ({ online: false, rotas: [] }))
  ]);
  return { produtos: prod, pedidos: ped };
};

export const toggleRotaServico = async (servico, rota, ativa) => {
  const api = servico === 'ms-produtos' ? produtosApi : pedidosApi;
  const res = await api.post('/admin/rotas/toggle', { rota, ativa });
  return res.data;
};

export const restaurarTodasRotasServicos = async () => {
  await Promise.allSettled([
    produtosApi.post('/admin/rotas/toggle', { resetAll: true }),
    pedidosApi.post('/admin/rotas/toggle', { resetAll: true })
  ]);
};
