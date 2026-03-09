'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { getAuthHeaders, getUserId } from '@/lib/auth';

const HEARTBEAT_INTERVAL = 30_000;
const POLL_INTERVAL = 15_000;

interface PresenceData {
    statusMap: Record<string, string>;
    onlineCount: number;
    totalVisible: number;
}

export function usePresence() {
    const [presenceData, setPresenceData] = useState<PresenceData>({
        statusMap: {},
        onlineCount: 0,
        totalVisible: 0,
    });
    const intervalRef = useRef<NodeJS.Timeout | null>(null);
    const heartbeatRef = useRef<NodeJS.Timeout | null>(null);

    const getHeaders = useCallback(() => getAuthHeaders(), []);

    const sendHeartbeat = useCallback(async () => {
        const userId = getUserId();
        if (!userId) return;
        const headers = getHeaders();
        if (!headers['Authorization']) return;

        try {
            await fetch('/api/presence/heartbeat', {
                method: 'POST',
                headers,
            });
        } catch (err) {
            console.warn('[usePresence] heartbeat failed:', err instanceof Error ? err.message : err);
        }
    }, [getHeaders]);

    const fetchPresence = useCallback(async () => {
        const userId = getUserId();
        if (!userId) return;
        const headers = getHeaders();
        if (!headers['Authorization']) return;

        try {
            const res = await fetch('/api/presence', {
                headers,
            });
            if (res.ok) {
                const data = await res.json();
                setPresenceData(data);
            }
        } catch (err) {
            console.warn('[usePresence] fetch failed:', err instanceof Error ? err.message : err);
        }
    }, [getHeaders]);

    useEffect(() => {
        const userId = getUserId();
        if (!userId) return;

        sendHeartbeat();
        fetchPresence();

        heartbeatRef.current = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL);
        intervalRef.current = setInterval(fetchPresence, POLL_INTERVAL);

        const handleVisibility = () => {
            if (document.visibilityState === 'visible') {
                sendHeartbeat();
                fetchPresence();
            }
        };
        document.addEventListener('visibilitychange', handleVisibility);

        const handleBeforeUnload = () => {
            const uid = getUserId();
            if (uid) {
                navigator.sendBeacon('/api/presence/heartbeat', '');
            }
        };
        window.addEventListener('beforeunload', handleBeforeUnload);

        return () => {
            if (heartbeatRef.current) clearInterval(heartbeatRef.current);
            if (intervalRef.current) clearInterval(intervalRef.current);
            document.removeEventListener('visibilitychange', handleVisibility);
            window.removeEventListener('beforeunload', handleBeforeUnload);
        };
    }, [sendHeartbeat, fetchPresence]);

    const isUserOnline = useCallback((userId: string) => {
        return presenceData.statusMap[userId] === 'Online';
    }, [presenceData.statusMap]);

    return {
        ...presenceData,
        isUserOnline,
        refreshPresence: fetchPresence,
    };
}
