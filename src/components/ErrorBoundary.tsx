import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'Terjadi kesalahan pada aplikasi.',
    };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error('App ErrorBoundary caught:', error, errorInfo);
  }

  public render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#463170] p-6 text-violet-50">
          <div className="w-full max-w-md rounded-2xl bg-[#553d82] border border-violet-300/50 p-6 text-center shadow-2xl">
            <h2 className="font-display text-xl font-bold text-amber-200">
              Koneksi atau Sesi Bermasalah
            </h2>
            <p className="mt-2 text-xs text-violet-100 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 rounded-xl bg-amber-300 hover:bg-amber-200 text-[#2e1b4d] font-display font-bold px-5 py-2.5 text-sm cursor-pointer transition whitespace-nowrap"
            >
              Muat Ulang Aplikasi
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
