import React from 'react';
import { Package, ShoppingCart, AlertTriangle, Plus, Trash2, Database, Clock, Trophy } from 'lucide-react';
import { deleteProduto } from '../services/api';

export default function CatalogoProdutos({
  produtos,
  produtosPendentes = [],
  rankingMap = {},
  fonteDados,
  modoResiliencia,
  servicoOnline,
  deleteOnline = true,
  carregando,
  erro,
  onSelecionarProduto,
  onAbrirModalCadastro,
  onRecarregar
}) {
  const handleRemover = async (id, nome) => {
    if (!deleteOnline) {
      alert('A rota DELETE /produtos/:id está temporariamente fora do ar. As demais rotas continuam operando normalmente.');
      return;
    }
    if (window.confirm(`Deseja realmente remover o produto "${nome}"?`)) {
      try {
        await deleteProduto(id);
        onRecarregar();
      } catch (err) {
        alert('Erro ao remover produto: ' + (err.response?.data?.mensagem || err.message));
      }
    }
  };

  const renderMedalha = (posicao) => {
    if (posicao === 1) return { label: '🥇 Top #1', bg: '#fef3c7', color: '#92400e', border: '#fcd34d' };
    if (posicao === 2) return { label: '🥈 Top #2', bg: '#f1f5f9', color: '#334155', border: '#cbd5e1' };
    if (posicao === 3) return { label: '🥉 Top #3', bg: '#ffedd5', color: '#9a3412', border: '#fdba74' };
    return null;
  };

  return (
    <div className="card">
      <div className="card-header" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
        <div>
          <h2 className="card-title">
            <Package size={22} color="#2563eb" />
            Catálogo de Produtos
          </h2>
          {fonteDados && (
            <div style={{ marginTop: '0.35rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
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

        <button className="btn btn-primary" onClick={onAbrirModalCadastro}>
          <Plus size={16} />
          {servicoOnline ? 'Novo Produto' : 'Cadastrar (Modo Offline)'}
        </button>
      </div>

      {modoResiliencia && (
        <div className="alert alert-warning" style={{ padding: '0.7rem 0.9rem', fontSize: '0.82rem' }}>
          <Database size={18} />
          <div>
            <strong>Alta Disponibilidade Ativa (CQRS):</strong> Mesmo com o <code>ms-produtos</code> fora do ar, o catálogo continua sendo listado a partir do <strong>Banco Redundante (db_query)</strong>. Novos cadastros serão salvos na fila e sincronizados automaticamente ao retornar!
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
          Carregando catálogo de produtos...
        </div>
      ) : produtos.length === 0 && produtosPendentes.length === 0 && !erro ? (
        <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
          Nenhum produto cadastrado no momento. Cadastre seu primeiro produto!
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(245px, 1fr))', gap: '1rem' }}>
          {/* Produtos cadastrados enquanto ms-produtos estava offline */}
          {produtosPendentes.map((item) => {
            const p = item.payload || {};
            return (
              <div
                key={item.syncId}
                style={{
                  border: '2px dashed #f59e0b',
                  borderRadius: '10px',
                  padding: '1.15rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  backgroundColor: '#fffbeb'
                }}
              >
                <div>
                  <div style={{ marginBottom: '0.5rem' }}>
                    <span className="badge badge-warning">
                      <Clock size={12} /> Aguardando Sync (Offline)
                    </span>
                  </div>
                  <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#92400e', marginBottom: '0.35rem' }}>
                    {p.nome}
                  </h3>
                  <p style={{ fontSize: '0.82rem', color: '#b45309', minHeight: '34px', marginBottom: '0.75rem' }}>
                    {p.descricao || 'Produto salvo em contingência aguardando retorno do ms-produtos.'}
                  </p>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
                    <span style={{ fontSize: '1.15rem', fontWeight: 700, color: '#b45309' }}>
                      {Number(p.preco || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                    </span>
                    <span className="badge badge-warning">{p.estoque} un. previstas</span>
                  </div>
                  <button className="btn btn-secondary" style={{ width: '100%', fontSize: '0.78rem' }} disabled>
                    <Clock size={14} /> Será registrado ao voltar ao ar
                  </button>
                </div>
              </div>
            );
          })}

          {/* Produtos oficiais (db_produtos ou db_query redundante) */}
          {produtos.map((p) => {
            const semEstoque = Number(p.estoque) <= 0;
            const estoqueBaixo = Number(p.estoque) > 0 && Number(p.estoque) <= 5;
            const rankInfo = rankingMap[Number(p.id)];
            const medalha = rankInfo ? renderMedalha(rankInfo.posicao) : null;

            return (
              <div
                key={p.id}
                style={{
                  border: medalha ? `1.5px solid ${medalha.border}` : '1px solid var(--border)',
                  borderRadius: '10px',
                  padding: '1.2rem',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  backgroundColor: '#ffffff',
                  boxShadow: medalha ? '0 3px 10px rgba(245, 158, 11, 0.12)' : '0 1px 3px rgba(0,0,0,0.05)'
                }}
              >
                <div>
                  {medalha && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.5rem' }}>
                      <span
                        className="badge"
                        style={{
                          backgroundColor: medalha.bg,
                          color: medalha.color,
                          border: `1px solid ${medalha.border}`
                        }}
                      >
                        {medalha.label} Mais Pedido
                      </span>
                      <span style={{ fontSize: '0.72rem', fontWeight: 600, color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                        <Trophy size={11} color="#f59e0b" /> {rankInfo.pontuacaoXP} XP
                      </span>
                    </div>
                  )}

                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.45rem' }}>
                    <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#1e293b' }}>
                      {p.nome}
                    </h3>
                    <button
                      onClick={() => handleRemover(p.id, p.nome)}
                      title={deleteOnline ? 'Excluir produto' : 'Rota DELETE /produtos/:id fora do ar'}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: deleteOnline ? '#94a3b8' : '#cbd5e1',
                        cursor: deleteOnline ? 'pointer' : 'not-allowed',
                        padding: '2px'
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  <p style={{ fontSize: '0.84rem', color: '#64748b', minHeight: '38px', marginBottom: '0.75rem' }}>
                    {p.descricao || 'Sem descrição cadastrada.'}
                  </p>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem' }}>
                    <div>
                      <span style={{ fontSize: '0.74rem', color: '#64748b', display: 'block' }}>Preço Unitário</span>
                      <span style={{ fontSize: '1.18rem', fontWeight: 700, color: '#2563eb' }}>
                        {Number(p.preco).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </span>
                    </div>

                    <div>
                      {semEstoque ? (
                        <span className="badge badge-danger">Esgotado</span>
                      ) : estoqueBaixo ? (
                        <span className="badge badge-warning">{p.estoque} un. restantes</span>
                      ) : (
                        <span className="badge badge-success">{p.estoque} em estoque</span>
                      )}
                    </div>
                  </div>

                  <button
                    className="btn btn-primary"
                    style={{ width: '100%' }}
                    onClick={() => onSelecionarProduto(p)}
                    disabled={semEstoque}
                  >
                    <ShoppingCart size={16} />
                    {semEstoque ? 'Sem Estoque' : 'Comprar Item'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
