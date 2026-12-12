import { ArrowRight, Layers, Shield, Users } from 'lucide-react'
import { Button } from '../ui/Button'
import { SectionHeader } from '../ui/SectionHeader'

/**
 * About the Project section detailing academic goals, multi-role structure,
 * and Phase 1 -> future Firebase architecture readiness.
 */
export function AboutSection() {
  return (
    <section id="about" className="bg-white py-16 sm:py-20">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
          <div className="space-y-6 lg:col-span-6">
            <SectionHeader
              eyebrow="About the Project"
              title="An Academic Civic-Tech Architecture Built in Structured Phases"
              description="Developed as a Computer Science & Engineering project, this platform establishes a unified digital governance foundation for road safety—separating clean frontend workflows from future backend, database, and computer vision modules."
            />

            <p className="text-sm leading-relaxed text-slate-600">
              In Phase 1, the system focuses exclusively on responsive user experience,
              accessible form validation, role-aware navigation boundaries, and a modular
              service layer. Future phases will integrate Firebase Authentication,
              Firestore data persistence, automated violation detection, and E-Challan
              settlement workflows.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button to="/platform" variant="primary" size="md">
                Read Full Platform Overview
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button to="/login" variant="secondary" size="md">
                Try Portal Login Demo
              </Button>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-6">
            <div className="rounded-lg border border-slate-200 bg-[#F5F7FA] p-5 flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#101B2D] text-white">
                <Users className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#101B2D]">
                  Three Distinct Role Workspaces
                </h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  Citizens can register publicly for notice inspection and settlement,
                  while Traffic Officer and Administrator access remain restricted to
                  authorized provisioning in upcoming phases.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-[#F5F7FA] p-5 flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#101B2D] text-white">
                <Layers className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#101B2D]">
                  Six Planned Functional Modules
                </h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  Admin, Officer, Citizen, Traffic Violation Detection, E-Challan &amp;
                  Payment, and Road Safety Analytics—each scoped cleanly for incremental
                  delivery.
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-slate-200 bg-[#F5F7FA] p-5 flex items-start gap-4">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[#101B2D] text-white">
                <Shield className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-[#101B2D]">
                  Firebase-Ready Service Abstraction
                </h3>
                <p className="text-sm leading-relaxed text-slate-600">
                  UI components communicate strictly through clean service interfaces so
                  mock providers can be swapped for Firebase Auth and Firestore without
                  rewriting views.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
