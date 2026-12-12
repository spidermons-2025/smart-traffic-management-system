/**
 * Generates clean, self-contained SVG data-URI evidence frames for mock violation
 * review so evidence previews always render crisply without external image failures.
 */
export function buildSampleEvidenceSvg({
  violationId,
  plateNumber,
  violationType,
  location,
  timestamp,
  cameraCode,
}) {
  const safeText = (value) =>
    String(value || '')
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')

  const svg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360" fill="none">
  <rect width="640" height="360" fill="#0F172A"/>
  <rect x="0" y="0" width="640" height="40" fill="#101B2D"/>
  <text x="20" y="25" fill="#F5A623" font-family="monospace" font-size="13" font-weight="bold">SAMPLE EVIDENCE FRAME • ${safeText(cameraCode)}</text>
  <text x="620" y="25" text-anchor="end" fill="#CBD5E1" font-family="monospace" font-size="12">${safeText(violationId)}</text>

  <!-- Road surface -->
  <rect x="24" y="64" width="592" height="224" rx="6" fill="#1E293B" stroke="#334155"/>
  <line x1="24" y1="176" x2="616" y2="176" stroke="#64748B" stroke-width="2" stroke-dasharray="16 12"/>
  <line x1="430" y1="68" x2="430" y2="284" stroke="#F8FAFC" stroke-width="4"/>

  <!-- Crosswalk strips -->
  <rect x="448" y="80" width="22" height="14" fill="#475569"/>
  <rect x="448" y="112" width="22" height="14" fill="#475569"/>
  <rect x="448" y="144" width="22" height="14" fill="#475569"/>
  <rect x="448" y="194" width="22" height="14" fill="#475569"/>
  <rect x="448" y="226" width="22" height="14" fill="#475569"/>
  <rect x="448" y="258" width="22" height="14" fill="#475569"/>

  <!-- Vehicle silhouette & sample detection box -->
  <rect x="268" y="196" width="154" height="66" rx="6" fill="#0B1320" stroke="#F5A623" stroke-width="2.5"/>
  <rect x="282" y="210" width="126" height="38" rx="4" fill="#1E293B" stroke="#475569"/>
  <rect x="304" y="219" width="82" height="20" rx="2" fill="#FFFFFF"/>
  <text x="345" y="233" text-anchor="middle" fill="#101B2D" font-family="monospace" font-size="11" font-weight="bold">${safeText(plateNumber)}</text>
  <rect x="268" y="176" width="174" height="20" rx="2" fill="#F5A623"/>
  <text x="275" y="190" fill="#101B2D" font-family="monospace" font-size="11" font-weight="bold">${safeText(violationType)}</text>

  <!-- Footer telemetry bar -->
  <rect x="0" y="308" width="640" height="52" fill="#101B2D"/>
  <text x="20" y="330" fill="#F8FAFC" font-family="sans-serif" font-size="12" font-weight="600">${safeText(location)}</text>
  <text x="20" y="348" fill="#94A3B8" font-family="monospace" font-size="11">${safeText(timestamp)} • Phase 2 Illustrative Sample</text>
  <text x="620" y="338" text-anchor="end" fill="#F5A623" font-family="monospace" font-size="11">MOCK CAPTURE ONLY</text>
</svg>`.trim()

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}
