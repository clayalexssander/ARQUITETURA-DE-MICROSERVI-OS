/**
 * Middleware de Isolamento e Simulação de Falha por Rota (ms-pedidos)
 * Permite validar que, caso uma rota específica fique fora do ar (503),
 * TODAS as demais rotas do microserviço e do sistema continuam funcionando normalmente.
 */
const ROTAS_MONITORADAS = [
  { chave: 'GET /pedidos', metodo: 'GET', padrao: /^\/pedidos\/?$/, descricao: 'Listagem do histórico de pedidos' },
  { chave: 'POST /pedidos', metodo: 'POST', padrao: /^\/pedidos\/?$/, descricao: 'Criação de novo pedido (com Snapshot)' },
  { chave: 'GET /pedidos/ranking', metodo: 'GET', padrao: /^\/pedidos\/ranking\/?$/, descricao: 'Ranking gamificado e conquistas' },
  { chave: 'GET /pedidos/:id', metodo: 'GET', padrao: /^\/pedidos\/\d+\/?$/, descricao: 'Detalhes de um pedido específico' },
  { chave: 'PATCH /pedidos/:id/cancelar', metodo: 'PATCH', padrao: /^\/pedidos\/\d+\/cancelar\/?$/, descricao: 'Cancelamento de pedido e estorno' }
];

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
      servico: 'ms-pedidos',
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
