import { FieldValue } from 'firebase-admin/firestore'

export const DEFAULT_ESCALATION_POLICY = {
  policyId: 'default',
  enabled: true,
  l1ReminderMinutes: 10,
  l2SupervisorMinutes: 20,
  l3AdminMinutes: 35,
  l4ReassignMinutes: 50,
  assignmentAcceptanceTimeoutMinutes: 15,
  criticalMultiplier: 0.5,
  enabledLevels: {
    L1: true,
    L2: true,
    L3: true,
    L4: true,
  },
  soundPolicy: {
    criticalEnabled: true,
    highEnabled: true,
    assignmentOfferEnabled: true,
  },
}

/**
 * Pure deterministic escalation evaluator.
 * Leaves Resolved, Rejected, and Cancelled incidents untouched.
 */
export function evaluateIncidentEscalationTransitions(
  incidents = [],
  policy = DEFAULT_ESCALATION_POLICY,
  nowMs = Date.now()
) {
  if (!policy?.enabled) return []
  const transitions = []
  const levels = policy.enabledLevels || DEFAULT_ESCALATION_POLICY.enabledLevels
  const multiplier =
    typeof policy.criticalMultiplier === 'number' && policy.criticalMultiplier > 0
      ? policy.criticalMultiplier
      : 0.5

  for (const inc of incidents) {
    if (!inc || ['Resolved', 'Rejected', 'Cancelled', 'Closed'].includes(inc.status)) {
      continue
    }

    const createdMs =
      typeof inc.createdAtMs === 'number'
        ? inc.createdAtMs
        : inc.createdAt?.toMillis?.() || Date.parse(inc.createdAt || inc.createdIsoDate || '')
    if (!Number.isFinite(createdMs) || nowMs < createdMs) continue

    const elapsedMin = Math.floor((nowMs - createdMs) / 60000)
    const isCritical = inc.severity === 'Critical'
    const factor = isCritical ? multiplier : 1
    const currentLevel = Number(inc.escalationLevel || 0)

    const l1Min = Math.max(1, Math.round((policy.l1ReminderMinutes || 10) * factor))
    const l2Min = Math.max(2, Math.round((policy.l2SupervisorMinutes || 20) * factor))
    const l3Min = Math.max(3, Math.round((policy.l3AdminMinutes || 35) * factor))
    const l4Min = Math.max(4, Math.round((policy.l4ReassignMinutes || 50) * factor))

    let targetLevel = 0
    let reason = ''
    let targetRole = 'office'

    if (levels.L4 && elapsedMin >= l4Min && (!inc.assignedOfficerId || inc.status === 'Assigned')) {
      targetLevel = 4
      reason = `Reassignment required after ${elapsedMin} min (threshold ${l4Min} min).`
      targetRole = 'admin'
    } else if (levels.L3 && elapsedMin >= l3Min) {
      targetLevel = 3
      reason = `Admin escalation triggered after ${elapsedMin} min (threshold ${l3Min} min).`
      targetRole = 'admin'
    } else if (levels.L2 && elapsedMin >= l2Min) {
      targetLevel = 2
      reason = `Senior Officer escalation triggered after ${elapsedMin} min (threshold ${l2Min} min).`
      targetRole = 'senior_officer'
    } else if (levels.L1 && elapsedMin >= l1Min && inc.assignedOfficerId && inc.status === 'Assigned') {
      targetLevel = 1
      reason = `Assigned Officer reminder after ${elapsedMin} min (threshold ${l1Min} min).`
      targetRole = 'office'
    }

    if (targetLevel > currentLevel) {
      const incidentId = inc.incidentId || inc.id
      transitions.push({
        incidentId,
        previousLevel: currentLevel,
        nextLevel: targetLevel,
        reassignmentRequired: targetLevel === 4,
        priority: inc.severity === 'Critical' ? 'Critical' : 'High',
        targetRole,
        reason,
        idempotencyKey: `ESC-${incidentId}-L${targetLevel}`,
        assignedOfficerId: inc.assignedOfficerId || null,
        supervisorId: inc.supervisorId || null,
        location: inc.location || 'Reported Corridor',
        category: inc.category || 'Traffic Incident',
      })
    }
  }

  return transitions
}

/**
 * Concurrency-safe Firestore Admin SDK transaction processor.
 * Uses deterministic idempotencyKey (`ESC-{incidentId}-L{level}`) so concurrent
 * cron/UI runs never create duplicate notifications or duplicate audit entries.
 */
export async function processEscalationsWithAdminSdk(adminDb, actorLabel = 'Scheduled Escalation Processor') {
  const policySnap = await adminDb
    .collection('users')
    .doc('admin')
    .collection('escalationPolicies')
    .doc('default')
    .get()
  const policy = policySnap.exists
    ? { ...DEFAULT_ESCALATION_POLICY, ...policySnap.data() }
    : DEFAULT_ESCALATION_POLICY

  const incSnap = await adminDb
    .collection('users')
    .doc('citizen')
    .collection('incidents')
    .limit(150)
    .get()

  const incidents = incSnap.docs.map((d) => ({ id: d.id, ...d.data() }))
  const transitions = evaluateIncidentEscalationTransitions(incidents, policy, Date.now())
  if (transitions.length === 0) {
    return { processed: 0, skipped: 0, transitions: [] }
  }

  const [adminUsersSnap, officeUsersSnap] = await Promise.all([
    adminDb.collection('users').doc('admin').collection('users').get(),
    adminDb.collection('users').doc('office').collection('users').get(),
  ])
  const adminUids = adminUsersSnap.docs
    .filter((d) => d.data()?.accountStatus === 'active')
    .map((d) => d.data()?.uid)
    .filter(Boolean)
  const seniorUids = officeUsersSnap.docs
    .filter(
      (d) =>
        d.data()?.accountStatus === 'active' &&
        ['senior_officer', 'department_manager'].includes(d.data()?.staffRole)
    )
    .map((d) => d.data()?.uid)
    .filter(Boolean)

  let processed = 0
  let skipped = 0

  for (const tr of transitions) {
    const incRef = adminDb.collection('users').doc('citizen').collection('incidents').doc(tr.incidentId)
    const actRef = adminDb.collection('users').doc('admin').collection('activities').doc(tr.idempotencyKey)

    const applied = await adminDb.runTransaction(async (tx) => {
      const [latestInc, existingAct] = await Promise.all([tx.get(incRef), tx.get(actRef)])
      if (!latestInc.exists || existingAct.exists) {
        return false
      }
      const incData = latestInc.data() || {}
      if (['Resolved', 'Rejected', 'Cancelled', 'Closed'].includes(incData.status)) {
        return false
      }
      if (Number(incData.escalationLevel || 0) >= tr.nextLevel) {
        return false
      }

      tx.update(incRef, {
        escalationLevel: tr.nextLevel,
        lastEscalatedAt: FieldValue.serverTimestamp(),
        reassignmentRequired: tr.reassignmentRequired,
        updatedAt: FieldValue.serverTimestamp(),
      })

      tx.set(actRef, {
        activityId: tr.idempotencyKey,
        actorId: 'SYSTEM_ESCALATION',
        actorRole: 'admin',
        actorName: actorLabel,
        action: `Escalation Level L${tr.nextLevel}`,
        targetId: tr.incidentId,
        targetType: 'Emergency Escalation',
        description: `${tr.category} at ${tr.location}: ${tr.reason}`,
        createdAt: FieldValue.serverTimestamp(),
      })

      const recipients =
        tr.nextLevel === 1 && tr.assignedOfficerId
          ? [tr.assignedOfficerId]
          : tr.nextLevel === 2
            ? seniorUids.length > 0
              ? seniorUids
              : adminUids
            : adminUids

      for (const uid of recipients) {
        const notifId = `${tr.idempotencyKey}-${uid.slice(0, 12)}`
        const notifRef = adminDb.collection('users').doc('citizen').collection('notifications').doc(notifId)
        tx.set(notifRef, {
          notificationId: notifId,
          userId: uid,
          recipientRole: tr.targetRole,
          relatedIncidentId: tr.incidentId,
          notificationType: `ESCALATION_L${tr.nextLevel}`,
          priority: tr.priority,
          title: `Escalation L${tr.nextLevel}: ${tr.category}`,
          message: `${tr.location} — ${tr.reason}`,
          type: tr.priority === 'Critical' ? 'error' : 'warning',
          read: false,
          acknowledged: false,
          targetPath: tr.nextLevel >= 3 ? '/dashboard/admin/incidents' : '/dashboard/office/incidents',
          idempotencyKey: tr.idempotencyKey,
          createdAt: FieldValue.serverTimestamp(),
        })
      }

      return true
    })

    if (applied) processed += 1
    else skipped += 1
  }

  return { processed, skipped, transitions }
}
