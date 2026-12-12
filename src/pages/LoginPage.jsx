import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import {
  BadgeCheck,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Shield,
  UserCheck,
} from 'lucide-react'
import { Alert } from '../components/ui/Alert'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { InputField } from '../components/ui/InputField'
import { useAuth } from '../context/useAuth'
import { AuthLayout } from '../layouts/AuthLayout'
import { authService } from '../services/authService'
import { platformService } from '../services/platformService'
import { validateEmail, validateLoginForm } from '../utils/validation'

const AUTH_SIDEBAR_HIGHLIGHTS = [
  {
    title: 'Role-Based Dashboard Redirects',
    detail:
      'Signing in as Administrator, Traffic Officer, or Citizen redirects automatically to that department’s dedicated dashboard.',
  },
  {
    title: 'Development-Only Demo Access',
    detail:
      'Use the demo role selector buttons to preview any dashboard locally. Firebase Authentication will replace this layer in Phase 3.',
  },
]

const DEMO_ROLES = [
  {
    roleKey: 'admin',
    label: 'Admin Demo',
    email: 'admin@roadsafe.demo',
    icon: Shield,
  },
  {
    roleKey: 'officer',
    label: 'Officer Demo',
    email: 'officer@roadsafe.demo',
    icon: BadgeCheck,
  },
  {
    roleKey: 'citizen',
    label: 'Citizen Demo',
    email: 'citizen@roadsafe.demo',
    icon: UserCheck,
  },
]

/**
 * Simulated Portal Login Page with validation, password visibility toggle,
 * Remember Me persistence, Forgot Password drawer, and development-only demo role buttons.
 */
export function LoginPage() {
  const navigate = useNavigate()
  const {
    isAuthenticated,
    authLoading,
    authError,
    isFirebaseMode,
    dashboardPath,
    login,
    loginAsDemoRole,
  } = useAuth()

  const [formValues, setFormValues] = useState({
    email: '',
    password: '',
    rememberMe: false,
  })
  const [fieldErrors, setFieldErrors] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [demoLoadingRole, setDemoLoadingRole] = useState(null)
  const [authFeedback, setAuthFeedback] = useState(null)

  // Forgot password simulated panel state
  const [showResetPanel, setShowResetPanel] = useState(false)
  const [resetEmail, setResetEmail] = useState('')
  const [resetError, setResetError] = useState('')
  const [resetStatus, setResetStatus] = useState(null)
  const [isResetting, setIsResetting] = useState(false)

  const demoHint = !isFirebaseMode ? platformService.getDemoLoginHint() : null

  if (authLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F5F7FA] p-6">
        <div className="rounded-lg border border-slate-200 bg-white px-6 py-5 text-center shadow-xs space-y-2">
          <div className="mx-auto h-6 w-6 animate-spin rounded-full border-2 border-[#101B2D] border-t-[#F5A623]" />
          <p className="text-sm font-semibold text-[#101B2D]">
            Checking session...
          </p>
        </div>
      </div>
    )
  }

  // Redirect already-authenticated users to their role dashboard
  if (isAuthenticated) {
    return <Navigate to={dashboardPath} replace />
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

  const handleApplyDemoCredentials = () => {
    if (!demoHint) return
    setFormValues((prev) => ({
      ...prev,
      email: demoHint.email,
      password: demoHint.password,
    }))
    setFieldErrors({})
    setAuthFeedback({
      type: 'info',
      title: 'Demo Citizen Credentials Filled',
      message:
        'Sample credentials entered. Click "Sign In to Portal" to launch the Citizen Dashboard.',
    })
  }

  const handleDemoRoleLaunch = async (roleKey) => {
    setAuthFeedback(null)
    setDemoLoadingRole(roleKey)
    const result = await loginAsDemoRole(roleKey)
    setDemoLoadingRole(null)

    if (result.success && result.redirectTo) {
      navigate(result.redirectTo, { replace: true })
    } else {
      setAuthFeedback({
        type: 'error',
        title: 'Demo Switch Failed',
        message: result.error || 'Unable to initialize demo role session.',
      })
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setAuthFeedback(null)

    const validation = validateLoginForm(formValues)
    if (!validation.isValid) {
      setFieldErrors(validation.errors)
      return
    }

    setIsSubmitting(true)
    const response = await login(formValues)
    setIsSubmitting(false)

    if (!response.success) {
      setAuthFeedback({
        type: 'error',
        title: isFirebaseMode ? 'Sign-In Failed' : 'Simulated Sign-In Failed',
        message: response.error,
      })
      return
    }

    navigate(response.redirectTo, { replace: true })
  }

  const handleResetSubmit = async (event) => {
    event.preventDefault()
    setResetStatus(null)
    const error = validateEmail(resetEmail)
    if (error) {
      setResetError(error)
      return
    }

    setResetError('')
    setIsResetting(true)
    const response = await authService.requestPasswordReset(resetEmail)
    setIsResetting(false)
    setResetStatus(response.message)
  }

  return (
    <AuthLayout
      sidebarTitle="Portal Sign In"
      sidebarDescription="Access the role-based dashboards of the Smart Traffic Violation & Road Safety Management System."
      highlights={AUTH_SIDEBAR_HIGHLIGHTS}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-5">
          <div>
            <h2 className="text-xl font-semibold text-[#101B2D]">
              Sign in to your account
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {isFirebaseMode
                ? 'Sign in with your Firebase Authentication email and password.'
                : 'Sign in with your demo credentials or use a development demo role below.'}
            </p>
          </div>
          <Badge variant={isFirebaseMode ? 'navy' : 'amber'}>
            {isFirebaseMode ? 'Firebase Auth Active' : 'Simulated Auth Only'}
          </Badge>
        </div>

        {isFirebaseMode ? (
          <Alert variant="info" title="Firebase Authentication &amp; Firestore Roles">
            Your session and role authorization are verified via Firebase
            Authentication and Cloud Firestore Security Rules. Admin and Officer
            accounts are provisioned exclusively through Firebase Console.
          </Alert>
        ) : (
          <Alert variant="warning" title="Development Simulation Notice">
            Authentication and role switching in this interface are simulated locally for
            academic demonstration. They do not represent secure production authentication.
          </Alert>
        )}

        {(authFeedback || authError) && (
          <Alert
            variant={authFeedback?.type || 'error'}
            title={authFeedback?.title || 'Authentication Notice'}
          >
            {authFeedback?.message || authError}
          </Alert>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <InputField
            id="login-email"
            name="email"
            type="email"
            label="Email Address"
            placeholder="citizen@roadsafe.demo"
            autoComplete="email"
            required
            leftIcon={Mail}
            value={formValues.email}
            onChange={handleFieldChange('email')}
            error={fieldErrors.email}
          />

          <InputField
            id="login-password"
            name="password"
            type={showPassword ? 'text' : 'password'}
            label="Password"
            placeholder="Enter your password"
            autoComplete="current-password"
            required
            leftIcon={Lock}
            value={formValues.password}
            onChange={handleFieldChange('password')}
            error={fieldErrors.password}
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
              >
                {showPassword ? (
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <Eye className="h-4 w-4" aria-hidden="true" />
                )}
              </button>
            }
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-sm text-slate-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={formValues.rememberMe}
                onChange={handleFieldChange('rememberMe')}
                className="h-4 w-4 rounded border-slate-300 text-[#101B2D] focus:ring-[#101B2D]"
              />
              <span>Remember me on this device</span>
            </label>

            <button
              type="button"
              onClick={() => {
                setShowResetPanel((prev) => !prev)
                setResetEmail(formValues.email)
                setResetError('')
                setResetStatus(null)
              }}
              className="text-sm font-medium text-[#101B2D] underline-offset-4 hover:underline cursor-pointer"
            >
              Forgot password?
            </button>
          </div>

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isSubmitting}
              className="w-full sm:flex-1"
            >
              {isSubmitting
                ? isFirebaseMode
                  ? 'Signing In...'
                  : 'Verifying (Simulation)...'
                : 'Sign In to Portal'}
            </Button>
            {demoHint && !isFirebaseMode && (
              <Button
                type="button"
                variant="secondary"
                size="lg"
                onClick={handleApplyDemoCredentials}
              >
                <KeyRound className="h-4 w-4 text-[#F5A623]" aria-hidden="true" />
                Fill Demo Citizen
              </Button>
            )}
          </div>
        </form>

        {/* Development-only one-click role demo selector (disabled in Firebase mode) */}
        {!isFirebaseMode && (
          <div className="rounded-lg border border-slate-200 bg-[#F5F7FA] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#101B2D]">
                Development-Only Quick Role Preview
              </p>
              <span className="text-[11px] text-slate-500">
                Password for all fixtures: <code>Password123</code>
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {DEMO_ROLES.map((item) => {
                const Icon = item.icon
                const busy = demoLoadingRole === item.roleKey
                return (
                  <button
                    key={item.roleKey}
                    type="button"
                    disabled={Boolean(demoLoadingRole)}
                    onClick={() => handleDemoRoleLaunch(item.roleKey)}
                    className="flex flex-col items-start rounded-md border border-slate-200 bg-white px-3 py-2.5 text-left transition-colors hover:border-[#101B2D] hover:bg-slate-50 disabled:opacity-60 cursor-pointer"
                  >
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#101B2D]">
                      <Icon className="h-3.5 w-3.5 text-[#F5A623]" aria-hidden="true" />
                      {busy ? 'Opening...' : item.label}
                    </span>
                    <span className="mt-0.5 text-[11px] font-mono text-slate-500 truncate w-full">
                      {item.email}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        )}

        {/* Forgot Password inline drawer */}
        {showResetPanel && (
          <div className="rounded-lg border border-slate-200 bg-[#F5F7FA] p-5 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-[#101B2D]">
                  {isFirebaseMode
                    ? 'Reset Password (Firebase Authentication)'
                    : 'Reset Password (Simulated)'}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  {isFirebaseMode
                    ? 'Enter your registered email address to receive a Firebase password reset link.'
                    : 'Enter your email address to preview the password recovery workflow. No external email is sent.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowResetPanel(false)}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                Close
              </button>
            </div>

            {resetStatus && (
              <Alert variant="success" title="Simulated Reset Processed">
                {resetStatus}
              </Alert>
            )}

            <form
              onSubmit={handleResetSubmit}
              noValidate
              className="flex flex-col gap-3 sm:flex-row sm:items-start"
            >
              <div className="flex-1">
                <InputField
                  id="reset-email"
                  type="email"
                  placeholder="Enter your account email"
                  value={resetEmail}
                  onChange={(e) => {
                    setResetEmail(e.target.value)
                    if (resetError) setResetError('')
                  }}
                  error={resetError}
                />
              </div>
              <Button
                type="submit"
                variant="primary"
                size="md"
                disabled={isResetting}
                className="sm:mt-0.5"
              >
                {isResetting ? 'Processing...' : 'Simulate Reset'}
              </Button>
            </form>
          </div>
        )}

        <div className="border-t border-slate-200 pt-5 text-sm text-slate-600 flex flex-wrap items-center justify-between gap-2">
          <span>New citizen vehicle owner?</span>
          <Link
            to="/register"
            className="font-semibold text-[#101B2D] hover:text-[#17263D] underline underline-offset-4"
          >
            Create a Citizen Account
          </Link>
        </div>
      </div>
    </AuthLayout>
  )
}
