/**
 * Local Web Audio API Critical & High-Priority Sound Alert Engine.
 * Zero external paid audio dependencies. Respects browser autoplay restrictions:
 * audio is only initialized after an explicit user interaction ("Enable Emergency Sound").
 */

let audioCtx = null
let soundUnlocked = false
const playedAlertIds = new Set()
const acknowledgedAlertIds = new Set()

export function resetSoundEngineForTests() {
  audioCtx = null
  soundUnlocked = false
  playedAlertIds.clear()
  acknowledgedAlertIds.clear()
}

export function isEmergencySoundSupported() {
  if (typeof window === 'undefined') return false
  return Boolean(window.AudioContext || window.webkitAudioContext)
}

export function isEmergencySoundUnlocked() {
  return Boolean(soundUnlocked && audioCtx && audioCtx.state === 'running')
}

export async function enableEmergencySound() {
  if (!isEmergencySoundSupported()) {
    soundUnlocked = false
    return {
      supported: false,
      enabled: false,
      unlocked: false,
      error: 'Web Audio API is not supported in this browser.',
      reason: 'Web Audio API is not supported in this browser.',
    }
  }
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext
    if (!audioCtx) {
      audioCtx = new AudioCtx()
    }
    if (audioCtx.state === 'suspended') {
      await audioCtx.resume()
    }
    soundUnlocked = audioCtx.state === 'running'
    const msg = soundUnlocked ? '' : 'Browser blocked audio context activation.'
    return {
      supported: true,
      enabled: soundUnlocked,
      unlocked: soundUnlocked,
      error: msg,
      reason: msg,
    }
  } catch (err) {
    soundUnlocked = false
    const msg = err?.message || 'Unable to initialize browser audio.'
    return {
      supported: true,
      enabled: false,
      unlocked: false,
      error: msg,
      reason: msg,
    }
  }
}

export function acknowledgeSoundAlert(alertId) {
  if (alertId) {
    acknowledgedAlertIds.add(String(alertId))
  }
}

export function hasPlayedOrAcknowledgedAlert(alertId) {
  if (!alertId) return false
  const key = String(alertId)
  return playedAlertIds.has(key) || acknowledgedAlertIds.has(key)
}

function scheduleTone(ctx, { freq, startOffsetSec, durationSec, volume, type = 'sine' }) {
  const osc = ctx.createOscillator()
  const gain = ctx.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, ctx.currentTime + startOffsetSec)

  const safeVol = Math.max(0.02, Math.min(0.8, Number(volume) || 0.5))
  gain.gain.setValueAtTime(0.001, ctx.currentTime + startOffsetSec)
  gain.gain.exponentialRampToValueAtTime(safeVol, ctx.currentTime + startOffsetSec + 0.02)
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + startOffsetSec + durationSec)

  osc.connect(gain)
  gain.connect(ctx.destination)
  osc.start(ctx.currentTime + startOffsetSec)
  osc.stop(ctx.currentTime + startOffsetSec + durationSec + 0.02)
}

/**
 * Plays a distinct non-looping alert tone for Critical, High, or Assignment Offer events.
 * Routine (Medium/Low) notifications do not trigger sound.
 */
export function playEmergencyTone({
  alertId,
  priority = 'Medium',
  notificationType = '',
  soundEnabled = true,
  volume = 0.6,
} = {}) {
  if (!soundEnabled || !isEmergencySoundUnlocked()) {
    return { played: false, reason: !soundEnabled ? 'muted' : 'not_unlocked' }
  }
  if (alertId && hasPlayedOrAcknowledgedAlert(alertId)) {
    return { played: false, reason: 'deduplicated' }
  }

  const isCritical =
    priority === 'Critical' ||
    notificationType === 'EMERGENCY_CREATED' ||
    notificationType === 'CITIZEN_OFFICER_BROADCAST'
  const isHighOrOffer =
    priority === 'High' ||
    notificationType === 'ASSIGNMENT_OFFER' ||
    notificationType === 'ESCALATION_L2' ||
    notificationType === 'ESCALATION_L3'

  if (!isCritical && !isHighOrOffer) {
    return { played: false, reason: 'routine_silent' }
  }

  try {
    if (isCritical) {
      // Urgent dual-tone emergency siren pattern + optional spoken "Emergency! Emergency!"
      scheduleTone(audioCtx, { freq: 880, startOffsetSec: 0, durationSec: 0.18, volume, type: 'triangle' })
      scheduleTone(audioCtx, { freq: 660, startOffsetSec: 0.2, durationSec: 0.18, volume, type: 'triangle' })
      scheduleTone(audioCtx, { freq: 880, startOffsetSec: 0.42, durationSec: 0.18, volume, type: 'triangle' })
      scheduleTone(audioCtx, { freq: 660, startOffsetSec: 0.62, durationSec: 0.18, volume, type: 'triangle' })
      scheduleTone(audioCtx, { freq: 880, startOffsetSec: 0.84, durationSec: 0.24, volume, type: 'triangle' })
      try {
        if (
          typeof window !== 'undefined' &&
          typeof window.speechSynthesis !== 'undefined' &&
          typeof window.SpeechSynthesisUtterance !== 'undefined'
        ) {
          window.speechSynthesis.cancel()
          const utterance = new window.SpeechSynthesisUtterance(
            'Emergency! Emergency! Citizen alert received.'
          )
          utterance.rate = 1.05
          utterance.pitch = 1.05
          utterance.volume = Math.max(0.2, Math.min(1, Number(volume) || 0.7))
          window.speechSynthesis.speak(utterance)
        }
      } catch {
        // Speech synthesis is optional; Web Audio siren already played
      }
    } else {
      // Crisp two-chime high-priority / assignment offer tone
      scheduleTone(audioCtx, { freq: 587.33, startOffsetSec: 0, durationSec: 0.14, volume: volume * 0.85 })
      scheduleTone(audioCtx, { freq: 783.99, startOffsetSec: 0.16, durationSec: 0.18, volume: volume * 0.85 })
    }
    if (alertId) playedAlertIds.add(String(alertId))
    return { played: true, tone: isCritical ? 'critical' : 'high' }
  } catch {
    return { played: false, reason: 'playback_error' }
  }
}
