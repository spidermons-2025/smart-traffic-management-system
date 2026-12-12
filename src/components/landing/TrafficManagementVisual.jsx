import { useState } from 'react'
import { ArrowRight, CheckCircle2, Radio, ShieldCheck } from 'lucide-react'
import { cn } from '../../utils/cn'
import { Badge } from '../ui/Badge'

/**
 * Traffic-management themed conceptual preview panel.
 * Clearly labeled as a Phase 1 illustrative interface preview rather than live telemetry.
 */
export function TrafficManagementVisual({ scenarios = [] }) {
  const [activeIndex, setActiveIndex] = useState(0)
  const activeScenario = scenarios[activeIndex] || scenarios[0]

  if (!activeScenario) return null

  return (
    <div className="rounded-lg border border-slate-200 bg-white shadow-sm">
      {/* Top window bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-[#101B2D] px-4 py-3 text-white rounded-t-lg">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
          <span className="font-mono text-xs font-medium tracking-wide">
            {activeScenario.corridorCode}
          </span>
        </div>
        <Badge variant="darkAmber">{activeScenario.statusLabel}</Badge>
      </div>

      {/* Scenario switcher tabs */}
      <div
        role="tablist"
        aria-label="Conceptual platform workflow preview"
        className="grid grid-cols-3 border-b border-slate-200 bg-slate-50"
      >
        {scenarios.map((scenario, index) => {
          const selected = index === activeIndex
          return (
            <button
              key={scenario.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveIndex(index)}
              className={cn(
                'px-3 py-2.5 text-xs font-medium transition-colors border-b-2 cursor-pointer',
                selected
                  ? 'border-[#101B2D] bg-white text-[#101B2D]'
                  : 'border-transparent text-slate-600 hover:text-[#101B2D] hover:bg-white/60'
              )}
            >
              {scenario.tabLabel}
            </button>
          )
        })}
      </div>

      {/* Main visual schematic + structured metadata */}
      <div className="p-5 space-y-5">
        {/* Stylized corridor / junction technical diagram */}
        <div className="relative overflow-hidden rounded-md border border-slate-200 bg-[#0F172A] p-4 text-white">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-300">
            <span>CORRIDOR SCHEMATIC (ILLUSTRATIVE)</span>
            <span className="text-[#F5A623]">LANE MONITOR 02</span>
          </div>

          <svg
            viewBox="0 0 420 130"
            className="mt-3 w-full h-auto"
            role="img"
            aria-label="Illustrative traffic corridor monitoring schematic"
          >
            {/* Road lanes */}
            <rect x="8" y="24" width="404" height="82" rx="4" fill="#1E293B" stroke="#334155" />
            <line
              x1="14"
              y1="65"
              x2="406"
              y2="65"
              stroke="#64748B"
              strokeWidth="1.5"
              strokeDasharray="10 8"
            />
            {/* Stop line */}
            <line x1="275" y1="26" x2="275" y2="104" stroke="#F8FAFC" strokeWidth="2.5" />
            {/* Crosswalk */}
            <rect x="288" y="31" width="16" height="8" fill="#475569" />
            <rect x="288" y="47" width="16" height="8" fill="#475569" />
            <rect x="288" y="63" width="16" height="8" fill="#475569" />
            <rect x="288" y="79" width="16" height="8" fill="#475569" />
            <rect x="288" y="95" width="16" height="8" fill="#475569" />

            {/* Signal node */}
            <rect x="264" y="6" width="22" height="14" rx="2" fill="#0F172A" stroke="#475569" />
            <circle cx="275" cy="13" r="4" fill="#F5A623" />

            {/* Vehicle detection bounding frame (illustrative) */}
            <rect
              x="148"
              y="72"
              width="78"
              height="26"
              rx="3"
              fill="#101B2D"
              stroke="#F5A623"
              strokeWidth="1.5"
            />
            <text
              x="187"
              y="88"
              textAnchor="middle"
              fill="#F8FAFC"
              fontSize="9"
              fontFamily="monospace"
            >
              {activeScenario.plateSample}
            </text>

            {/* Camera FOV cone */}
            <polygon
              points="46,16 146,68 146,102"
              fill="#F5A623"
              fillOpacity="0.1"
              stroke="#F5A623"
              strokeOpacity="0.35"
              strokeDasharray="3 3"
            />
            <rect x="26" y="10" width="24" height="12" rx="2" fill="#334155" />
            <circle cx="46" cy="16" r="2.5" fill="#F5A623" />
          </svg>
        </div>

        {/* Active scenario record summary */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <p className="text-xs font-mono text-slate-500">{activeScenario.timestamp}</p>
              <h3 className="mt-0.5 text-base font-semibold text-[#101B2D]">
                {activeScenario.violationType}
              </h3>
            </div>
            <Badge variant="emerald">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              {activeScenario.workflowStage}
            </Badge>
          </div>

          <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 pt-1">
            {activeScenario.summaryMetrics.map((metric) => (
              <div
                key={metric.label}
                className="rounded-md border border-slate-200 bg-[#F5F7FA] px-3 py-2.5"
              >
                <dt className="text-[11px] font-medium text-slate-500">{metric.label}</dt>
                <dd className="mt-0.5 text-xs font-semibold text-[#101B2D]">
                  {metric.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-xs text-slate-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#101B2D]" aria-hidden="true" />
            Sample workflow model — no live AI or camera stream active
          </span>
          <span className="hidden sm:inline-flex items-center gap-1 font-medium text-[#101B2D]">
            Phase 1 UI <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </span>
        </div>
      </div>
    </div>
  )
}
