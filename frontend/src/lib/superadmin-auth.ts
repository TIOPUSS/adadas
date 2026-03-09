const SA_TOKEN_KEY = 'sa-token';
const SA_ID_KEY = 'sa-id';
const SA_NAME_KEY = 'sa-name';
const SA_EMAIL_KEY = 'sa-email';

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

export function getSuperAdminToken(): string | null {
    return safeGetItem(SA_TOKEN_KEY);
}

export function isSuperAdminAuthenticated(): boolean {
    return !!safeGetItem(SA_TOKEN_KEY) && !!safeGetItem(SA_ID_KEY);
}

export function saveSuperAdminSession(data: { id: string; name: string; email: string; token: string }) {
    safeSetItem(SA_TOKEN_KEY, data.token);
    safeSetItem(SA_ID_KEY, data.id);
    safeSetItem(SA_NAME_KEY, data.name);
    safeSetItem(SA_EMAIL_KEY, data.email);
}

export function clearSuperAdminSession() {
    safeRemoveItem(SA_TOKEN_KEY);
    safeRemoveItem(SA_ID_KEY);
    safeRemoveItem(SA_NAME_KEY);
    safeRemoveItem(SA_EMAIL_KEY);
    if (typeof document !== 'undefined') {
        document.cookie = 'sa-auth=; Path=/superadmin; Max-Age=0; SameSite=Lax';
    }
}

export function getSuperAdminName(): string | null {
    return safeGetItem(SA_NAME_KEY);
}

export function getSuperAdminEmail(): string | null {
    return safeGetItem(SA_EMAIL_KEY);
}

export function getSuperAdminHeaders(): Record<string, string> {
    const token = safeGetItem(SA_TOKEN_KEY);
    if (!token) return {};
    return { 'Authorization': `Bearer ${token}` };
}

export async function checkSuperAdminSession(): Promise<{ authenticated: boolean; id?: string; name?: string; email?: string }> {
    if (isSuperAdminAuthenticated()) {
        return {
            authenticated: true,
            id: safeGetItem(SA_ID_KEY) || undefined,
            name: safeGetItem(SA_NAME_KEY) || undefined,
            email: safeGetItem(SA_EMAIL_KEY) || undefined,
        };
    }
    return { authenticated: false };
}

export async function superadminFetch(url: string, options: RequestInit = {}): Promise<Response> {
    const headers = {
        ...getSuperAdminHeaders(),
        ...(options.headers || {}),
    };

    const res = await fetch(url, { ...options, headers });

    if (res.status === 401) {
        clearSuperAdminSession();
        if (typeof window !== 'undefined') {
            window.location.href = '/superadmin/login';
        }
    }

    return res;
}

const IMPERSONATION_KEY = 'sa-impersonating';

export function setImpersonating(tenantSlug: string, tenantName: string) {
    try { localStorage.setItem(IMPERSONATION_KEY, JSON.stringify({ slug: tenantSlug, name: tenantName })); } catch {}
}

export function getImpersonation(): { slug: string; name: string } | null {
    try {
        const val = localStorage.getItem(IMPERSONATION_KEY);
        if (!val) return null;
        return JSON.parse(val);
    } catch { return null; }
}

export function clearImpersonation() {
    try { localStorage.removeItem(IMPERSONATION_KEY); } catch {}
}

export function isImpersonating(): boolean {
    try { return !!localStorage.getItem(IMPERSONATION_KEY); } catch { return false; }
}
