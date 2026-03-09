'use client';
import { useState, useEffect, useRef, useCallback } from 'react';
import { getCached, setCache, subscribe } from '@/lib/api-cache';
import { getAuthHeaders } from '@/lib/auth';

interface UseCachedFetchOptions {
  ttl?: number;
  enabled?: boolean;
  headers?: Record<string, string>;
}

interface UseCachedFetchResult<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
  refetch: () => void;
}

export function useCachedFetch<T>(
  url: string | null,
  options: UseCachedFetchOptions = {}
): UseCachedFetchResult<T> {
  const { ttl = 60_000, enabled = true, headers: extraHeaders } = options;

  const [data, setData] = useState<T | null>(() => {
    if (!url || !enabled) return null;
    return getCached<T>(url, ttl);
  });
  const [loading, setLoading] = useState(() => {
    if (!url || !enabled) return false;
    return !getCached<T>(url, ttl);
  });
  const [error, setError] = useState<string | null>(null);
  const mountedRef = useRef(true);
  const fetchIdRef = useRef(0);

  const doFetch = useCallback(() => {
    if (!url || !enabled) return;

    const fetchId = ++fetchIdRef.current;
    const currentUrl = url;

    const hasCached = getCached<T>(currentUrl, ttl);
    if (!hasCached) setLoading(true);

    const authHeaders = getAuthHeaders();
    fetch(currentUrl, {
      headers: { ...authHeaders, ...extraHeaders },
    })
      .then(r => {
        if (!r.ok) throw new Error(`${r.status}`);
        return r.json();
      })
      .then(result => {
        if (!mountedRef.current || fetchId !== fetchIdRef.current) return;
        setData(result);
        setCache(currentUrl, result);
        setLoading(false);
        setError(null);
      })
      .catch(err => {
        if (!mountedRef.current || fetchId !== fetchIdRef.current) return;
        console.warn(`[useCachedFetch] ${currentUrl}:`, err.message);
        setError(err.message);
        setLoading(false);
      });
  }, [url, enabled, ttl, extraHeaders]);

  useEffect(() => {
    mountedRef.current = true;

    if (!url || !enabled) {
      setData(null);
      setLoading(false);
      return () => { mountedRef.current = false; };
    }

    const cached = getCached<T>(url, ttl);
    if (cached) {
      setData(cached);
      setLoading(false);
    }

    doFetch();

    return () => { mountedRef.current = false; };
  }, [url, enabled, doFetch, ttl]);

  useEffect(() => {
    if (!url) return;
    return subscribe(url, (newData: unknown) => {
      if (mountedRef.current) {
        setData(newData as T);
        setLoading(false);
      }
    });
  }, [url]);

  return { data, loading, error, refetch: doFetch };
}
