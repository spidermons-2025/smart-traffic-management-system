import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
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
import { Alert } from '../components/ui/Alert'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { InputField } from '../components/ui/InputField'
import { useAuth } from '../context/useAuth'
import { AuthLayout } from '../layouts/AuthLayout'
import { authService } from '../services/authService'
import { validateRegistrationForm } from '../utils/validation'

const REGISTER_SIDEBAR_HIGHLIGHTS = [
  {
    title: 'Citizen Accounts Only',
    detail:
      'Public registration is strictly scoped to Citizen accounts for viewing notices and future fine settlement.',
  },
  {
    title: 'Restricted Admin & Officer Provisioning',
    detail:
      'Traffic Officer and Administrator credentials are never self-registered publicly; they will be issued through an authorized administrative workflow in a future phase.',
  },
]

/**
 * Citizen Registration Page with client-side validation, clear field feedback,
 * password visibility toggles, and simulated account persistence.
 */
export function RegisterPage() {
  const { isAuthenticated, isFirebaseMode, dashboardPath } = useAuth()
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
      title: isFirebaseMode
        ? 'Citizen Account Created'
        : 'Simulated Citizen Registration Complete',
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

  return (
    <AuthLayout
      sidebarTitle="Citizen Account Registration"
      sidebarDescription="Create a demonstration Citizen profile to test validation and onboarding workflows."
      highlights={REGISTER_SIDEBAR_HIGHLIGHTS}
    >
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-5">
          <div>
            <h2 className="text-xl font-semibold text-[#101B2D]">
              Create Citizen Account
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              {isFirebaseMode
                ? 'Register a real Citizen account via Firebase Authentication and Cloud Firestore.'
                : 'Complete the details below to register as a Citizen in the demo environment.'}
            </p>
          </div>
          <Badge variant="navy">
            {isFirebaseMode ? 'Firebase Auth • Citizen Only' : 'Citizen Role Only'}
          </Badge>
        </div>

        {/* Explicit role restriction notice */}
        <div className="flex items-start gap-3 rounded-md border border-slate-200 bg-[#F5F7FA] px-4 py-3 text-xs leading-relaxed text-slate-700">
          <ShieldAlert className="h-4 w-4 shrink-0 text-[#101B2D] mt-0.5" aria-hidden="true" />
          <p>
            <span className="font-semibold text-[#101B2D]">Role Governance Policy:</span>{' '}
            Public self-registration is permitted for <strong>Citizen</strong> accounts only.
            Administrator and Traffic Officer roles are provisioned exclusively through an
            authorized institutional process in a future phase.
          </p>
        </div>

        {submitFeedback && (
          <Alert variant={submitFeedback.type} title={submitFeedback.title}>
            <p>{submitFeedback.message}</p>
            {submitFeedback.registeredUser && (
              <div className="mt-3">
                <Button to="/login" variant="primary" size="sm">
                  Proceed to Login
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              </div>
            )}
          </Alert>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-4">
          <InputField
            id="register-full-name"
            name="fullName"
            type="text"
            label="Full Name"
            placeholder="e.g., Ananya Sharma"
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

          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isSubmitting}
              className="w-full"
            >
              {isSubmitting
                ? 'Creating Simulated Account...'
                : 'Register Citizen Account (Simulation)'}
            </Button>
          </div>
        </form>

        <div className="border-t border-slate-200 pt-5 text-sm text-slate-600 flex flex-wrap items-center justify-between gap-2">
          <span>Already registered in this demo?</span>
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
