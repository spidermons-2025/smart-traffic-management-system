import { ArrowRight, Layers, Shield, Users } from 'lucide-react'
import { Button } from '../ui/Button'
import { SectionHeader } from '../ui/SectionHeader'
import { RevealSection } from './RevealSection'

/**
 * About & Project Scope section explaining prototype boundaries honestly.
 */
export function AboutSection() {
  return (
    <section id="about" className="bg-[#061A3A] py-16 text-[#F4F8FF] sm:py-20">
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

              <p className="text-sm leading-relaxed text-[#B8CCF0]">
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
                  className="clay-btn-electric border-0 font-bold hover:-translate-y-0.5 transition-all"
                >
                  Explore Full Architecture
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  to="/login"
                  size="md"
                  className="clay-dark-tile border border-[#087BFF]/40 bg-[rgba(10,25,60,0.88)] text-[#F4F8FF] hover:border-[#00E5FF]/65"
                >
                  Open Portal Sign In
                </Button>
              </div>
            </div>

            <div className="space-y-4 lg:col-span-6">
              <div className="clay-dark-card clay-card-interactive flex items-start gap-4 p-5 hover:border-[#00E5FF]/45">
                <div className="clay-dark-tile flex h-11 w-11 shrink-0 items-center justify-center border border-[#00E5FF]/35 bg-[#061A3A]">
                  <Users className="h-5 w-5 text-[#00E5FF]" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#F4F8FF]">
                    No Public Admin or Officer Self-Registration
                  </h3>
                  <p className="text-sm leading-relaxed text-[#B8CCF0]">
                    Public sign-up strictly creates Citizen accounts. Administrator and
                    Traffic Officer roles require authorized provisioning in Firebase Console
                    with matching Firestore role documents.
                  </p>
                </div>
              </div>

              <div className="clay-dark-card clay-card-interactive flex items-start gap-4 p-5 hover:border-[#087BFF]/55">
                <div className="clay-dark-tile flex h-11 w-11 shrink-0 items-center justify-center border border-[#087BFF]/40 bg-[#061A3A]">
                  <Layers className="h-5 w-5 text-[#087BFF]" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#F4F8FF]">
                    Test Checkout Mode &amp; Prototype Labels
                  </h3>
                  <p className="text-sm leading-relaxed text-[#B8CCF0]">
                    All UPI, card, and net-banking checkout screens simulate settlement for
                    academic verification only. No real money or banking credentials are
                    processed.
                  </p>
                </div>
              </div>

              <div className="clay-dark-card clay-card-interactive flex items-start gap-4 p-5 hover:border-[#7047FF]/55">
                <div className="clay-dark-tile flex h-11 w-11 shrink-0 items-center justify-center border border-[#7047FF]/45 bg-[#061A3A]">
                  <Shield className="h-5 w-5 text-[#C4B5FD]" aria-hidden="true" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-[#F4F8FF]">
                    Firebase Spark-Compatible Security Model
                  </h3>
                  <p className="text-sm leading-relaxed text-[#B8CCF0]">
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
