const express = require('express');
const router = express.Router();
const produtoController = require('../controllers/produtoController');

// Rotas CRUD e controle de estoque (Command + Primary Query)
router.post('/produtos', produtoController.cadastrarProduto);
router.get('/produtos', produtoController.listarProdutos);
router.get('/produtos/:id', produtoController.buscarPorId);
router.put('/produtos/:id', produtoController.atualizarProduto);
router.patch('/produtos/:id/estoque', produtoController.atualizarEstoque);
router.delete('/produtos/:id', produtoController.deletarProduto);

// Rotas de Query Redundante (CQRS db_query) para alta disponibilidade
router.get('/query/produtos', produtoController.listarProdutosQuery);
router.get('/query/produtos/:id', produtoController.buscarProdutoQueryPorId);
router.get('/query/pedidos', produtoController.listarPedidosQuery);
router.get('/query/ranking', produtoController.obterRankingQuery);

// Rotas da Fila Store-and-Forward (armazenamento offline & recuperação)
router.get('/sync/fila', produtoController.listarFilaSync);
router.post('/sync/enfileirar', produtoController.enfileirarSync);
router.post('/sync/processar', produtoController.processarFilaSyncAgora);

module.exports = router;
