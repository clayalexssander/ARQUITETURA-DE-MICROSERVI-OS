const axios = require('axios');
require('dotenv').config();

const PRODUTOS_API_URL = process.env.MS_PRODUTOS_URL || 'http://localhost:3001';

function isErroIndisponibilidade(error) {
  if (!error) return false;
  const offlineCodes = [
    'ECONNREFUSED',
    'ETIMEDOUT',
    'ENOTFOUND',
    'EAI_AGAIN',
    'ECONNABORTED',
    'ECONNRESET',
    'EHOSTUNREACH',
    'ERR_NETWORK'
  ];
  if (offlineCodes.includes(error.code)) return true;
  if (!error.response) return true;

  const { status, data } = error.response;
  // Qualquer erro 5xx (500, 502, 503, 504), falha simulada de rota ou rota removida/desativada (404 rotaInexistente)
  if (status >= 500) return true;
  if (data?.rotaForaDoAr === true || data?.rotaInexistente === true) return true;
  if (status === 404 && typeof data?.mensagem === 'string' && data.mensagem.startsWith('Rota não encontrada')) {
    return true;
  }

  return false;
}

/**
 * Verifica se o ms-produtos está acessível no momento
 */
async function verificarSaudeProdutos() {
  try {
    const res = await axios.get(`${PRODUTOS_API_URL}/health`, { timeout: 2500 });
    return res.status === 200;
  } catch {
    return false;
  }
}

/**
 * Consulta dados do produto no ms-produtos de forma síncrona.
 * Diferencia "produto inexistente (404 de domínio)" de "rota/serviço indisponível (5xx / 404 de rota / rede)".
 */
async function buscarProdutoPorId(produtoId) {
  try {
    const response = await axios.get(`${PRODUTOS_API_URL}/produtos/${produtoId}`, {
      timeout: 3500
    });

    if (response.data && response.data.sucesso && response.data.dados) {
      return response.data.dados;
    }

    return null;
  } catch (error) {
    if (isErroIndisponibilidade(error)) {
      const err = new Error(
        error.response?.data?.mensagem || 'A rota/serviço de Produtos está temporariamente indisponível.'
      );
      err.statusCode = 503;
      err.isOffline = true;
      throw err;
    }

    if (error.response && error.response.status === 404) {
      return null;
    }

    throw error;
  }
}

/**
 * Atualiza o estoque no ms-produtos
 */
async function atualizarEstoque(produtoId, delta) {
  try {
    const response = await axios.patch(
      `${PRODUTOS_API_URL}/produtos/${produtoId}/estoque`,
      { quantidadeDelta: delta },
      { timeout: 3500 }
    );
    return { ok: true, data: response.data };
  } catch (error) {
    const offline = isErroIndisponibilidade(error);
    const status = error.response?.status || 503;
    const message = error.response?.data?.mensagem || error.message;
    console.error(`[ms-pedidos] Falha ao atualizar estoque do produto ${produtoId}:`, message);
    return { ok: false, isOffline: offline, status, message };
  }
}

module.exports = {
  isErroIndisponibilidade,
  verificarSaudeProdutos,
  buscarProdutoPorId,
  atualizarEstoque
};
