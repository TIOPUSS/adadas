'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Shield, BarChart3, Building2, Activity, ClipboardList, CreditCard, LogOut, DollarSign, Users, Key } from 'lucide-react';
import { clearSuperAdminSession, getSuperAdminName } from '@/lib/superadmin-auth';
import { useEffect, useState } from 'react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';

const navLinks = [
    { label: 'Dashboard', href: '/superadmin', icon: BarChart3, exact: true },
    { label: 'Empresas', href: '/superadmin/tenants', icon: Building2, exact: false },
    { label: 'Financeiro', href: '/superadmin/financeiro', icon: DollarSign, exact: false },
    { label: 'Planos', href: '/superadmin/planos', icon: CreditCard, exact: false },
    { label: 'Sistema', href: '/superadmin/system', icon: Activity, exact: false },
    { label: 'Admins', href: '/superadmin/admins', icon: Users, exact: false },
    { label: 'Chaves IA', href: '/superadmin/api-keys', icon: Key, exact: false },
    { label: 'Auditoria', href: '/superadmin/audit', icon: ClipboardList, exact: false },
];

export default function SuperAdminHeader() {
    const pathname = usePathname();
    const [adminName, setAdminName] = useState('');

    useEffect(() => {
        setAdminName(getSuperAdminName() || 'Super Admin');
    }, []);

    const handleLogout = () => {
        clearSuperAdminSession();
        window.location.href = '/superadmin/login';
    };

    const isActive = (href: string, exact: boolean) => {
        if (exact) return pathname === href;
        return pathname.startsWith(href);
    };

    return (
        <header className="bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 sticky top-0 z-30">
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
                <div className="flex items-center justify-between h-16">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg bg-[#2563EB] flex items-center justify-center">
                            <Shield className="w-4 h-4 text-white" />
                        </div>
                        <span className="font-bold text-gray-900 dark:text-white text-lg">SuperAdmin</span>
                    </div>
                    <div className="flex items-center gap-3">
                        <span suppressHydrationWarning className="text-sm text-gray-600 dark:text-gray-400 hidden sm:block">{adminName}</span>
                        <ThemeToggle />
                        <button
                            onClick={handleLogout}
                            className="flex items-center gap-2 px-3 py-2 rounded-lg text-sm text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                        >
                            <LogOut className="w-4 h-4" />
                            <span className="hidden sm:inline">Sair</span>
                        </button>
                    </div>
                </div>
            </div>
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-0">
                <nav className="flex gap-1 bg-white dark:bg-gray-900 rounded-xl p-1 border border-gray-200 dark:border-gray-800 mb-0 overflow-x-auto scrollbar-hide">
                    {navLinks.map((link) => {
                        const active = isActive(link.href, link.exact);
                        return (
                            <Link
                                key={link.href}
                                href={link.href}
                                className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                                    active
                                        ? 'bg-[#2563EB] text-white'
                                        : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'
                                }`}
                            >
                                <link.icon className="w-3.5 h-3.5" />
                                {link.label}
                            </Link>
                        );
                    })}
                </nav>
            </div>
        </header>
    );
}
