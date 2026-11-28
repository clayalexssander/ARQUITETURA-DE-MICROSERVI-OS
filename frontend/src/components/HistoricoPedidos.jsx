import React from 'react';
import { History, AlertTriangle, XCircle, CheckCircle, RefreshCw, Clock, Database } from 'lucide-react';
import { cancelarPedido } from '../services/api';

export default function HistoricoPedidos({
  pedidos,
  pedidosPendentesFila = [],
  fonteDados,
  modoResiliencia,
  carregando,
  erro,
  onRecarregar,
  onNotificar
}) {
  const handleCancelar = async (ped) => {
    if (window.confirm(`Tem certeza de que deseja cancelar o Pedido #${ped.id}? O estoque correspondente será estornado.`)) {
      try {
        const res = await cancelarPedido(ped.id, ped);
        if (onNotificar) {
          onNotificar(
            res.enfileirado ? 'warning' : 'success',
            res.enfileirado
              ? `Cancelamento do Pedido #${ped.id} enfileirado (ms-pedidos offline). Será aplicado ao retornar!`
              : res.mensagem || `Pedido #${ped.id} cancelado com sucesso.`
          );
        }
        onRecarregar();
      } catch (err) {
        alert('Erro ao cancelar pedido: ' + (err.response?.data?.mensagem || err.message));
      }
    }
  };

  const formatarData = (dataIso) => {
    try {
      const data = new Date(dataIso);
      return data.toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return dataIso;
    }
  };

  return (
    <div className="card">
      <div className="card-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 className="card-title">
            <History size={22} color="#2563eb" />
            Histórico de Pedidos
          </h2>
          {fonteDados && (
            <div style={{ marginTop: '0.35rem' }}>
              <span
                className={`badge ${modoResiliencia ? 'badge-warning' : 'badge-success'}`}
                style={{ fontSize: '0.7rem' }}
              >
                <Database size={11} />
                {modoResiliencia ? `Modo Resiliência • ${fonteDados}` : `Fonte: ${fonteDados}`}
              </span>
            </div>
          )}
        </div>

        <button className="btn btn-secondary" onClick={onRecarregar} disabled={carregando}>
          <RefreshCw size={14} className={carregando ? 'spin' : ''} />
          Atualizar
        </button>
      </div>

      {modoResiliencia && (
        <div className="alert alert-warning" style={{ padding: '0.7rem 0.9rem', fontSize: '0.82rem' }}>
          <Database size={18} />
          <div>
            <strong>Leitura Redundante Ativa (CQRS):</strong> Mesmo com o <code>ms-pedidos</code> fora do ar, o histórico completo continua acessível diretamente pelo <strong>Banco Redundante (db_query)</strong>!
          </div>
        </div>
      )}

      {erro && (
        <div className="alert alert-danger">
          <AlertTriangle size={20} />
          <div>
            <strong>Falha de Comunicação:</strong>
            <p>{erro}</p>
          </div>
        </div>
      )}

      {carregando ? (
        <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
          Carregando histórico de pedidos...
        </div>
      ) : pedidos.length === 0 && pedidosPendentesFila.length === 0 && !erro ? (
        <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
          Nenhum pedido realizado ainda. Faça sua primeira compra na aba Catálogo!
        </div>
      ) : (
        <div className="table-wrapper">
          <table className="table">
            <thead>
              <tr>
                <th>ID</th>
                <th>Produto (Snapshot)</th>
                <th>Preço Unit.</th>
                <th>Qtd</th>
                <th>Valor Total</th>
                <th>Data do Pedido</th>
                <th>Status</th>
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {/* Pedidos na fila offline aguardando ms-pedidos retornar */}
              {pedidosPendentesFila.map((item) => {
                const p = item.payload || {};
                return (
                  <tr key={item.syncId} style={{ backgroundColor: '#fffbeb' }}>
                    <td style={{ fontWeight: 700, color: '#b45309' }}>
                      <Clock size={14} style={{ verticalAlign: 'middle', marginRight: '4px' }} />
                      FILA
                    </td>
                    <td>
                      <strong>{p.nomeProduto || `Produto #${p.produtoId}`}</strong>
                      <div style={{ fontSize: '0.74rem', color: '#b45309' }}>
                        Aguardando retorno do ms-pedidos ({item.camadaArmazenamento || 'db_query'})
                      </div>
                    </td>
                    <td>
                      {Number(p.precoUnitario || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </td>
                    <td style={{ fontWeight: 600 }}>{p.quantidade}</td>
                    <td style={{ fontWeight: 700, color: '#b45309' }}>
                      {Number(p.valorTotal || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </td>
                    <td style={{ color: '#b45309' }}>{formatarData(item.criadoEm)}</td>
                    <td>
                      <span className="badge badge-warning">
                        <Clock size={12} /> Na Fila Offline
                      </span>
                    </td>
                    <td>
                      <span style={{ fontSize: '0.75rem', color: '#b45309' }}>Auto-sync</span>
                    </td>
                  </tr>
                );
              })}

              {/* Pedidos registrados em db_pedidos / db_query */}
              {pedidos.map((ped) => {
                const isRealizado = ped.status === 'REALIZADO';
                const isPendenteSync = ped.status === 'PENDENTE_SYNC';

                return (
                  <tr key={ped.id}>
                    <td style={{ fontWeight: 700, color: '#1e293b' }}>#{ped.id}</td>
                    <td>
                      <strong>{ped.nomeProduto}</strong>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        Ref. Produto #{ped.produtoId}
                      </div>
                    </td>
                    <td>
                      {Number(ped.precoUnitario).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </td>
                    <td style={{ fontWeight: 600 }}>{ped.quantidade}</td>
                    <td style={{ fontWeight: 700, color: '#2563eb' }}>
                      {Number(ped.valorTotal).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </td>
                    <td style={{ color: 'var(--text-muted)' }}>
                      {formatarData(ped.dataPedido || ped.createdAt)}
                    </td>
                    <td>
                      {isRealizado && (
                        <span className="badge badge-success">
                          <CheckCircle size={12} />
                          Realizado
                        </span>
                      )}
                      {isPendenteSync && (
                        <span className="badge badge-warning" title="Pedido salvo com snapshot de db_query; aguardando ms-produtos voltar para abater estoque">
                          <Clock size={12} />
                          Pendente Sync
                        </span>
                      )}
                      {!isRealizado && !isPendenteSync && (
                        <span className="badge badge-danger">
                          <XCircle size={12} />
                          Cancelado
                        </span>
                      )}
                    </td>
                    <td>
                      {isRealizado || isPendenteSync ? (
                        <button
                          className="btn btn-danger"
                          style={{ padding: '0.25rem 0.6rem', fontSize: '0.75rem' }}
                          onClick={() => handleCancelar(ped)}
                        >
                          Cancelar
                        </button>
                      ) : (
                        <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>-</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
