import { useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, Lock, Mail, Phone, User, X } from 'lucide-react'
import { authService } from '../../services/authService'
import { validateEmail, validateRegistrationForm } from '../../utils/validation'
import appIcon from '../../assets/app-icon.jpg'

/**
 * Dark glassmorphic Forgot Password dialog wired to Firebase sendPasswordResetEmail.
 */
export function ForgotPassword3DModal({
  initialEmail = '',
  firebaseReady,
  onClose,
}) {
  const [resetEmail, setResetEmail] = useState(initialEmail)
  const [resetError, setResetError] = useState('')
  const [resetStatus, setResetStatus] = useState(null)
  const [isResetting, setIsResetting] = useState(false)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleSubmit = async (event) => {
    event.preventDefault()
    setResetStatus(null)
    const err = validateEmail(resetEmail)
    if (err) {
      setResetError(err)
      return
    }

    setResetError('')
    setIsResetting(true)
    const response = await authService.requestPasswordReset(resetEmail)
    setIsResetting(false)
    setResetStatus({
      success: Boolean(response.success),
      message: response.success
        ? response.message
        : response.error || 'Password reset request could not be completed.',
    })
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="forgot-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#061A3A]/75 p-4 backdrop-blur-sm st-animate-modal"
    >
      <div className="clay-dark-card flex w-full max-w-md flex-col gap-4 !rounded-[24px] p-6 sm:p-8">
        <header className="flex items-start justify-between gap-4">
          <div className="space-y-1">
            <h3 id="forgot-modal-title" className="text-[22px] font-semibold text-white">
              Reset Your Password
            </h3>
            <p className="text-[13px] leading-[18px] text-[#BBC7DE]">
              Enter your registered email address to receive Firebase password reset instructions.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close password reset dialog"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-[#BBC7DE] transition-colors duration-150 hover:bg-[#1D3145] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {resetStatus && (
          <div
            role="status"
            className={`flex items-start gap-2.5 rounded-md border p-3 text-[13px] text-white ${
              resetStatus.success
                ? 'border-[#0F9F91]/40 bg-[#0B1728]/80'
                : 'border-[#FF8985]/40 bg-[#0B1728]/90'
            }`}
          >
            {resetStatus.success ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF8985]" aria-hidden="true" />
            )}
            <span className="flex-1">{resetStatus.message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold tracking-wide text-[#BBC7DE]">
              Registered Email Address
            </span>
            <div className="relative flex items-center">
              <Mail
                className="pointer-events-none absolute left-3 h-4 w-4 text-[#38BDF8]"
                aria-hidden="true"
              />
              <input
                id="reset-email-input"
                type="email"
                required
                placeholder="Enter your registered email"
                value={resetEmail}
                onChange={(e) => {
                  setResetEmail(e.target.value)
                  if (resetError) setResetError('')
                }}
                aria-invalid={resetError ? 'true' : undefined}
                className={`w-full rounded-md border bg-[#0B1728]/70 py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-[#BBC7DE]/65 focus:border-[#38BDF8] focus:outline-none focus:ring-2 focus:ring-[#38BDF8]/25 transition-colors duration-150 ${
                  resetError ? 'border-[#FF8985]' : 'border-[#3C475A]/60'
                }`}
              />
            </div>
            {resetError && (
              <span role="alert" className="text-[13px] text-[#FF8985]">
                {resetError}
              </span>
            )}
          </label>

          <div className="flex flex-col gap-2 pt-1 sm:flex-row-reverse">
            <button
              type="submit"
              disabled={isResetting || !firebaseReady}
              className="clay-btn-electric inline-flex w-full sm:flex-1 items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold transition-transform duration-150 hover:-translate-y-0.5 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer"
            >
              {isResetting ? 'Sending...' : 'Send Reset Instructions'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="clay-dark-inset inline-flex w-full sm:w-auto items-center justify-center rounded-xl border border-[#087BFF]/35 px-4 py-2.5 text-sm font-semibold text-[#F4F8FF] transition-colors duration-150 hover:border-[#00E5FF]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

/**
 * Dark glassmorphic Citizen Account Registration dialog wired strictly to
 * Firebase Auth createUserWithEmailAndPassword + Firestore role='citizen'.
 */
export function CitizenRegister3DModal({ firebaseReady, onClose, onRegistered }) {
  const [formValues, setFormValues] = useState({
    fullName: '',
    email: '',
    phone: '',
    password: '',
    confirmPassword: '',
  })
  const [fieldErrors, setFieldErrors] = useState({})
  const [statusBanner, setStatusBanner] = useState(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const onKeyDown = (event) => {
      if (event.key === 'Escape') onCloseRef.current?.()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  const updateField = (field) => (event) => {
    setFormValues((prev) => ({ ...prev, [field]: event.target.value }))
    if (fieldErrors[field]) {
      setFieldErrors((prev) => ({ ...prev, [field]: '' }))
    }
    if (statusBanner) setStatusBanner(null)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    setStatusBanner(null)

    const validation = validateRegistrationForm(formValues)
    if (!validation.isValid) {
      setFieldErrors(validation.errors)
      return
    }

    setIsSubmitting(true)
    const response = await authService.registerCitizen(formValues)
    setIsSubmitting(false)

    if (!response.success) {
      setStatusBanner({
        success: false,
        message: response.error || 'Registration could not be completed.',
      })
      return
    }

    const registeredEmail = formValues.email.trim().toLowerCase()
    setStatusBanner({
      success: true,
      message:
        response.message || 'Citizen account created successfully. You may now sign in.',
    })
    setFormValues({
      fullName: '',
      email: '',
      phone: '',
      password: '',
      confirmPassword: '',
    })
    setFieldErrors({})
    onRegistered?.(registeredEmail, response.message)
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="register-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#061A3A]/75 p-4 backdrop-blur-sm st-animate-modal"
    >
      <div className="clay-dark-card my-auto flex w-full max-w-md flex-col gap-4 !rounded-[24px] p-6 sm:p-8">
        <header className="flex items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <img
              src={appIcon}
              alt="SmartTraffic App Icon"
              className="h-11 w-11 shrink-0 rounded-xl border border-[#00E5FF]/40 object-cover shadow-md"
            />
            <div className="space-y-1">
              <h3 id="register-modal-title" className="text-[22px] font-semibold text-white">
                Create Citizen Account
              </h3>
              <p className="text-[13px] leading-[18px] text-[#BBC7DE]">
                Register your Citizen profile for vehicle verification and E-Challan portal access.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close citizen registration dialog"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded text-[#BBC7DE] transition-colors duration-150 hover:bg-[#1D3145] hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#38BDF8] cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </header>

        {statusBanner && (
          <div
            role="status"
            className={`flex items-start gap-2.5 rounded-md border p-3 text-[13px] text-white ${
              statusBanner.success
                ? 'border-[#0F9F91]/40 bg-[#0B1728]/80'
                : 'border-[#FF8985]/40 bg-[#0B1728]/90'
            }`}
          >
            {statusBanner.success ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#38BDF8]" aria-hidden="true" />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF8985]" aria-hidden="true" />
            )}
            <span className="flex-1">{statusBanner.message}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-3.5">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold tracking-wide text-[#BBC7DE]">
              Full Name
            </span>
            <div className="relative flex items-center">
              <User
                className="pointer-events-none absolute left-3 h-4 w-4 text-[#38BDF8]"
                aria-hidden="true"
              />
              <input
                id="reg-name-input"
                type="text"
                required
                placeholder="Enter your full name"
                value={formValues.fullName}
                onChange={updateField('fullName')}
                aria-invalid={fieldErrors.fullName ? 'true' : undefined}
                className={`clay-dark-inset w-full border py-2.5 pl-10 pr-4 text-sm text-[#F4F8FF] placeholder:text-[#9BB5E0]/65 focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/25 transition-colors duration-150 ${
                  fieldErrors.fullName ? 'border-[#FF8985]' : 'border-[#087BFF]/30'
                }`}
              />
            </div>
            {fieldErrors.fullName && (
              <span role="alert" className="text-[12px] text-[#FF8985]">
                {fieldErrors.fullName}
              </span>
            )}
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold tracking-wide text-[#BBC7DE]">
              Email Address
            </span>
            <div className="relative flex items-center">
              <Mail
                className="pointer-events-none absolute left-3 h-4 w-4 text-[#38BDF8]"
                aria-hidden="true"
              />
              <input
                id="reg-email-input"
                type="email"
                inputMode="email"
                required
                placeholder="Enter your email address"
                value={formValues.email}
                onChange={updateField('email')}
                aria-invalid={fieldErrors.email ? 'true' : undefined}
                className={`clay-dark-inset w-full border py-2.5 pl-10 pr-4 text-sm text-[#F4F8FF] placeholder:text-[#9BB5E0]/65 focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/25 transition-colors duration-150 ${
                  fieldErrors.email ? 'border-[#FF8985]' : 'border-[#087BFF]/30'
                }`}
              />
            </div>
            {fieldErrors.email && (
              <span role="alert" className="text-[12px] text-[#FF8985]">
                {fieldErrors.email}
              </span>
            )}
          </label>

          <label className="flex flex-col gap-1">
            <span className="text-xs font-semibold tracking-wide text-[#BBC7DE]">
              Phone Number
            </span>
            <div className="relative flex items-center">
              <Phone
                className="pointer-events-none absolute left-3 h-4 w-4 text-[#38BDF8]"
                aria-hidden="true"
              />
              <input
                id="reg-phone-input"
                type="tel"
                inputMode="tel"
                required
                placeholder="10 to 15 digit phone number"
                value={formValues.phone}
                onChange={updateField('phone')}
                aria-invalid={fieldErrors.phone ? 'true' : undefined}
                className={`clay-dark-inset w-full border py-2.5 pl-10 pr-4 text-sm text-[#F4F8FF] placeholder:text-[#9BB5E0]/65 focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/25 transition-colors duration-150 ${
                  fieldErrors.phone ? 'border-[#FF8985]' : 'border-[#087BFF]/30'
                }`}
              />
            </div>
            {fieldErrors.phone && (
              <span role="alert" className="text-[12px] text-[#FF8985]">
                {fieldErrors.phone}
              </span>
            )}
          </label>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold tracking-wide text-[#BBC7DE]">
                Create Password
              </span>
              <div className="relative flex items-center">
                <Lock
                  className="pointer-events-none absolute left-3 h-4 w-4 text-[#38BDF8]"
                  aria-hidden="true"
                />
                <input
                  id="reg-password-input"
                  type="password"
                  autoComplete="new-password"
                  required
                  placeholder="Min 8 chars + digit"
                  value={formValues.password}
                  onChange={updateField('password')}
                  aria-invalid={fieldErrors.password ? 'true' : undefined}
                  className={`clay-dark-inset w-full border py-2.5 pl-9 pr-3 text-sm text-[#F4F8FF] placeholder:text-[#9BB5E0]/65 focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/25 transition-colors duration-150 ${
                    fieldErrors.password ? 'border-[#FF8985]' : 'border-[#087BFF]/30'
                  }`}
                />
              </div>
              {fieldErrors.password && (
                <span role="alert" className="text-[12px] text-[#FF8985]">
                  {fieldErrors.password}
                </span>
              )}
            </label>

            <label className="flex flex-col gap-1">
              <span className="text-xs font-semibold tracking-wide text-[#BBC7DE]">
                Confirm Password
              </span>
              <div className="relative flex items-center">
                <Lock
                  className="pointer-events-none absolute left-3 h-4 w-4 text-[#38BDF8]"
                  aria-hidden="true"
                />
                <input
                  id="reg-confirm-input"
                  type="password"
                  autoComplete="new-password"
                  required
                  placeholder="Repeat password"
                  value={formValues.confirmPassword}
                  onChange={updateField('confirmPassword')}
                  aria-invalid={fieldErrors.confirmPassword ? 'true' : undefined}
                  className={`clay-dark-inset w-full border py-2.5 pl-9 pr-3 text-sm text-[#F4F8FF] placeholder:text-[#9BB5E0]/65 focus:border-[#00E5FF] focus:outline-none focus:ring-2 focus:ring-[#00E5FF]/25 transition-colors duration-150 ${
                    fieldErrors.confirmPassword ? 'border-[#FF8985]' : 'border-[#087BFF]/30'
                  }`}
                />
              </div>
              {fieldErrors.confirmPassword && (
                <span role="alert" className="text-[12px] text-[#FF8985]">
                  {fieldErrors.confirmPassword}
                </span>
              )}
            </label>
          </div>

          <div className="flex flex-col gap-2 pt-2 sm:flex-row-reverse">
            <button
              type="submit"
              disabled={isSubmitting || !firebaseReady}
              className="clay-btn-electric inline-flex w-full sm:flex-1 items-center justify-center gap-2 rounded-xl px-6 py-2.5 text-sm font-bold transition-transform duration-150 hover:-translate-y-0.5 disabled:opacity-60 disabled:cursor-not-allowed disabled:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer"
            >
              {isSubmitting ? 'Creating Account...' : 'Create Account'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="clay-dark-inset inline-flex w-full sm:w-auto items-center justify-center rounded-xl border border-[#087BFF]/35 px-4 py-2.5 text-sm font-semibold text-[#F4F8FF] transition-colors duration-150 hover:border-[#00E5FF]/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#00E5FF] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
