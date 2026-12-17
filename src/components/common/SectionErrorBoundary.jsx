import { Component } from 'react'
import { AlertTriangle, LayoutDashboard, RotateCcw } from 'lucide-react'
import { Button } from '../ui/Button'

const CHUNK_RELOAD_GUARD_KEY = 'stms:chunk-reload-ts'

function isDynamicChunkLoadError(error) {
  const msg = String(error?.message || error || '').toLowerCase()
  return (
    msg.includes('failed to fetch dynamically imported module') ||
    msg.includes('importing a module script failed') ||
    msg.includes('loading chunk') ||
    msg.includes('error loading dynamically imported module')
  )
}

/**
 * Module-scoped Error Boundary for dashboard sections and detail drawers.
 * Isolates rendering faults to the active view without breaking the sidebar,
 * authentication session, or other portal modules.
 */
export class SectionErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, errorMessage: '', isChunkError: false }
  }

  static getDerivedStateFromError(error) {
    const isChunk = isDynamicChunkLoadError(error)
    return {
      hasError: true,
      isChunkError: isChunk,
      errorMessage: isChunk
        ? 'A newer version of SmartTraffic was deployed while this tab was open. Reloading loads the updated module cleanly.'
        : error?.message || 'An unexpected rendering issue occurred in this section.',
    }
  }

  componentDidCatch(error, errorInfo) {
    if (import.meta.env?.DEV) {
      console.error('[SmartTraffic SectionErrorBoundary]', error, errorInfo)
    }
    if (isDynamicChunkLoadError(error) && typeof window !== 'undefined') {
      try {
        const lastAttempt = Number(window.sessionStorage.getItem(CHUNK_RELOAD_GUARD_KEY) || 0)
        const now = Date.now()
        // Auto-reload at most once every 15 seconds to pick up fresh asset hashes after a deploy
        if (!Number.isFinite(lastAttempt) || now - lastAttempt > 15000) {
          window.sessionStorage.setItem(CHUNK_RELOAD_GUARD_KEY, String(now))
          window.location.reload()
        }
      } catch {
        // Ignore sessionStorage errors and leave the explicit Reload button visible
      }
    }
  }

  handleRetry = () => {
    if (this.state.isChunkError && typeof window !== 'undefined') {
      window.location.reload()
      return
    }
    this.setState({ hasError: false, errorMessage: '', isChunkError: false })
    if (typeof this.props.onRetry === 'function') {
      this.props.onRetry()
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="clay-card !border-red-200/90 !bg-gradient-to-br !from-red-50/90 !to-white p-6 sm:p-8 space-y-4"
        >
          <div className="flex items-start gap-3.5">
            <div className="clay-tile flex h-11 w-11 shrink-0 items-center justify-center bg-amber-100 text-amber-800">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="space-y-1">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                Module Recovery Guard
              </p>
              <h2 className="text-base font-semibold text-[#101B2D]">
                Unable to render {this.props.sectionTitle || 'this module'}
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed text-slate-600">
                {this.state.errorMessage} Your portal session and saved records remain intact.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 border-t border-slate-200/80 pt-4">
            <Button type="button" variant="primary" size="sm" onClick={this.handleRetry}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              {this.state.isChunkError ? 'Reload Updated App' : 'Retry Module'}
            </Button>
            {typeof this.props.onReturnOverview === 'function' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: '', isChunkError: false })
                  this.props.onReturnOverview()
                }}
              >
                <LayoutDashboard className="h-3.5 w-3.5" aria-hidden="true" />
                Return to Overview
              </Button>
            )}
          </div>
        </div>
      )
    }

    return this.props.children
  }
}
