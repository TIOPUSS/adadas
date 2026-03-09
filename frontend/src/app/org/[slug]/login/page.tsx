"use client"

import React, { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Loader2, Eye, EyeOff, LogIn, Mail, Lock } from 'lucide-react';
import { saveSession, isAuthenticated, startTokenRefresh, setSessionCookie } from '@/lib/auth';

interface TenantTheme {
    id: string;
    name: string;
    slug: string;
    logoUrl: string | null;
    primaryColor: string;
    secondaryColor: string;
    accentColor: string;
    darkMode: boolean;
    favicon: string;
    loginBgUrl: string;
}

export default function TenantLoginPage() {
    const router = useRouter();
    const params = useParams();
    const slug = params.slug as string;

    const [theme, setTheme] = useState<TenantTheme | null>(null);
    const [loading, setLoading] = useState(true);
    const [notFound, setNotFound] = useState(false);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (isAuthenticated()) {
            router.push('/dashboard');
            return;
        }
        loadTheme();
    }, [slug]);

    const loadTheme = async () => {
        try {
            const res = await fetch(`/api/tenant/theme/${slug}`);
            if (res.ok) {
                const data = await res.json();
                setTheme(data);
            } else {
                setNotFound(true);
            }
        } catch {
            setNotFound(true);
        } finally {
            setLoading(false);
        }
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email.trim() || !password.trim()) {
            setError('Preencha todos os campos');
            return;
        }
        setError('');
        setSubmitting(true);
        try {
            const res = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
            });
            const data = await res.json();
            if (res.ok && data.token) {
                saveSession({ ...data, tenantSlug: slug });
                setSessionCookie();
                document.cookie = `app-tenant-slug=${slug}; Path=/; SameSite=Lax; Max-Age=604800`;
                startTokenRefresh();
                router.push('/dashboard');
            } else {
                setError(data.error || 'E-mail ou senha incorretos');
            }
        } catch {
            setError('Erro de conexao. Tente novamente.');
        } finally {
            setSubmitting(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950">
                <Loader2 className="w-8 h-8 animate-spin text-blue-600" />
            </div>
        );
    }

    if (notFound) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950">
                <div className="text-center">
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">Empresa nao encontrada</h1>
                    <p className="text-gray-500">O link que voce acessou nao corresponde a nenhuma empresa cadastrada.</p>
                </div>
            </div>
        );
    }

    const primaryColor = theme?.primaryColor || '#2563EB';

    return (
        <div
            className="min-h-screen flex items-center justify-center p-4"
            style={{
                background: theme?.loginBgUrl
                    ? `url(${theme.loginBgUrl}) center/cover no-repeat`
                    : `linear-gradient(135deg, ${primaryColor}15 0%, ${primaryColor}05 100%)`,
            }}
        >
            <div className="w-full max-w-md">
                <div className="flex flex-col items-center mb-8">
                    {theme?.logoUrl ? (
                        <img src={theme.logoUrl} alt={theme.name} className="h-16 mb-4 object-contain" />
                    ) : (
                        <h2 className="text-3xl font-bold mb-4" style={{ color: primaryColor }}>
                            {theme?.name}
                        </h2>
                    )}
                    <p className="text-sm text-gray-500 dark:text-gray-400">
                        Entre na sua conta para continuar
                    </p>
                </div>

                <div className="bg-white dark:bg-gray-900 rounded-2xl p-6 md:p-8 shadow-xl border border-gray-200 dark:border-gray-800">
                    {error && (
                        <div className="mb-4 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-red-600 dark:text-red-400 text-sm">
                            {error}
                        </div>
                    )}

                    <form onSubmit={handleLogin} className="space-y-4">
                        <div>
                            <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wider">
                                E-mail
                            </label>
                            <div className="relative">
                                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="seu@email.com"
                                    autoFocus
                                    autoComplete="email"
                                    className="w-full pl-11 pr-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:ring-2 transition-all"
                                    style={{ '--tw-ring-color': primaryColor + '40' } as any}
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-gray-500 mb-1.5 uppercase tracking-wider">
                                Senha
                            </label>
                            <div className="relative">
                                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder="Sua senha"
                                    autoComplete="current-password"
                                    className="w-full pl-11 pr-12 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm focus:outline-none focus:ring-2 transition-all"
                                    style={{ '--tw-ring-color': primaryColor + '40' } as any}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                                >
                                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-3 rounded-xl text-white font-semibold text-sm hover:brightness-110 active:scale-[0.98] transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg"
                            style={{ backgroundColor: primaryColor }}
                        >
                            {submitting ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <LogIn className="w-4 h-4" />
                            )}
                            {submitting ? 'Entrando...' : 'Entrar'}
                        </button>
                    </form>
                </div>

                <p className="text-center text-[11px] text-gray-400 mt-8">
                    {theme?.name} - Plataforma de Atendimento
                </p>
            </div>
        </div>
    );
}
