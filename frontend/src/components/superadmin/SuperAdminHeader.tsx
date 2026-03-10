'use client';

import { useState, useEffect, memo } from 'react';
import { usePathname } from 'next/navigation';
import {
    BarChart3, Building2, DollarSign, CreditCard, Activity,
    Users, Key, ClipboardList, MessageSquare, Shield,
    LogOut, Menu, X, Server,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { clearSuperAdminSession, getSuperAdminName } from '@/lib/superadmin-auth';
import {
    NavLink,
    NavButton,
    MobileNavLink,
    MobileMenuLink,
    PortalTooltip,
    useTooltipHover,
} from '@/components/ui/NavigationItems';

const BRAND_COLOR = '#2563EB';

const getActivePage = (path: string): string => {
    if (path === '/superadmin') return 'dashboard';
    if (path.startsWith('/superadmin/tenants')) return 'tenants';
    if (path.startsWith('/superadmin/financeiro')) return 'financeiro';
    if (path.startsWith('/superadmin/planos')) return 'planos';
    if (path.startsWith('/superadmin/system')) return 'system';
    if (path.startsWith('/superadmin/admins')) return 'admins';
    if (path.startsWith('/superadmin/api-keys')) return 'api-keys';
    if (path.startsWith('/superadmin/audit')) return 'audit';
    if (path.startsWith('/superadmin/conversas')) return 'conversas';
    if (path.startsWith('/superadmin/fc-agent')) return 'fc-agent';
    return 'dashboard';
};

function AdminAvatar({ name }: { name: string }) {
    const { show, ref, onEnter, onLeave } = useTooltipHover();
    const initials = name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();

    return (
        <div ref={ref as React.Ref<HTMLDivElement>} className="relative mb-2" onMouseEnter={onEnter} onMouseLeave={onLeave}>
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold bg-violet-500/15 text-violet-400">
                {initials}
            </div>
            <PortalTooltip
                text={<><span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '0.025em' }}>{name}</span><span style={{ display: 'block', fontSize: 11, color: 'rgba(255,255,255,0.7)', fontWeight: 500 }}>Super Administrador</span></>}
                visible={show}
                anchorRef={ref}
            />
        </div>
    );
}

export default memo(function SuperAdminSidebar() {
    const pathname = usePathname();
    const activePage = getActivePage(pathname);
    const [adminName, setAdminName] = useState('');
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    useEffect(() => {
        setAdminName(getSuperAdminName() || 'Super Admin');
    }, []);

    const handleLogout = () => {
        clearSuperAdminSession();
        window.location.href = '/superadmin/login';
    };

    const closeMobile = () => setMobileMenuOpen(false);

    const nl = (icon: React.ElementType, page: string, tooltip: string, href: string) => (
        <NavLink icon={icon} active={activePage === page} tooltip={tooltip} href={href} brandColor={BRAND_COLOR} />
    );

    return (
        <>
            <aside className="hidden md:flex w-20 glass-sidebar flex-col items-center py-4 gap-2 z-50 h-screen overflow-x-hidden overflow-y-hidden">
                <div className="p-2 shrink-0">
                    <div className="w-10 h-10 rounded-lg bg-[#2563EB] flex items-center justify-center" data-testid="superadmin-logo">
                        <Shield className="w-5 h-5 text-white" />
                    </div>
                </div>

                <nav className="flex flex-col gap-0.5 flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-1" style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(128,128,128,0.2) transparent' }}>
                    {nl(BarChart3, 'dashboard', 'Dashboard', '/superadmin')}
                    {nl(Building2, 'tenants', 'Empresas', '/superadmin/tenants')}
                    {nl(DollarSign, 'financeiro', 'Financeiro', '/superadmin/financeiro')}
                    {nl(CreditCard, 'planos', 'Planos', '/superadmin/planos')}

                    <div className="w-8 mx-auto my-1 border-t border-foreground/8" />

                    {nl(Activity, 'system', 'Sistema', '/superadmin/system')}
                    {nl(Users, 'admins', 'Admins', '/superadmin/admins')}
                    {nl(Key, 'api-keys', 'Chaves IA', '/superadmin/api-keys')}

                    <div className="w-8 mx-auto my-1 border-t border-foreground/8" />

                    {nl(MessageSquare, 'conversas', 'Conversas', '/superadmin/conversas')}
                    {nl(ClipboardList, 'audit', 'Auditoria', '/superadmin/audit')}
                    {nl(Server, 'fc-agent', 'FC Agent', '/superadmin/fc-agent')}
                </nav>

                <div className="flex flex-col gap-2 items-center pb-4 shrink-0">
                    {adminName && <AdminAvatar name={adminName} />}
                    <ThemeToggle />
                    <NavButton icon={LogOut} active={false} tooltip="Sair" onClick={handleLogout} brandColor={BRAND_COLOR} />
                </div>
            </aside>

            <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 glass-sidebar border-t border-foreground/10 safe-area-bottom">
                <div className="flex items-center justify-around px-1 py-1">
                    <MobileNavLink icon={BarChart3} active={activePage === 'dashboard'} label="Início" href="/superadmin" brandColor={BRAND_COLOR} />
                    <MobileNavLink icon={Building2} active={activePage === 'tenants'} label="Empresas" href="/superadmin/tenants" brandColor={BRAND_COLOR} />
                    <MobileNavLink icon={DollarSign} active={activePage === 'financeiro'} label="Financeiro" href="/superadmin/financeiro" brandColor={BRAND_COLOR} />
                    <MobileNavLink icon={Activity} active={activePage === 'system'} label="Sistema" href="/superadmin/system" brandColor={BRAND_COLOR} />
                    <button
                        onClick={() => setMobileMenuOpen(true)}
                        className="flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-lg text-foreground/40 min-w-[3.5rem]"
                        data-testid="button-mobile-menu"
                    >
                        <Menu className="w-5 h-5" />
                        <span className="text-[10px] font-medium leading-tight">Mais</span>
                    </button>
                </div>
            </nav>

            {mobileMenuOpen && (
                <div className="md:hidden fixed inset-0 z-[60] flex">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={closeMobile} />
                    <div className="relative ml-auto w-72 h-full bg-background border-l border-foreground/10 flex flex-col animate-in slide-in-from-right duration-200">
                        <div className="flex items-center justify-between p-4 border-b border-foreground/10">
                            <div className="flex items-center gap-3">
                                <div className="w-8 h-8 rounded-md bg-[#2563EB] flex items-center justify-center">
                                    <Shield className="w-4 h-4 text-white" />
                                </div>
                                <span className="font-bold text-sm">SuperAdmin</span>
                            </div>
                            <button onClick={closeMobile} className="p-2 rounded-lg hover:bg-foreground/5" data-testid="button-close-mobile">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {adminName && (
                            <div className="px-4 py-3 border-b border-foreground/10 flex items-center gap-3">
                                <div className="w-9 h-9 rounded-lg flex items-center justify-center text-sm font-bold bg-violet-500/15 text-violet-400">
                                    {adminName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                                </div>
                                <div>
                                    <p className="text-sm font-semibold">{adminName}</p>
                                    <p className="text-[11px] text-foreground/50">Super Administrador</p>
                                </div>
                            </div>
                        )}

                        <div className="flex-1 overflow-y-auto py-2">
                            <MobileMenuLink icon={BarChart3} label="Dashboard" active={activePage === 'dashboard'} href="/superadmin" onClick={closeMobile} brandColor={BRAND_COLOR} />
                            <MobileMenuLink icon={Building2} label="Empresas" active={activePage === 'tenants'} href="/superadmin/tenants" onClick={closeMobile} brandColor={BRAND_COLOR} />
                            <MobileMenuLink icon={DollarSign} label="Financeiro" active={activePage === 'financeiro'} href="/superadmin/financeiro" onClick={closeMobile} brandColor={BRAND_COLOR} />
                            <MobileMenuLink icon={CreditCard} label="Planos" active={activePage === 'planos'} href="/superadmin/planos" onClick={closeMobile} brandColor={BRAND_COLOR} />
                            <MobileMenuLink icon={Activity} label="Sistema" active={activePage === 'system'} href="/superadmin/system" onClick={closeMobile} brandColor={BRAND_COLOR} />
                            <MobileMenuLink icon={Users} label="Admins" active={activePage === 'admins'} href="/superadmin/admins" onClick={closeMobile} brandColor={BRAND_COLOR} />
                            <MobileMenuLink icon={Key} label="Chaves IA" active={activePage === 'api-keys'} href="/superadmin/api-keys" onClick={closeMobile} brandColor={BRAND_COLOR} />
                            <MobileMenuLink icon={MessageSquare} label="Conversas" active={activePage === 'conversas'} href="/superadmin/conversas" onClick={closeMobile} brandColor={BRAND_COLOR} />
                            <MobileMenuLink icon={ClipboardList} label="Auditoria" active={activePage === 'audit'} href="/superadmin/audit" onClick={closeMobile} brandColor={BRAND_COLOR} />
                            <MobileMenuLink icon={Server} label="FC Agent" active={activePage === 'fc-agent'} href="/superadmin/fc-agent" onClick={closeMobile} brandColor={BRAND_COLOR} />
                        </div>

                        <div className="border-t border-foreground/10 p-4 flex items-center justify-between">
                            <ThemeToggle />
                            <button onClick={handleLogout} className="flex items-center gap-2 text-sm text-red-500/70 hover:text-red-500 transition-colors" data-testid="button-logout-mobile">
                                <LogOut className="w-4 h-4" />
                                Sair
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
});
