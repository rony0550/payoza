import { Component, type ErrorInfo, type ReactNode } from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

function formatUserFriendlyErrorMessage(rawMessage: string): string {
  const trimmed = rawMessage.trim();
  if (!trimmed) {
    return 'An unexpected application error occurred. Please retry or return home.';
  }
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as { error?: unknown };
      if (typeof parsed.error === 'string' && parsed.error.length > 0) {
        if (/permission|insufficient/i.test(parsed.error)) {
          return 'You do not have permission for this action, or your session has expired. Please refresh or sign in again.';
        }
        return parsed.error;
      }
    } catch {
      // Fall through to generic handling
    }
  }
  return trimmed.slice(0, 280);
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: formatUserFriendlyErrorMessage(error.message || ''),
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('Payoza ErrorBoundary caught error:', error, errorInfo);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.assign('/');
  };

  public render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B1120] p-6">
          <div className="max-w-lg w-full bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 rounded-xl p-8">
            <div className="flex items-center gap-3 text-[#DC2626] mb-4">
              <ShieldAlert className="w-6 h-6 shrink-0" />
              <h1 className="text-xl font-bold text-[#0F172A] dark:text-white">
                Something interrupted your session
              </h1>
            </div>
            <p className="text-sm text-[#64748B] dark:text-slate-400 leading-relaxed mb-4">
              Payoza safely halted this view to protect data consistency. You can return to the home screen and retry.
            </p>
            <div className="text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-3 text-slate-700 dark:text-slate-300 mb-6 break-words">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-[#2563EB] hover:bg-blue-700 rounded-lg transition-colors"
            >
              <RotateCcw className="w-4 h-4" />
              Return to Payoza Home
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
