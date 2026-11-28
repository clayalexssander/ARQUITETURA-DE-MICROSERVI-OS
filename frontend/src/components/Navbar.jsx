import React from 'react';
import { Layers, Server, Activity, Database, Clock, ShieldAlert, Radio } from 'lucide-react';

export default function Navbar({
  health,
  pendentesSync,
  onRefresh,
  onAbrirSimulador,
  onAbrirStatusModal
}) {
  const rotasOff =
    (health.rotasDesativadasProdutos?.length || 0) + (health.rotasDesativadasPedidos?.length || 0);
  const totalOnline = [health.produtos, health.pedidos, health.query].filter(Boolean).length;

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <div className="brand">
          <Layers className="icon" size={26} color="#2563eb" />
          <span>Microserviços DSW 3</span>
          <span className="brand-badge">IFSP • CQRS & Resiliência</span>
        </div>

        <div className="status-pills">
          <button
            type="button"
            className="status-pill"
            onClick={onAbrirStatusModal}
            style={{ cursor: 'pointer' }}
            title="Clique para abrir o painel detalhado de status dos microserviços"
          >
            <Server size={14} color="#64748b" />
            <span>ms-produtos:</span>
            <span className={`status-dot ${health.produtos ? 'online' : 'offline'}`} />
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: health.produtos ? '#10b981' : '#ef4444' }}>
              {health.produtos ? 'Online' : 'Offline'}
            </span>
          </button>

          <button
            type="button"
            className="status-pill"
            onClick={onAbrirStatusModal}
            style={{ cursor: 'pointer' }}
            title="Clique para abrir o painel detalhado de status dos microserviços"
          >
            <Server size={14} color="#64748b" />
            <span>ms-pedidos:</span>
            <span className={`status-dot ${health.pedidos ? 'online' : 'offline'}`} />
            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: health.pedidos ? '#10b981' : '#ef4444' }}>
              {health.pedidos ? 'Online' : 'Offline'}
            </span>
          </button>

          <button
            type="button"
            className="status-pill"
            onClick={onAbrirStatusModal}
            style={{ cursor: 'pointer' }}
            title="Clique para abrir o painel detalhado de status dos microserviços"
          >
            <Database size={14} color="#64748b" />
            <span>db_query:</span>
            <span className={`status-dot ${health.dbQueryDisponivel ? 'online' : 'offline'}`} />
            <span
              style={{
                fontSize: '0.75rem',
                fontWeight: 600,
                color: health.dbQueryDisponivel ? '#10b981' : '#ef4444'
              }}
            >
              {health.query ? 'ms-query' : health.dbQueryDisponivel ? 'Ativo' : 'Cache'}
            </span>
          </button>

          {pendentesSync > 0 && (
            <div
              className="status-pill"
              style={{ backgroundColor: '#fffbeb', borderColor: '#fde68a', color: '#b45309' }}
              title="Dados salvos em fila aguardando retorno do serviço/rota"
            >
              <Clock size={14} className="pulse" />
              <strong>{pendentesSync} na fila</strong>
            </div>
          )}

          <button
            type="button"
            className={`btn ${totalOnline === 3 ? 'btn-primary' : 'btn-danger'}`}
            style={{ padding: '0.35rem 0.7rem', fontSize: '0.75rem' }}
            onClick={onAbrirStatusModal}
            title="Abrir modal de disponibilidade e independência dos microserviços"
          >
            <Radio size={14} />
            Serviços ({totalOnline}/3)
          </button>

          <button
            type="button"
            className={`btn ${rotasOff > 0 ? 'btn-danger' : 'btn-secondary'}`}
            style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}
            onClick={onAbrirSimulador}
            title="Simular queda isolada de rotas para comprovar independência dos microserviços"
          >
            <ShieldAlert size={14} />
            {rotasOff > 0 ? `${rotasOff} Rota(s) Off` : 'Testar Rotas'}
          </button>

          <button
            type="button"
            className="btn btn-secondary"
            style={{ padding: '0.35rem 0.65rem', fontSize: '0.75rem' }}
            onClick={onRefresh}
            title="Verificar saúde e sincronizar dados"
          >
            <Activity size={14} />
            Sincronizar
          </button>
        </div>
      </div>
    </header>
  );
}
