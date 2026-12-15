import { Component } from 'react'
import { AlertTriangle, LayoutDashboard, RotateCcw } from 'lucide-react'
import { Button } from '../ui/Button'

/**
 * Module-scoped Error Boundary for dashboard sections and detail drawers.
 * Isolates rendering faults to the active view without breaking the sidebar,
 * authentication session, or other portal modules.
 */
export class SectionErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { hasError: false, errorMessage: '' }
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'An unexpected rendering issue occurred in this section.',
    }
  }

  componentDidCatch(error, errorInfo) {
    if (import.meta.env?.DEV) {
      console.error('[SmartTraffic SectionErrorBoundary]', error, errorInfo)
    }
  }

  handleRetry = () => {
    this.setState({ hasError: false, errorMessage: '' })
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
              Retry Module
            </Button>
            {typeof this.props.onReturnOverview === 'function' && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  this.setState({ hasError: false, errorMessage: '' })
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
