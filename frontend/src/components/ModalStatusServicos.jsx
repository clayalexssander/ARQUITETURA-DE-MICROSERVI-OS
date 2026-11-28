import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Server,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Database,
  RefreshCw,
  ExternalLink,
  ShieldCheck,
  Clock,
  Activity,
  ShieldAlert
} from 'lucide-react';

export default function ModalStatusServicos({
  isOpen,
  health,
  pendentesSync = 0,
  onClose,
  onVerificarAuto,
  onVerificarAgora,
  onAbrirSimuladorRotas
}) {
  const [atualizando, setAtualizando] = useState(false);
  const autoRef = useRef(onVerificarAuto);
  autoRef.current = onVerificarAuto;

  // Atualiza automaticamente a cada 3 segundos enquanto o modal estiver aberto (ideal para demonstração em vídeo)
  useEffect(() => {
    if (!isOpen) return undefined;
    if (autoRef.current) autoRef.current();
    const timer = setInterval(() => {
      if (autoRef.current) autoRef.current();
    }, 3000);
    return () => clearInterval(timer);
  }, [isOpen]);

  if (!isOpen) return null;

  const detalhes = health?.detalhes || {
    produtos: {
      nome: 'ms-produtos',
      titulo: 'Microserviço de Produtos',
      porta: 3001,
      url: 'http://localhost:3001',
      banco: 'db_produtos',
      online: Boolean(health?.produtos),
      latenciaMs: null,
      erro: health?.produtos ? null : 'Serviço inacessível (Offline)',
      rotasDesativadas: health?.rotasDesativadasProdutos || []
    },
    pedidos: {
      nome: 'ms-pedidos',
      titulo: 'Microserviço de Pedidos & Ranking',
      porta: 3002,
      url: 'http://localhost:3002',
      banco: 'db_pedidos',
      online: Boolean(health?.pedidos),
      latenciaMs: null,
      erro: health?.pedidos ? null : 'Serviço inacessível (Offline)',
      rotasDesativadas: health?.rotasDesativadasPedidos || []
    },
    query: {
      nome: 'ms-query',
      titulo: 'Microserviço CQRS (Banco Redundante)',
      porta: 3003,
      url: 'http://localhost:3003',
      banco: 'db_query',
      online: Boolean(health?.query),
      latenciaMs: null,
      erro: health?.query ? null : 'Serviço inacessível (Offline)',
      rotasDesativadas: []
    }
  };

  const servicos = [
    {
      ...detalhes.produtos,
      responsabilidade: 'CRUD de catálogo, controle de estoque e replicação CQRS.',
      quandoOnline: [
        'Listagem e cadastro gravando diretamente em db_produtos',
        'Replicação automática para o banco redundante db_query',
        'Worker de drenagem da fila offline ativo'
      ],
      quandoOffline: [
        'Catálogo segue listado via Banco Redundante (db_query)',
        'Novos produtos são salvos na fila e sincronizados ao retornar',
        'ms-pedidos e ms-query continuam operando normalmente'
      ]
    },
    {
      ...detalhes.pedidos,
      responsabilidade: 'Pedidos com Snapshot Pattern, cancelamento e Ranking Gamificado.',
      quandoOnline: [
        'Criação de pedidos com validação síncrona e Snapshot em db_pedidos',
        'Cálculo de Ranking Gamificado, XP e Conquistas ativo',
        'Reconciliação automática de pedidos PENDENTE_SYNC ativa'
      ],
      quandoOffline: [
        'Histórico e Ranking seguem visíveis via Banco Redundante (db_query)',
        'Novos pedidos são salvos na fila e gravados ao retornar',
        'ms-produtos e ms-query continuam operando normalmente'
      ]
    },
    {
      ...detalhes.query,
      responsabilidade: 'Leitura redundante (CQRS) e buffer Store-and-Forward de contingência.',
      quandoOnline: [
        'Servindo projeções de produtos, pedidos e ranking de db_query',
        'Recebendo operações offline na tabela fila_sincronizacao',
        'Mantém o sistema navegável mesmo se produtos e pedidos caírem juntos'
      ],
      quandoOffline: [
        'Fallback cruzado assumido pelos microserviços sobreviventes',
        'Cache local do navegador garante leitura sem quebrar a tela',
        'ms-produtos e ms-pedidos continuam operando normalmente'
      ]
    }
  ];

  const totalServicos = servicos.length;
  const totalOnline = servicos.filter((s) => s.online).length;
  const totalOffline = totalServicos - totalOnline;

  const handleRefreshManual = async () => {
    setAtualizando(true);
    try {
      if (onVerificarAgora) await onVerificarAgora();
    } finally {
      setAtualizando(false);
    }
  };

  const horaFormatada = health?.verificadoEm
    ? new Date(health.verificadoEm).toLocaleTimeString('pt-BR')
    : new Date().toLocaleTimeString('pt-BR');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-content"
        style={{ maxWidth: '780px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <h3 className="card-title">
              <Activity size={20} color="#2563eb" />
              Monitoramento de Microserviços em Tempo Real
            </h3>
            <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
              Atualização automática a cada 3s • Última checagem: {horaFormatada}
            </span>
          </div>
          <button className="close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="modal-body" style={{ overflowY: 'auto' }}>
          {/* Resumo Geral de Disponibilidade & Independência */}
          <div
            className={`alert ${
              totalOffline === 0 ? 'alert-success' : totalOnline > 0 ? 'alert-warning' : 'alert-danger'
            }`}
            style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', marginBottom: '1.25rem' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
              {totalOffline === 0 ? (
                <ShieldCheck size={24} />
              ) : (
                <AlertTriangle size={24} />
              )}
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.95rem' }}>
                  {totalOffline === 0
                    ? `Todos os ${totalServicos} microserviços estão disponíveis`
                    : totalOnline > 0
                      ? `Independência Ativa: ${totalOnline} de ${totalServicos} microserviços operando normalmente (${totalOffline} fora do ar)`
                      : 'Todos os microserviços estão fora do ar — Contingência Local ativa'}
                </div>
                <div style={{ fontSize: '0.8rem', marginTop: '0.15rem' }}>
                  {totalOffline === 0
                    ? 'Derrube qualquer container (ex.: docker stop dsw3-ms-produtos) para observar o isolamento ao vivo.'
                    : totalOnline > 0
                      ? 'Mesmo com falha em um serviço, os demais continuam independentes e responsivos sem derrubar o sistema.'
                      : 'Leituras mantidas pelo cache local e escritas preservadas na fila local do navegador.'}
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '0.45rem', alignItems: 'center' }}>
              <span className="badge badge-success">{totalOnline} Online</span>
              <span className="badge badge-danger">{totalOffline} Offline</span>
              {pendentesSync > 0 && (
                <span className="badge badge-warning">
                  <Clock size={11} /> {pendentesSync} na fila
                </span>
              )}
            </div>
          </div>

          {/* Cards Individuais dos Microserviços */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            {servicos.map((s) => {
              const temRotasOff = s.online && s.rotasDesativadas && s.rotasDesativadas.length > 0;
              const borda = !s.online ? '#fca5a5' : temRotasOff ? '#fcd34d' : '#86efac';
              const fundo = !s.online ? '#fef2f2' : temRotasOff ? '#fffbeb' : '#f0fdf4';

              return (
                <div
                  key={s.nome}
                  style={{
                    border: `1.5px solid ${borda}`,
                    backgroundColor: '#ffffff',
                    borderRadius: '12px',
                    overflow: 'hidden',
                    boxShadow: 'var(--shadow-sm)'
                  }}
                >
                  {/* Cabeçalho do Serviço */}
                  <div
                    style={{
                      backgroundColor: fundo,
                      padding: '0.85rem 1.1rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '0.6rem',
                      borderBottom: `1px solid ${borda}`
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.65rem' }}>
                      <span
                        className={`status-dot ${s.online ? 'online' : 'offline'}`}
                        style={{ width: '11px', height: '11px' }}
                      />
                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                          <strong style={{ fontSize: '1rem', color: '#0f172a' }}>{s.titulo}</strong>
                          <code>{s.nome}</code>
                        </div>
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                          {s.responsabilidade}
                        </div>
                      </div>
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      {s.online ? (
                        temRotasOff ? (
                          <span className="badge badge-warning">
                            <AlertTriangle size={12} /> ONLINE ({s.rotasDesativadas.length} rota off)
                          </span>
                        ) : (
                          <span className="badge badge-success">
                            <CheckCircle2 size={12} /> DISPONÍVEL (ONLINE)
                          </span>
                        )
                      ) : (
                        <span className="badge badge-danger">
                          <XCircle size={12} /> FORA DO AR (OFFLINE)
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Corpo do Card: Telemetria + Comportamento */}
                  <div style={{ padding: '0.9rem 1.1rem' }}>
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '1rem',
                        fontSize: '0.8rem',
                        color: '#334155',
                        marginBottom: '0.7rem',
                        paddingBottom: '0.6rem',
                        borderBottom: '1px dashed var(--border)'
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        <Server size={13} color="#64748b" />
                        Endpoint: <code>{s.url}</code>
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        <Database size={13} color="#64748b" />
                        Banco: <code>{s.banco}</code>
                      </span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem' }}>
                        <Clock size={13} color="#64748b" />
                        {s.online
                          ? `Latência: ${s.latenciaMs ?? '< 10'} ms`
                          : `Diagnóstico: ${s.erro || 'Sem resposta'}`}
                      </span>
                      {s.online && (
                        <a
                          href={`${s.url}/api-docs`}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            marginLeft: 'auto',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.25rem',
                            color: '#2563eb',
                            fontWeight: 600,
                            textDecoration: 'none'
                          }}
                        >
                          Swagger <ExternalLink size={12} />
                        </a>
                      )}
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem', fontSize: '0.81rem' }}>
                      {(s.online ? s.quandoOnline : s.quandoOffline).map((item, idx) => (
                        <div
                          key={idx}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '0.45rem',
                            color: s.online ? '#065f46' : '#991b1b'
                          }}
                        >
                          {s.online ? (
                            <CheckCircle2 size={14} color="#10b981" />
                          ) : (
                            <ShieldCheck size={14} color="#d97706" />
                          )}
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>

                    {temRotasOff && (
                      <div style={{ marginTop: '0.6rem', fontSize: '0.78rem', color: '#b45309' }}>
                        Rotas simuladas fora do ar:{' '}
                        {s.rotasDesativadas.map((r) => (
                          <code key={r} style={{ marginRight: '0.35rem' }}>
                            {r}
                          </code>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between', flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={handleRefreshManual}
              disabled={atualizando}
            >
              <RefreshCw size={14} className={atualizando ? 'spin' : ''} />
              {atualizando ? 'Verificando...' : 'Verificar Agora'}
            </button>

            {onAbrirSimuladorRotas && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  onClose();
                  onAbrirSimuladorRotas();
                }}
              >
                <ShieldAlert size={14} />
                Simular Queda por Rota
              </button>
            )}
          </div>

          <button type="button" className="btn btn-primary" onClick={onClose}>
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
