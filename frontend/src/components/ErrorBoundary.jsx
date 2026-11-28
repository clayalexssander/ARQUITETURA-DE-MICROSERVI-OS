import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

/**
 * ErrorBoundary por módulo: garante que uma falha isolada em um painel/componente
 * nunca derrube as demais áreas independentes da aplicação.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Erro inesperado neste módulo.'
    };
  }

  componentDidCatch(error, info) {
    console.error(`[ErrorBoundary:${this.props.nomeModulo || 'Módulo'}] Falha isolada:`, error, info);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="card" style={{ borderColor: '#fecaca', backgroundColor: '#fef2f2' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.75rem' }}>
            <AlertTriangle size={22} color="#dc2626" />
            <div style={{ flex: 1 }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 700, color: '#991b1b', marginBottom: '0.25rem' }}>
                Falha isolada no módulo {this.props.nomeModulo || 'atual'}
              </h3>
              <p style={{ fontSize: '0.85rem', color: '#7f1d1d', marginBottom: '0.75rem' }}>
                {this.state.errorMessage} Os demais módulos e microserviços continuam funcionando normalmente.
              </p>
              <button className="btn btn-secondary" onClick={this.handleReset}>
                <RefreshCw size={14} />
                Recarregar este módulo
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
