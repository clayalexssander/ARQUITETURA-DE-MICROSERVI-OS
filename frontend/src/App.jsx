import React, { useState, useEffect, useCallback, useRef } from 'react';
import Navbar from './components/Navbar';
import CatalogoProdutos from './components/CatalogoProdutos';
import FormularioPedido from './components/FormularioPedido';
import HistoricoPedidos from './components/HistoricoPedidos';
import ModalNovoProduto from './components/ModalNovoProduto';
import PainelSincronizacao from './components/PainelSincronizacao';
import RankingGamificado from './components/RankingGamificado';
import SimuladorRotas from './components/SimuladorRotas';
import ModalStatusServicos from './components/ModalStatusServicos';
import ErrorBoundary from './components/ErrorBoundary';
import {
  getProdutos,
  getPedidos,
  getRanking,
  getFilaSincronizacao,
  sincronizarPendentes,
  checkHealth
} from './services/api';
import { ShoppingBag, Package, AlertOctagon, Trophy, CheckCircle2, Info, X, ShieldAlert } from 'lucide-react';

export default function App() {
  const [activeTab, setActiveTab] = useState('loja'); // 'loja', 'historico', 'ranking'
  const [produtos, setProdutos] = useState([]);
  const [fonteProdutos, setFonteProdutos] = useState('');
  const [resilienciaProdutos, setResilienciaProdutos] = useState(false);

  const [pedidos, setPedidos] = useState([]);
  const [fontePedidos, setFontePedidos] = useState('');
  const [resilienciaPedidos, setResilienciaPedidos] = useState(false);

  const [gamificacao, setGamificacao] = useState(null);
  const [fonteRanking, setFonteRanking] = useState('');
  const [resilienciaRanking, setResilienciaRanking] = useState(false);
  const [carregandoRanking, setCarregandoRanking] = useState(false);

  const [filaSync, setFilaSync] = useState({ resumo: { pendentes: 0, sincronizados: 0, erros: 0, total: 0 }, dados: [] });
  const [sincronizando, setSincronizando] = useState(false);

  const [produtoSelecionado, setProdutoSelecionado] = useState(null);
  const [modalProdutoAberto, setModalProdutoAberto] = useState(false);
  const [simuladorAberto, setSimuladorAberto] = useState(false);
  const [modalStatusAberto, setModalStatusAberto] = useState(false);

  const [carregandoProdutos, setCarregandoProdutos] = useState(false);
  const [erroProdutos, setErroProdutos] = useState('');
  const [carregandoPedidos, setCarregandoPedidos] = useState(false);
  const [erroPedidos, setErroPedidos] = useState('');
  const [health, setHealth] = useState({
    produtos: true,
    pedidos: true,
    query: true,
    dbQueryDisponivel: true,
    rotasDesativadasProdutos: [],
    rotasDesativadasPedidos: []
  });
  const [toasts, setToasts] = useState([]);

  const prevHealthRef = useRef(null);
  const syncEmAndamentoRef = useRef(false);

  const adicionarToast = useCallback((tipo, mensagem) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-3), { id, tipo, mensagem }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 6000);
  }, []);

  const removerToast = (id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  // Carregar produtos (totalmente isolado: falha aqui nunca bloqueia pedidos ou ranking)
  const carregarProdutos = useCallback(async () => {
    try {
      setCarregandoProdutos(true);
      setErroProdutos('');
      const res = await getProdutos();
      if (res && Array.isArray(res.dados)) {
        setProdutos(res.dados);
        setFonteProdutos(res.fonte || 'db_produtos');
        setResilienciaProdutos(Boolean(res.modoResiliencia));
      }
    } catch {
      setErroProdutos('Não foi possível carregar produtos de nenhuma fonte disponível.');
    } finally {
      setCarregandoProdutos(false);
    }
  }, []);

  // Carregar pedidos (totalmente isolado: falha aqui nunca bloqueia produtos)
  const carregarPedidos = useCallback(async () => {
    try {
      setCarregandoPedidos(true);
      setErroPedidos('');
      const res = await getPedidos();
      if (res && Array.isArray(res.dados)) {
        setPedidos(res.dados);
        setFontePedidos(res.fonte || 'db_pedidos');
        setResilienciaPedidos(Boolean(res.modoResiliencia));
      }
    } catch {
      setErroPedidos('Não foi possível carregar pedidos de nenhuma fonte disponível.');
    } finally {
      setCarregandoPedidos(false);
    }
  }, []);

  // Carregar Ranking Gamificado (totalmente isolado)
  const carregarRanking = useCallback(async () => {
    try {
      setCarregandoRanking(true);
      const res = await getRanking();
      if (res && res.dados) {
        setGamificacao(res.dados);
        setFonteRanking(res.fonte || 'db_pedidos');
        setResilienciaRanking(Boolean(res.modoResiliencia));
      }
    } catch (err) {
      console.warn('[Frontend] Falha isolada ao carregar ranking:', err.message);
    } finally {
      setCarregandoRanking(false);
    }
  }, []);

  // Carregar Fila de Sincronização (totalmente isolado)
  const carregarFila = useCallback(async () => {
    try {
      const fila = await getFilaSincronizacao();
      setFilaSync(fila);
      return fila;
    } catch {
      return null;
    }
  }, []);

  // Usa Promise.allSettled para garantir que uma rota falhando nunca interrompa as demais
  const recarregarTudo = useCallback(async () => {
    await Promise.allSettled([
      carregarProdutos(),
      carregarPedidos(),
      carregarRanking(),
      carregarFila()
    ]);
  }, [carregarProdutos, carregarPedidos, carregarRanking, carregarFila]);

  const verificarSaudeESincronizar = useCallback(
    async (forcar = false) => {
      const statusAtual = await checkHealth();
      const anterior = prevHealthRef.current;
      prevHealthRef.current = statusAtual;
      setHealth(statusAtual);

      const produtosVoltou = anterior && !anterior.produtos && statusAtual.produtos;
      const pedidosVoltou = anterior && !anterior.pedidos && statusAtual.pedidos;
      const rotasProdAnterior = anterior?.rotasDesativadasProdutos?.length || 0;
      const rotasPedAnterior = anterior?.rotasDesativadasPedidos?.length || 0;
      const rotasProdAtual = statusAtual.rotasDesativadasProdutos?.length || 0;
      const rotasPedAtual = statusAtual.rotasDesativadasPedidos?.length || 0;
      const algumaRotaVoltou =
        anterior && (rotasProdAtual < rotasProdAnterior || rotasPedAtual < rotasPedAnterior);

      if (produtosVoltou) {
        adicionarToast('success', '🚀 ms-produtos voltou ao ar! Sincronizando cadastros e estoques pendentes...');
      }
      if (pedidosVoltou) {
        adicionarToast('success', '🚀 ms-pedidos voltou ao ar! Registrando pedidos da fila no banco...');
      }

      const filaAtual = await carregarFila();
      const temPendentesFila = (filaAtual?.resumo?.pendentes || 0) > 0;
      const podeSincronizar =
        forcar ||
        produtosVoltou ||
        pedidosVoltou ||
        algumaRotaVoltou ||
        (temPendentesFila && (statusAtual.produtos || statusAtual.pedidos));

      if (podeSincronizar && !syncEmAndamentoRef.current) {
        try {
          syncEmAndamentoRef.current = true;
          setSincronizando(true);
          const resSync = await sincronizarPendentes(statusAtual);
          if (resSync.totalSincronizados > 0) {
            adicionarToast(
              'success',
              `✅ ${resSync.totalSincronizados} operação(ões) offline registrada(s) no banco com sucesso!`
            );
            await recarregarTudo();
          } else if (produtosVoltou || pedidosVoltou || algumaRotaVoltou || forcar) {
            await recarregarTudo();
          }
        } finally {
          setSincronizando(false);
          syncEmAndamentoRef.current = false;
        }
      } else if (
        anterior &&
        (anterior.produtos !== statusAtual.produtos ||
          anterior.pedidos !== statusAtual.pedidos ||
          rotasProdAtual !== rotasProdAnterior ||
          rotasPedAtual !== rotasPedAnterior)
      ) {
        await recarregarTudo();
      }
    },
    [adicionarToast, carregarFila, recarregarTudo]
  );

  useEffect(() => {
    recarregarTudo();
    verificarSaudeESincronizar(false);

    const interval = setInterval(() => {
      verificarSaudeESincronizar(false);
    }, 4000);

    return () => clearInterval(interval);
  }, [recarregarTudo, verificarSaudeESincronizar]);

  const handlePedidoRealizado = async (res) => {
    if (res?.enfileirado) {
      adicionarToast(
        'warning',
        `⏳ Pedido salvo na fila (${res.camadaArmazenamento}). Será gravado no banco quando a rota/serviço de pedidos voltar!`
      );
    } else if (res?.pendenteSync) {
      adicionarToast(
        'warning',
        `🛡️ Pedido #${res.dados?.id} gravado com PENDENTE_SYNC via db_query. Estoque sincronizará ao voltar a rota de produtos!`
      );
    } else {
      adicionarToast('success', `✅ Pedido #${res?.dados?.id || ''} registrado! Ranking e XP atualizados.`);
    }
    await recarregarTudo();
  };

  const handleProdutoCriado = async (res) => {
    if (res?.enfileirado) {
      adicionarToast(
        'warning',
        `⏳ Produto armazenado na fila (${res.camadaArmazenamento}). Será registrado em db_produtos assim que a rota voltar!`
      );
    } else {
      adicionarToast('success', `✅ Produto "${res?.dados?.nome || ''}" cadastrado e replicado em db_query!`);
    }
    await recarregarTudo();
  };

  const handleRotasAlteradas = async (servico, rota, ativa) => {
    if (servico === 'ALL') {
      adicionarToast('success', '✅ Todas as rotas restauradas! Sincronizando pendências...');
    } else if (ativa) {
      adicionarToast('success', `✅ Rota "${rota}" (${servico}) religada! Verificando pendências na fila...`);
    } else {
      adicionarToast(
        'warning',
        `🧪 Rota "${rota}" (${servico}) colocada fora do ar! Todas as demais rotas seguem operando normalmente.`
      );
    }
    await verificarSaudeESincronizar(true);
  };

  const handleSelecionarProduto = (prod) => {
    setProdutoSelecionado(prod);
    setActiveTab('loja');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const produtosPendentesFila = (filaSync.dados || []).filter(
    (i) => i.status === 'PENDENTE' && i.tipoOperacao === 'CRIAR_PRODUTO'
  );
  const pedidosPendentesFila = (filaSync.dados || []).filter(
    (i) => i.status === 'PENDENTE' && i.tipoOperacao === 'CRIAR_PEDIDO'
  );
  const pedidosPendentesReconciliacao = pedidos.filter((p) => p.status === 'PENDENTE_SYNC').length;
  const totalPendentesSync = (filaSync.resumo?.pendentes || 0) + pedidosPendentesReconciliacao;

  const rotasDesativadasTodas = [
    ...(health.rotasDesativadasProdutos || []).map((r) => `ms-produtos: ${r}`),
    ...(health.rotasDesativadasPedidos || []).map((r) => `ms-pedidos: ${r}`)
  ];

  const cadastroProdutoDisponivel =
    health.produtos && !(health.rotasDesativadasProdutos || []).includes('POST /produtos');
  const deleteProdutoDisponivel =
    health.produtos && !(health.rotasDesativadasProdutos || []).includes('DELETE /produtos/:id');

  const rankingMap = {};
  (gamificacao?.ranking || []).forEach((item) => {
    rankingMap[Number(item.produtoId)] = item;
  });

  return (
    <div>
      <Navbar
        health={health}
        pendentesSync={totalPendentesSync}
        onRefresh={() => verificarSaudeESincronizar(true)}
        onAbrirSimulador={() => setSimuladorAberto(true)}
        onAbrirStatusModal={() => setModalStatusAberto(true)}
      />

      {/* Toasts Flutuantes */}
      {toasts.length > 0 && (
        <div className="toast-container">
          {toasts.map((t) => (
            <div key={t.id} className={`toast toast-${t.tipo}`}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                {t.tipo === 'success' ? <CheckCircle2 size={18} /> : <Info size={18} />}
                <span>{t.mensagem}</span>
              </div>
              <button className="toast-close" onClick={() => removerToast(t.id)}>
                <X size={15} />
              </button>
            </div>
          ))}
        </div>
      )}

      <main className="container">
        {/* Banner quando algum microserviço inteiro está offline */}
        {(!health.produtos || !health.pedidos) && (
          <div className="alert alert-warning" style={{ alignItems: 'center' }}>
            <AlertOctagon size={22} />
            <div>
              <strong>Modo Resiliência CQRS Ativado:</strong>
              {!health.produtos && !health.pedidos && (
                <>
                  {' '}
                  <code>ms-produtos</code> e <code>ms-pedidos</code> estão offline. Leitura garantida via{' '}
                  <strong>Banco Redundante (db_query)</strong> e novos cadastros/pedidos ficam na fila para gravação automática!
                </>
              )}
              {!health.produtos && health.pedidos && (
                <>
                  {' '}
                  <code>ms-produtos</code> está offline, mas <code>ms-pedidos</code> continua 100% operacional! O catálogo carrega de{' '}
                  <strong>db_query</strong>, novos produtos entram na fila e pedidos são gravados como <code>PENDENTE_SYNC</code>.
                </>
              )}
              {health.produtos && !health.pedidos && (
                <>
                  {' '}
                  <code>ms-pedidos</code> está offline, mas <code>ms-produtos</code> continua 100% operacional! Histórico e Ranking carregam de{' '}
                  <strong>db_query</strong> e novos pedidos entram na fila até o retorno.
                </>
              )}
            </div>
          </div>
        )}

        {/* Banner quando alguma rota específica está fora do ar (isolamento por rota) */}
        {rotasDesativadasTodas.length > 0 && (
          <div className="alert alert-danger" style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              <ShieldAlert size={20} />
              <div>
                <strong>Isolamento por Rota Ativo ({rotasDesativadasTodas.length} rota fora do ar):</strong>{' '}
                {rotasDesativadasTodas.map((r) => (
                  <code key={r} style={{ marginRight: '0.4rem' }}>{r}</code>
                ))}
                — <em>todas as outras rotas continuam operando normalmente!</em>
              </div>
            </div>
            <button
              className="btn btn-secondary"
              style={{ padding: '0.3rem 0.65rem', fontSize: '0.76rem', backgroundColor: '#ffffff' }}
              onClick={() => setSimuladorAberto(true)}
            >
              Gerenciar Rotas
            </button>
          </div>
        )}

        {/* Painel da Fila Store-and-Forward */}
        <ErrorBoundary nomeModulo="Painel de Sincronização">
          <PainelSincronizacao
            filaSync={filaSync}
            pedidosPendentesSync={pedidosPendentesReconciliacao}
            sincronizando={sincronizando}
            onForcarSincronizacao={() => verificarSaudeESincronizar(true)}
          />
        </ErrorBoundary>

        {/* Abas de Navegação */}
        <div className="tabs-container">
          <button
            className={`tab-btn ${activeTab === 'loja' ? 'active' : ''}`}
            onClick={() => setActiveTab('loja')}
          >
            <Package size={18} />
            Catálogo & Compras ({produtos.length + produtosPendentesFila.length})
          </button>

          <button
            className={`tab-btn ${activeTab === 'historico' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('historico');
              carregarPedidos();
              carregarFila();
            }}
          >
            <ShoppingBag size={18} />
            Histórico de Pedidos ({pedidos.length + pedidosPendentesFila.length})
          </button>

          <button
            className={`tab-btn ${activeTab === 'ranking' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('ranking');
              carregarRanking();
            }}
          >
            <Trophy size={18} color={activeTab === 'ranking' ? '#f59e0b' : undefined} />
            Ranking & Conquistas
            {gamificacao?.estatisticasLoja && (
              <span className="tab-xp-pill">Nv.{gamificacao.estatisticasLoja.nivel}</span>
            )}
          </button>
        </div>

        {/* Conteúdo das Abas (cada seção isolada com seu próprio ErrorBoundary) */}
        {activeTab === 'loja' && (
          <div className="grid-2">
            <div>
              <ErrorBoundary nomeModulo="Formulário de Pedidos">
                <FormularioPedido
                  produtos={produtos}
                  produtoSelecionado={produtoSelecionado}
                  health={health}
                  onPedidoRealizado={handlePedidoRealizado}
                />
              </ErrorBoundary>
            </div>

            <div>
              <ErrorBoundary nomeModulo="Catálogo de Produtos">
                <CatalogoProdutos
                  produtos={produtos}
                  produtosPendentes={produtosPendentesFila}
                  rankingMap={rankingMap}
                  fonteDados={fonteProdutos}
                  modoResiliencia={resilienciaProdutos}
                  servicoOnline={cadastroProdutoDisponivel}
                  deleteOnline={deleteProdutoDisponivel}
                  carregando={carregandoProdutos}
                  erro={erroProdutos}
                  onSelecionarProduto={handleSelecionarProduto}
                  onAbrirModalCadastro={() => setModalProdutoAberto(true)}
                  onRecarregar={recarregarTudo}
                />
              </ErrorBoundary>
            </div>
          </div>
        )}

        {activeTab === 'historico' && (
          <ErrorBoundary nomeModulo="Histórico de Pedidos">
            <HistoricoPedidos
              pedidos={pedidos}
              pedidosPendentesFila={pedidosPendentesFila}
              fonteDados={fontePedidos}
              modoResiliencia={resilienciaPedidos}
              carregando={carregandoPedidos}
              erro={erroPedidos}
              onRecarregar={recarregarTudo}
              onNotificar={adicionarToast}
            />
          </ErrorBoundary>
        )}

        {activeTab === 'ranking' && (
          <ErrorBoundary nomeModulo="Ranking Gamificado">
            <RankingGamificado
              gamificacao={gamificacao}
              produtos={produtos}
              fonteDados={fonteRanking}
              modoResiliencia={resilienciaRanking}
              carregando={carregandoRanking}
              onRecarregar={carregarRanking}
              onPedirProduto={handleSelecionarProduto}
            />
          </ErrorBoundary>
        )}
      </main>

      {/* Modal para Cadastro de Produto */}
      <ModalNovoProduto
        isOpen={modalProdutoAberto}
        servicoOnline={cadastroProdutoDisponivel}
        onClose={() => setModalProdutoAberto(false)}
        onProdutoCriado={handleProdutoCriado}
      />

      {/* Modal Simulador de Falha Isolada por Rota */}
      <SimuladorRotas
        isOpen={simuladorAberto}
        onClose={() => setSimuladorAberto(false)}
        onRotasAlteradas={handleRotasAlteradas}
      />

      {/* Modal de Status & Independência dos Microserviços em Tempo Real */}
      <ModalStatusServicos
        isOpen={modalStatusAberto}
        health={health}
        pendentesSync={totalPendentesSync}
        onClose={() => setModalStatusAberto(false)}
        onVerificarAuto={() => verificarSaudeESincronizar(false)}
        onVerificarAgora={() => verificarSaudeESincronizar(true)}
        onAbrirSimuladorRotas={() => setSimuladorAberto(true)}
      />
    </div>
  );
}
