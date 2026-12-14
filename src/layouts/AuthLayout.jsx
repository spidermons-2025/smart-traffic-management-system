import { Link } from 'react-router-dom'
import { ArrowLeft, Shield } from 'lucide-react'
import { BrandLogo } from '../components/common/BrandLogo'
import { Footer } from '../components/common/Footer'
import { Navbar } from '../components/common/Navbar'
import { getMissingFirebaseConfigKeys, hasValidFirebaseConfig } from '../firebase/firebaseConfig'

/**
 * Shared authentication layout framing Login and Citizen Registration flows
 * using Firebase Authentication & Cloud Firestore Security Rules.
 */
export function AuthLayout({
  children,
  sidebarTitle,
  sidebarDescription,
  highlights = [],
}) {
  const configured = hasValidFirebaseConfig()
  const missingKeys = getMissingFirebaseConfigKeys()

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FA] text-[#17243A]">
      <Navbar />

      <main className="flex-1 py-10 sm:py-14">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
          <div className="mb-6">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#64748B] hover:text-[#101B2D] transition-colors"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Home
            </Link>
          </div>

          <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-sm lg:grid-cols-12">
            <aside className="flex flex-col justify-between bg-[#101B2D] p-7 text-white sm:p-9 lg:col-span-5">
              <div className="space-y-6">
                <BrandLogo variant="light" />

                <div className="space-y-2.5 pt-2">
                  <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#F5A623]/40 bg-[#F5A623]/10 px-2.5 py-1 text-xs font-medium text-[#F5A623]">
                    <Shield className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Firebase Auth &amp; Cloud Firestore</span>
                  </div>
                  <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
                    {sidebarTitle}
                  </h1>
                  <p className="text-sm leading-relaxed text-slate-300">
                    {sidebarDescription}
                  </p>
                </div>

                {highlights.length > 0 && (
                  <ul className="space-y-3 border-t border-white/10 pt-5 text-sm text-slate-200">
                    {highlights.map((item) => (
                      <li key={item.title} className="space-y-0.5">
                        <p className="font-medium text-white">{item.title}</p>
                        <p className="text-xs leading-relaxed text-slate-300">
                          {item.detail}
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="mt-8 border-t border-white/10 pt-5 text-xs leading-relaxed text-slate-400">
                {configured
                  ? 'Authenticated via Firebase Authentication with strict Cloud Firestore Security Rules.'
                  : `Firebase web config missing (${missingKeys.join(', ')}). Populate .env.local from .env.example to sign in.`}
              </div>
            </aside>

            <section className="p-6 sm:p-10 lg:col-span-7">{children}</section>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  )
}
