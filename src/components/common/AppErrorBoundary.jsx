import { Component } from 'react'
import { AlertTriangle, Home, LogOut, RotateCcw } from 'lucide-react'
import { authService } from '../../services/authService'

/**
 * Application-level React Error Boundary.
 * Catches unexpected rendering errors across routes and dashboards while hiding
 * raw stack traces and offering clean recovery controls.
 */
export class AppErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, isChunkError: false }
  }

  static getDerivedStateFromError(error) {
    const msg = String(error?.message || error || '')
    const isChunkError =
      /Failed to fetch dynamically imported module|Importing a module script failed|ChunkLoadError|Outdated Optimize Dep/i.test(
        msg
      )
    return { hasError: true, isChunkError }
  }

  componentDidCatch(error, errorInfo) {
    if (import.meta.env?.DEV) {
      console.error('[SmartTraffic ErrorBoundary]', error, errorInfo)
    }
  }

  handleRetry = () => {
    if (this.state.isChunkError && typeof window !== 'undefined') {
      window.location.reload()
      return
    }
    this.setState({ hasError: false, isChunkError: false })
  }

  handleSignOut = async () => {
    try {
      await authService.logout()
    } catch {
      // Ignore sign-out errors during recovery
    }
    if (typeof window !== 'undefined') {
      window.location.href = '/login'
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-6">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-8 shadow-sm space-y-5">
            <div className="flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1.5">
                <p className="font-mono text-xs font-semibold uppercase tracking-wider text-slate-500">
                  SmartTraffic Application Guard
                </p>
                <h1 className="text-xl font-semibold text-[#101B2D]">
                  Something interrupted this view
                </h1>
                <p className="text-sm leading-relaxed text-slate-600">
                  An unexpected interface rendering issue occurred. Your underlying account
                  session and persisted records have not been altered.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-slate-200 pt-5">
              <button
                type="button"
                onClick={this.handleRetry}
                className="inline-flex items-center gap-2 rounded-lg bg-[#101B2D] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#17263D] cursor-pointer transition-colors"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Retry View
              </button>
              <a
                href="/"
                className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Home className="h-4 w-4" aria-hidden="true" />
                Return to Home
              </a>
              <button
                type="button"
                onClick={this.handleSignOut}
                className="inline-flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-sm font-medium text-red-700 hover:bg-red-100 cursor-pointer transition-colors"
              >
                <LogOut className="h-4 w-4" aria-hidden="true" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
