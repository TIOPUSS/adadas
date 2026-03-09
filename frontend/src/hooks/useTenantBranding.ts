'use client';

import { useEffect, useRef } from 'react';
import { getAuthHeaders } from '@/lib/auth';
import { useGlobalStore } from '@/store/useGlobalStore';

const CACHE_TTL = 5 * 60 * 1000;

export function clearBrandingCache() {
    useGlobalStore.getState().clearBrandingCache();
}

export function useTenantBranding() {
    const branding = useGlobalStore(s => s.cachedBranding);
    const fetchedAt = useGlobalStore(s => s.brandingFetchedAt);
    const setCache = useGlobalStore(s => s.setBrandingCache);
    const fetchingRef = useRef(false);

    useEffect(() => {
        const cacheValid = branding && fetchedAt > 0 && (Date.now() - fetchedAt < CACHE_TTL);
        if (cacheValid || fetchingRef.current) return;

        const headers = getAuthHeaders();
        if (!headers['Authorization']) return;

        fetchingRef.current = true;

        fetch('/api/tenant/my-branding', { headers })
            .then(res => {
                if (!res.ok) throw new Error(`Branding fetch failed: ${res.status}`);
                return res.json();
            })
            .then(data => {
                if (data) setCache(data);
            })
            .catch((err) => {
                console.warn('[useTenantBranding]', err.message);
            })
            .finally(() => { fetchingRef.current = false; });
    }, [branding, fetchedAt, setCache]);

    return { branding, loading: !branding && fetchedAt === 0 };
}
