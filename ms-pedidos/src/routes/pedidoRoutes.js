const express = require('express');
const router = express.Router();
const pedidoController = require('../controllers/pedidoController');

// Rotas principais de pedidos (ATENÇÃO: /pedidos/ranking deve vir antes de /pedidos/:id)
router.post('/pedidos', pedidoController.criarPedido);
router.get('/pedidos', pedidoController.listarPedidos);
router.get('/pedidos/ranking', pedidoController.obterRankingGamificado);
router.get('/pedidos/:id', pedidoController.buscarPorId);
router.patch('/pedidos/:id/cancelar', pedidoController.cancelarPedido);

// Rotas de Query Redundante (CQRS db_query) para alta disponibilidade
router.get('/query/produtos', pedidoController.listarProdutosQuery);
router.get('/query/produtos/:id', pedidoController.buscarProdutoQueryPorId);
router.get('/query/pedidos', pedidoController.listarPedidosQuery);
router.get('/query/ranking', pedidoController.obterRankingQuery);

// Rotas da Fila Store-and-Forward (armazenamento offline & recuperação)
router.get('/sync/fila', pedidoController.listarFilaSync);
router.post('/sync/enfileirar', pedidoController.enfileirarSync);
router.post('/sync/processar', pedidoController.processarFilaSyncAgora);

module.exports = router;
