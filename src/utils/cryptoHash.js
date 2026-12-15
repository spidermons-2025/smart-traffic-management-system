/**
 * Computes a lowercase hexadecimal SHA-256 checksum for a browser File/Blob
 * using Web Crypto API. Serves strictly as an integrity checksum from upload
 * time onward (does NOT prove authenticity or detect edits prior to upload).
 */
export async function computeFileSha256(file) {
  if (!file || typeof file.arrayBuffer !== 'function') {
    throw new Error('Valid file required for SHA-256 computation.')
  }
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    throw new Error('Web Crypto API is unavailable in this environment.')
  }
  const buffer = await file.arrayBuffer()
  const digest = await window.crypto.subtle.digest('SHA-256', buffer)
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('')
}
