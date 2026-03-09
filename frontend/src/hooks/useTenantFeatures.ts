'use client';

import { useEffect, useRef } from 'react';
import { getAuthHeaders } from '@/lib/auth';
import { useGlobalStore, TenantFeatures } from '@/store/useGlobalStore';

const CACHE_TTL = 30 * 1000;

export function clearFeaturesCache() {
    useGlobalStore.getState().clearFeaturesCache();
}

export function useTenantFeatures(): TenantFeatures {
    const features = useGlobalStore(s => s.cachedFeatures);
    const fetchedAt = useGlobalStore(s => s.featuresFetchedAt);
    const setCache = useGlobalStore(s => s.setFeaturesCache);
    const fetchingRef = useRef(false);

    useEffect(() => {
        const cacheValid = fetchedAt > 0 && (Date.now() - fetchedAt < CACHE_TTL);
        if (cacheValid || fetchingRef.current) return;

        const headers = getAuthHeaders();
        if (!headers['Authorization']) return;

        fetchingRef.current = true;

        fetch('/api/tenant/features', { headers })
            .then(res => {
                if (!res.ok) throw new Error(`Features fetch failed: ${res.status}`);
                return res.json();
            })
            .then(data => {
                if (data) setCache(data);
            })
            .catch((err) => {
                console.warn('[useTenantFeatures]', err.message);
            })
            .finally(() => { fetchingRef.current = false; });
    }, [fetchedAt, setCache]);

    return features;
}
