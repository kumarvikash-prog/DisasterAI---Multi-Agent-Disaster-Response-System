import { Component, type ErrorInfo, type ReactNode } from "react";

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  override componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    // Avoid exposing technical stack traces to users in UI
    console.error("ErrorBoundary caught error:", error, errorInfo);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleGoHome = () => {
    window.location.href = "/";
  };

  override render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6 bg-slate-900 text-slate-100 font-sans" role="alert">
          <div className="max-w-md w-full bg-slate-800/90 border border-slate-700 rounded-2xl p-8 shadow-2xl text-center backdrop-blur-sm">
            <div className="text-5xl mb-4 inline-block" aria-hidden="true">
              ⚠️
            </div>
            <h1 className="text-2xl font-bold text-white mb-2">Something went wrong</h1>
            <p className="text-sm text-slate-300 leading-relaxed mb-6">
              An unexpected error occurred while displaying this page. Our emergency coordination system remains operational.
            </p>
            <div className="flex gap-3 justify-center flex-wrap">
              <button
                type="button"
                className="bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm py-2.5 px-5 rounded-xl transition-colors shadow-sm"
                onClick={this.handleReload}
              >
                Reload Page
              </button>
              <button
                type="button"
                className="bg-slate-700 hover:bg-slate-600 text-slate-200 border border-slate-600 font-medium text-sm py-2.5 px-5 rounded-xl transition-colors"
                onClick={this.handleGoHome}
              >
                Return to Home
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

