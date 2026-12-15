import { verifyAnprStaffToken } from './_firebaseAdmin.js'

export const PLATE_RECOGNIZER_URL = 'https://api.platerecognizer.com/v1/plate-reader/'
export const MAX_ANPR_IMAGE_BYTES = 3 * 1024 * 1024 // 3 MB safe limit for Vercel + Snapshot API
export const ALLOWED_ANPR_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
])

const VALID_REGION_RE = /^[a-z]{2}(?:-[a-z0-9]{1,6})?$/i

export function sanitizeUploadFilename(name = 'vehicle-plate.jpg') {
  const cleaned = String(name || 'vehicle-plate.jpg').replace(/[^a-zA-Z0-9._-]/g, '_')
  return cleaned.slice(0, 80) || 'vehicle-plate.jpg'
}

export function normalizeRegionParam(region) {
  const trimmed = String(region || '').trim().toLowerCase()
  if (!trimmed || trimmed === 'auto') return ''
  return VALID_REGION_RE.test(trimmed) ? trimmed : ''
}

export function normalizePlateRecognizerResponse(payload) {
  const results = Array.isArray(payload?.results) ? payload.results : []
  if (results.length === 0) {
    return {
      success: false,
      code: 'NO_PLATE_DETECTED',
      plate: '',
      confidence: null,
      error:
        'No number plate was detected in this image. Upload a clearer front/rear image or enter the plate manually.',
      processingTimeMs:
        typeof payload?.processing_time === 'number' ? payload.processing_time : null,
    }
  }

  const top = results[0] || {}
  const normalizedPlate = String(top.plate || '')
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')

  if (!normalizedPlate) {
    return {
      success: false,
      code: 'NO_PLATE_DETECTED',
      plate: '',
      confidence: null,
      error: 'Plate Recognizer returned an empty plate string. Enter the plate manually.',
    }
  }

  const v = top.vehicle || null
  const makeModelArr = v?.props?.make_model || v?.make_model || []
  const topMakeModel = Array.isArray(makeModelArr) ? makeModelArr[0] : null
  const makeArr = v?.make || []
  const modelArr = v?.model || []
  const colorArr = v?.props?.color || v?.color || []
  const orientationRaw =
    v?.props?.orientation?.[0]?.orientation ||
    (typeof v?.orientation === 'string'
      ? v.orientation
      : v?.orientation?.[0]?.orientation) ||
    (Array.isArray(top.orientation) ? top.orientation[0]?.orientation : null)

  const candidates = Array.isArray(top.candidates)
    ? top.candidates
        .slice(0, 4)
        .map((c) => ({
          plate: String(c?.plate || '')
            .toUpperCase()
            .replace(/[^A-Z0-9-]/g, ''),
          score: typeof c?.score === 'number' ? c.score : null,
        }))
        .filter((c) => Boolean(c.plate))
    : []

  return {
    success: true,
    plate: normalizedPlate,
    confidence: typeof top.score === 'number' ? top.score : null,
    detectionScore: typeof top.dscore === 'number' ? top.dscore : null,
    region: top.region?.code
      ? {
          code: String(top.region.code).toUpperCase(),
          score: typeof top.region.score === 'number' ? top.region.score : null,
        }
      : null,
    vehicle: v
      ? {
          type: v.type || null,
          score: typeof v.score === 'number' ? v.score : null,
          make: topMakeModel?.make || makeArr?.[0]?.make || null,
          model: topMakeModel?.model || modelArr?.[0]?.model || null,
          color: colorArr?.[0]?.color || null,
          orientation: orientationRaw || null,
        }
      : null,
    candidates,
    processingTimeMs:
      typeof payload?.processing_time === 'number' ? payload.processing_time : null,
  }
}

export async function forwardToPlateRecognizer({
  fileBuffer,
  fileName,
  mimeType,
  regions = '',
  apiToken,
  fetchImpl = fetch,
}) {
  const cleanToken = String(apiToken || '').trim()
  if (!cleanToken) {
    return {
      status: 503,
      body: {
        success: false,
        code: 'ANPR_NOT_CONFIGURED',
        error:
          'Plate Recognizer API token is not configured on the server (set PLATE_RECOGNIZER_API_TOKEN).',
      },
    }
  }

  if (!fileBuffer || fileBuffer.byteLength === 0) {
    return {
      status: 400,
      body: {
        success: false,
        code: 'EMPTY_FILE',
        error: 'No image file was received for license plate recognition.',
      },
    }
  }

  if (fileBuffer.byteLength > MAX_ANPR_IMAGE_BYTES) {
    return {
      status: 413,
      body: {
        success: false,
        code: 'FILE_TOO_LARGE',
        error: 'Uploaded image exceeds the 3 MB ANPR snapshot limit.',
      },
    }
  }

  const normalizedMime = String(mimeType || '').toLowerCase()
  if (!ALLOWED_ANPR_MIME_TYPES.has(normalizedMime)) {
    return {
      status: 415,
      body: {
        success: false,
        code: 'UNSUPPORTED_MEDIA_TYPE',
        error: 'Only JPG, PNG, and WEBP vehicle images are supported for ANPR.',
      },
    }
  }

  const formData = new FormData()
  const blob = new Blob([fileBuffer], { type: normalizedMime })
  formData.append('upload', blob, sanitizeUploadFilename(fileName))
  const cleanRegion = normalizeRegionParam(regions)
  if (cleanRegion) {
    formData.append('regions', cleanRegion)
  }

  const upstream = await fetchImpl(PLATE_RECOGNIZER_URL, {
    method: 'POST',
    headers: {
      Authorization: `Token ${cleanToken}`,
    },
    body: formData,
    signal: AbortSignal.timeout(15000),
  })

  if (!upstream.ok) {
    let upstreamDetail = ''
    try {
      const errJson = await upstream.json()
      upstreamDetail = errJson?.detail || errJson?.error || ''
    } catch {
      upstreamDetail = ''
    }
    const friendly =
      upstream.status === 401 || upstream.status === 403
        ? 'Plate Recognizer authentication failed. Verify PLATE_RECOGNIZER_API_TOKEN on the server.'
        : upstream.status === 429
          ? 'Plate Recognizer Snapshot API rate limit or monthly quota reached.'
          : `Plate Recognizer API returned HTTP ${upstream.status}${upstreamDetail ? `: ${upstreamDetail}` : '.'}`

    return {
      status: upstream.status >= 400 && upstream.status < 500 ? upstream.status : 502,
      body: {
        success: false,
        code: 'UPSTREAM_ERROR',
        error: friendly,
      },
    }
  }

  const data = await upstream.json()
  const normalized = normalizePlateRecognizerResponse(data)
  return {
    status: 200,
    body: normalized,
  }
}

function sendJson(res, statusCode, payload) {
  res.statusCode = statusCode
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(payload))
}

async function readUploadFromRequest(req) {
  const contentType = String(req.headers?.['content-type'] || '').toLowerCase()
  const isMultipart = contentType.includes('multipart/form-data')
  const isJson = contentType.includes('application/json')
  if (!isMultipart && !isJson) {
    return { error: 'Unsupported Content-Type. Send multipart/form-data with field "upload".' }
  }

  // Reject oversized bodies before parsing multipart data into memory.
  const maxRequestBytes = isMultipart
    ? MAX_ANPR_IMAGE_BYTES + 256 * 1024
    : Math.ceil(MAX_ANPR_IMAGE_BYTES * 1.5)
  const declaredLength = Number(req.headers?.['content-length'] || 0)
  if (declaredLength > maxRequestBytes) {
    return { error: 'Upload request exceeds the allowed size limit.', status: 413 }
  }

  const chunks = []
  let total = 0
  for await (const chunk of req) {
    total += chunk.length
    if (total > maxRequestBytes) {
      return { error: 'Upload request exceeds the allowed size limit.', status: 413 }
    }
    chunks.push(Buffer.from(chunk))
  }
  const rawBody = Buffer.concat(chunks)

  if (isMultipart) {
    const webReq = new Request('http://localhost/api/anpr-scan', {
      method: 'POST',
      headers: { 'content-type': req.headers['content-type'] },
      body: rawBody,
    })
    const form = await webReq.formData()
    const file = form.get('upload') || form.get('image')
    if (!file || typeof file.arrayBuffer !== 'function') {
      return { error: 'Missing image file in multipart form field "upload".' }
    }
    if (file.size > MAX_ANPR_IMAGE_BYTES) {
      return { error: 'Uploaded image exceeds the 3 MB ANPR snapshot limit.', status: 413 }
    }
    return {
      fileBuffer: Buffer.from(await file.arrayBuffer()),
      fileName: file.name || 'vehicle-plate.jpg',
      mimeType: file.type || 'image/jpeg',
      regions: String(form.get('regions') || ''),
    }
  }

  let parsed = {}
  try {
    parsed = JSON.parse(rawBody.toString('utf8') || '{}')
  } catch {
    return { error: 'Malformed JSON request body.', status: 400 }
  }
  const rawB64 = String(parsed.imageBase64 || '').replace(/^data:[^;]+;base64,/, '')
  if (!rawB64) return { error: 'Missing image payload in request.' }
  const fileBuffer = Buffer.from(rawB64, 'base64')
  if (fileBuffer.byteLength > MAX_ANPR_IMAGE_BYTES) {
    return { error: 'Uploaded image exceeds the 3 MB ANPR snapshot limit.', status: 413 }
  }
  return {
    fileBuffer,
    fileName: parsed.fileName || 'vehicle-plate.jpg',
    mimeType: parsed.mimeType || 'image/jpeg',
    regions: parsed.regions || '',
  }
}

/**
 * Shared Node HTTP request handler for both Vercel `/api/anpr-scan` and Vite dev proxy.
 */
export async function handleAnprHttpRequest(req, res, apiToken) {
  if (req.method === 'GET') {
    return sendJson(res, 200, {
      configured: Boolean(String(apiToken || '').trim()),
      provider: 'Plate Recognizer Snapshot Cloud API',
    })
  }

  if (req.method !== 'POST') {
    return sendJson(res, 405, {
      success: false,
      error: 'Method not allowed. Use POST with multipart/form-data.',
    })
  }

  const authHeader = String(req.headers?.authorization || '')
  const bearerToken = authHeader.match(/^Bearer\s+(.+)$/i)?.[1]?.trim() || ''
  const authorization = await verifyAnprStaffToken(bearerToken)
  if (!authorization.authorized) {
    const status = authorization.status
    return sendJson(res, status, {
      success: false,
      code: status === 503 ? 'AUTH_NOT_CONFIGURED' : 'UNAUTHORIZED',
      error:
        status === 503
          ? 'ANPR authentication is temporarily unavailable. Contact the system administrator.'
          : status === 403
            ? 'Only active traffic officers and administrators can use ANPR.'
            : 'Sign in with an authorized staff account to use ANPR.',
    })
  }

  try {
    const extracted = await readUploadFromRequest(req)
    if (extracted.error) {
      return sendJson(res, extracted.status || 400, {
        success: false,
        code: extracted.status === 413 ? 'FILE_TOO_LARGE' : 'INVALID_REQUEST',
        error: extracted.error,
      })
    }

    const result = await forwardToPlateRecognizer({
      ...extracted,
      apiToken,
    })
    return sendJson(res, result.status, result.body)
  } catch (err) {
    return sendJson(res, 500, {
      success: false,
      code: 'ANPR_PROXY_ERROR',
      error: 'ANPR service could not process this request. Please try again.',
    })
  }
}
