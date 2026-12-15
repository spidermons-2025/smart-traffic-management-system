import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Play,
  ShieldCheck,
  Sliders,
  CheckCircle2,
  UserPlus,
  RefreshCw,
} from 'lucide-react';
import { emergencyNotificationService } from '../../services/emergencyNotificationService';

/**
 * Escalation Center Panel for Admin & Senior Officer Command Center.
 */
export default function EscalationCenterPanel({
  incidents = [],
  currentUser = {},
  canEditPolicy = false,
  onSelectIncident,
  onRequestReassignment,
  onAssignSupervisor,
}) {
  const [policy, setPolicy] = useState(null);
  const [loadingPolicy, setLoadingPolicy] = useState(true);
  const [savingPolicy, setSavingPolicy] = useState(false);
  const [runningCheck, setRunningCheck] = useState(false);
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [showPolicyEditor, setShowPolicyEditor] = useState(false);
  const [ackNote, setAckNote] = useState('');

  useEffect(() => {
    let active = true;
    setLoadingPolicy(true);
    emergencyNotificationService
      .getEscalationPolicy()
      .then((loaded) => {
        if (active) {
          setPolicy(loaded);
          setLoadingPolicy(false);
        }
      })
      .catch((err) => {
        if (active) {
          setErrorMessage(err?.message || 'Failed to load escalation policy.');
          setLoadingPolicy(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  const escalatedIncidents = useMemo(() => {
    return incidents.filter((inc) => {
      const status = String(inc.status || '');
      if (['Resolved', 'Rejected', 'Cancelled', 'Closed'].includes(status)) {
        return false;
      }
      return (
        Number(inc.escalationLevel || 0) >= 1 ||
        Boolean(inc.reassignmentRequired) ||
        Boolean(inc.responseDeadlineAt)
      );
    });
  }, [incidents]);

  const handleSavePolicy = async (e) => {
    e.preventDefault();
    if (!policy) return;
    setSavingPolicy(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const saved = await emergencyNotificationService.saveEscalationPolicy(
        policy,
        currentUser?.uid || 'admin'
      );
      setPolicy(saved);
      setStatusMessage('Escalation policy updated.');
      setShowPolicyEditor(false);
    } catch (err) {
      setErrorMessage(err?.message || 'Unable to save escalation policy.');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleRunEscalationCheck = async () => {
    setRunningCheck(true);
    setErrorMessage('');
    setStatusMessage('');
    try {
      const result = await emergencyNotificationService.triggerBackendEscalationCheck();
      setStatusMessage(
        `Backend escalation check completed: ${result.escalatedCount || 0} incident(s) transitioned out of ${result.evaluatedCount || 0} evaluated.`
      );
    } catch (err) {
      setErrorMessage(err?.message || 'Escalation check failed.');
    } finally {
      setRunningCheck(false);
    }
  };

  const handleAcknowledgeEscalation = async (incidentId) => {
    setErrorMessage('');
    setStatusMessage('');
    try {
      await emergencyNotificationService.acknowledgeIncidentEscalation(
        incidentId,
        currentUser?.uid || 'admin',
        ackNote || 'Escalation reviewed by command center.'
      );
      setAckNote('');
      setStatusMessage(`Escalation acknowledged for ${incidentId}.`);
    } catch (err) {
      setErrorMessage(err?.message || 'Failed to acknowledge escalation.');
    }
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-lg bg-amber-100 text-amber-800">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Escalation Center
            </h3>
            <p className="text-xs text-slate-500">
              Configurable project escalation thresholds (demo/academic settings, not official emergency SLAs)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canEditPolicy && (
            <button
              type="button"
              onClick={() => setShowPolicyEditor((prev) => !prev)}
              className="text-xs font-medium px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 flex items-center gap-1.5"
            >
              <Sliders className="w-3.5 h-3.5" />
              {showPolicyEditor ? 'Hide Policy' : 'Configure Policy'}
            </button>
          )}
          <button
            type="button"
            onClick={handleRunEscalationCheck}
            disabled={runningCheck}
            className="text-xs font-medium px-3 py-1.5 rounded-lg bg-[#101B32] text-white hover:bg-[#182A46] disabled:opacity-50 flex items-center gap-1.5"
          >
            {runningCheck ? (
              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Play className="w-3.5 h-3.5" />
            )}
            Run Escalation Check
          </button>
        </div>
      </div>

      {(statusMessage || errorMessage) && (
        <div className="px-4 py-2 border-b border-slate-200 text-xs bg-slate-50">
          {statusMessage && <p className="text-emerald-700 font-medium">{statusMessage}</p>}
          {errorMessage && <p className="text-red-600 font-medium">{errorMessage}</p>}
        </div>
      )}

      {/* Policy Editor */}
      {showPolicyEditor && policy && !loadingPolicy && (
        <form
          onSubmit={handleSavePolicy}
          className="p-4 border-b border-slate-200 bg-slate-50/70 space-y-3"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="block text-xs">
              <span className="font-medium text-slate-700">L1 Warning (minutes)</span>
              <input
                type="number"
                min="1"
                value={policy.l1WarningMinutes}
                onChange={(e) =>
                  setPolicy({ ...policy, l1WarningMinutes: Number(e.target.value) })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">L2 Senior Officer (minutes)</span>
              <input
                type="number"
                min="1"
                value={policy.l2SeniorOfficerMinutes}
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    l2SeniorOfficerMinutes: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">L3 Admin Critical (minutes)</span>
              <input
                type="number"
                min="1"
                value={policy.l3AdminCriticalMinutes}
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    l3AdminCriticalMinutes: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </label>
            <label className="block text-xs">
              <span className="font-medium text-slate-700">L4 Reassignment (minutes)</span>
              <input
                type="number"
                min="1"
                value={policy.l4ReassignmentMinutes}
                onChange={(e) =>
                  setPolicy({
                    ...policy,
                    l4ReassignmentMinutes: Number(e.target.value),
                  })
                }
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
              />
            </label>
          </div>
          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(policy.enabled)}
                onChange={(e) =>
                  setPolicy({ ...policy, enabled: e.target.checked })
                }
              />
              Enable automatic escalation evaluation
            </label>
            <button
              type="submit"
              disabled={savingPolicy}
              className="text-xs font-medium px-3 py-1.5 rounded-lg bg-[#101B32] text-white hover:bg-[#182A46] disabled:opacity-50"
            >
              {savingPolicy ? 'Saving...' : 'Save Policy'}
            </button>
          </div>
        </form>
      )}

      {/* Incident Escalation List */}
      <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
        {escalatedIncidents.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No active incidents currently require escalation attention.
          </div>
        ) : (
          escalatedIncidents.map((inc) => {
            const level = Number(inc.escalationLevel || 0);
            return (
              <div key={inc.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-mono font-semibold text-slate-900">
                      {inc.id}
                    </span>
                    <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-red-100 text-red-700">
                      L{level || 1}
                    </span>
                    {inc.reassignmentRequired && (
                      <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                        Reassignment Required
                      </span>
                    )}
                    {inc.escalationAcknowledged && (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" />
                        Acknowledged
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-slate-700">
                    {inc.title || inc.category || 'Traffic Incident'} —{' '}
                    <span className="text-slate-500">{inc.location || 'Unknown location'}</span>
                  </p>
                  <div className="flex items-center gap-3 text-[11px] text-slate-400">
                    {inc.lastEscalatedAt && (
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        Last escalated: {new Date(inc.lastEscalatedAt).toLocaleString()}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  {!inc.escalationAcknowledged && (
                    <button
                      type="button"
                      onClick={() => handleAcknowledgeEscalation(inc.id)}
                      className="text-[11px] font-medium px-2.5 py-1 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 flex items-center gap-1"
                    >
                      <ShieldCheck className="w-3 h-3" />
                      Acknowledge
                    </button>
                  )}
                  {typeof onAssignSupervisor === 'function' && (
                    <button
                      type="button"
                      onClick={() => onAssignSupervisor(inc)}
                      className="text-[11px] font-medium px-2.5 py-1 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 flex items-center gap-1"
                    >
                      <UserPlus className="w-3 h-3" />
                      Assign Supervisor
                    </button>
                  )}
                  {typeof onRequestReassignment === 'function' && (
                    <button
                      type="button"
                      onClick={() => onRequestReassignment(inc)}
                      className="text-[11px] font-medium px-2.5 py-1 rounded border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                    >
                      Reassign
                    </button>
                  )}
                  {typeof onSelectIncident === 'function' && (
                    <button
                      type="button"
                      onClick={() => onSelectIncident(inc)}
                      className="text-[11px] font-medium px-2.5 py-1 rounded bg-[#101B32] text-white hover:bg-[#182A46]"
                    >
                      Inspect
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
