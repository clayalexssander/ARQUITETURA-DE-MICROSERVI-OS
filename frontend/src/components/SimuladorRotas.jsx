import React, { useState, useEffect, useCallback } from 'react';
import { X, ShieldAlert, RotateCcw, Server, CheckCircle2, XCircle, RefreshCw } from 'lucide-react';
import { getStatusRotas, toggleRotaServico, restaurarTodasRotasServicos } from '../services/api';

export default function SimuladorRotas({ isOpen, onClose, onRotasAlteradas }) {
  const [status, setStatus] = useState({
    produtos: { online: false, rotas: [] },
    pedidos: { online: false, rotas: [] }
  });
  const [carregando, setCarregando] = useState(false);
  const [alternando, setAlternando] = useState('');

  const carregar = useCallback(async () => {
    setCarregando(true);
    try {
      const data = await getStatusRotas();
      setStatus(data);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      carregar();
    }
  }, [isOpen, carregar]);

  if (!isOpen) return null;

  const handleToggle = async (servico, rota) => {
    const key = `${servico}:${rota.chave}`;
    setAlternando(key);
    try {
      await toggleRotaServico(servico, rota.chave, !rota.ativa);
      await carregar();
      if (onRotasAlteradas) {
        await onRotasAlteradas(servico, rota.chave, !rota.ativa);
      }
    } catch (err) {
      alert('Não foi possível alterar o status da rota: ' + (err.response?.data?.mensagem || err.message));
    } finally {
      setAlternando('');
    }
  };

  const handleRestaurarTodas = async () => {
    setAlternando('ALL');
    try {
      await restaurarTodasRotasServicos();
      await carregar();
      if (onRotasAlteradas) {
        await onRotasAlteradas('ALL', 'todas', true);
      }
    } finally {
      setAlternando('');
    }
  };

  const renderBlocoServico = (titulo, servicoKey, bloco) => (
    <div
      style={{
        border: '1px solid var(--border)',
        borderRadius: '10px',
        padding: '1rem',
        marginBottom: '1rem',
        backgroundColor: '#f8fafc'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontWeight: 700, color: '#0f172a' }}>
          <Server size={16} color="#2563eb" />
          {titulo}
        </div>
        <span className={`badge ${bloco.online ? 'badge-success' : 'badge-danger'}`}>
          {bloco.online ? 'Serviço Online' : 'Serviço Offline'}
        </span>
      </div>

      {!bloco.online ? (
        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
          Este microserviço está completamente fora do ar. Suba o container/processo para controlar rotas individuais.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
          {bloco.rotas.map((r) => {
            const key = `${servicoKey}:${r.chave}`;
            const busy = alternando === key;
            return (
              <div
                key={r.chave}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '0.75rem',
                  padding: '0.6rem 0.8rem',
                  borderRadius: '8px',
                  backgroundColor: '#ffffff',
                  border: r.ativa ? '1px solid var(--border)' : '1px solid #fecaca'
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <code style={{ fontWeight: 700, color: r.ativa ? '#1e293b' : '#b91c1c' }}>{r.chave}</code>
                    {r.ativa ? (
                      <span className="badge badge-success" style={{ fontSize: '0.68rem' }}>
                        <CheckCircle2 size={11} /> Online
                      </span>
                    ) : (
                      <span className="badge badge-danger" style={{ fontSize: '0.68rem' }}>
                        <XCircle size={11} /> Fora do ar (503)
                      </span>
                    )}
                  </div>
                  <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                    {r.descricao}
                  </div>
                </div>

                <button
                  className={`btn ${r.ativa ? 'btn-danger' : 'btn-primary'}`}
                  style={{ padding: '0.32rem 0.7rem', fontSize: '0.75rem', whiteSpace: 'nowrap' }}
                  disabled={busy || alternando === 'ALL'}
                  onClick={() => handleToggle(servicoKey, r)}
                >
                  {busy ? <RefreshCw size={13} className="spin" /> : r.ativa ? 'Derrubar Rota' : 'Religar Rota'}
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-content" style={{ maxWidth: '660px', maxHeight: '88vh', display: 'flex', flexDirection: 'column' }} onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="card-title">
            <ShieldAlert size={20} color="#f59e0b" />
            Isolamento de Falhas por Rota (Chaos Test)
          </h3>
          <button className="close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="modal-body" style={{ overflowY: 'auto' }}>
          <div className="alert alert-warning" style={{ fontSize: '0.82rem', marginBottom: '1rem' }}>
            <div>
              <strong>Teste de Arquitetura de Microserviços:</strong> Desative qualquer rota individualmente abaixo e verifique que{' '}
              <strong>todas as outras rotas continuam funcionando normalmente</strong>! Listagens caem automaticamente para o{' '}
              <code>db_query</code> e cadastros/pedidos ficam armazenados na fila até a rota voltar.
            </div>
          </div>

          {carregando ? (
            <div style={{ textAlign: 'center', padding: '2rem', color: 'var(--text-muted)' }}>
              Carregando status das rotas...
            </div>
          ) : (
            <>
              {renderBlocoServico('Microserviço 1 — ms-produtos (Porta 3001)', 'ms-produtos', status.produtos)}
              {renderBlocoServico('Microserviço 2 — ms-pedidos (Porta 3002)', 'ms-pedidos', status.pedidos)}
            </>
          )}
        </div>

        <div className="modal-footer" style={{ justifyContent: 'space-between' }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={handleRestaurarTodas}
            disabled={alternando === 'ALL'}
          >
            <RotateCcw size={15} />
            Restaurar Todas as Rotas
          </button>
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
}
