import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  Check,
  CheckCheck,
  Volume2,
  VolumeX,
  ExternalLink,
  MapPin,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  emergencyNotificationService,
  mergeNotificationsWithBroadcasts,
  NOTIFICATION_TYPES,
  resolveNotificationTargetPath,
} from '../../services/emergencyNotificationService';
import {
  acknowledgeSoundAlert,
  enableEmergencySound,
  isEmergencySoundSupported,
  isEmergencySoundUnlocked,
  playEmergencyTone,
} from '../../utils/soundAlertEngine';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  showForegroundBrowserNotification,
} from '../../services/browserPushService';
import { toEpochMs } from '../../services/emergencyTrackingEngine';
import {
  buildGoogleMapsUrl,
  hasExactCoordinates,
  scrollAfterNotificationOpen,
} from '../../utils/mapLinks';

const PRIORITY_BADGE_MAP = {
  Critical: 'bg-red-100 text-red-700 border-red-200',
  High: 'bg-amber-100 text-amber-800 border-amber-200',
  Normal: 'bg-slate-100 text-slate-700 border-slate-200',
};

/**
 * Reusable real-time Persistent Notification Center for Admin, Senior Officer, Officer, and Citizen portals.
 */
export default function PersistentNotificationCenter({
  userId,
  role = 'citizen',
  onNavigate,
  enableSoundControls = false,
  compact = false,
  collapsible = false,
  defaultCollapsed = false,
  collapsed: controlledCollapsed,
  onToggleCollapse,
  onBroadcastsChange,
}) {
  const [internalCollapsed, setInternalCollapsed] = useState(Boolean(defaultCollapsed));
  const isCollapsed = collapsible
    ? typeof controlledCollapsed === 'boolean'
      ? controlledCollapsed
      : internalCollapsed
    : false;
  const handleToggleCollapse = () => {
    setCollapsedState(!isCollapsed);
  };
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(() => Boolean(userId));
  const [error, setError] = useState('');
  const [typeFilter, setTypeFilter] = useState('ALL');
  const [priorityFilter, setPriorityFilter] = useState('ALL');

  // Sound state (Admin / Senior Officer / Officer only)
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [soundUnlocked, setSoundUnlocked] = useState(() => isEmergencySoundUnlocked());
  const [volume, setVolume] = useState(0.6);
  const [soundNotice, setSoundNotice] = useState('');

  // Browser push state
  const [browserPermission, setBrowserPermission] = useState(() => getBrowserNotificationPermission());
  const [pushStatusMsg, setPushStatusMsg] = useState('');

  useEffect(() => {
    if (!enableSoundControls || soundUnlocked || typeof window === 'undefined') {
      return undefined
    }
    let cleaned = false
    const unlockOnInteraction = async () => {
      const res = await enableEmergencySound()
      if (cleaned) return
      if (res.enabled || res.unlocked) {
        setSoundUnlocked(true)
        setSoundEnabled(true)
        setSoundNotice('')
        window.removeEventListener('pointerdown', unlockOnInteraction)
        window.removeEventListener('keydown', unlockOnInteraction)
      }
    }
    window.addEventListener('pointerdown', unlockOnInteraction, { passive: true })
    window.addEventListener('keydown', unlockOnInteraction, { passive: true })
    return () => {
      cleaned = true
      window.removeEventListener('pointerdown', unlockOnInteraction)
      window.removeEventListener('keydown', unlockOnInteraction)
    }
  }, [enableSoundControls, soundUnlocked])

  const initialLoadRef = useRef(true);
  const seenIdsRef = useRef(new Set());
  const containerRef = useRef(null);
  const onBroadcastsChangeRef = useRef(onBroadcastsChange);
  onBroadcastsChangeRef.current = onBroadcastsChange;
  const onToggleCollapseRef = useRef(onToggleCollapse);

  useEffect(() => {
    onToggleCollapseRef.current = onToggleCollapse;
  }, [onToggleCollapse]);

  const setCollapsedState = (nextCollapsed) => {
    if (typeof onToggleCollapseRef.current === 'function') {
      onToggleCollapseRef.current(nextCollapsed);
    } else {
      setInternalCollapsed(nextCollapsed);
    }
  };

  useEffect(() => {
    if (!collapsible || isCollapsed || typeof document === 'undefined') {
      return undefined;
    }
    const handleOutside = (event) => {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setCollapsedState(true);
      }
    };
    document.addEventListener('pointerdown', handleOutside);
    return () => document.removeEventListener('pointerdown', handleOutside);
  }, [collapsible, isCollapsed]);
  const playbackConfigRef = useRef({
    enableSoundControls,
    soundEnabled,
    soundUnlocked,
    volume,
    browserPermission,
    onNavigate,
  });

  useEffect(() => {
    playbackConfigRef.current = {
      enableSoundControls,
      soundEnabled,
      soundUnlocked,
      volume,
      browserPermission,
      onNavigate,
    };
  }, [enableSoundControls, soundEnabled, soundUnlocked, volume, browserPermission, onNavigate]);

  useEffect(() => {
    if (!userId) {
      return () => {};
    }

    initialLoadRef.current = true;
    seenIdsRef.current = new Set();
    let userItems = [];
    let broadcastItems = [];
    let broadcastInitialized = false;

    const triggerNewItemAlerts = (items, isInitial) => {
      if (isInitial) {
        items.forEach((n) => seenIdsRef.current.add(n.id));
        return;
      }
      const cfg = playbackConfigRef.current;
      items.forEach((item) => {
        if (seenIdsRef.current.has(item.id)) return;
        seenIdsRef.current.add(item.id);
        if (!item.read && !item.acknowledged) {
          if (cfg.enableSoundControls && cfg.soundEnabled && cfg.soundUnlocked) {
            playEmergencyTone({
              alertId: item.id,
              priority: item.priority || 'Normal',
              notificationType: item.notificationType || '',
              soundEnabled: cfg.soundEnabled,
              volume: cfg.volume,
            });
          }
          if (cfg.browserPermission === 'granted') {
            showForegroundBrowserNotification({
              notificationId: item.id,
              title: item.title || 'SmartTraffic Alert',
              message: item.message || '',
              targetPath: resolveNotificationTargetPath(item),
              onNavigate: cfg.onNavigate,
            });
          }
        }
      });
    };

    const mergeAndPublish = () => {
      const merged = mergeNotificationsWithBroadcasts(broadcastItems, userItems);
      setNotifications(merged);
      setLoading(false);
      setError('');
    };

    const unsubscribe = emergencyNotificationService.subscribeToUserNotifications(
      userId,
      (items) => {
        userItems = items;
        mergeAndPublish();
        const isInitial = initialLoadRef.current;
        initialLoadRef.current = false;
        triggerNewItemAlerts(items, isInitial);
      },
      (err) => {
        setError(err?.message || 'Unable to load notifications.');
        setLoading(false);
      }
    );

    const unsubscribeBroadcasts =
      role !== 'citizen'
        ? emergencyNotificationService.subscribeToOfficerEmergencyBroadcasts(
            role,
            (items) => {
              broadcastItems = items;
              if (typeof onBroadcastsChangeRef.current === 'function') {
                onBroadcastsChangeRef.current(items);
              }
              mergeAndPublish();
              const isInitial = !broadcastInitialized;
              broadcastInitialized = true;
              triggerNewItemAlerts(items, isInitial);
            },
            () => {
              // Broadcast listener errors should not hide personal notifications
            }
          )
        : () => {};

    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
      if (typeof unsubscribeBroadcasts === 'function') unsubscribeBroadcasts();
    };
  }, [userId, role]);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const filteredNotifications = useMemo(() => {
    return notifications.filter((item) => {
      if (typeFilter !== 'ALL' && item.notificationType !== typeFilter) return false;
      if (priorityFilter !== 'ALL' && (item.priority || 'Normal') !== priorityFilter) return false;
      return true;
    });
  }, [notifications, typeFilter, priorityFilter]);

  const handleEnableSound = async () => {
    const res = await enableEmergencySound();
    if (res.enabled || res.unlocked) {
      setSoundUnlocked(true);
      setSoundEnabled(true);
      setSoundNotice('Emergency sound alerts enabled.');
    } else {
      setSoundUnlocked(false);
      setSoundEnabled(false);
      setSoundNotice(res.error || res.reason || 'Browser blocked audio initialization.');
    }
  };

  const handleEnableBrowserAlerts = async () => {
    const res = await requestBrowserNotificationPermission();
    setBrowserPermission(res.permission);
    if (res.granted) {
      setPushStatusMsg(
        res.fcmToken
          ? 'Browser & Web Push alerts enabled.'
          : 'Browser foreground alerts enabled (configure VITE_FIREBASE_VAPID_KEY for background push).'
      );
    } else {
      setPushStatusMsg(
        res.error || 'Browser notification permission was denied or is unsupported.'
      );
    }
  };

  const handleMarkAsRead = async (item) => {
    if (!item || item.read) return;
    try {
      if (item.isBroadcast && item.broadcastAlertId) {
        await emergencyNotificationService.acknowledgeOfficerBroadcast(item.broadcastAlertId, userId);
        return;
      }
      await emergencyNotificationService.markAsRead(item.id);
    } catch (err) {
      setError(err?.message || 'Failed to mark notification as read.');
    }
  };

  const handleMarkAllAsRead = async () => {
    const unreadIds = notifications.filter((n) => !n.read && !n.isBroadcast).map((n) => n.id);
    const activeBroadcasts = notifications.filter((n) => n.isBroadcast && n.broadcastAlertId);
    if (unreadIds.length === 0 && activeBroadcasts.length === 0) return;
    try {
      if (unreadIds.length > 0) {
        await emergencyNotificationService.markAllAsRead(unreadIds);
      }
      if (activeBroadcasts.length > 0) {
        await Promise.all(
          activeBroadcasts.map((b) =>
            emergencyNotificationService.acknowledgeOfficerBroadcast(b.broadcastAlertId, userId)
          )
        );
      }
      if (collapsible) {
        setCollapsedState(true);
      }
    } catch (err) {
      setError(err?.message || 'Failed to mark all notifications as read.');
    }
  };

  const handleAcknowledge = async (item) => {
    if (!item) return;
    acknowledgeSoundAlert(item.id);
    try {
      if (item.isBroadcast && item.broadcastAlertId) {
        await emergencyNotificationService.acknowledgeOfficerBroadcast(item.broadcastAlertId, userId);
        return;
      }
      await emergencyNotificationService.acknowledgeAlert(item.id, userId);
    } catch (err) {
      setError(err?.message || 'Failed to acknowledge alert.');
    }
  };

  const handleOpenTarget = async (item) => {
    if (!item) return;
    if (collapsible) {
      setCollapsedState(true);
    }
    if (item.isBroadcast) {
      // Silence alert chime on inspect without clearing the active broadcast until explicitly acknowledged
      acknowledgeSoundAlert(item.id);
    } else if (!item.read) {
      await handleMarkAsRead(item);
    }
    const destination = resolveNotificationTargetPath(item);
    if (typeof onNavigate === 'function' && destination) {
      onNavigate(destination, item);
      scrollAfterNotificationOpen(destination, Boolean(item.isBroadcast));
    }
  };

  return (
    <div ref={containerRef} className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
      {/* Header */}
      <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="relative p-2 rounded-lg bg-[#101B32] text-white">
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span
                data-testid="unread-notification-badge"
                className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center"
              >
                {unreadCount}
              </span>
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Emergency Notification Center
            </h3>
            <p className="text-xs text-slate-500">
              {role === 'citizen'
                ? 'Your personal report & incident status updates'
                : 'Real-time role-scoped emergency & dispatch alerts'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {enableSoundControls && isEmergencySoundSupported() && (
            <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5">
              {!soundUnlocked ? (
                <button
                  type="button"
                  onClick={handleEnableSound}
                  className="text-xs font-medium text-[#101B32] hover:text-blue-700 flex items-center gap-1"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  Enable Emergency Sound
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setSoundEnabled((prev) => !prev)}
                    className="text-xs font-medium text-slate-700 flex items-center gap-1"
                    title={soundEnabled ? 'Mute sound alerts' : 'Unmute sound alerts'}
                  >
                    {soundEnabled ? (
                      <Volume2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <VolumeX className="w-3.5 h-3.5 text-slate-400" />
                    )}
                    {soundEnabled ? 'Sound On' : 'Sound Off'}
                  </button>
                  <input
                    type="range"
                    min="0"
                    max="1"
                    step="0.1"
                    value={volume}
                    onChange={(e) => setVolume(Number(e.target.value))}
                    aria-label="Alert Volume"
                    className="w-16 accent-[#101B32]"
                  />
                </>
              )}
            </div>
          )}

          {browserPermission !== 'unsupported' && (
            <button
              type="button"
              onClick={handleEnableBrowserAlerts}
              disabled={browserPermission === 'granted'}
              className={`text-xs font-medium px-2.5 py-1.5 rounded-lg border flex items-center gap-1 ${
                browserPermission === 'granted'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 cursor-default'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {browserPermission === 'granted' ? (
                <>
                  <Bell className="w-3.5 h-3.5" />
                  Browser Alerts On
                </>
              ) : (
                <>
                  <BellOff className="w-3.5 h-3.5" />
                  Enable Browser Alerts
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={handleMarkAllAsRead}
            disabled={unreadCount === 0}
            className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-50 flex items-center gap-1"
          >
            <CheckCheck className="w-3.5 h-3.5" />
            Mark All Read
          </button>

          {collapsible && (
            <button
              type="button"
              onClick={handleToggleCollapse}
              className="text-xs font-medium px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 flex items-center gap-1"
              aria-expanded={!isCollapsed}
            >
              {isCollapsed ? (
                <>
                  <ChevronDown className="w-3.5 h-3.5" />
                  Show Alerts ({notifications.length})
                </>
              ) : (
                <>
                  <ChevronUp className="w-3.5 h-3.5" />
                  Hide
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {!isCollapsed && (
        <>
          {/* Notices */}
      {(soundNotice || pushStatusMsg || error) && (
        <div className="px-4 py-2 bg-slate-50 border-b border-slate-200 text-xs space-y-1">
          {soundNotice && <p className="text-slate-600">{soundNotice}</p>}
          {pushStatusMsg && <p className="text-slate-600">{pushStatusMsg}</p>}
          {error && <p className="text-red-600 font-medium">{error}</p>}
        </div>
      )}

      {/* Filters */}
      {!compact && (
        <div className="px-4 py-2.5 border-b border-slate-200 flex flex-wrap items-center gap-2 bg-white">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            aria-label="Filter by notification type"
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 bg-white"
          >
            <option value="ALL">All Types</option>
            {Object.values(NOTIFICATION_TYPES).map((t) => (
              <option key={t} value={t}>
                {t.replace(/_/g, ' ')}
              </option>
            ))}
          </select>

          <select
            value={priorityFilter}
            onChange={(e) => setPriorityFilter(e.target.value)}
            aria-label="Filter by priority"
            className="text-xs border border-slate-200 rounded-lg px-2.5 py-1.5 text-slate-700 bg-white"
          >
            <option value="ALL">All Priorities</option>
            <option value="Critical">Critical</option>
            <option value="High">High</option>
            <option value="Normal">Normal</option>
          </select>
        </div>
      )}

      {/* List */}
      <div className="divide-y divide-slate-100 max-h-96 overflow-y-auto">
        {loading ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Loading notifications...
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No notifications match the selected filters.
          </div>
        ) : (
          filteredNotifications.map((item) => {
            const priority = item.priority || 'Normal';
            const badgeClass =
              PRIORITY_BADGE_MAP[priority] || PRIORITY_BADGE_MAP.Normal;

            return (
              <div
                key={item.id}
                className={`p-3.5 transition-colors ${
                  item.read ? 'bg-white' : 'bg-blue-50/50'
                } ${
                  priority === 'Critical' && !item.acknowledged
                    ? 'border-l-4 border-l-red-600'
                    : ''
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${badgeClass}`}
                      >
                        {priority}
                      </span>
                      <span className="text-xs font-semibold text-slate-900 truncate">
                        {item.title}
                      </span>
                      {!item.read && (
                        <span className="w-2 h-2 rounded-full bg-blue-600 inline-block" />
                      )}
                    </div>
                    <p className="text-xs text-slate-600">{item.message}</p>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                      {item.relatedIncidentId && (
                        <span className="font-mono">
                          Incident: {item.relatedIncidentId}
                        </span>
                      )}
                      {item.createdAt && (
                        <span>
                          {(() => {
                            const ms = toEpochMs(item.createdAt);
                            return ms ? new Date(ms).toLocaleString() : 'Just now';
                          })()}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {(() => {
                      const mapsHref = buildGoogleMapsUrl({
                        record: item,
                        latitude: item.latitude,
                        longitude: item.longitude,
                        address: item.locationLabel,
                        text: item.message,
                      });
                      if (!mapsHref) return null;
                      return (
                        <a
                          href={mapsHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] font-medium px-2 py-1 rounded border border-red-200 bg-red-50 text-red-800 hover:bg-red-100 flex items-center gap-1"
                        >
                          <MapPin className="w-3 h-3" />
                          {hasExactCoordinates({
                            record: item,
                            latitude: item.latitude,
                            longitude: item.longitude,
                            text: item.message,
                          })
                            ? 'Open GPS'
                            : 'Open Map'}
                        </a>
                      );
                    })()}
                    {!item.acknowledged &&
                      (priority === 'Critical' || priority === 'High') && (
                        <button
                          type="button"
                          onClick={() => handleAcknowledge(item)}
                          className="text-[11px] font-medium px-2 py-1 rounded border border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100 flex items-center gap-1"
                        >
                          <ShieldAlert className="w-3 h-3" />
                          Acknowledge
                        </button>
                      )}
                    {!item.read && (
                      <button
                        type="button"
                        onClick={() => handleMarkAsRead(item)}
                        className="text-[11px] font-medium px-2 py-1 rounded border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" />
                        Read
                      </button>
                    )}
                    {item.targetPath && typeof onNavigate === 'function' && (
                      <button
                        type="button"
                        onClick={() => handleOpenTarget(item)}
                        className="text-[11px] font-medium px-2 py-1 rounded bg-[#101B32] text-white hover:bg-[#182A46] flex items-center gap-1"
                      >
                        Open
                        <ExternalLink className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
        </>
      )}
    </div>
  );
}
