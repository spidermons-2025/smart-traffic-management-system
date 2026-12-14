import { ArrowLeft } from 'lucide-react'
import { Button } from '../components/ui/Button'
import { MainLayout } from '../layouts/MainLayout'

/**
 * Fallback route view ensuring unknown paths fail gracefully with valid navigation.
 */
export function NotFoundPage() {
  return (
    <MainLayout>
      <section className="mx-auto max-w-3xl px-4 py-20 text-center sm:px-6">
        <p className="font-mono text-xs font-semibold uppercase tracking-widest text-[#F5A623]">
          404 — Route Not Found
        </p>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#101B2D]">
          The requested portal page could not be located
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-[#64748B]">
          Use the navigation links below to return to the homepage or inspect the
          SmartTraffic platform architecture overview.
        </p>
        <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
          <Button to="/" variant="primary" size="md">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Return Home
          </Button>
          <Button to="/platform" variant="secondary" size="md">
            Explore Platform
          </Button>
        </div>
      </section>
    </MainLayout>
  )
}
