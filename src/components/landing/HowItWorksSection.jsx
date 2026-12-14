import { SectionHeader } from '../ui/SectionHeader'
import { RevealSection } from './RevealSection'

/**
 * Operational lifecycle showing how records move through registration, verification,
 * single-challan generation, test payment, and road safety reporting.
 */
export function HowItWorksSection({ steps = [] }) {
  return (
    <section
      id="how-it-works"
      className="border-b border-slate-800/80 bg-[#0B1220] py-16 text-[#F8FAFC] sm:py-20"
    >
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <RevealSection>
          <SectionHeader
            dark
            accent="cyan"
            eyebrow="Operational Workflow"
            title="How the System Works End-to-End"
            description="Every violation passes through independent verification and immutable fee snapshotting before appearing as a citizen E-Challan or analytics record."
          />

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
            {steps.map((item) => (
              <div
                key={item.step}
                className="flex h-full flex-col justify-between rounded-xl border border-slate-800 bg-[#111C2E] p-6 transition-all duration-200 hover:-translate-y-1 hover:border-[#22D3EE]/40"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="rounded-md border border-[#22D3EE]/30 bg-[#0B1220] px-2.5 py-1 font-mono text-xs font-semibold tracking-wider text-[#22D3EE]">
                      STEP {item.step}
                    </span>
                    <span
                      className="h-2 w-2 rounded-full bg-[#14B8A6]"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="text-base font-semibold text-[#F8FAFC]">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#94A3B8]">
                    {item.description}
                  </p>
                </div>

                <p className="mt-5 border-t border-slate-800 pt-3 text-xs font-medium text-[#94A3B8]">
                  Scope:{' '}
                  <span className="font-semibold text-[#F8FAFC]">{item.actor}</span>
                </p>
              </div>
            ))}
          </div>
        </RevealSection>
      </div>
    </section>
  )
}
