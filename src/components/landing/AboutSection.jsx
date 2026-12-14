import { ArrowRight, Layers, Shield, Users } from 'lucide-react'
import { Button } from '../ui/Button'
import { SectionHeader } from '../ui/SectionHeader'
import { RevealSection } from './RevealSection'

/**
 * About & Project Scope section explaining prototype boundaries honestly.
 */
export function AboutSection() {
  return (
    <section id="about" className="bg-[#0B1220] py-16 text-[#F8FAFC] sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <RevealSection>
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
            <div className="space-y-6 lg:col-span-6">
              <SectionHeader
                dark
                accent="cyan"
                eyebrow="Project Scope & Limitations"
                title="Academic Prototype — Built with Real Security & Clear Boundaries"
                description="SmartTraffic is a Computer Science & Engineering project demonstrating modern urban traffic compliance workflows—designed so each component evolves safely without misleading claims."
              />

              <p className="text-sm leading-relaxed text-[#94A3B8]">
                The implemented platform runs on Firebase Authentication (Email/Password
                &amp; Google Sign-In) and Cloud Firestore (Spark tier), supporting vehicle
                verification, independent Officer reviews, deterministic 1:1 E-Challans,
                test payment checkouts with printable receipts, and analytics. Automated
                CCTV/YOLO vision, ANPR OCR, and live payment gateways are intentionally
                kept outside current execution scope.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  to="/platform"
                  size="md"
                  className="bg-gradient-to-r from-[#14B8A6] to-[#22D3EE] text-[#0B1220] font-semibold hover:-translate-y-0.5 hover:brightness-105 transition-all"
                >
                  Explore Full Architecture
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  to="/login"
                  size="md"
                  className="border border-slate-700 bg-[#111C2E] text-[#F8FAFC] hover:border-[#22D3EE]/50"
                >
                  Open Portal Sign In
                </Button>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-6">
              <div className="flex items-start gap-4 rounded-xl border border-slate-800 bg-[#111C2E] p-5 transition-colors hover:border-slate-700">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#22D3EE]/30 bg-[#0B1220]">
                  <Users className="h-5 w-5 text-[#22D3EE]" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#F8FAFC]">
                    No Public Admin or Officer Self-Registration
                  </h3>
                  <p className="text-sm leading-relaxed text-[#94A3B8]">
                    Public sign-up strictly creates Citizen accounts. Administrator and
                    Traffic Officer roles require authorized provisioning in Firebase Console
                    with matching Firestore role documents.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4 rounded-xl border border-slate-800 bg-[#111C2E] p-5 transition-colors hover:border-slate-700">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#14B8A6]/30 bg-[#0B1220]">
                  <Layers className="h-5 w-5 text-[#14B8A6]" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#F8FAFC]">
                    Test Checkout Mode &amp; Prototype Labels
                  </h3>
                  <p className="text-sm leading-relaxed text-[#94A3B8]">
                    All UPI, card, and net-banking checkout screens simulate settlement for
                    academic verification only. No real money or banking credentials are
                    processed.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-4 rounded-xl border border-slate-800 bg-[#111C2E] p-5 transition-colors hover:border-slate-700">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#F5A623]/30 bg-[#0B1220]">
                  <Shield className="h-5 w-5 text-[#F5A623]" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#F8FAFC]">
                    Firebase Spark-Compatible Security Model
                  </h3>
                  <p className="text-sm leading-relaxed text-[#94A3B8]">
                    Enforces private officer notes isolation, relationship-scoped reads,
                    and bounded Firestore pagination without requiring paid Cloud Storage.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </RevealSection>
      </div>
    </section>
  )
}
