const TOKEN_KEY = 'app-token';
const REFRESH_TOKEN_KEY = 'app-refresh-token';
const USER_ID_KEY = 'app-user-id';
const USER_NAME_KEY = 'app-user-name';
const USER_ROLE_KEY = 'app-user-role';
const USER_DEPT_KEY = 'app-user-dept';
const USER_DEPT_ID_KEY = 'app-user-dept-id';
const TENANT_SLUG_KEY = 'app-tenant-slug';

function safeGetItem(key: string): string | null {
    try {
        if (typeof window === 'undefined') return null;
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

function safeSetItem(key: string, value: string): void {
    try {
        localStorage.setItem(key, value);
    } catch {}
}

function safeRemoveItem(key: string): void {
    try {
        localStorage.removeItem(key);
    } catch {}
}

export function getAuthHeaders(): Record<string, string> {
    const token = safeGetItem(TOKEN_KEY);
    if (!token) return {};
    return { 'Authorization': `Bearer ${token}` };
}

export function getToken(): string | null {
    return safeGetItem(TOKEN_KEY);
}

export function getUserId(): string | null {
    return safeGetItem(USER_ID_KEY);
}

export function getUserRole(): string | null {
    return safeGetItem(USER_ROLE_KEY);
}

export function getUserDeptId(): string | null {
    return safeGetItem(USER_DEPT_ID_KEY);
}

export function getUserName(): string | null {
    return safeGetItem(USER_NAME_KEY);
}

export function saveSession(data: {
    id: string;
    name: string;
    role: string;
    token: string;
    refreshToken?: string;
    department?: { id: string; name: string } | null;
    tenantSlug?: string;
}) {
    safeSetItem(TOKEN_KEY, data.token);
    if (data.refreshToken) safeSetItem(REFRESH_TOKEN_KEY, data.refreshToken);
    safeSetItem(USER_ID_KEY, data.id);
    safeSetItem(USER_NAME_KEY, data.name);
    safeSetItem(USER_ROLE_KEY, data.role);
    safeSetItem(USER_DEPT_KEY, data.department?.name || 'Global');
    safeSetItem(USER_DEPT_ID_KEY, data.department?.id || '');
    if (data.tenantSlug) safeSetItem(TENANT_SLUG_KEY, data.tenantSlug);
}

export function getTenantSlug(): string | null {
    return safeGetItem(TENANT_SLUG_KEY);
}

export function getLoginUrl(): string {
    const slug = safeGetItem(TENANT_SLUG_KEY);
    return slug ? `/org/${slug}/login` : '/superadmin/login';
}

export function setSessionCookie() {
    if (typeof document !== 'undefined') {
        document.cookie = 'app-auth=1; Path=/; SameSite=Lax; Max-Age=604800';
    }
}

export function clearSessionCookie() {
    if (typeof document !== 'undefined') {
        document.cookie = 'app-auth=; Path=/; Max-Age=0; SameSite=Lax';
    }
}

export function clearSession() {
    const loginUrl = getLoginUrl();
    safeRemoveItem(TOKEN_KEY);
    safeRemoveItem(REFRESH_TOKEN_KEY);
    safeRemoveItem(USER_ID_KEY);
    safeRemoveItem(USER_NAME_KEY);
    safeRemoveItem(USER_ROLE_KEY);
    safeRemoveItem(USER_DEPT_KEY);
    safeRemoveItem(USER_DEPT_ID_KEY);
    try { localStorage.removeItem('app-tenant-branding'); } catch {}
    safeRemoveItem(TENANT_SLUG_KEY);
    clearSessionCookie();
    return loginUrl;
}

export function isAuthenticated(): boolean {
    return !!getToken() && !!getUserId();
}

let refreshTimer: ReturnType<typeof setTimeout> | null = null;

async function doRefresh(): Promise<boolean> {
    const rt = safeGetItem(REFRESH_TOKEN_KEY);
    const token = getToken();

    try {
        const res = await fetch('/api/auth/refresh', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
            },
            body: rt ? JSON.stringify({ refreshToken: rt }) : undefined,
        });

        if (res.ok) {
            const data = await res.json();
            if (data.token) safeSetItem(TOKEN_KEY, data.token);
            if (data.refreshToken) safeSetItem(REFRESH_TOKEN_KEY, data.refreshToken);
            return true;
        }
    } catch {}
    return false;
}

export function startTokenRefresh() {
    if (refreshTimer) clearInterval(refreshTimer);
    refreshTimer = setInterval(async () => {
        const token = getToken();
        if (!token) return;

        const ok = await doRefresh();
        if (!ok) {
            const loginUrl = clearSession();
            window.location.href = loginUrl;
        }
    }, 50 * 60 * 1000);
}

export function stopTokenRefresh() {
    if (refreshTimer) {
        clearInterval(refreshTimer);
        refreshTimer = null;
    }
}

let isRefreshing = false;
let refreshPromise: Promise<boolean> | null = null;

export async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
    const headers = {
        ...getAuthHeaders(),
        ...(options.headers || {}),
    };

    const res = await fetch(url, { ...options, headers });

    if (res.status === 401) {
        if (!isRefreshing) {
            isRefreshing = true;
            refreshPromise = doRefresh().finally(() => { isRefreshing = false; });
        }

        const ok = await refreshPromise;
        if (ok) {
            const retryHeaders = {
                ...getAuthHeaders(),
                ...(options.headers || {}),
            };
            return fetch(url, { ...options, headers: retryHeaders });
        }

        const loginUrl = clearSession();
        if (typeof window !== 'undefined') {
            window.location.href = loginUrl;
        }
    }

    return res;
}
