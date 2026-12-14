import { useState } from 'react'
import { CheckCircle2, Database, Lock, ShieldCheck } from 'lucide-react'
import { cn } from '../../utils/cn'
import { Badge } from '../ui/Badge'

/**
 * Interactive platform architecture visualizer showcasing Firestore access control,
 * atomic E-Challan transactions, and real-record analytics without fabricated records.
 */
export function TrafficManagementVisual({ tabs = [] }) {
  const [activeIndex, setActiveIndex] = useState(0)
  const activeTab = tabs[activeIndex] || tabs[0]

  if (!activeTab) return null

  return (
    <div className="rounded-xl border border-[#E2E8F0] bg-white shadow-sm overflow-hidden">
      {/* Top window bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-[#101B2D] px-4 py-3 text-white">
        <div className="flex items-center gap-2">
          <Database className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
          <span className="font-mono text-xs font-medium tracking-wide">
            {activeTab.headerCode}
          </span>
        </div>
        <Badge variant="darkAmber">{activeTab.badgeLabel}</Badge>
      </div>

      {/* Architecture switcher tabs */}
      <div
        role="tablist"
        aria-label="Platform architecture preview"
        className="grid grid-cols-3 border-b border-[#E2E8F0] bg-[#F5F7FA]"
      >
        {tabs.map((tab, index) => {
          const selected = index === activeIndex
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveIndex(index)}
              className={cn(
                'px-3 py-2.5 text-xs font-medium transition-colors border-b-2 cursor-pointer',
                selected
                  ? 'border-[#101B2D] bg-white text-[#101B2D] font-semibold'
                  : 'border-transparent text-[#64748B] hover:text-[#101B2D] hover:bg-white/60'
              )}
            >
              {tab.tabLabel}
            </button>
          )
        })}
      </div>

      {/* Clean architectural pipeline diagram + structured rules */}
      <div className="p-5 space-y-5">
        <div className="rounded-lg border border-[#E2E8F0] bg-[#0B1423] p-4 text-white">
          <div className="flex items-center justify-between text-[11px] font-mono text-slate-300">
            <span>DATA FLOW &amp; ISOLATION BOUNDARY</span>
            <span className="inline-flex items-center gap-1 text-[#F5A623]">
              <Lock className="h-3 w-3" aria-hidden="true" />
              FIRESTORE RULES
            </span>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-2 text-center">
            <div className="rounded-md border border-slate-700 bg-[#17243A] px-2.5 py-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#F5A623]">
                1. Auth
              </p>
              <p className="mt-1 text-xs font-semibold text-white">Firebase UID</p>
              <p className="mt-0.5 text-[10px] text-slate-400">Role profile gate</p>
            </div>
            <div className="rounded-md border border-slate-700 bg-[#17243A] px-2.5 py-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#F5A623]">
                2. Review
              </p>
              <p className="mt-1 text-xs font-semibold text-white">1:1 Transaction</p>
              <p className="mt-0.5 text-[10px] text-slate-400">No self-approval</p>
            </div>
            <div className="rounded-md border border-slate-700 bg-[#17243A] px-2.5 py-3">
              <p className="font-mono text-[10px] uppercase tracking-wider text-[#F5A623]">
                3. Ledger
              </p>
              <p className="mt-1 text-xs font-semibold text-white">Scoped Records</p>
              <p className="mt-0.5 text-[10px] text-slate-400">Zero fake seeds</p>
            </div>
          </div>
        </div>

        {/* Active architecture tab details */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-[#101B2D]">{activeTab.title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-[#64748B]">
                {activeTab.description}
              </p>
            </div>
            <Badge variant="emerald">
              <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              Active Rule
            </Badge>
          </div>

          <dl className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 pt-1">
            {activeTab.highlights.map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-3 py-2.5"
              >
                <dt className="text-[11px] font-medium text-[#64748B]">{item.label}</dt>
                <dd className="mt-0.5 font-mono text-[11px] font-semibold text-[#17243A]">
                  {item.value}
                </dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="flex items-center justify-between border-t border-[#E2E8F0] pt-3 text-xs text-[#64748B]">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-[#101B2D]" aria-hidden="true" />
            Firebase Auth &amp; Cloud Firestore — Spark Tier Compatible
          </span>
          <span className="hidden sm:inline font-mono text-[11px] text-[#101B2D]">
            Zero Preloaded Fake Data
          </span>
        </div>
      </div>
    </div>
  )
}
