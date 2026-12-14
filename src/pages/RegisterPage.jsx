import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  Mail,
  Phone,
  ShieldAlert,
  User,
} from 'lucide-react'
import { GoogleIcon } from '../components/auth/GoogleIcon'
import { Alert } from '../components/ui/Alert'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { InputField } from '../components/ui/InputField'
import { useAuth } from '../context/useAuth'
import { getMissingFirebaseConfigKeys, hasValidFirebaseConfig } from '../firebase/firebaseConfig'
import { AuthLayout } from '../layouts/AuthLayout'
import { authService } from '../services/authService'
import { validateRegistrationForm } from '../utils/validation'

const REGISTER_SIDEBAR_HIGHLIGHTS = [
  {
    title: 'Citizen Accounts Only',
    detail:
      'Public sign-up provisions Citizen accounts in Firebase Authentication and Cloud Firestore users/{uid}.',
  },
  {
    title: 'Restricted Admin & Officer Provisioning',
    detail:
      'Traffic Officer and Administrator accounts cannot be self-registered publicly; they must be provisioned through Firebase Console.',
  },
]

/**
 * Citizen Registration Page backed strictly by Firebase Authentication & Cloud Firestore.
 */
export function RegisterPage() {
  const navigate = useNavigate()
  const { isAuthenticated, dashboardPath, loginWithGoogle } = useAuth()
  const firebaseReady = hasValidFirebaseConfig()
  const missingConfigKeys = getMissingFirebaseConfigKeys()

  const [formValues, setFormValues] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  })
  const [fieldErrors, setFieldErrors] = useState({})
  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isGoogleSubmitting, setIsGoogleSubmitting] = useState(false)
  const [submitFeedback, setSubmitFeedback] = useState(null)

  if (isAuthenticated) {
    return <Navigate to={dashboardPath} replace />
  }

  const handleFieldChange = (field) => (event) => {
    const value = event.target.value
    setFormValues((prev) => ({ ...prev, [field]: value }))
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }))
    }
    if (submitFeedback?.type === 'error') {
      setSubmitFeedback(null)
    }
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setSubmitFeedback(null)

    const validation = validateRegistrationForm(formValues)
    if (!validation.isValid) {
      setFieldErrors(validation.errors)
      setSubmitFeedback({
        type: 'error',
        title: 'Please check the highlighted fields',
        message: 'Resolve the validation errors below before submitting your registration.',
      })
      return
    }

    setIsSubmitting(true)
    const response = await authService.registerCitizen(formValues)
    setIsSubmitting(false)

    if (!response.success) {
      setSubmitFeedback({
        type: 'error',
        title: 'Registration Could Not Be Completed',
        message: response.error,
      })
      return
    }

    setSubmitFeedback({
      type: 'success',
      title: 'Citizen Account Created',
      message: response.message,
      registeredUser: response.data,
    })
    setFormValues({
      fullName: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
    })
    setFieldErrors({})
  }

  const handleGoogleSignIn = async () => {
    if (isSubmitting || isGoogleSubmitting) return
    setSubmitFeedback(null)
    setIsGoogleSubmitting(true)
    const response = await loginWithGoogle({ rememberMe: true })
    setIsGoogleSubmitting(false)

    if (!response.success) {
      setSubmitFeedback({
        type: 'error',
        title: 'Google Sign-In Failed',
        message: response.error || 'Could not complete Google Sign-In.',
      })
      return
    }

    navigate(response.redirectTo, { replace: true })
  }

  return (
    <AuthLayout
      sidebarTitle="Citizen Account Registration"
      sidebarDescription="Create a verified Citizen profile in Firebase Authentication and Cloud Firestore to register vehicles and view notices."
      highlights={REGISTER_SIDEBAR_HIGHLIGHTS}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E2E8F0] pb-5">
          <div>
            <h2 className="text-xl font-semibold text-[#101B2D]">
              Create Citizen Account
            </h2>
            <p className="mt-1 text-sm text-[#64748B]">
              Register a Citizen account via Firebase Authentication and Cloud Firestore.
            </p>
          </div>
          <Badge variant="navy">Firebase Auth • Citizen Only</Badge>
        </div>

        {!firebaseReady && (
          <Alert variant="warning" title="Firebase Configuration Required">
            Missing environment keys ({missingConfigKeys.join(', ')}). Populate{' '}
            <code className="font-mono">.env.local</code> before creating accounts.
          </Alert>
        )}

        <div className="flex items-start gap-3 rounded-lg border border-[#E2E8F0] bg-[#F5F7FA] px-4 py-3 text-xs leading-relaxed text-[#17243A]">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#101B2D] mt-0.5" aria-hidden="true" />
          <p>
            <span className="font-semibold text-[#101B2D]">Role Governance Policy:</span>{' '}
            Public self-registration is permitted for <strong>Citizen</strong> accounts only.
            Administrator and Traffic Officer roles are provisioned exclusively through
            authorized setup in Firebase Console.
          </p>
        </div>

        {submitFeedback && (
          <Alert variant={submitFeedback.type} title={submitFeedback.title}>
            <div className="space-y-2">
              <p>{submitFeedback.message}</p>
              {submitFeedback.registeredUser && (
                <div className="pt-1">
                  <Button to="/login" variant="primary" size="sm">
                    Proceed to Sign In
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              )}
            </div>
          </Alert>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          <InputField
            id="register-full-name"
            name="fullName"
            label="Full Name"
            placeholder="e.g., Rohan Kulkarni"
            autoComplete="name"
            required
            leftIcon={User}
            value={formValues.fullName}
            onChange={handleFieldChange('fullName')}
            error={fieldErrors.fullName}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="register-email"
              name="email"
              type="email"
              label="Email Address"
              placeholder="name@example.com"
              autoComplete="email"
              required
              leftIcon={Mail}
              value={formValues.email}
              onChange={handleFieldChange('email')}
              error={fieldErrors.email}
            />

            <InputField
              id="register-phone"
              name="phone"
              type="tel"
              label="Phone Number"
              placeholder="+91 98765 43210"
              autoComplete="tel"
              required
              leftIcon={Phone}
              value={formValues.phone}
              onChange={handleFieldChange('phone')}
              error={fieldErrors.phone}
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <InputField
              id="register-password"
              name="password"
              type={showPassword ? 'text' : 'password'}
              label="Password"
              placeholder="Min. 8 chars with a number"
              autoComplete="new-password"
              required
              hint="Use at least 8 characters including a letter and a number."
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

            <InputField
              id="register-confirm-password"
              name="confirmPassword"
              type={showConfirmPassword ? 'text' : 'password'}
              label="Confirm Password"
              placeholder="Re-enter password"
              autoComplete="new-password"
              required
              leftIcon={Lock}
              value={formValues.confirmPassword}
              onChange={handleFieldChange('confirmPassword')}
              error={fieldErrors.confirmPassword}
              rightElement={
                <button
                  type="button"
                  onClick={() => setShowConfirmPassword((prev) => !prev)}
                  aria-label={
                    showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'
                  }
                  className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800 cursor-pointer"
                >
                  {showConfirmPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              }
            />
          </div>

          <div className="space-y-3 pt-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isSubmitting || isGoogleSubmitting || !firebaseReady}
              className="w-full"
            >
              {isSubmitting ? 'Creating Account…' : 'Create Citizen Account'}
            </Button>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-[#E2E8F0]" />
              <span className="mx-3 shrink-0 text-xs font-medium uppercase tracking-wider text-[#64748B]">
                or
              </span>
              <div className="flex-grow border-t border-[#E2E8F0]" />
            </div>

            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={isSubmitting || isGoogleSubmitting || !firebaseReady}
              onClick={handleGoogleSignIn}
              className="w-full"
            >
              <GoogleIcon className="h-4 w-4" />
              <span>
                {isGoogleSubmitting ? 'Connecting with Google…' : 'Continue with Google'}
              </span>
            </Button>
          </div>
        </form>

        <div className="border-t border-[#E2E8F0] pt-5 text-sm text-[#64748B] flex flex-wrap items-center justify-between gap-2">
          <span>Already have an account?</span>
          <Link
            to="/login"
            className="font-semibold text-[#101B2D] hover:text-[#17263D] underline underline-offset-4"
          >
            Sign in to your account
          </Link>
        </div>
      </div>
    </AuthLayout>
  )
}
