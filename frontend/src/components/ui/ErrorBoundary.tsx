import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, Home, RefreshCw } from 'lucide-react'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  errorMessage: string | null
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Đã xảy ra lỗi hiển thị ngoài ý muốn.',
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Plumora ErrorBoundary caught:', error, info.componentStack)
  }

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children
    }
    return (
      <div
        role="alert"
        data-testid="app-error-boundary"
        className="min-h-screen bg-background text-on-surface flex items-center justify-center p-6"
      >
        <div className="max-w-md w-full bg-white rounded-2xl border border-outline-variant/70 shadow-sm p-6 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-error/10 text-error flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-headline font-extrabold text-on-surface">
                Đã xảy ra sự cố hiển thị
              </h1>
              <p className="text-xs text-on-surface-variant">
                Tiến độ học tập của bạn vẫn được lưu an toàn trên máy chủ.
              </p>
            </div>
          </div>

          {this.state.errorMessage && (
            <div className="p-3 rounded-xl bg-surface-container-low text-xs font-mono text-on-surface-variant break-words">
              {this.state.errorMessage}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-primary hover:bg-primary-dim text-on-primary text-xs font-bold cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Tải lại trang</span>
            </button>
            <button
              type="button"
              onClick={() => {
                window.location.href = '/'
              }}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-bold cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Trang chủ</span>
            </button>
          </div>
        </div>
      </div>
    )
  }
}
