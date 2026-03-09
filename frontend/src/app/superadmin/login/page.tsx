'use client';

import React, { useState, useEffect } from 'react';
import { Loader2, Eye, EyeOff, LogIn, Shield, User, Mail, Lock, Key } from 'lucide-react';
import { isSuperAdminAuthenticated, saveSuperAdminSession } from '@/lib/superadmin-auth';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

type Mode = 'loading' | 'login' | 'bootstrap';

export default function SuperAdminLoginPage() {
    const [mode, setMode] = useState<Mode>('loading');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [name, setName] = useState('');
    const [setupToken, setSetupToken] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (isSuperAdminAuthenticated()) {
            window.location.href = '/superadmin';
            return;
        }
        const doCheck = async () => {
            try {
                const res = await fetch('/api/superadmin/check');
                const data = await res.json();
                setMode(data.hasSuperAdmin ? 'login' : 'bootstrap');
            } catch {
                setMode('login');
            }
        };
        doCheck();
    }, []);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!email.trim() || !password.trim()) {
            setError('Preencha todos os campos');
            return;
        }
        setError('');
        setSubmitting(true);
        try {
            const res = await fetch('/api/superadmin/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email, password }),
                credentials: 'same-origin',
            });
            const data = await res.json();
            if (res.ok && data.token) {
                saveSuperAdminSession({ id: data.id, name: data.name, email: data.email, token: data.token });
                document.cookie = 'sa-auth=1; Path=/superadmin; SameSite=Lax; Max-Age=604800';
                window.location.href = '/superadmin';
            } else {
                setError(data.error || 'E-mail ou senha incorretos');
                setSubmitting(false);
            }
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : 'Erro desconhecido';
            setError(`Erro de conexão: ${msg}`);
            setSubmitting(false);
        }
    };

    const handleBootstrap = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim() || !email.trim() || !password.trim() || !setupToken.trim()) {
            setError('Preencha todos os campos');
            return;
        }
        if (password.length < 8) {
            setError('A senha deve ter no mínimo 8 caracteres');
            return;
        }
        setError('');
        setSubmitting(true);
        try {
            const res = await fetch('/api/superadmin/bootstrap', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'x-setup-token': setupToken,
                },
                body: JSON.stringify({ name, email, password }),
                credentials: 'same-origin',
            });
            const data = await res.json();
            if (res.ok && data.token) {
                saveSuperAdminSession({ id: data.id, name: data.name, email: data.email, token: data.token });
                document.cookie = 'sa-auth=1; Path=/superadmin; SameSite=Lax; Max-Age=604800';
                window.location.href = '/superadmin';
            } else {
                setError(data.error || 'Erro ao criar SuperAdmin');
                setSubmitting(false);
            }
        } catch {
            setError('Erro de conexão. Tente novamente.');
            setSubmitting(false);
        }
    };

    if (mode === 'loading') {
        return (
            <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-950">
                <div className="flex flex-col items-center gap-4">
                    <Shield className="w-12 h-12 text-[#2563EB] animate-pulse" />
                    <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
                    <p className="text-gray-500 text-sm">Carregando...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen flex items-center justify-center p-4 bg-gray-50 dark:bg-gray-950 relative overflow-hidden">
            <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-[-20%] left-[-10%] w-[60%] h-[60%] rounded-full bg-[#2563EB]/5 blur-3xl" />
                <div className="absolute bottom-[-20%] right-[-10%] w-[50%] h-[50%] rounded-full bg-[#2563EB]/3 blur-3xl" />
            </div>

            <div className="relative w-full max-w-md">
                <div className="flex flex-col items-center mb-8">
                    <div className="w-16 h-16 rounded-2xl bg-[#2563EB] flex items-center justify-center mb-4 shadow-lg shadow-[#2563EB]/30">
                        <Shield className="w-8 h-8 text-white" />
                    </div>
                    <h1 className="text-2xl font-bold text-gray-900 dark:text-white tracking-tight">
                        SuperAdmin
                    </h1>
                    <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                        {mode === 'bootstrap' ? 'Configuração inicial do sistema' : 'Acesso restrito ao painel administrativo'}
                    </p>
                </div>

                <div className="bg-white dark:bg-gray-900 rounded-2xl p-6 md:p-8 shadow-xl border border-gray-200 dark:border-gray-800">
                    {error && (
                        <div className="mb-4 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-sm font-medium">
                            {error}
                        </div>
                    )}

                    {mode === 'bootstrap' && (
                        <div className="mb-4 px-4 py-3 rounded-xl bg-blue-50 dark:bg-blue-500/10 border border-blue-200 dark:border-blue-500/20 text-blue-700 dark:text-blue-400 text-sm">
                            Nenhum SuperAdmin encontrado. Crie o primeiro administrador do sistema.
                        </div>
                    )}

                    <form onSubmit={mode === 'login' ? handleLogin : handleBootstrap} className="space-y-4">
                        {mode === 'bootstrap' && (
                            <>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                                        Nome completo
                                    </label>
                                    <div className="relative">
                                        <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                        <input
                                            type="text"
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            placeholder="Seu nome"
                                            autoFocus
                                            className="w-full pl-11 pr-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition-all"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                                        Token de configuração
                                    </label>
                                    <div className="relative">
                                        <Key className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                        <input
                                            type="text"
                                            value={setupToken}
                                            onChange={(e) => setSetupToken(e.target.value)}
                                            placeholder="Token de setup"
                                            className="w-full pl-11 pr-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition-all"
                                        />
                                    </div>
                                </div>
                            </>
                        )}

                        <div>
                            <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                                E-mail
                            </label>
                            <div className="relative">
                                <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    placeholder="admin@empresa.com"
                                    autoFocus={mode === 'login'}
                                    autoComplete="email"
                                    className="w-full pl-11 pr-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition-all"
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">
                                Senha
                            </label>
                            <div className="relative">
                                <Lock className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    placeholder={mode === 'bootstrap' ? 'Mínimo 8 caracteres' : 'Sua senha'}
                                    autoComplete={mode === 'bootstrap' ? 'new-password' : 'current-password'}
                                    className="w-full pl-11 pr-12 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition-all"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-300 transition-colors"
                                >
                                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={submitting}
                            className="w-full py-3 rounded-xl bg-[#2563EB] text-white font-semibold text-sm hover:bg-[#1d4ed8] active:scale-[0.98] transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-[#2563EB]/20"
                        >
                            {submitting ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <LogIn className="w-4 h-4" />
                            )}
                            {submitting ? 'Processando...' : mode === 'bootstrap' ? 'Criar SuperAdmin' : 'Entrar'}
                        </button>
                    </form>
                </div>

                <div className="flex items-center justify-center gap-3 mt-8">
                    <ThemeToggle />
                    <p className="text-[11px] text-gray-400 dark:text-gray-600">
                        Painel de Administração do Sistema
                    </p>
                </div>
            </div>
        </div>
    );
}
