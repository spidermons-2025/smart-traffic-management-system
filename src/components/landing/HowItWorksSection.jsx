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
      className="border-b border-[#087BFF]/20 bg-[#061A3A] py-16 text-[#F4F8FF] sm:py-20"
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
                className="clay-dark-card clay-card-interactive flex h-full flex-col justify-between p-6 hover:border-[#00E5FF]/50"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="clay-dark-tile border border-[#00E5FF]/35 bg-[#061A3A] px-2.5 py-1 font-mono text-xs font-semibold tracking-wider text-[#00E5FF]">
                      STEP {item.step}
                    </span>
                    <span
                      className="h-2 w-2 rounded-full bg-[#7047FF] shadow-[0_0_8px_#7047FF]"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="text-base font-semibold text-[#F4F8FF]">
                    {item.title}
                  </h3>
                  <p className="text-sm leading-relaxed text-[#B8CCF0]">
                    {item.description}
                  </p>
                </div>

                <p className="mt-5 border-t border-[#087BFF]/20 pt-3 text-xs font-medium text-[#9BB5E0]">
                  Scope:{' '}
                  <span className="font-semibold text-[#F4F8FF]">{item.actor}</span>
                </p>
              </div>
            ))}
          </div>
        </RevealSection>
      </div>
    </section>
  )
}
