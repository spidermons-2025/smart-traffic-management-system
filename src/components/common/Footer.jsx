import { Link } from 'react-router-dom'
import { Mail, MapPin, Phone, ShieldCheck } from 'lucide-react'
import { BrandLogo } from './BrandLogo'

/**
 * Consistent government-grade footer with verified navigation and academic contact details.
 */
export function Footer() {
  return (
    <footer className="border-t border-slate-200 bg-[#101B2D] text-slate-300">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Project overview */}
          <div className="md:col-span-5 space-y-4">
            <BrandLogo variant="light" />
            <p className="max-w-md text-sm leading-relaxed text-slate-300">
              Smart Traffic Violation &amp; Road Safety Management System is an academic
              Computer Science &amp; Engineering platform designed to modernize urban
              traffic compliance, E-Challan transparency, and road safety planning.
            </p>
            <div className="inline-flex items-center gap-2 rounded border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-slate-200">
              <ShieldCheck className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
              <span>Phase 1 Frontend Foundation — Simulation Mode</span>
            </div>
          </div>

          {/* Navigation columns */}
          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Navigation
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/" className="hover:text-[#F5A623] transition-colors">
                  Home
                </Link>
              </li>
              <li>
                <Link to="/#about" className="hover:text-[#F5A623] transition-colors">
                  About Project
                </Link>
              </li>
              <li>
                <Link to="/#features" className="hover:text-[#F5A623] transition-colors">
                  Key Features
                </Link>
              </li>
              <li>
                <Link
                  to="/#how-it-works"
                  className="hover:text-[#F5A623] transition-colors"
                >
                  How It Works
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-2 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Portal Access
            </h3>
            <ul className="space-y-2.5 text-sm">
              <li>
                <Link to="/platform" className="hover:text-[#F5A623] transition-colors">
                  Platform Info
                </Link>
              </li>
              <li>
                <Link to="/platform#modules" className="hover:text-[#F5A623] transition-colors">
                  System Modules
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-[#F5A623] transition-colors">
                  Portal Login
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-[#F5A623] transition-colors">
                  Citizen Registration
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact information */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              Project Contact
            </h3>
            <ul className="space-y-3 text-sm text-slate-300">
              <li className="flex items-start gap-2.5">
                <MapPin className="h-4 w-4 shrink-0 text-[#F5A623] mt-0.5" aria-hidden="true" />
                <span>Department of Computer Science &amp; Engineering, Academic Capstone Lab</span>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="h-4 w-4 shrink-0 text-[#F5A623]" aria-hidden="true" />
                <a
                  href="mailto:support@smarttraffic-project.edu"
                  className="hover:text-[#F5A623] transition-colors"
                >
                  support@smarttraffic-project.edu
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Phone className="h-4 w-4 shrink-0 text-[#F5A623]" aria-hidden="true" />
                <a
                  href="tel:+9102025550194"
                  className="hover:text-[#F5A623] transition-colors"
                >
                  +91 (020) 2555-0194
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>
            © 2026 Smart Traffic Violation &amp; Road Safety Management System. Academic
            CSE Project — Phase 1.
          </p>
          <p>
            Illustrative UI &amp; mock simulation only. No live enforcement or payment
            processing active.
          </p>
        </div>
      </div>
    </footer>
  )
}
