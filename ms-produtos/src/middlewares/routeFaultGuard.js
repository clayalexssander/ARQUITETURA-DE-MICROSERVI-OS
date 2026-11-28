/**
 * Middleware de Isolamento e Simulação de Falha por Rota (ms-produtos)
 * Permite validar que, caso uma rota específica fique fora do ar (503),
 * TODAS as demais rotas do microserviço e do sistema continuam funcionando normalmente.
 */
const ROTAS_MONITORADAS = [
  { chave: 'GET /produtos', metodo: 'GET', padrao: /^\/produtos\/?$/, descricao: 'Listagem de produtos do catálogo' },
  { chave: 'GET /produtos/:id', metodo: 'GET', padrao: /^\/produtos\/\d+\/?$/, descricao: 'Consulta de produto por ID (usado pelo ms-pedidos)' },
  { chave: 'POST /produtos', metodo: 'POST', padrao: /^\/produtos\/?$/, descricao: 'Cadastro de novo produto' },
  { chave: 'PUT /produtos/:id', metodo: 'PUT', padrao: /^\/produtos\/\d+\/?$/, descricao: 'Atualização de produto' },
  { chave: 'PATCH /produtos/:id/estoque', metodo: 'PATCH', padrao: /^\/produtos\/\d+\/estoque\/?$/, descricao: 'Ajuste de estoque (baixa/estorno)' },
  { chave: 'DELETE /produtos/:id', metodo: 'DELETE', padrao: /^\/produtos\/\d+\/?$/, descricao: 'Exclusão de produto' }
];

// Mapa de estado: true = ativa, false = fora do ar (simulação de falha isolada)
const estadoRotas = new Map(ROTAS_MONITORADAS.map((r) => [r.chave, true]));

function identificarRota(req) {
  const pathLimpo = (req.path || req.originalUrl || '').split('?')[0];
  return ROTAS_MONITORADAS.find(
    (r) => r.metodo === req.method.toUpperCase() && r.padrao.test(pathLimpo)
  );
}

function isRotaAtiva(chave) {
  if (!estadoRotas.has(chave)) return true;
  return estadoRotas.get(chave) === true;
}

function setRotaAtiva(chave, ativa) {
  if (!estadoRotas.has(chave)) return false;
  estadoRotas.set(chave, Boolean(ativa));
  return true;
}

function restaurarTodasRotas() {
  for (const r of ROTAS_MONITORADAS) {
    estadoRotas.set(r.chave, true);
  }
}

function listarStatusRotas() {
  return ROTAS_MONITORADAS.map((r) => ({
    chave: r.chave,
    metodo: r.metodo,
    descricao: r.descricao,
    ativa: estadoRotas.get(r.chave) === true
  }));
}

function routeFaultGuard(req, res, next) {
  const rota = identificarRota(req);
  if (rota && !isRotaAtiva(rota.chave)) {
    return res.status(503).json({
      sucesso: false,
      rotaForaDoAr: true,
      servico: 'ms-produtos',
      rota: rota.chave,
      mensagem: `A rota "${rota.chave}" está temporariamente fora do ar. As demais rotas continuam operando normalmente.`
    });
  }
  return next();
}

module.exports = {
  routeFaultGuard,
  isRotaAtiva,
  setRotaAtiva,
  restaurarTodasRotas,
  listarStatusRotas
};
