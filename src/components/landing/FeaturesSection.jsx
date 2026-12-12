import { BarChart3, Camera, CreditCard, FileText, ScanLine } from 'lucide-react'
import { Badge } from '../ui/Badge'
import { SectionHeader } from '../ui/SectionHeader'

const ICON_MAP = {
  Camera,
  ScanLine,
  FileText,
  CreditCard,
  BarChart3,
}

/**
 * Key platform capabilities section covering the five core functional areas.
 */
export function FeaturesSection({ features = [] }) {
  return (
    <section id="features" className="border-b border-slate-200 bg-[#F5F7FA] py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Core Capabilities"
          title="Built for Transparent Enforcement &amp; Road Safety"
          description="Each capability is architected as a modular component of the full platform, transitioning from this Phase 1 frontend foundation to integrated backend and detection services."
        />

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = ICON_MAP[feature.iconName] || FileText
            return (
              <article
                key={feature.id}
                className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-6 transition-colors duration-150 hover:border-slate-300"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-md border border-slate-200 bg-[#F5F7FA] text-[#101B2D]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <Badge variant="neutral">{feature.tag}</Badge>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-base font-semibold text-[#101B2D]">
                      {feature.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-slate-600">
                      {feature.description}
                    </p>
                  </div>
                </div>

                <p className="mt-5 border-t border-slate-100 pt-3 text-xs font-medium text-slate-500">
                  {feature.highlight}
                </p>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
