'use client';

import React, { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { Sidebar } from '@/components/layout/Sidebar';
import { AuthContext, type AuthUser } from '@/hooks/useAuth';
import { getUserId, getUserName, getUserRole, getUserDeptId, clearSession, getLoginUrl } from '@/lib/auth';
import { getImpersonation, clearImpersonation } from '@/lib/superadmin-auth';
import { useTenantBranding } from '@/hooks/useTenantBranding';
import { GlassProvider } from '@/components/GlassProvider';
import { ArrowLeft, Shield } from 'lucide-react';

export default function AppLayout({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const [authUser, setAuthUser] = useState<AuthUser | null>(null);
    const [isLoaded, setIsLoaded] = useState(false);
    const [impersonation, setImpersonationState] = useState<{ slug: string; name: string } | null>(null);
    const { branding } = useTenantBranding();

    useEffect(() => {
        const id = getUserId();
        const role = getUserRole();
        if (id && role) {
            setAuthUser({
                id,
                name: getUserName() || '',
                role,
                deptId: getUserDeptId() || '',
            });
        }
        setImpersonationState(getImpersonation());
        setIsLoaded(true);
    }, []);

    useEffect(() => {
        if (isLoaded && !authUser) {
            router.replace(getLoginUrl());
        }
    }, [isLoaded, authUser, router]);

    useEffect(() => {
        if (!branding) return;
        const root = document.documentElement;
        if (branding.primaryColor) root.style.setProperty('--color-primary', branding.primaryColor);
        if (branding.secondaryColor) root.style.setProperty('--color-secondary', branding.secondaryColor);
        if (branding.accentColor) root.style.setProperty('--color-accent', branding.accentColor);
        if (branding.darkMode) root.classList.add('dark');
        if (branding.faviconUrl) {
            let link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
            if (!link) {
                link = document.createElement('link');
                link.rel = 'icon';
                document.head.appendChild(link);
            }
            link.href = branding.faviconUrl;
        }
    }, [branding]);

    const handleReturnToSuperAdmin = () => {
        clearSession();
        clearImpersonation();
        router.push('/superadmin/tenants');
    };

    if (!isLoaded) {
        return (
            <div className="flex items-center justify-center h-screen bg-gray-50 dark:bg-gray-950">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600" />
            </div>
        );
    }

    if (!authUser) {
        return null;
    }

    return (
        <AuthContext.Provider value={authUser}>
            <GlassProvider>
                <div className="flex flex-col h-screen overflow-hidden">
                    <div className="flex flex-1 overflow-hidden">
                        <Sidebar />
                        <main className="flex-1 flex flex-col min-h-0 min-w-0">
                            {children}
                        </main>
                    </div>
                    {impersonation && (
                        <div className="bg-amber-500 text-white px-3 py-1.5 flex items-center justify-between text-xs shrink-0">
                            <div className="flex items-center gap-2">
                                <Shield className="w-3.5 h-3.5" />
                                <span className="font-medium">
                                    Superadmin — {impersonation.name}
                                </span>
                            </div>
                            <button
                                onClick={handleReturnToSuperAdmin}
                                className="flex items-center gap-1 bg-white/20 hover:bg-white/30 px-2.5 py-1 rounded-md transition-colors font-medium"
                            >
                                <ArrowLeft className="w-3 h-3" />
                                Voltar
                            </button>
                        </div>
                    )}
                </div>
            </GlassProvider>
        </AuthContext.Provider>
    );
}
