import { ArrowRight, Layers, Shield, Users } from 'lucide-react'
import { Button } from '../ui/Button'
import { SectionHeader } from '../ui/SectionHeader'

/**
 * About & Project Scope section explaining prototype boundaries honestly.
 */
export function AboutSection() {
  return (
    <section id="about" className="bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
          <div className="space-y-6 lg:col-span-6">
            <SectionHeader
              eyebrow="Project Scope & Limitations"
              title="Academic Prototype — Built with Real Security & Clear Boundaries"
              description="SmartTraffic is a Computer Science & Engineering project demonstrating modern urban traffic compliance workflows—designed so each component can evolve safely without misleading claims."
            />

            <p className="text-sm leading-relaxed text-[#64748B]">
              The implemented platform supports dual-provider persistence (local Mock
              Storage and Firebase Authentication + Cloud Firestore Spark), vehicle
              verification, non-self-approving Officer reviews, automated 1:1 E-Challans,
              simulated payment checkouts with printable receipts, and analytics.
              Automated CCTV/YOLO detection, ANPR OCR, and payment gateways remain
              deliberately outside current scope.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button to="/platform" variant="primary" size="md">
                Explore Full Architecture
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button to="/login" variant="secondary" size="md">
                Try Portal Sign In
              </Button>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-5 flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#101B2D] text-white">
                <Users className="h-5 w-5 text-[#F5A623]" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#101B2D]">
                  No Public Admin or Officer Self-Registration
                </h3>
                <p className="text-sm leading-relaxed text-[#64748B]">
                  Public sign-up strictly provisions Citizen accounts. Privileged
                  Administrator and Traffic Officer profiles require trusted backend or
                  Firebase Console provisioning.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-5 flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#101B2D] text-white">
                <Layers className="h-5 w-5 text-[#F5A623]" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#101B2D]">
                  Simulated Payments &amp; Prototype Labels
                </h3>
                <p className="text-sm leading-relaxed text-[#64748B]">
                  All UPI, card, and net-banking checkout screens are demonstration
                  simulations only. No real funds are processed, stored, or settled.
                </p>
              </div>
            </div>

            <div className="rounded-xl border border-[#E2E8F0] bg-[#F5F7FA] p-5 flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#101B2D] text-white">
                <Shield className="h-5 w-5 text-[#F5A623]" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#101B2D]">
                  Firebase Spark-Compatible Security Model
                </h3>
                <p className="text-sm leading-relaxed text-[#64748B]">
                  Enforces private officer notes isolation, relationship-scoped reads,
                  and bounded Firestore pagination without requiring Blaze Cloud Storage.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
