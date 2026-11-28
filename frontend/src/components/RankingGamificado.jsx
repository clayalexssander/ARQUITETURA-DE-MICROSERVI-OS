import React from 'react';
import {
  Trophy,
  Crown,
  Flame,
  Target,
  Gem,
  Layers,
  Shield,
  Award,
  Sparkles,
  ShoppingCart,
  Database,
  RefreshCw,
  CheckCircle2,
  Lock
} from 'lucide-react';

export default function RankingGamificado({
  gamificacao,
  produtos,
  fonteDados,
  modoResiliencia,
  carregando,
  onRecarregar,
  onPedirProduto
}) {
  const ranking = gamificacao?.ranking || [];
  const stats = gamificacao?.estatisticasLoja || {
    nivel: 1,
    tituloNivel: 'Startup de Garagem',
    xpTotal: 0,
    xpNivelAtual: 0,
    xpProximoNivel: 400,
    progressoNivel: 0,
    totalPedidosRealizados: 0,
    totalUnidadesVendidas: 0,
    faturamentoTotal: 0,
    produtosDistintos: 0,
    itensSincronizadosOffline: 0
  };
  const conquistas = gamificacao?.conquistas || [];
  const desbloqueadas = conquistas.filter((c) => c.desbloqueada).length;

  const top1 = ranking[0] || null;
  const top2 = ranking[1] || null;
  const top3 = ranking[2] || null;

  const renderIconeConquista = (nome, ativo) => {
    const color = ativo ? '#f59e0b' : '#94a3b8';
    switch (nome) {
      case 'target':
        return <Target size={22} color={color} />;
      case 'flame':
        return <Flame size={22} color={color} />;
      case 'gem':
        return <Gem size={22} color={color} />;
      case 'layers':
        return <Layers size={22} color={color} />;
      case 'shield':
        return <Shield size={22} color={ativo ? '#10b981' : '#94a3b8'} />;
      case 'crown':
        return <Crown size={22} color={color} />;
      default:
        return <Award size={22} color={color} />;
    }
  };

  const handlePedirNovamente = (produtoId) => {
    const prod = produtos.find((p) => Number(p.id) === Number(produtoId));
    if (prod && onPedirProduto) {
      onPedirProduto(prod);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
      {/* Banner Gamificado de Nível & XP da Loja */}
      <div className="gamification-hero">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
              <span className="hero-level-pill">
                <Sparkles size={14} /> NÍVEL {stats.nivel}
              </span>
              {fonteDados && (
                <span
                  className="hero-source-pill"
                  style={{
                    backgroundColor: modoResiliencia ? 'rgba(245, 158, 11, 0.25)' : 'rgba(16, 185, 129, 0.22)',
                    borderColor: modoResiliencia ? 'rgba(251, 191, 36, 0.5)' : 'rgba(52, 211, 153, 0.45)'
                  }}
                >
                  <Database size={12} />
                  {modoResiliencia ? `Resiliência • ${fonteDados}` : `Fonte: ${fonteDados}`}
                </span>
              )}
            </div>

            <h2 style={{ fontSize: '1.6rem', fontWeight: 800, color: '#ffffff', marginBottom: '0.25rem' }}>
              🏆 Arena de Produtos — {stats.tituloNivel}
            </h2>
            <p style={{ color: '#cbd5e1', fontSize: '0.9rem' }}>
              Cada pedido gera <strong>XP</strong>, eleva a patente dos produtos mais populares e desbloqueia conquistas da loja!
            </p>
          </div>

          <button
            className="btn"
            style={{ backgroundColor: 'rgba(255,255,255,0.14)', color: '#ffffff', border: '1px solid rgba(255,255,255,0.22)' }}
            onClick={onRecarregar}
            disabled={carregando}
          >
            <RefreshCw size={14} className={carregando ? 'spin' : ''} />
            Atualizar Ranking
          </button>
        </div>

        {/* Barra de Progresso de XP */}
        <div style={{ marginTop: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', color: '#e2e8f0', marginBottom: '0.4rem' }}>
            <span>
              <strong>{stats.xpTotal} XP</strong> acumulados
            </span>
            <span>
              Próximo nível: <strong>{stats.xpProximoNivel} XP</strong> ({stats.progressoNivel}%)
            </span>
          </div>
          <div className="xp-bar-track">
            <div className="xp-bar-fill" style={{ width: `${stats.progressoNivel}%` }} />
          </div>
        </div>

        {/* Mini KPIs */}
        <div className="hero-kpis">
          <div className="hero-kpi-box">
            <span className="hero-kpi-label">Pedidos Válidos</span>
            <span className="hero-kpi-value">{stats.totalPedidosRealizados}</span>
          </div>
          <div className="hero-kpi-box">
            <span className="hero-kpi-label">Unidades Vendidas</span>
            <span className="hero-kpi-value">{stats.totalUnidadesVendidas}</span>
          </div>
          <div className="hero-kpi-box">
            <span className="hero-kpi-label">Faturamento Total</span>
            <span className="hero-kpi-value">
              {Number(stats.faturamentoTotal || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
            </span>
          </div>
          <div className="hero-kpi-box">
            <span className="hero-kpi-label">Conquistas</span>
            <span className="hero-kpi-value">
              {desbloqueadas}/{conquistas.length}
            </span>
          </div>
        </div>
      </div>

      {/* Pódio Top 3 */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Trophy size={22} color="#f59e0b" />
            Pódio — Top 3 Produtos Mais Pedidos
          </h3>
          <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
            Critério: Unidades Vendidas + Recorrência (XP)
          </span>
        </div>

        {ranking.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '2.5rem', color: 'var(--text-muted)' }}>
            Ainda não há pedidos válidos para montar o pódio. Realize um pedido no Catálogo para iniciar o ranking!
          </div>
        ) : (
          <div className="podium-grid">
            {/* 2º Lugar */}
            <div className="podium-card podium-second">
              <div className="podium-rank-badge silver">🥈 2º Lugar</div>
              {top2 ? (
                <>
                  <h4 className="podium-name">{top2.nomeProduto}</h4>
                  <span className="podium-tier" style={{ color: top2.corPatente }}>
                    {top2.iconePatente} Patente {top2.patente}
                  </span>
                  <div className="podium-xp">{top2.pontuacaoXP} XP</div>
                  <div className="podium-metrics">
                    <span><strong>{top2.totalUnidadesVendidas}</strong> un. vendidas</span>
                    <span>•</span>
                    <span><strong>{top2.totalPedidos}</strong> pedido(s)</span>
                  </div>
                  <div className="podium-revenue">
                    {Number(top2.faturamentoTotal).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </div>
                </>
              ) : (
                <div className="podium-empty">Vaga aberta no pódio!</div>
              )}
            </div>

            {/* 1º Lugar (Destaque Central) */}
            <div className="podium-card podium-first">
              <div className="podium-crown">
                <Crown size={28} color="#f59e0b" fill="#fde68a" />
              </div>
              <div className="podium-rank-badge gold">🥇 1º Lugar • Campeão</div>
              {top1 && (
                <>
                  <h4 className="podium-name">{top1.nomeProduto}</h4>
                  <span className="podium-tier" style={{ color: top1.corPatente }}>
                    {top1.iconePatente} Patente {top1.patente}
                  </span>
                  <div className="podium-xp gold-text">{top1.pontuacaoXP} XP</div>
                  <div className="podium-metrics">
                    <span><strong>{top1.totalUnidadesVendidas}</strong> un. vendidas</span>
                    <span>•</span>
                    <span><strong>{top1.totalPedidos}</strong> pedido(s)</span>
                  </div>
                  <div className="podium-revenue">
                    {Number(top1.faturamentoTotal).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </div>
                </>
              )}
            </div>

            {/* 3º Lugar */}
            <div className="podium-card podium-third">
              <div className="podium-rank-badge bronze">🥉 3º Lugar</div>
              {top3 ? (
                <>
                  <h4 className="podium-name">{top3.nomeProduto}</h4>
                  <span className="podium-tier" style={{ color: top3.corPatente }}>
                    {top3.iconePatente} Patente {top3.patente}
                  </span>
                  <div className="podium-xp">{top3.pontuacaoXP} XP</div>
                  <div className="podium-metrics">
                    <span><strong>{top3.totalUnidadesVendidas}</strong> un. vendidas</span>
                    <span>•</span>
                    <span><strong>{top3.totalPedidos}</strong> pedido(s)</span>
                  </div>
                  <div className="podium-revenue">
                    {Number(top3.faturamentoTotal).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                  </div>
                </>
              ) : (
                <div className="podium-empty">Vaga aberta no pódio!</div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Leaderboard Geral */}
      {ranking.length > 0 && (
        <div className="card">
          <div className="card-header">
            <h3 className="card-title">
              <Flame size={20} color="#ef4444" />
              Classificação Completa (Leaderboard)
            </h3>
          </div>

          <div className="table-wrapper">
            <table className="table">
              <thead>
                <tr>
                  <th>Pos.</th>
                  <th>Produto & Selos</th>
                  <th>Patente</th>
                  <th>Popularidade</th>
                  <th>Pedidos</th>
                  <th>Unidades</th>
                  <th>Faturamento</th>
                  <th>XP</th>
                  <th>Ação</th>
                </tr>
              </thead>
              <tbody>
                {ranking.map((item) => {
                  const prodCatalogo = produtos.find((p) => Number(p.id) === Number(item.produtoId));
                  const disponivel = prodCatalogo && Number(prodCatalogo.estoque) > 0;

                  return (
                    <tr key={item.produtoId}>
                      <td style={{ fontWeight: 800, fontSize: '1rem' }}>
                        {item.posicao === 1 ? '🥇' : item.posicao === 2 ? '🥈' : item.posicao === 3 ? '🥉' : `#${item.posicao}`}
                      </td>
                      <td>
                        <div style={{ fontWeight: 700, color: '#1e293b' }}>{item.nomeProduto}</div>
                        {item.badges && item.badges.length > 0 && (
                          <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                            {item.badges.map((b) => (
                              <span
                                key={b}
                                className="badge"
                                style={{
                                  fontSize: '0.68rem',
                                  backgroundColor: '#eff6ff',
                                  color: '#1d4ed8',
                                  border: '1px solid #bfdbfe'
                                }}
                              >
                                {b}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className="badge"
                          style={{
                            backgroundColor: '#f8fafc',
                            color: item.corPatente,
                            border: `1px solid ${item.corPatente}40`
                          }}
                        >
                          {item.iconePatente} {item.patente}
                        </span>
                      </td>
                      <td style={{ minWidth: '130px' }}>
                        <div className="popularity-track">
                          <div className="popularity-fill" style={{ width: `${item.percentualLider}%` }} />
                        </div>
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                          {item.percentualLider}% do líder
                        </span>
                      </td>
                      <td style={{ fontWeight: 600 }}>{item.totalPedidos}</td>
                      <td style={{ fontWeight: 700, color: '#2563eb' }}>{item.totalUnidadesVendidas} un.</td>
                      <td style={{ fontWeight: 600 }}>
                        {Number(item.faturamentoTotal).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })}
                      </td>
                      <td>
                        <span className="badge badge-warning">{item.pontuacaoXP} XP</span>
                      </td>
                      <td>
                        <button
                          className="btn btn-primary"
                          style={{ padding: '0.3rem 0.65rem', fontSize: '0.75rem' }}
                          disabled={!disponivel}
                          onClick={() => handlePedirNovamente(item.produtoId)}
                          title={disponivel ? 'Selecionar produto para novo pedido' : 'Produto indisponível no catálogo'}
                        >
                          <ShoppingCart size={13} />
                          Pedir
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Central de Conquistas (Achievements) */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">
            <Award size={22} color="#8b5cf6" />
            Conquistas & Missões da Arquitetura
          </h3>
          <span className="badge badge-success">
            {desbloqueadas} de {conquistas.length} desbloqueadas
          </span>
        </div>

        <div className="achievements-grid">
          {conquistas.map((c) => {
            const pct = Math.min(100, Math.round((Number(c.progresso) / Math.max(1, Number(c.meta))) * 100));
            return (
              <div key={c.id} className={`achievement-card ${c.desbloqueada ? 'unlocked' : 'locked'}`}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.6rem' }}>
                  <div className="achievement-icon-wrap">
                    {renderIconeConquista(c.icone, c.desbloqueada)}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <span className={`badge ${c.desbloqueada ? 'badge-success' : 'badge-warning'}`} style={{ fontSize: '0.7rem' }}>
                      +{c.xpBonus} XP
                    </span>
                    {c.desbloqueada ? (
                      <CheckCircle2 size={18} color="#10b981" />
                    ) : (
                      <Lock size={16} color="#94a3b8" />
                    )}
                  </div>
                </div>

                <h4 style={{ fontSize: '0.95rem', fontWeight: 700, color: c.desbloqueada ? '#0f172a' : '#475569', marginBottom: '0.25rem' }}>
                  {c.titulo}
                </h4>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginBottom: '0.75rem', minHeight: '34px' }}>
                  {c.descricao}
                </p>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
                    <span>{c.desbloqueada ? 'Conquista desbloqueada!' : 'Progresso'}</span>
                    <strong>
                      {c.id === 'grande_negocio'
                        ? `R$ ${c.progresso} / R$ ${c.meta}`
                        : `${c.progresso} / ${c.meta}`}
                    </strong>
                  </div>
                  <div className="popularity-track">
                    <div
                      className="popularity-fill"
                      style={{
                        width: `${pct}%`,
                        background: c.desbloqueada
                          ? 'linear-gradient(90deg, #10b981, #059669)'
                          : 'linear-gradient(90deg, #94a3b8, #64748b)'
                      }}
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
