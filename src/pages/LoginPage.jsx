import { useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Landmark,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
} from 'lucide-react'
import { GoogleIcon } from '../components/auth/GoogleIcon'
import { Login3DBackground } from '../components/auth/Login3DBackground'
import {
  CitizenRegister3DModal,
  ForgotPassword3DModal,
} from '../components/auth/Login3DModals'
import { useAuth } from '../context/useAuth'
import {
  getMissingFirebaseConfigKeys,
  hasValidFirebaseConfig,
} from '../firebase/firebaseConfig'
import { validateLoginForm } from '../utils/validation'

const REMEMBERED_EMAIL_KEY = 'stms_remembered_identifier'

const ROLE_OPTIONS = [
  {
    key: 'ADMIN',
    label: 'Admin',
    heading: 'Administrator Access',
    description: 'Manage the complete traffic management system.',
    allowPublicRegistration: false,
    icon: ShieldCheck,
  },
  {
    key: 'OFFICIAL',
    label: 'Official',
    heading: 'Official Access',
    description: 'Access authorized traffic monitoring and operations.',
    allowPublicRegistration: false,
    icon: Landmark,
  },
  {
    key: 'CITIZEN',
    label: 'Citizen',
    heading: 'Citizen Access',
    description: 'Access public traffic services and report road issues.',
    allowPublicRegistration: true,
    icon: User,
  },
]

function readRememberedEmail() {
  try {
    return typeof window !== 'undefined' && window.localStorage
      ? window.localStorage.getItem(REMEMBERED_EMAIL_KEY) || ''
      : ''
  } catch {
    return ''
  }
}

function writeRememberedEmail(email) {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      if (email) {
        window.localStorage.setItem(REMEMBERED_EMAIL_KEY, email)
      } else {
        window.localStorage.removeItem(REMEMBERED_EMAIL_KEY)
      }
    }
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

/**
 * 3D Command Authentication Login Page styled after smart_traffic_management_system_3d_login.html,
 * wired strictly to Firebase Authentication and Firestore role profiles.
 */
export function LoginPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const {
    isAuthenticated,
    authLoading,
    authError,
    dashboardPath,
    login,
    loginWithGoogle,
  } = useAuth()
  const firebaseReady = hasValidFirebaseConfig()
  const missingConfigKeys = getMissingFirebaseConfigKeys()

  const remembered = readRememberedEmail()
  const [selectedRole, setSelectedRole] = useState('CITIZEN')
  const [formValues, setFormValues] = useState({
    email: remembered,
    password: '',
    rememberMe: Boolean(remembered),
  })
  const [fieldErrors, setFieldErrors] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false)
  const [authFeedback, setAuthFeedback] = useState(null)

  const [forgotModalOpen, setForgotModalOpen] = useState(false)
  const [registerModalOpen, setRegisterModalOpen] = useState(false)
  const isRegisterOpen = registerModalOpen || searchParams.get('mode') === 'register'
  const roleRefs = useRef([])

  const handleCloseRegisterModal = () => {
    setRegisterModalOpen(false)
    if (searchParams.get('mode') === 'register') {
      navigate('/login', { replace: true })
    }
  }

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B1728] p-6 text-white">
        <div className="rounded-xl border border-[#3C475A]/60 bg-[#142D40]/90 px-6 py-5 text-center shadow-lg space-y-2">
          <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-[#38BDF8] border-t-transparent" />
          <p className="text-sm font-semibold text-white">Checking Firebase session…</p>
        </div>
      </div>
    )
  }

  if (isAuthenticated) {
    return <Navigate to={dashboardPath} replace />
  }

  const activeRoleConfig =
    ROLE_OPTIONS.find((item) => item.key === selectedRole) || ROLE_OPTIONS[2]

  const handleSelectRole = (roleKey) => {
    setSelectedRole(roleKey)
    if (authFeedback?.type === 'error') {
      setAuthFeedback(null)
    }
  }

  const handleRoleKeyDown = (index) => (event) => {
    let nextIdx = null
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      nextIdx = (index + 1) % ROLE_OPTIONS.length
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      nextIdx = (index - 1 + ROLE_OPTIONS.length) % ROLE_OPTIONS.length
    }
    if (nextIdx !== null) {
      event.preventDefault()
      roleRefs.current[nextIdx]?.focus()
      handleSelectRole(ROLE_OPTIONS[nextIdx].key)
    }
  }

  const handleFieldChange = (field) => (event) => {
    const value =
      event.target.type === 'checkbox' ? event.target.checked : event.target.value
    setFormValues((prev) => ({ ...prev, [field]: value }))
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }))
    }
    if (authFeedback?.type === 'error') {
      setAuthFeedback(null)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (isSubmitting) return
    setAuthFeedback(null)

    const validation = validateLoginForm(formValues)
    if (!validation.isValid) {
      setFieldErrors(validation.errors)
      return
    }

    const trimmedEmail = formValues.email.trim()
    writeRememberedEmail(formValues.rememberMe ? trimmedEmail : '')

    setIsSubmitting(true)
    const response = await login({
      ...formValues,
      email: trimmedEmail,
    })
    setIsSubmitting(false)

    if (!response.success) {
      setAuthFeedback({
        type: 'error',
        message:
          response.error ||
          'Authentication failed. Please verify your Firebase credentials.',
      })
      return
    }

    navigate(response.redirectTo, { replace: true })
  }

  const handleGoogleSignIn = async () => {
    if (isSubmitting || isGoogleSubmitting) return
    setAuthFeedback(null)
    setIsGoogleSubmitting(true)
    const response = await loginWithGoogle({ rememberMe: formValues.rememberMe })
    setIsGoogleSubmitting(false)

    if (!response.success) {
      setAuthFeedback({
        type: 'error',
        message: response.error || 'Google Sign-In could not be completed.',
      })
      return
    }

    navigate(response.redirectTo, { replace: true })
  }

  const activeErrorMessage =
    authFeedback?.type === 'error'
      ? authFeedback.message
      : firebaseReady
        ? authError
        : ''

  return (
    <div
      className="relative flex min-h-dvh flex-col items-center justify-center overflow-x-hidden bg-gradient-to-br from-[#061A3A] via-[#09214A] to-[#061A3A] px-4 py-6 text-[#F4F8FF] selection:bg-[#00E5FF]/30 selection:text-[#F4F8FF]"
      style={{ fontFamily: "'Instrument Sans', 'Inter', sans-serif" }}
    >
      <Login3DBackground />

      {/* CENTERED COMPACT 3D CLAY & GLASS LOGIN CONTAINER */}
      <main className="relative z-10 flex w-full max-w-[440px] flex-col gap-3">
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-[#087BFF]/40 bg-[rgba(10,25,60,0.88)] px-3.5 py-1.5 text-xs font-medium text-[#F4F8FF]/90 shadow-[0_8px_20px_-6px_rgba(2,8,24,0.7),inset_0_1px_2px_rgba(244,248,255,0.14)] backdrop-blur-md transition-all duration-150 hover:border-[#00E5FF]/70 hover:text-[#00E5FF] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Home</span>
          </Link>
        </div>

        <div className="rounded-[28px] bg-gradient-to-br from-[#00E5FF]/55 via-[#087BFF]/40 to-[#7047FF]/60 p-[1.5px] shadow-[0_28px_70px_-14px_rgba(2,8,24,0.85),0_0_40px_-12px_rgba(8,123,255,0.38)]">
          <article className="relative flex flex-col gap-3.5 rounded-[26.5px] bg-[rgba(10,25,60,0.88)] p-6 shadow-[inset_0_2px_4px_rgba(244,248,255,0.14),inset_0_-8px_18px_rgba(4,10,28,0.62)] backdrop-blur-xl sm:p-7">
            {/* Compact 3D Branding Header */}
            <header className="flex flex-col items-center gap-2 text-center">
              {/* Floating Miniature 3D Traffic Signal + Connected Road Emblem */}
              <div className="animate-float-signal clay-dark-tile flex h-12 w-12 items-center justify-center border border-[#00E5FF]/40 bg-gradient-to-b from-[#0E285E] to-[#061A3A]">
              <svg
                width="28"
                height="28"
                viewBox="0 0 32 32"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <path
                  d="M4 25L12 18M20 18L28 25M16 20V28"
                  stroke="#38BDF8"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                />
                <circle cx="4" cy="25" r="1.8" fill="#0F9F91" />
                <circle cx="28" cy="25" r="1.8" fill="#0F9F91" />
                <circle cx="16" cy="28" r="1.8" fill="#38BDF8" />
                <rect
                  x="10.5"
                  y="3"
                  width="11"
                  height="17"
                  rx="3.2"
                  fill="#0B1728"
                  stroke="#38BDF8"
                  strokeWidth="1.4"
                />
                <circle cx="16" cy="7.2" r="1.6" fill="#DC5252" />
                <circle cx="16" cy="11.5" r="1.6" fill="#E6A23C" />
                <circle cx="16" cy="15.8" r="1.6" fill="#16A875" />
              </svg>
            </div>

            <div className="flex flex-col gap-1">
              <span
                className="text-lg font-bold uppercase tracking-wider text-[#F4F8FF]"
                style={{ fontFamily: "'Red Hat Text', 'Inter', sans-serif" }}
              >
                SMART <span className="text-[#00E5FF]">TRAFFIC</span>
              </span>
              <span
                className="text-xs font-medium uppercase tracking-widest text-[#94B6EB]"
                style={{ fontFamily: "'Red Hat Mono', 'JetBrains Mono', monospace" }}
              >
                Traffic Management System
              </span>
            </div>

            <div className="flex flex-col gap-1 pt-1">
              <h1
                className="text-[22px] leading-[28px] font-semibold tracking-tight text-[#F4F8FF]"
                style={{ fontFamily: "'Red Hat Text', 'Inter', sans-serif" }}
              >
                Welcome Back
              </h1>
              <p className="text-[13px] leading-[18px] text-[#B8CCF0]">
                Access your intelligent traffic management portal.
              </p>
            </div>
          </header>

          {/* THREE COMPACT HORIZONTAL ROLE OPTIONS (Single Row) */}
          <section aria-labelledby="role-selector-label" className="flex flex-col gap-1">
            <span id="role-selector-label" className="sr-only">
              Select Access Role
            </span>
            <div
              role="radiogroup"
              aria-labelledby="role-selector-label"
              className="grid grid-cols-3 items-stretch gap-2"
            >
              {ROLE_OPTIONS.map((role, index) => {
                const isSelected = selectedRole === role.key
                const Icon = role.icon
                return (
                  <button
                    key={role.key}
                    ref={(el) => {
                      roleRefs.current[index] = el
                    }}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    onClick={() => handleSelectRole(role.key)}
                    onKeyDown={handleRoleKeyDown(index)}
                    className={`relative flex h-full flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 cursor-pointer transition-all duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] ${
                      isSelected
                        ? 'border-[#00E5FF] bg-gradient-to-b from-[#087BFF]/35 to-[#00E5FF]/15 -translate-y-0.5 shadow-[0_6px_20px_rgba(0,229,255,0.28),inset_0_2px_3px_rgba(244,248,255,0.28),inset_0_-3px_6px_rgba(6,26,58,0.45)]'
                        : 'border-[#087BFF]/25 bg-[#061A3A]/75 hover:border-[#00E5FF]/60 hover:-translate-y-0.5 shadow-[4px_6px_14px_rgba(2,8,24,0.5),inset_0_1.5px_2px_rgba(244,248,255,0.08),inset_0_-3px_5px_rgba(2,8,24,0.45)]'
                    }`}
                  >
                    {isSelected && (
                      <CheckCircle2
                        className="absolute top-1.5 right-1.5 h-3.5 w-3.5 text-[#00E5FF]"
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      className={`h-[18px] w-[18px] ${
                        isSelected ? 'text-[#00E5FF]' : 'text-[#9BB5E0]'
                      }`}
                      aria-hidden="true"
                    />
                    <span
                      className={`text-xs font-semibold tracking-wide ${
                        isSelected ? 'text-[#F4F8FF]' : 'text-[#B8CCF0]'
                      }`}
                    >
                      {role.label}
                    </span>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Dynamic Role-Specific Heading & Description */}
          <div
            aria-live="polite"
            className="clay-dark-inset flex flex-col gap-1 border border-[#087BFF]/25 px-4 py-2.5 text-center"
          >
            <h2 className="text-[15px] leading-[20px] font-semibold text-[#F4F8FF]">
              {activeRoleConfig.heading}
            </h2>
            <p className="text-[13px] leading-[18px] text-[#B8CCF0]">
              {activeRoleConfig.description}
            </p>
          </div>

          {/* Firebase Config Notice (when .env.local keys are absent) */}
          {!firebaseReady && (
            <div
              role="status"
              className="flex items-start gap-2.5 rounded-md border border-[#E6A23C]/50 bg-[#0B1728]/85 p-3 text-xs text-white"
            >
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#E6A23C]"
                aria-hidden="true"
              />
              <div className="space-y-0.5 leading-relaxed">
                <p className="font-semibold text-[#E6A23C]">
                  Firebase Configuration Required
                </p>
                <p className="text-[#BBC7DE]">
                  Missing keys ({missingConfigKeys.join(', ')}). Add your Firebase Web App
                  credentials in <code className="font-mono text-white">.env.local</code> to
                  enable sign-in.
                </p>
              </div>
            </div>
          )}

          {/* Global Success or Error Banner */}
          {authFeedback?.type === 'success' && (
            <div
              role="status"
              className="flex items-start gap-2 rounded-md border border-[#0F9F91]/40 bg-[#0B1728]/85 p-3 text-[13px] text-white st-animate-modal"
            >
              <CheckCircle2
                className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]"
                aria-hidden="true"
              />
              <span className="flex-1">{authFeedback.message}</span>
            </div>
          )}

          {activeErrorMessage && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-[#FF8985]/40 bg-[#0B1728]/90 p-3 text-[13px] text-white st-animate-modal"
            >
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-[#FF8985]"
                aria-hidden="true"
              />
              <span className="flex-1">{activeErrorMessage}</span>
            </div>
          )}

          {/* Compact Login Form */}
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            {/* Email Address */}
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold tracking-wide text-[#BBC7DE]">
                Email Address
              </span>
              <div className="relative flex items-center">
                <span
                  className="pointer-events-none absolute left-2.5 flex h-7 w-7 items-center justify-center rounded-lg border border-[#087BFF]/35 bg-[#0A193C] shadow-sm"
                  aria-hidden="true"
                >
                  <Mail className="h-4 w-4 text-[#00E5FF]" />
                </span>
                <input
                  id="login-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  placeholder="Enter your registered email."
                  value={formValues.email}
                  onChange={handleFieldChange('email')}
                  aria-invalid={fieldErrors.email ? 'true' : undefined}
                  aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
                  className={`clay-dark-inset w-full border py-2.5 pl-12 pr-4 text-sm text-[#F4F8FF] placeholder:text-[#9BB5E0]/70 focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/25 transition-colors duration-150 ${
                    fieldErrors.email ? 'border-[#FF8985]' : 'border-[#087BFF]/30'
                  }`}
                />
              </div>
              {fieldErrors.email && (
                <span
                  id="login-email-error"
                  role="alert"
                  className="text-[13px] text-[#FF8985]"
                >
                  {fieldErrors.email}
                </span>
              )}
            </label>

            {/* Password */}
            <div className="flex flex-col gap-1">
              <label
                htmlFor="login-password"
                className="text-xs font-semibold tracking-wide text-[#BBC7DE]"
              >
                Password
              </label>
              <div className="relative flex items-center">
                <span
                  className="pointer-events-none absolute left-2.5 flex h-7 w-7 items-center justify-center rounded-lg border border-[#087BFF]/35 bg-[#0A193C] shadow-sm"
                  aria-hidden="true"
                >
                  <Lock className="h-4 w-4 text-[#00E5FF]" />
                </span>
                <input
                  id="login-password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  required
                  placeholder="Enter your password."
                  value={formValues.password}
                  onChange={handleFieldChange('password')}
                  aria-invalid={fieldErrors.password ? 'true' : undefined}
                  aria-describedby={
                    fieldErrors.password ? 'login-password-error' : undefined
                  }
                  className={`clay-dark-inset w-full border py-2.5 pl-12 pr-11 text-sm text-[#F4F8FF] placeholder:text-[#9BB5E0]/70 focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/25 transition-colors duration-150 ${
                    fieldErrors.password ? 'border-[#FF8985]' : 'border-[#087BFF]/30'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  aria-pressed={showPassword}
                  className="absolute right-1.5 inline-flex h-8 w-8 items-center justify-center rounded text-[#BBC7DE] transition-colors duration-150 hover:bg-[#1D3145] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] cursor-pointer"
                >
                  {showPassword ? (
                    <EyeOff className="h-[18px] w-[18px]" aria-hidden="true" />
                  ) : (
                    <Eye className="h-[18px] w-[18px]" aria-hidden="true" />
                  )}
                </button>
              </div>
              {fieldErrors.password && (
                <span
                  id="login-password-error"
                  role="alert"
                  className="text-[13px] text-[#FF8985]"
                >
                  {fieldErrors.password}
                </span>
              )}
            </div>

            {/* Remember Me + Forgot Password */}
            <div className="flex items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer select-none items-center gap-2">
                <input
                  id="remember-me-checkbox"
                  type="checkbox"
                  name="rememberMe"
                  checked={formValues.rememberMe}
                  onChange={handleFieldChange('rememberMe')}
                  className="h-4 w-4 rounded border-[#3C475A] bg-[#0B1728] text-[#0F9F91] accent-[#0F9F91] focus:ring-[#38BDF8]"
                />
                <span className="text-[13px] text-[#BBC7DE]">Remember Me</span>
              </label>

              <button
                type="button"
                onClick={() => setForgotModalOpen(true)}
                className="rounded text-xs font-semibold tracking-wide text-[#00E5FF] underline-offset-4 transition-colors duration-150 hover:text-[#F4F8FF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer"
              >
                Forgot Password?
              </button>
            </div>

            {/* 3D Elevated Neon Cyan -> Electric Blue -> Violet CTA Button */}
            <button
              type="submit"
              disabled={isSubmitting || isGoogleSubmitting || !firebaseReady}
              className="clay-btn-electric inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3 text-sm font-bold tracking-wide transition-all duration-150 hover:-translate-y-0.5 active:translate-y-0 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#061A3A] cursor-pointer"
            >
              {isSubmitting && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              )}
              <span>{isSubmitting ? 'VERIFYING...' : 'SIGN IN →'}</span>
            </button>

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-[#087BFF]/25" />
              <span className="mx-3 shrink-0 text-[11px] font-medium uppercase tracking-widest text-[#9BB5E0]/85">
                or
              </span>
              <div className="flex-grow border-t border-[#087BFF]/25" />
            </div>

            <button
              type="button"
              disabled={isSubmitting || isGoogleSubmitting || !firebaseReady}
              onClick={handleGoogleSignIn}
              className="clay-dark-inset inline-flex w-full items-center justify-center gap-2.5 rounded-xl border border-[#087BFF]/35 px-5 py-2.5 text-sm font-semibold text-[#F4F8FF] transition-all duration-150 hover:border-[#00E5FF]/70 hover:bg-[#0A193C] disabled:opacity-60 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer"
            >
              {isGoogleSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin text-[#00E5FF]" aria-hidden="true" />
              ) : (
                <GoogleIcon className="h-4 w-4 shrink-0" />
              )}
              <span>
                {isGoogleSubmitting ? 'CONNECTING GOOGLE...' : 'Continue with Google'}
              </span>
            </button>
          </form>

          {/* Citizen-Only Registration Link (Hidden for Admin & Official) */}
          {activeRoleConfig.allowPublicRegistration && (
            <footer className="border-t border-[#087BFF]/25 pt-3 text-center">
              <p className="text-[13px] text-[#B8CCF0]">
                New Citizen?{' '}
                <button
                  type="button"
                  onClick={() => setRegisterModalOpen(true)}
                  className="ml-1 rounded text-xs font-semibold tracking-wide text-[#00E5FF] underline-offset-4 hover:text-[#F4F8FF] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer"
                >
                  Create an Account
                </button>
              </p>
            </footer>
          )}
        </article>
        </div>
      </main>

      {forgotModalOpen && (
        <ForgotPassword3DModal
          initialEmail={formValues.email.trim()}
          firebaseReady={firebaseReady}
          onClose={() => setForgotModalOpen(false)}
        />
      )}

      {isRegisterOpen && (
        <CitizenRegister3DModal
          firebaseReady={firebaseReady}
          onClose={handleCloseRegisterModal}
          onRegistered={(registeredEmail, msg) => {
            setFormValues((prev) => ({
              ...prev,
              email: registeredEmail,
            }))
            setAuthFeedback({
              type: 'success',
              message:
                msg || 'Citizen account created successfully. You may now sign in.',
            })
            handleCloseRegisterModal()
          }}
        />
      )}
    </div>
  )
}
