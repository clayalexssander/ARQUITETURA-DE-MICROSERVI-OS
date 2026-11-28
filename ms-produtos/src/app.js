const express = require('express');
const cors = require('cors');
const swaggerUi = require('swagger-ui-express');
const produtoRoutes = require('./routes/produtoRoutes');
const swaggerDocument = require('./docs/swagger');
const {
  routeFaultGuard,
  setRotaAtiva,
  restaurarTodasRotas,
  listarStatusRotas
} = require('./middlewares/routeFaultGuard');

const app = express();

// Middlewares essenciais
app.use(cors({
  origin: '*',
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Sync-Id']
}));

app.use(express.json());

// Health Check (sempre isolado e independente das rotas de negócio)
app.get('/health', (req, res) => {
  const rotas = listarStatusRotas();
  res.status(200).json({
    status: 'UP',
    servico: 'ms-produtos',
    bancoPrincipal: 'db_produtos',
    bancoRedundante: 'db_query',
    rotasDesativadas: rotas.filter((r) => !r.ativa).map((r) => r.chave),
    timestamp: new Date().toISOString()
  });
});

// Endpoints de controle/inspeção de isolamento por rota
app.get('/admin/rotas', (req, res) => {
  res.status(200).json({
    sucesso: true,
    servico: 'ms-produtos',
    rotas: listarStatusRotas()
  });
});

app.post('/admin/rotas/toggle', (req, res) => {
  const { rota, ativa, resetAll } = req.body || {};
  if (resetAll) {
    restaurarTodasRotas();
    return res.status(200).json({
      sucesso: true,
      mensagem: 'Todas as rotas de ms-produtos foram restauradas.',
      rotas: listarStatusRotas()
    });
  }

  if (!rota || typeof ativa !== 'boolean') {
    return res.status(400).json({
      sucesso: false,
      mensagem: 'Informe "rota" (ex: "GET /produtos") e "ativa" (true/false), ou "resetAll": true.'
    });
  }

  const ok = setRotaAtiva(rota, ativa);
  if (!ok) {
    return res.status(404).json({
      sucesso: false,
      mensagem: `Rota "${rota}" não encontrada no controle de ms-produtos.`
    });
  }

  return res.status(200).json({
    sucesso: true,
    mensagem: `Rota "${rota}" alterada para ${ativa ? 'ONLINE' : 'FORA DO AR (simulação)'}.`,
    rotas: listarStatusRotas()
  });
});

// Documentação Swagger UI
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerDocument));

// Guarda de isolamento por rota (afeta apenas a rota específica marcada como fora do ar)
app.use(routeFaultGuard);

// Rotas principais
app.use('/', produtoRoutes);

// Middleware para tratamento de rotas inexistentes (404)
app.use((req, res) => {
  res.status(404).json({
    sucesso: false,
    rotaInexistente: true,
    mensagem: `Rota não encontrada: ${req.method} ${req.originalUrl}`
  });
});

// Middleware global de tratamento de erros (evita que uma exceção em uma rota derrube o serviço)
app.use((err, req, res, next) => {
  console.error('[ms-produtos] Erro isolado na rota:', err);
  res.status(500).json({
    sucesso: false,
    mensagem: 'Erro interno isolado na rota solicitada. As demais rotas continuam disponíveis.',
    erro: process.env.NODE_ENV === 'development' ? err.message : undefined
  });
});

module.exports = app;
