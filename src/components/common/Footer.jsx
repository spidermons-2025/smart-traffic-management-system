import { Link } from 'react-router-dom'
import { ShieldCheck } from 'lucide-react'
import { hasValidFirebaseConfig } from '../../firebase/firebaseConfig'
import { getCurrentYear } from '../../utils/dateUtils'
import { BrandLogo } from './BrandLogo'

/**
 * Civic-enterprise footer with honest academic prototype disclosure
 * and zero fabricated contacts or fake statistics.
 */
export function Footer() {
  const configured = hasValidFirebaseConfig()

  return (
    <footer className="border-t border-[#087BFF]/25 bg-[#061A3A] text-[#B8CCF0]">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          <div className="md:col-span-5 space-y-4">
            <BrandLogo variant="light" />
            <p className="max-w-md text-sm leading-relaxed text-slate-300">
              Smart Traffic Violation &amp; Road Safety Management System is a Computer
              Science &amp; Engineering web application using Firebase Authentication and
              Cloud Firestore Security Rules for role-based traffic governance.
            </p>
            <div className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-xs text-slate-200">
              <ShieldCheck className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
              <span>
                Academic Software Platform —{' '}
                {configured ? 'Firebase Spark Ready' : 'Firebase Config Needed'}
              </span>
            </div>
          </div>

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
                  Capabilities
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
                  Platform Overview
                </Link>
              </li>
              <li>
                <Link to="/platform#modules" className="hover:text-[#F5A623] transition-colors">
                  System Modules
                </Link>
              </li>
              <li>
                <Link to="/transparency" className="hover:text-[#F5A623] transition-colors">
                  Public Transparency
                </Link>
              </li>
              <li>
                <Link to="/verify" className="hover:text-[#F5A623] transition-colors">
                  QR Verifier
                </Link>
              </li>
              <li>
                <Link to="/login" className="hover:text-[#F5A623] transition-colors">
                  Portal Login
                </Link>
              </li>
              <li>
                <Link to="/login?mode=register" className="hover:text-[#F5A623] transition-colors">
                  Citizen Sign Up
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">
              System Scope
            </h3>
            <div className="rounded-lg border border-white/10 bg-white/5 p-3.5 text-xs leading-relaxed text-slate-300 space-y-1.5">
              <p className="font-semibold text-white">
                Academic Project Boundaries
              </p>
              <p className="text-slate-400">
                Not an official government portal. AI camera detection, ANPR OCR, and
                real bank/UPI settlement gateways are not connected.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-white/10 pt-6 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>
            © {getCurrentYear()} SmartTraffic — Smart Traffic Violation &amp; Road Safety
            Management System.
          </p>
          <p>Backed strictly by Firebase Authentication &amp; Cloud Firestore.</p>
        </div>
      </div>
    </footer>
  )
}
