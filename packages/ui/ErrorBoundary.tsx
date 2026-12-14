import { Component, type ErrorInfo, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('[app] render failed', error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="p-6">
          <h1 className="text-lg font-semibold text-danger">页面出错了</h1>
          <pre className="mt-3 overflow-auto rounded-lg bg-muted p-3 text-xs text-fg">
            {this.state.error.message}
            {'\n'}
            {this.state.error.stack}
          </pre>
          <button
            type="button"
            className="mt-3 rounded-lg bg-primary px-4 py-2 text-sm text-white"
            onClick={() => {
              this.setState({ error: null });
              window.location.reload();
            }}
          >
            重新加载
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
