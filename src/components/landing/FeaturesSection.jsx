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
 * Platform capabilities grid explicitly differentiating active prototype workflows
 * from planned future computer vision modules.
 */
export function FeaturesSection({ features = [] }) {
  return (
    <section id="features" className="border-b border-[#E2E8F0] bg-[#F5F7FA] py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Platform Capabilities"
          title="Engineered for Transparent Enforcement &amp; Safety Governance"
          description="Every operational module follows role-scoped workflows—combining implemented verification, E-Challans, simulated payments, and analytics with clearly bounded placeholders for future AI vision."
        />

        <div className="mt-10 grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => {
            const Icon = ICON_MAP[feature.iconName] || FileText
            const isPlanned = feature.tag.toLowerCase().includes('planned')
            return (
              <article
                key={feature.id}
                className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-6 transition-colors duration-150 hover:border-slate-300"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] text-[#101B2D]">
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <Badge variant={isPlanned ? 'amber' : 'emerald'}>{feature.tag}</Badge>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-base font-semibold text-[#101B2D]">
                      {feature.title}
                    </h3>
                    <p className="text-sm leading-relaxed text-[#64748B]">
                      {feature.description}
                    </p>
                  </div>
                </div>

                <p className="mt-5 border-t border-[#E2E8F0] pt-3 text-xs font-medium text-[#64748B]">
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
