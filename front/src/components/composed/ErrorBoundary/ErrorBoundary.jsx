import React from 'react';
import { Button } from '../../ui/Button/Button';

/**
 * ============================================================
 * Componente: ErrorBoundary.jsx (Foco Didático)
 * ============================================================
 * 
 * Por que este componente existe?
 * No React, qualquer erro fatal não tratado dentro do ciclo de renderização
 * de um componente faz o React desmontar a árvore inteira de componentes.
 * O resultado visual é a "tela toda branca" (White Screen of Death).
 * 
 * O ErrorBoundary atua como uma rede de segurança (try/catch para a UI):
 * 1. Captura o erro antes que a página inteira caia.
 * 2. Exibe uma mensagem amigável e explicativa na tela.
 * 3. Permite ao usuário tentar novamente ou voltar para a Home em segurança.
 */
export class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  // Atualiza o estado para que a próxima renderização mostre a UI alternativa
  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  // Registra o erro no console com informações adicionais
  componentDidCatch(error, errorInfo) {
    // console.error('[ErrorBoundary] Erro capturado na árvore de componentes:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    window.location.href = '/home';
  };

  handleReload = () => {
    this.setState({ hasError: false, error: null });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <main className="min-h-screen bg-background flex flex-col items-center justify-center p-6 text-center">
          <div className="max-w-md w-full rounded-2xl border border-danger/30 bg-surface p-6 shadow-lg flex flex-col items-center gap-4">
            <span className="text-4xl">⚠️</span>
            <h2 className="text-xl font-bold text-text-primary">Ops! Algo deu errado nesta tela</h2>
            <p className="text-xs text-text-secondary">
              Ocorreu uma falha inesperada durante a exibição desta página. Nossos dados continuam seguros.
            </p>
            {this.state.error?.message && (
              <div className="w-full text-left rounded-lg bg-danger/10 border border-danger/20 p-3 text-xs text-danger font-mono break-words">
                {this.state.error.message}
              </div>
            )}
            <div className="flex gap-3 w-full mt-2">
              <Button
                variant="secondary"
                className="flex-1 text-xs"
                onClick={this.handleReset}
              >
                Voltar para a Home
              </Button>
              <Button
                variant="primary"
                className="flex-1 text-xs"
                onClick={this.handleReload}
              >
                Recarregar Página
              </Button>
            </div>
          </div>
        </main>
      );
    }

    return this.props.children;
  }
}
