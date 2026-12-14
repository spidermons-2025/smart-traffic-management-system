/**
 * Categorized application error mapping.
 * Translates Firebase, Firestore, network, configuration, and schema errors into
 * user-safe, actionable messages without exposing internal stack traces or sensitive metadata.
 */

export const ERROR_CATEGORIES = {
  PERMISSION_DENIED: 'permission-denied',
  FIREBASE_CONFIG: 'firebase-config',
  NETWORK: 'network',
  MISSING_DATA: 'missing-data',
  MISSING_COLLECTION: 'missing-collection',
  INVALID_DATA: 'invalid-data',
  UNEXPECTED: 'unexpected',
}

export function classifyAppError(err, fallbackContext = 'requested records') {
  const code = String(err?.code || '').toLowerCase()
  const rawMessage = String(err?.message || '').toLowerCase()

  if (
    code.includes('permission-denied') ||
    rawMessage.includes('missing or insufficient permissions') ||
    rawMessage.includes('unauthorized') ||
    rawMessage.includes('role access')
  ) {
    return {
      category: ERROR_CATEGORIES.PERMISSION_DENIED,
      title: 'Access Restricted',
      message:
        'You do not have permission to view or update these records. Verify your signed-in account role or contact your system administrator.',
      retryable: true,
    }
  }

  if (
    rawMessage.includes('firebase configuration') ||
    rawMessage.includes('api-key-not-valid') ||
    code.includes('invalid-api-key') ||
    rawMessage.includes('missing firebase') ||
    rawMessage.includes('projectid')
  ) {
    return {
      category: ERROR_CATEGORIES.FIREBASE_CONFIG,
      title: 'Firebase Service Configuration Required',
      message:
        'Cloud services could not initialize due to missing or incomplete client environment configuration. Please check project configuration settings.',
      retryable: false,
    }
  }

  if (
    code.includes('unavailable') ||
    code.includes('network-request-failed') ||
    code.includes('deadline-exceeded') ||
    rawMessage.includes('network') ||
    rawMessage.includes('failed to fetch') ||
    rawMessage.includes('offline')
  ) {
    return {
      category: ERROR_CATEGORIES.NETWORK,
      title: 'Connection Interrupted',
      message: `Unable to reach the service while loading ${fallbackContext}. Check your network connection and try again.`,
      retryable: true,
    }
  }

  if (
    code.includes('failed-precondition') &&
    rawMessage.includes('index')
  ) {
    return {
      category: ERROR_CATEGORIES.MISSING_COLLECTION,
      title: 'Database Index Pending',
      message:
        'A required Cloud Firestore query index is not deployed yet or is still building. Please retry shortly.',
      retryable: true,
    }
  }

  if (
    code.includes('not-found') ||
    rawMessage.includes('collection') ||
    rawMessage.includes('no matching index')
  ) {
    return {
      category: ERROR_CATEGORIES.MISSING_COLLECTION,
      title: 'Requested Data Source Unavailable',
      message: `The ${fallbackContext} store could not be found or has not been initialized yet.`,
      retryable: true,
    }
  }

  if (
    rawMessage.includes('no records') ||
    rawMessage.includes('profile not found') ||
    rawMessage.includes('empty dataset')
  ) {
    return {
      category: ERROR_CATEGORIES.MISSING_DATA,
      title: 'Record Not Available',
      message: `The requested ${fallbackContext} could not be located for your account.`,
      retryable: true,
    }
  }

  if (
    err instanceof TypeError ||
    err instanceof ReferenceError ||
    err instanceof SyntaxError ||
    rawMessage.includes('invalid data') ||
    rawMessage.includes('malformed') ||
    rawMessage.includes('corrupt')
  ) {
    return {
      category: ERROR_CATEGORIES.INVALID_DATA,
      title: 'Data Format Issue',
      message: `Some ${fallbackContext} could not be parsed cleanly. Retry loading or reset the local demonstration state if you are in Mock mode.`,
      retryable: true,
    }
  }

  return {
    category: ERROR_CATEGORIES.UNEXPECTED,
    title: 'Unable to Load Workspace',
    message: `An unexpected application error occurred while loading ${fallbackContext}. Please retry.`,
    retryable: true,
  }
}

export function formatAppErrorMessage(err, fallbackContext = 'requested records') {
  return classifyAppError(err, fallbackContext).message
}
