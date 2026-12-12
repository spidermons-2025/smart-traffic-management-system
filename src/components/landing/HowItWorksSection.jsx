import { SectionHeader } from '../ui/SectionHeader'

/**
 * Step-by-step lifecycle showing how incidents move from capture to safety analytics.
 */
export function HowItWorksSection({ steps = [] }) {
  return (
    <section id="how-it-works" className="border-b border-slate-200 bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <SectionHeader
          eyebrow="Operational Workflow"
          title="How the Platform Works"
          description="A structured four-stage lifecycle ensures every traffic violation notice is verified, accountable, and traceable from capture to resolution."
        />

        <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          {steps.map((item) => (
            <div
              key={item.step}
              className="flex flex-col justify-between rounded-lg border border-slate-200 bg-[#F5F7FA] p-6"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-semibold tracking-wider text-[#101B2D] bg-white border border-slate-200 rounded px-2 py-1">
                    STEP {item.step}
                  </span>
                  <span className="h-2 w-2 rounded-full bg-[#F5A623]" aria-hidden="true" />
                </div>
                <h3 className="text-base font-semibold text-[#101B2D]">{item.title}</h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  {item.description}
                </p>
              </div>

              <p className="mt-5 border-t border-slate-200 pt-3 text-xs font-medium text-slate-600">
                Owner: <span className="text-[#101B2D]">{item.actor}</span>
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
