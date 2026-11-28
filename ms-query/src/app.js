const express = require('express');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const queryRoutes = require('./routes/queryRoutes');
const swaggerDocument = require('./docs/swagger');

const app = express();

app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Sync-Id']
}));

app.use(express.json());

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'UP',
    servico: 'ms-query',
    banco: 'db_query',
    timestamp: new Date().toISOString()
  });
});

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));
app.use('/', queryRoutes);

app.use((req, res) => {
  res.status(404).json({
    sucesso: false,
    rotaInexistente: true,
    mensagem: `Rota não encontrada: ${req.method} ${req.originalUrl}`
  });
});

app.use((err, req, res, next) => {
  console.error('[ms-query] Erro isolado na rota:', err);
  res.status(500).json({
    sucesso: false,
    mensagem: 'Erro interno isolado no ms-query.'
  });
});

module.exports = app;
