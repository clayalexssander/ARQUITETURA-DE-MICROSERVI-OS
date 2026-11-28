import React, { useState } from 'react';
import {
  CloudOff,
  RefreshCw,
  CheckCircle2,
  Clock,
  AlertCircle,
  ChevronDown,
  ChevronUp,
  Database
} from 'lucide-react';

export default function PainelSincronizacao({
  filaSync,
  pedidosPendentesSync,
  sincronizando,
  onForcarSincronizacao
}) {
  const [expandido, setExpandido] = useState(false);

  const pendentesFila = filaSync.resumo?.pendentes || 0;
  const totalPendentes = pendentesFila + (pedidosPendentesSync || 0);
  const sincronizados = filaSync.resumo?.sincronizados || 0;
  const erros = filaSync.resumo?.erros || 0;
  const itens = filaSync.dados || [];

  // Só exibe se existir algum item pendente ou histórico de sincronização offline
  if (totalPendentes === 0 && itens.length === 0) {
    return null;
  }

  const traduzirOperacao = (tipo) => {
    switch (tipo) {
      case 'CRIAR_PRODUTO':
        return 'Cadastro de Produto';
      case 'CRIAR_PEDIDO':
        return 'Novo Pedido';
      case 'CANCELAR_PEDIDO':
        return 'Cancelamento de Pedido';
      case 'ATUALIZAR_ESTOQUE':
        return 'Reconciliação de Estoque';
      default:
        return tipo;
    }
  };

  const resumirPayload = (item) => {
    const p = item.payload || {};
    if (item.tipoOperacao === 'CRIAR_PRODUTO') {
      return `${p.nome} — R$ ${Number(p.preco || 0).toFixed(2)} (${p.estoque} un.)`;
    }
    if (item.tipoOperacao === 'CRIAR_PEDIDO') {
      return `${p.nomeProduto || `Produto #${p.produtoId}`} × ${p.quantidade} un.`;
    }
    if (item.tipoOperacao === 'CANCELAR_PEDIDO') {
      return `Pedido #${p.pedidoId} (${p.nomeProduto || 'Estorno'})`;
    }
    if (item.tipoOperacao === 'ATUALIZAR_ESTOQUE') {
      return `${p.nomeProduto || `Produto #${p.produtoId}`} (Delta: ${p.quantidadeDelta > 0 ? '+' : ''}${p.quantidadeDelta})`;
    }
    return JSON.stringify(p);
  };

  const formatarHora = (iso) => {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      });
    } catch {
      return iso;
    }
  };

  return (
    <div
      className="card"
      style={{
        marginBottom: '1.5rem',
        padding: '1rem 1.25rem',
        borderColor: totalPendentes > 0 ? '#f59e0b' : '#a7f3d0',
        backgroundColor: totalPendentes > 0 ? '#fffbeb' : '#f0fdf4'
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          {totalPendentes > 0 ? (
            <CloudOff size={22} color="#d97706" />
          ) : (
            <CheckCircle2 size={22} color="#059669" />
          )}
          <div>
            <div style={{ fontWeight: 700, fontSize: '0.95rem', color: totalPendentes > 0 ? '#92400e' : '#065f46' }}>
              {totalPendentes > 0
                ? `Fila Store-and-Forward Ativa: ${totalPendentes} operação(ões) aguardando sincronização`
                : `Sincronização Offline Concluída (${sincronizados} operação(ões) registrada(s) no banco)`}
            </div>
            <div style={{ fontSize: '0.8rem', color: totalPendentes > 0 ? '#b45309' : '#047857' }}>
              {totalPendentes > 0
                ? 'Os dados foram preservados em fila persistente e serão registrados automaticamente no banco assim que o microserviço retornar.'
                : 'Todos os dados capturados durante indisponibilidade foram gravados com sucesso nos bancos principais.'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          {totalPendentes > 0 && (
            <span className="badge badge-warning">
              <Clock size={12} /> {totalPendentes} pendente(s)
            </span>
          )}
          {sincronizados > 0 && (
            <span className="badge badge-success">
              <CheckCircle2 size={12} /> {sincronizados} sincronizado(s)
            </span>
          )}
          {erros > 0 && (
            <span className="badge badge-danger">
              <AlertCircle size={12} /> {erros} erro(s)
            </span>
          )}

          <button
            className="btn btn-secondary"
            style={{ padding: '0.35rem 0.7rem', fontSize: '0.78rem', backgroundColor: '#ffffff', border: '1px solid var(--border)' }}
            onClick={onForcarSincronizacao}
            disabled={sincronizando}
          >
            <RefreshCw size={13} className={sincronizando ? 'spin' : ''} />
            {sincronizando ? 'Sincronizando...' : 'Tentar Sincronizar'}
          </button>

          <button
            className="btn btn-secondary"
            style={{ padding: '0.35rem 0.6rem', fontSize: '0.78rem', backgroundColor: '#ffffff', border: '1px solid var(--border)' }}
            onClick={() => setExpandido(!expandido)}
          >
            {expandido ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            {expandido ? 'Ocultar' : 'Detalhes'}
          </button>
        </div>
      </div>

      {expandido && itens.length > 0 && (
        <div
          className="table-wrapper"
          style={{
            marginTop: '1rem',
            backgroundColor: '#ffffff',
            borderRadius: '8px',
            border: '1px solid var(--border)'
          }}
        >
          <table className="table">
            <thead>
              <tr>
                <th>Operação</th>
                <th>Destino</th>
                <th>Dados Armazenados</th>
                <th>Armazenamento</th>
                <th>Status</th>
                <th>Horário</th>
              </tr>
            </thead>
            <tbody>
              {itens.slice(0, 15).map((item) => (
                <tr key={item.syncId}>
                  <td style={{ fontWeight: 600 }}>{traduzirOperacao(item.tipoOperacao)}</td>
                  <td>
                    <span className="badge" style={{ backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }}>
                      {item.destino}
                    </span>
                  </td>
                  <td style={{ fontSize: '0.82rem' }}>{resumirPayload(item)}</td>
                  <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Database size={12} />
                      {item.camadaArmazenamento || 'db_query'}
                    </span>
                  </td>
                  <td>
                    {item.status === 'PENDENTE' && (
                      <span className="badge badge-warning">
                        <Clock size={11} /> Aguardando Serviço
                      </span>
                    )}
                    {item.status === 'SINCRONIZADO' && (
                      <span className="badge badge-success">
                        <CheckCircle2 size={11} /> Gravado no Banco
                      </span>
                    )}
                    {item.status === 'ERRO' && (
                      <span className="badge badge-danger" title={item.erroMensagem}>
                        <AlertCircle size={11} /> Erro: {item.erroMensagem?.slice(0, 35)}
                      </span>
                    )}
                  </td>
                  <td style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }}>
                    {formatarHora(item.sincronizadoEm || item.criadoEm)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
