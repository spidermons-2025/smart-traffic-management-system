import { SectionHeader } from '../ui/SectionHeader'

/**
 * Operational lifecycle showing how records move through registration, verification,
 * single-challan generation, simulated payment, and road safety reporting.
 */
export function HowItWorksSection({ steps = [] }) {
  return (
    <section id="how-it-works" className="border-b border-[#E2E8F0] bg-[#F5F7FA] py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Operational Workflow"
          title="How the System Works End-to-End"
          description="Every violation passes through independent verification and immutable fee snapshotting before appearing as a citizen E-Challan or analytics metric."
        />

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {steps.map((item) => (
            <div
              key={item.step}
              className="flex flex-col justify-between rounded-xl border border-[#E2E8F0] bg-white p-6"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold tracking-wider text-[#101B2D] bg-[#F5F7FA] border border-[#E2E8F0] rounded-md px-2.5 py-1">
                    STEP {item.step}
                  </span>
                  <span className="h-2 w-2 rounded-full bg-[#F5A623]" aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold text-[#101B2D]">{item.title}</h3>
                <p className="text-sm leading-relaxed text-[#64748B]">
                  {item.description}
                </p>
              </div>

              <p className="mt-5 border-t border-[#E2E8F0] pt-3 text-xs font-medium text-[#64748B]">
                Scope: <span className="text-[#17243A] font-semibold">{item.actor}</span>
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
