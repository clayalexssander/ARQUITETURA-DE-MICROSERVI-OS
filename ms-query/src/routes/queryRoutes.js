const express = require('express');
const router = express.Router();
const queryController = require('../controllers/queryController');

// Consultas CQRS no Banco Redundante (db_query)
router.get('/query/produtos', queryController.listarProdutos);
router.get('/query/produtos/:id', queryController.buscarProdutoPorId);
router.get('/query/pedidos', queryController.listarPedidos);
router.get('/query/pedidos/:id', queryController.buscarPedidoPorId);
router.get('/query/ranking', queryController.obterRanking);

// Fila Store-and-Forward (armazenamento offline)
router.get('/sync/fila', queryController.listarFila);
router.post('/sync/enfileirar', queryController.enfileirar);
router.delete('/sync/fila/:syncId', queryController.removerItemFila);

module.exports = router;
