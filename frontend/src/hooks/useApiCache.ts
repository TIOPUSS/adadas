'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { getAuthHeaders } from '@/lib/auth';

interface CacheEntry<T> {
    data: T;
    timestamp: number;
}

const MAX_CACHE_SIZE = 100;
const cache = new Map<string, CacheEntry<any>>();

const DEFAULT_TTL = 30_000;
const STALE_TTL = 120_000;

function evictOldest() {
    if (cache.size <= MAX_CACHE_SIZE) return;
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
}

export function useApiCache<T>(
    url: string | null,
    options: {
        ttl?: number;
        staleTtl?: number;
        enabled?: boolean;
        refetchInterval?: number;
    } = {}
) {
    const {
        ttl = DEFAULT_TTL,
        staleTtl = STALE_TTL,
        enabled = true,
        refetchInterval,
    } = options;

    const [data, setData] = useState<T | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const intervalRef = useRef<NodeJS.Timeout | null>(null);
    const mountedRef = useRef(true);

    const fetchData = useCallback(async (isBackground = false) => {
        if (!url || !enabled) return;

        const cached = cache.get(url);
        const now = Date.now();

        if (cached && (now - cached.timestamp) < ttl) {
            if (data === null || data !== cached.data) {
                setData(cached.data);
                setLoading(false);
            }
            return;
        }

        if (cached && !isBackground) {
            setData(cached.data);
            setLoading(false);
        }

        if (!isBackground) setLoading(data === null);

        try {
            const res = await fetch(url, {
                headers: getAuthHeaders(),
            });
            if (!res.ok) throw new Error(`${res.status}`);
            const result = await res.json();

            if (!mountedRef.current) return;

            evictOldest();
            cache.set(url, { data: result, timestamp: Date.now() });
            setData(result);
            setError(null);
        } catch (err: any) {
            if (!mountedRef.current) return;
            if (!data && cached && (now - cached.timestamp) < staleTtl) {
                setData(cached.data);
            }
            setError(err.message);
        } finally {
            if (mountedRef.current) setLoading(false);
        }
    }, [url, enabled, ttl, staleTtl, data]);

    useEffect(() => {
        mountedRef.current = true;

        if (url && enabled) {
            const cached = cache.get(url);
            if (cached) {
                setData(cached.data);
                setLoading(false);
                if ((Date.now() - cached.timestamp) > ttl) {
                    fetchData(true);
                }
            } else {
                fetchData();
            }
        }

        if (refetchInterval && url && enabled) {
            intervalRef.current = setInterval(() => fetchData(true), refetchInterval);
        }

        return () => {
            mountedRef.current = false;
            if (intervalRef.current) clearInterval(intervalRef.current);
        };
    }, [url, enabled, refetchInterval]);

    const refetch = useCallback(() => {
        if (url) cache.delete(url);
        return fetchData();
    }, [url, fetchData]);

    return { data, loading, error, refetch };
}

export function invalidateCache(urlPattern?: string) {
    if (!urlPattern) {
        cache.clear();
        return;
    }
    for (const key of cache.keys()) {
        if (key.includes(urlPattern)) {
            cache.delete(key);
        }
    }
}
