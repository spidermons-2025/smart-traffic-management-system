/**
 * Form validation helpers for login, citizen registration, password reset,
 * vehicle registration/editing, violation types, and manual violation reporting.
 */

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const PHONE_REGEX = /^[+\d\s()-]{8,18}$/
const STANDARD_INDIAN_REG_REGEX = /^[A-Z]{2}\d{1,2}[A-Z]{0,3}\d{1,4}$/
const BHARAT_SERIES_REG_REGEX = /^\d{2}BH\d{4}[A-Z]{1,2}$/
const ALLOWED_VEHICLE_TYPES = ['Motorcycle', 'Scooter', 'Car', 'Bus', 'Truck', 'Other']
const ALLOWED_FUEL_TYPES = ['Petrol', 'Diesel', 'Electric', 'CNG', 'Hybrid', 'Other']

export function validateEmail(email) {
  const value = (email || '').trim()
  if (!value) return 'Email address is required.'
  if (!EMAIL_REGEX.test(value)) return 'Enter a valid email address (e.g., citizen@example.gov).'
  return ''
}

export function validateLoginPassword(password) {
  if (!password) return 'Password is required.'
  if (password.length < 6) return 'Password must be at least 6 characters.'
  return ''
}

export function validateFullName(fullName) {
  const value = (fullName || '').trim()
  if (!value) return 'Full name is required.'
  if (value.length < 3) return 'Full name must be at least 3 characters.'
  if (value.length > 80) return 'Full name must be 80 characters or fewer.'
  return ''
}

export function validatePhoneNumber(phone) {
  const value = (phone || '').trim()
  if (!value) return 'Phone number is required.'
  const digits = value.replace(/\D/g, '')
  if (!PHONE_REGEX.test(value) || digits.length < 10 || digits.length > 15) {
    return 'Enter a valid 10 to 15 digit phone number.'
  }
  return ''
}

export function validateRegistrationPassword(password) {
  if (!password) return 'Password is required.'
  if (password.length < 8) return 'Password must be at least 8 characters.'
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must include at least one letter and one number.'
  }
  return ''
}

export function validateConfirmPassword(password, confirmPassword) {
  if (!confirmPassword) return 'Please confirm your password.'
  if (password !== confirmPassword) return 'Passwords do not match.'
  return ''
}

export function validateLoginForm({ email, password }) {
  const errors = {}
  const emailError = validateEmail(email)
  const passwordError = validateLoginPassword(password)

  if (emailError) errors.email = emailError
  if (passwordError) errors.password = passwordError

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  }
}

export function validateRegistrationForm({
  fullName,
  email,
  phone,
  password,
  confirmPassword,
}) {
  const errors = {}
  const nameError = validateFullName(fullName)
  const emailError = validateEmail(email)
  const phoneError = validatePhoneNumber(phone)
  const passwordError = validateRegistrationPassword(password)
  const confirmError = validateConfirmPassword(password, confirmPassword)

  if (nameError) errors.fullName = nameError
  if (emailError) errors.email = emailError
  if (phoneError) errors.phone = phoneError
  if (passwordError) errors.password = passwordError
  if (confirmError) errors.confirmPassword = confirmError

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  }
}

/**
 * Strips spaces and hyphens and uppercases a vehicle registration number
 * for duplicate checks and normalized lookups.
 */
export function normalizeRegistrationNumber(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/[\s-]+/g, '')
}

/**
 * Produces a clean uppercase display string while collapsing extra spaces/hyphens.
 */
export function formatRegistrationNumber(value) {
  return String(value || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
}

export function validateRegistrationNumber(value) {
  const raw = String(value || '').trim()
  if (!raw) return 'Registration number is required.'
  if (/[^A-Za-z0-9\s-]/.test(raw)) {
    return 'Registration number may only contain letters, numbers, spaces, and hyphens.'
  }

  const normalized = normalizeRegistrationNumber(raw)
  if (normalized.length < 6 || normalized.length > 12) {
    return 'Enter a valid vehicle registration number (e.g., MH-12-AB-1234 or 22-BH-1234-AA).'
  }

  const isSupported =
    STANDARD_INDIAN_REG_REGEX.test(normalized) ||
    BHARAT_SERIES_REG_REGEX.test(normalized)

  if (!isSupported) {
    return 'Enter a valid registration format (e.g., MH-12-AB-1234, DL-04-C-1234, KA-05-1234, or 22-BH-1234-AA).'
  }

  return ''
}

export function validateVehicleForm({
  registrationNumber,
  vehicleType,
  manufacturer,
  model,
  color,
  fuelType,
  registrationDate,
}) {
  const errors = {}

  const regError = validateRegistrationNumber(registrationNumber)
  if (regError) errors.registrationNumber = regError

  if (!ALLOWED_VEHICLE_TYPES.includes(vehicleType)) {
    errors.vehicleType = 'Select a valid vehicle type.'
  }

  const cleanManufacturer = String(manufacturer || '').trim()
  if (!cleanManufacturer) {
    errors.manufacturer = 'Manufacturer is required.'
  } else if (cleanManufacturer.length < 2 || cleanManufacturer.length > 50) {
    errors.manufacturer = 'Manufacturer must be 2 to 50 characters.'
  }

  const cleanModel = String(model || '').trim()
  if (!cleanModel) {
    errors.model = 'Model is required.'
  } else if (cleanModel.length > 60) {
    errors.model = 'Model must be 60 characters or fewer.'
  }

  const cleanColor = String(color || '').trim()
  if (!cleanColor) {
    errors.color = 'Vehicle color is required.'
  } else if (cleanColor.length < 2 || cleanColor.length > 30) {
    errors.color = 'Color must be 2 to 30 characters.'
  }

  if (!ALLOWED_FUEL_TYPES.includes(fuelType)) {
    errors.fuelType = 'Select a valid fuel type.'
  }

  const dateValue = String(registrationDate || '').trim()
  if (!dateValue) {
    errors.registrationDate = 'Registration date is required.'
  } else if (!/^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    errors.registrationDate = 'Enter a valid registration date.'
  } else {
    const parsed = new Date(`${dateValue}T00:00:00Z`)
    const minDate = new Date('1980-01-01T00:00:00Z')
    const maxDate = new Date('2027-12-31T00:00:00Z')
    if (Number.isNaN(parsed.getTime()) || parsed < minDate || parsed > maxDate) {
      errors.registrationDate = 'Registration date must be between 1980 and 2027.'
    }
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  }
}

export function validateViolationTypeForm({
  name,
  description,
  vehicleCategory,
  defaultFineAmount,
  severity,
}) {
  const errors = {}

  const cleanName = String(name || '').trim()
  if (!cleanName) {
    errors.name = 'Violation name is required.'
  } else if (cleanName.length < 3 || cleanName.length > 60) {
    errors.name = 'Violation name must be 3 to 60 characters.'
  }

  const cleanDesc = String(description || '').trim()
  if (!cleanDesc) {
    errors.description = 'Description is required.'
  } else if (cleanDesc.length < 10) {
    errors.description = 'Description must be at least 10 characters.'
  }

  if (!vehicleCategory) {
    errors.vehicleCategory = 'Select a vehicle category.'
  }

  const fineNum = Number(defaultFineAmount)
  if (!Number.isFinite(fineNum) || fineNum < 50 || fineNum > 50000) {
    errors.defaultFineAmount = 'Enter a valid demonstration fine amount (₹50 – ₹50,000).'
  }

  if (!['Low', 'Medium', 'High', 'Critical'].includes(severity)) {
    errors.severity = 'Select a severity level.'
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  }
}

export function validateManualViolationForm({
  vehicleId,
  violationTypeId,
  violationDate,
  violationTime,
  location,
  latitude,
  longitude,
  description,
  evidenceType,
}) {
  const errors = {}

  if (!vehicleId) {
    errors.vehicleId = 'Select an existing Verified vehicle.'
  }
  if (!violationTypeId) {
    errors.violationTypeId = 'Select an active violation category.'
  }
  if (!violationDate || !/^\d{4}-\d{2}-\d{2}$/.test(violationDate)) {
    errors.violationDate = 'Enter a valid violation date.'
  }
  if (!violationTime || !/^\d{2}:\d{2}$/.test(violationTime)) {
    errors.violationTime = 'Enter a valid violation time.'
  }

  const cleanLocation = String(location || '').trim()
  if (!cleanLocation) {
    errors.location = 'Location / intersection is required.'
  } else if (cleanLocation.length < 3) {
    errors.location = 'Location must be at least 3 characters.'
  }

  const hasLat = latitude !== '' && latitude !== null && latitude !== undefined
  const hasLng = longitude !== '' && longitude !== null && longitude !== undefined
  if (hasLat !== hasLng) {
    errors.latitude = 'Provide both latitude and longitude together, or leave both blank.'
    errors.longitude = 'Provide both latitude and longitude together, or leave both blank.'
  } else if (hasLat && hasLng) {
    const latNum = Number(latitude)
    const lngNum = Number(longitude)
    if (!Number.isFinite(latNum) || latNum < -90 || latNum > 90) {
      errors.latitude = 'Latitude must be a valid number between -90 and 90.'
    }
    if (!Number.isFinite(lngNum) || lngNum < -180 || lngNum > 180) {
      errors.longitude = 'Longitude must be a valid number between -180 and 180.'
    }
  }

  const cleanDescription = String(description || '').trim()
  if (!cleanDescription) {
    errors.description = 'Violation description is required.'
  } else if (cleanDescription.length < 10) {
    errors.description = 'Provide at least 10 characters describing the observed violation.'
  }

  if (!evidenceType) {
    errors.evidenceType = 'Select an evidence type.'
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  }
}

export function validateChallanCancellationReason(reason) {
  const clean = String(reason || '').trim()
  if (!clean) {
    return 'A mandatory cancellation reason is required.'
  }
  if (clean.length < 5) {
    return 'Cancellation reason must be at least 5 characters.'
  }
  if (clean.length > 300) {
    return 'Cancellation reason must be 300 characters or fewer.'
  }
  return ''
}

export function validateDemoPaymentRequest({
  challanId,
  paymentMethod,
  amount,
  allowedMethods = ['UPI Demo', 'Card Demo', 'Net Banking Demo'],
}) {
  const errors = {}
  if (!challanId) {
    errors.challanId = 'Select a Pending Payment E-Challan.'
  }
  if (!allowedMethods.includes(paymentMethod)) {
    errors.paymentMethod = 'Select a valid demonstration payment method.'
  }
  const numericAmount = Number(amount)
  if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
    errors.amount = 'Payment amount must be a positive number matching the challan.'
  }
  return {
    isValid: Object.keys(errors).length === 0,
    errors,
  }
}
