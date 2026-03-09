import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';

const BACKEND_PORTS = [3001, 3002];
const SA_COOKIE = 'sa-session';

let cachedBackendUrl: string | null = null;

async function findBackendUrl(): Promise<string> {
    if (cachedBackendUrl) return cachedBackendUrl;

    if (process.env.BACKEND_URL) {
        cachedBackendUrl = process.env.BACKEND_URL;
        return cachedBackendUrl;
    }

    if (process.env.BACKEND_PORT) {
        cachedBackendUrl = `http://127.0.0.1:${process.env.BACKEND_PORT}`;
        return cachedBackendUrl;
    }

    for (const port of BACKEND_PORTS) {
        try {
            const res = await fetch(`http://127.0.0.1:${port}/health`, {
                signal: AbortSignal.timeout(1500),
            });
            if (res.ok) {
                cachedBackendUrl = `http://127.0.0.1:${port}`;
                console.log(`[superadmin-route] Backend found at port ${port}`);
                return cachedBackendUrl;
            }
        } catch {}
    }

    cachedBackendUrl = `http://127.0.0.1:${BACKEND_PORTS[0]}`;
    return cachedBackendUrl;
}

async function proxyRequest(req: NextRequest, params: Promise<{ path: string[] }>) {
    try {
        const { path } = await params;
        const backendPath = `/superadmin/${path.join('/')}`;
        const url = new URL(req.url);
        const queryString = url.search;

        const headers: Record<string, string> = {};

        if (req.method !== 'GET' && req.method !== 'HEAD') {
            headers['Content-Type'] = 'application/json';
        }

        let authHeader = req.headers.get('authorization');
        if (!authHeader) {
            const cookieStore = await cookies();
            const sessionCookie = cookieStore.get(SA_COOKIE);
            if (sessionCookie) {
                try {
                    const session = JSON.parse(sessionCookie.value);
                    if (session.token) {
                        authHeader = `Bearer ${session.token}`;
                    }
                } catch {}
            }
        }
        if (authHeader) {
            headers['Authorization'] = authHeader;
        }

        const xSetupToken = req.headers.get('x-setup-token');
        if (xSetupToken) {
            headers['x-setup-token'] = xSetupToken;
        }

        const fetchOptions: RequestInit = {
            method: req.method,
            headers,
        };

        if (req.method !== 'GET' && req.method !== 'HEAD') {
            try {
                const body = await req.json();
                fetchOptions.body = JSON.stringify(body);
            } catch {}
        }

        const backendUrl = await findBackendUrl();
        const fullUrl = `${backendUrl}${backendPath}${queryString}`;
        const backendRes = await fetch(fullUrl, fetchOptions);
        const contentType = backendRes.headers.get('content-type') || '';

        if (path[0] === 'login' && req.method === 'POST' && backendRes.ok) {
            const data = await backendRes.json();
            if (data.token) {
                const sessionData = JSON.stringify({
                    token: data.token,
                    id: data.id,
                    name: data.name,
                    email: data.email,
                });

                const response = NextResponse.json(data, { status: 200 });
                response.cookies.set(SA_COOKIE, sessionData, {
                    httpOnly: true,
                    secure: process.env.NODE_ENV === 'production',
                    sameSite: 'lax',
                    path: '/',
                    maxAge: 60 * 60 * 24,
                });
                return response;
            }
        }

        if (path[0] === 'logout' || (backendRes.status === 401 && path[0] !== 'login' && path[0] !== 'check')) {
            const response = contentType.includes('application/json')
                ? NextResponse.json(await backendRes.json(), { status: backendRes.status })
                : new NextResponse(await backendRes.text(), { status: backendRes.status });

            if (path[0] === 'logout') {
                response.cookies.delete(SA_COOKIE);
            }
            return response;
        }

        if (contentType.includes('application/json')) {
            const data = await backendRes.json();
            return NextResponse.json(data, { status: backendRes.status });
        }

        const text = await backendRes.text();
        return new NextResponse(text, { status: backendRes.status });
    } catch (error: unknown) {
        cachedBackendUrl = null;
        console.error('[superadmin-route] Proxy error:', error);
        return NextResponse.json(
            { error: 'Backend indisponível. Verifique se o servidor está rodando.' },
            { status: 502 }
        );
    }
}

export async function GET(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
    const { path } = await context.params;

    if (path[0] === 'session') {
        const cookieStore = await cookies();
        const sessionCookie = cookieStore.get(SA_COOKIE);
        if (sessionCookie) {
            try {
                const session = JSON.parse(sessionCookie.value);
                return NextResponse.json({
                    authenticated: true,
                    id: session.id,
                    name: session.name,
                    email: session.email,
                });
            } catch {}
        }
        return NextResponse.json({ authenticated: false });
    }

    if (path[0] === 'logout') {
        const response = NextResponse.json({ ok: true });
        response.cookies.delete(SA_COOKIE);
        return response;
    }

    return proxyRequest(req, context.params);
}

export async function POST(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
    return proxyRequest(req, context.params);
}

export async function PUT(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
    return proxyRequest(req, context.params);
}

export async function PATCH(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
    return proxyRequest(req, context.params);
}

export async function DELETE(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
    return proxyRequest(req, context.params);
}
