'use client';

import { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { getAuthHeaders } from '@/lib/auth';

interface NotificationSettings {
    enabled: boolean;
    soundEnabled: boolean;
    soundVolume: number;
    criticalThresholdMinutes: number;
}

interface UseNotificationsReturn {
    settings: NotificationSettings;
    updateSettings: (settings: Partial<NotificationSettings>) => void;
    permissionStatus: 'granted' | 'denied' | 'default';
    requestPermission: () => Promise<void>;
    violations: any[];
    criticalCount: number;
    warningCount: number;
}

const SETTINGS_KEY = 'telos-notification-settings';
const POLL_INTERVAL = 30_000;

const DEFAULT_SETTINGS: NotificationSettings = {
    enabled: true,
    soundEnabled: true,
    soundVolume: 0.7,
    criticalThresholdMinutes: 30,
};

function loadSettings(): NotificationSettings {
    if (typeof window === 'undefined') return DEFAULT_SETTINGS;
    try {
        const stored = localStorage.getItem(SETTINGS_KEY);
        if (stored) {
            return { ...DEFAULT_SETTINGS, ...JSON.parse(stored) };
        }
    } catch {}
    return DEFAULT_SETTINGS;
}

function saveSettings(settings: NotificationSettings) {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    } catch {}
}

function getPermission(): 'granted' | 'denied' | 'default' {
    if (typeof window === 'undefined') return 'default';
    if (typeof Notification === 'undefined') return 'default';
    return Notification.permission as 'granted' | 'denied' | 'default';
}

function playAlertSound(volume: number) {
    if (typeof window === 'undefined') return;
    try {
        const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
        const beepDuration = 0.15;
        const gap = 0.1;
        for (let i = 0; i < 3; i++) {
            const startTime = ctx.currentTime + i * (beepDuration + gap);
            const oscillator = ctx.createOscillator();
            const gainNode = ctx.createGain();
            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(800, startTime);
            gainNode.gain.setValueAtTime(volume, startTime);
            gainNode.gain.setValueAtTime(0, startTime + beepDuration);
            oscillator.connect(gainNode);
            gainNode.connect(ctx.destination);
            oscillator.start(startTime);
            oscillator.stop(startTime + beepDuration);
        }
        setTimeout(() => ctx.close(), 1000);
    } catch {}
}

export function useNotifications(): UseNotificationsReturn {
    const [settings, setSettings] = useState<NotificationSettings>(loadSettings);
    const [permissionStatus, setPermissionStatus] = useState<'granted' | 'denied' | 'default'>(getPermission);
    const [violations, setViolations] = useState<any[]>([]);
    const seenRef = useRef<Set<string>>(new Set());
    const isFirstPollRef = useRef(true);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    const updateSettings = useCallback((partial: Partial<NotificationSettings>) => {
        setSettings(prev => {
            const next = { ...prev, ...partial };
            saveSettings(next);
            return next;
        });
    }, []);

    const requestPermission = useCallback(async () => {
        if (typeof window === 'undefined') return;
        if (typeof Notification === 'undefined') return;
        try {
            const result = await Notification.requestPermission();
            setPermissionStatus(result as 'granted' | 'denied' | 'default');
        } catch {}
    }, []);

    const fetchViolations = useCallback(async () => {
        const headers = getAuthHeaders();
        if (!headers['Authorization']) return;

        try {
            const res = await fetch('/api/dashboard/sla-violations', {
                headers,
            });
            if (!res.ok) return;
            const data = await res.json();
            const list = Array.isArray(data) ? data : data.violations || [];
            setViolations(list);

            const currentPermission = getPermission();
            const currentSettings = loadSettings();

            if (isFirstPollRef.current) {
                isFirstPollRef.current = false;
                list.forEach((v: any) => {
                    if (v.slaLevel === 'RED') seenRef.current.add(String(v.id));
                });
                return;
            }

            const newRedViolations = list.filter(
                (v: any) => v.slaLevel === 'RED' && !seenRef.current.has(String(v.id))
            );

            if (newRedViolations.length > 0) {
                newRedViolations.forEach((v: any) => seenRef.current.add(String(v.id)));

                if (currentSettings.enabled && currentPermission === 'granted' && typeof Notification !== 'undefined') {
                    if (newRedViolations.length === 1) {
                        const v = newRedViolations[0];
                        new Notification('⚠️ SLA Crítico', {
                            body: `${v.contactName} aguardando há ${v.waitingTime} min`,
                            tag: `telos-sla-${v.id}`,
                        });
                    } else {
                        new Notification('⚠️ SLA Crítico', {
                            body: `${newRedViolations.length} contatos aguardando atendimento`,
                            tag: `telos-sla-batch-${Date.now()}`,
                        });
                    }
                }

                if (currentSettings.soundEnabled) {
                    playAlertSound(currentSettings.soundVolume);
                }
            }

            if (seenRef.current.size > 500) {
                const currentIds = new Set(list.map((v: any) => String(v.id)));
                seenRef.current.forEach(id => {
                    if (!currentIds.has(id)) seenRef.current.delete(id);
                });
            }
        } catch (err) {
            console.warn('[useNotifications] Failed to fetch violations:', err instanceof Error ? err.message : err);
        }
    }, []);

    useEffect(() => {
        if (typeof window === 'undefined') return;

        fetchViolations();
        intervalRef.current = setInterval(fetchViolations, POLL_INTERVAL);

        return () => {
            if (intervalRef.current) clearInterval(intervalRef.current);
        };
    }, [fetchViolations]);

    const criticalCount = useMemo(
        () => violations.filter((v: any) => v.slaLevel === 'RED').length,
        [violations]
    );

    const warningCount = useMemo(
        () => violations.filter((v: any) => v.slaLevel === 'YELLOW').length,
        [violations]
    );

    return {
        settings,
        updateSettings,
        permissionStatus,
        requestPermission,
        violations,
        criticalCount,
        warningCount,
    };
}
