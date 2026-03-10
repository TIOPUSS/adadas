'use client';

import React, { useState, useEffect, memo } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import {
    LayoutDashboard,
    MessageSquare,
    BookUser,
    Columns,
    Users,
    Building2,
    BarChart3,
    Activity,
    Network,
    Briefcase,
    Shield,
    Monitor,
    LogOut,
    Menu,
    X,
    Bot,
    Target,
    BookOpen,
    ShoppingCart,
    Package,
    PlayCircle,
    Bell,
    Settings,
    Workflow,
    FileText,
    FlaskConical,
    Calculator,
    Car,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { getUserRole, getUserName, clearSession, getLoginUrl } from '@/lib/auth';
import { useNotifications } from '@/hooks/useNotifications';
import { useTenantBranding } from '@/hooks/useTenantBranding';
import { useTenantFeatures } from '@/hooks/useTenantFeatures';
import {
    NavLink,
    NavButton,
    MobileNavLink,
    MobileMenuLink,
    UserAvatar,
    NotificationLink
} from '@/components/ui/NavigationItems';

const getActivePage = (path: string): string => {
    if (path.startsWith('/chat')) return 'chat';
    if (path.startsWith('/dashboard')) return 'dashboard';
    if (path.startsWith('/contacts')) return 'contacts';
    if (path.startsWith('/distribution')) return 'distribution';
    if (path.startsWith('/team')) return 'team';
    if (path.startsWith('/departments')) return 'departments';
    if (path.startsWith('/bot-config')) return 'bot-config';
    if (path.startsWith('/intent-rules')) return 'intent-rules';
    if (path.startsWith('/knowledge-base')) return 'knowledge-base';
    if (path.startsWith('/commercial-config')) return 'commercial-config';
    if (path.startsWith('/products')) return 'products';
    if (path.startsWith('/vehicles')) return 'vehicles';
    if (path.startsWith('/admin/fcerta')) return 'fcerta-config';
    if (path.startsWith('/admin/pricing')) return 'pricing-config';
    if (path.startsWith('/bot-simulator')) return 'bot-simulator';
    if (path.startsWith('/reports')) return 'reports';
    if (path.startsWith('/sla-dashboard')) return 'sla-dashboard';
    if (path.startsWith('/wallboard')) return 'wallboard';
    if (path.startsWith('/activity')) return 'activity';
    if (path.startsWith('/hierarchy')) return 'hierarchy';
    if (path.startsWith('/admin')) return 'admin-team';
    if (path.startsWith('/flow-builder')) return 'flow-builder';
    if (path.startsWith('/notifications')) return 'notifications';
    if (path.startsWith('/settings')) return 'settings';
    if (path.startsWith('/vacancies')) return 'vacancies';
    if (path.startsWith('/templates')) return 'templates';
    if (path.startsWith('/home')) return 'home';
    const segment = path.split('/')[1];
    return segment || 'dashboard';
};

const ALL_ROUTES = [
    '/dashboard', '/chat/functional', '/contacts', '/distribution', '/team',
    '/departments', '/bot-config', '/flow-builder', '/bot-simulator',
    '/intent-rules', '/knowledge-base', '/templates', '/commercial-config',
    '/products', '/vehicles', '/admin/fcerta', '/admin/pricing', '/vacancies', '/reports', '/sla-dashboard',
    '/wallboard', '/activity', '/hierarchy', '/admin/team', '/settings',
    '/notifications',
];

export const Sidebar = memo(function Sidebar() {
    const router = useRouter();
    const pathname = usePathname();
    const activePage = getActivePage(pathname);
    const [role, setRole] = useState<string>('');
    const [userName, setUserName] = useState<string>('');
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const { criticalCount, warningCount } = useNotifications();
    const alertCount = criticalCount + warningCount;
    const { branding } = useTenantBranding();
    const features = useTenantFeatures();

    const brandColor = branding?.primaryColor || '#2563EB';

    useEffect(() => {
        const storedRole = getUserRole() || '';
        const storedName = getUserName() || '';
        setRole(storedRole);
        setUserName(storedName);
    }, []);

    const isAdmin = role === 'ADMIN';
    const isManager = role === 'MANAGER';
    const isAdminOrManager = isAdmin || isManager;

    const handleLogout = () => {
        const loginUrl = clearSession();
        router.push(loginUrl);
    };

    const closeMobile = () => setMobileMenuOpen(false);

    const nl = (icon: React.ElementType, page: string, tooltip: string, href: string) => (
        <NavLink icon={icon} active={activePage === page} tooltip={tooltip} href={href} brandColor={brandColor} />
    );

    return (
        <>
            <aside className="hidden md:flex w-20 glass-sidebar flex-col items-center py-4 gap-2 z-50 h-screen overflow-x-hidden overflow-y-hidden">
                <div className="p-2 shrink-0">
                    {(branding?.sidebarLogoUrl || branding?.logoUrl) ? (
                        <img src={branding.sidebarLogoUrl || branding.logoUrl} alt={branding.name} className="w-10 h-10 object-contain" />
                    ) : (
                        <div className="w-10 h-10 rounded-lg flex items-center justify-center text-white font-bold text-sm" style={{ backgroundColor: brandColor }}>
                            {(branding?.name || 'A').substring(0, 2).toUpperCase()}
                        </div>
                    )}
                </div>

                <nav className="flex flex-col gap-0.5 flex-1 min-h-0 overflow-y-auto overflow-x-hidden px-1" style={{ scrollbarWidth: 'thin', scrollbarColor: 'rgba(128,128,128,0.2) transparent' }}>
                    {nl(LayoutDashboard, 'dashboard', 'Dashboard', '/dashboard')}
                    {nl(MessageSquare, 'chat', 'Chat', '/chat/functional')}
                    {nl(BookUser, 'contacts', 'Contatos', '/contacts')}
                    {isAdminOrManager && nl(Columns, 'distribution', 'Triagem', '/distribution')}
                    {isAdminOrManager && nl(Users, 'team', 'Minha Equipe', '/team')}

                    {isAdmin && <div className="w-8 mx-auto my-1 border-t border-foreground/8" />}

                    {isAdmin && nl(Building2, 'departments', 'Departamentos', '/departments')}
                    {isAdmin && features.featureBot && nl(Bot, 'bot-config', 'Config. Bot', '/bot-config')}
                    {isAdmin && features.featureBot && features.featureFlowBuilder && nl(Workflow, 'flow-builder', 'Editor de Fluxo', '/flow-builder')}
                    {isAdmin && features.featureBot && nl(PlayCircle, 'bot-simulator', 'Simulador Bot', '/bot-simulator')}
                    {isAdmin && features.featureBot && nl(Target, 'intent-rules', 'Regras de Intenção', '/intent-rules')}
                    {isAdmin && features.featureBot && features.featureRag && nl(BookOpen, 'knowledge-base', 'Base de Conhecimento', '/knowledge-base')}
                    {isAdmin && features.featureBot && nl(FileText, 'templates', 'Templates WhatsApp', '/templates')}

                    {isAdmin && features.featureCommercial && features.tenantType !== 'rh' && <div className="w-8 mx-auto my-1 border-t border-foreground/8" />}

                    {isAdmin && features.featureCommercial && features.tenantType !== 'rh' && nl(ShoppingCart, 'commercial-config', 'Fluxo Comercial', '/commercial-config')}
                    {isAdmin && features.featureCommercial && features.tenantType !== 'rh' && nl(Package, 'products', 'Produtos', '/products')}
                    {isAdmin && features.featureCommercial && features.tenantType !== 'rh' && nl(FlaskConical, 'fcerta-config', 'Fórmula Certa', '/admin/fcerta')}
                    {isAdmin && features.featureCommercial && features.tenantType !== 'rh' && nl(Calculator, 'pricing-config', 'Precificação', '/admin/pricing')}
                    {isAdmin && features.featureVehicles && nl(Car, 'vehicles', 'Veículos', '/vehicles')}

                    {isAdmin && features.featureTeams && features.tenantType === 'rh' && <div className="w-8 mx-auto my-1 border-t border-foreground/8" />}

                    <div className="w-8 mx-auto my-1 border-t border-foreground/8" />

                    {features.featureReports && nl(BarChart3, 'reports', 'Relatórios', '/reports')}
                    {isAdminOrManager && features.featureSla && nl(Shield, 'sla-dashboard', 'Dashboard SLA', '/sla-dashboard')}
                    {isAdminOrManager && nl(Monitor, 'wallboard', 'Painel TV', '/wallboard')}
                    {nl(Activity, 'activity', 'Atividades', '/activity')}

                    {isAdmin && features.featureTeams && <div className="w-8 mx-auto my-1 border-t border-foreground/8" />}

                    {isAdmin && features.featureTeams && nl(Network, 'hierarchy', 'Hierarquia', '/hierarchy')}
                    {isAdmin && features.featureTeams && nl(Briefcase, 'admin-team', 'Gestão de Equipe', '/admin/team')}
                    {isAdmin && nl(Settings, 'settings', 'Configurações', '/settings')}
                </nav>

                <div className="flex flex-col gap-2 items-center pb-4 shrink-0">
                    {userName && <UserAvatar userName={userName} isAdmin={isAdmin} isManager={isManager} />}
                    <NotificationLink activePage={activePage} alertCount={alertCount} brandColor={brandColor} />
                    <ThemeToggle />
                    <NavButton icon={LogOut} active={false} tooltip="Sair" onClick={handleLogout} brandColor={brandColor} />
                </div>
            </aside>

            {/* Mobile bottom bar */}
            <nav className="md:hidden fixed bottom-0 left-0 right-0 z-50 glass-sidebar border-t border-foreground/10 safe-area-bottom">
                <div className="flex items-center justify-around px-1 py-1">
                    <MobileNavLink icon={LayoutDashboard} active={activePage === 'dashboard'} label="Inicio" href="/dashboard" brandColor={brandColor} />
                    <MobileNavLink icon={MessageSquare} active={activePage === 'chat'} label="Chat" href="/chat/functional" brandColor={brandColor} />
                    <div className="relative">
                        <MobileNavLink icon={Bell} active={activePage === 'notifications'} label="Alertas" href="/notifications" brandColor={brandColor} />
                        {alertCount > 0 && activePage !== 'notifications' && (
                            <span className="absolute -top-0.5 right-0 w-4 h-4 rounded-full bg-red-500 text-white text-[9px] font-bold flex items-center justify-center">
                                {alertCount > 9 ? '9+' : alertCount}
                            </span>
                        )}
                    </div>
                    <MobileNavLink icon={BookUser} active={activePage === 'contacts'} label="Contatos" href="/contacts" brandColor={brandColor} />
                    {features.featureReports && <MobileNavLink icon={BarChart3} active={activePage === 'reports'} label="Relatórios" href="/reports" brandColor={brandColor} />}
                    <button
                        onClick={() => setMobileMenuOpen(true)}
                        className="flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-lg text-foreground/40 min-w-[3.5rem]"
                    >
                        <Menu className="w-5 h-5" />
                        <span className="text-[10px] font-medium leading-tight">Mais</span>
                    </button>
                </div>
            </nav>

            {/* Mobile drawer */}
            {mobileMenuOpen && (
                <div className="md:hidden fixed inset-0 z-[60] flex">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={closeMobile} />
                    <div className="relative ml-auto w-72 h-full bg-background border-l border-foreground/10 flex flex-col animate-in slide-in-from-right duration-200">
                        <div className="flex items-center justify-between p-4 border-b border-foreground/10">
                            <div className="flex items-center gap-3">
                                {branding?.logoUrl ? (
                                    <img src={branding.logoUrl} alt={branding.name} className="w-8 h-8 object-contain" />
                                ) : (
                                    <div className="w-8 h-8 rounded-md flex items-center justify-center text-white font-bold text-xs" style={{ backgroundColor: brandColor }}>
                                        {(branding?.name || 'A').substring(0, 2).toUpperCase()}
                                    </div>
                                )}
                                <span className="font-bold text-sm">{branding?.name || 'Atendimento'}</span>
                            </div>
                            <button onClick={closeMobile} className="p-2 rounded-lg hover:bg-foreground/5">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {userName && (
                            <div className="px-4 py-3 border-b border-foreground/10 flex items-center gap-3">
                                <div className={`w-9 h-9 rounded-lg flex items-center justify-center text-sm font-bold ${isAdmin ? 'bg-violet-500/15 text-violet-400' : isManager ? 'bg-blue-500/15 text-blue-400' : 'bg-emerald-500/15 text-emerald-400'}`}>
                                    {userName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                                </div>
                                <div>
                                    <p className="text-sm font-semibold">{userName}</p>
                                    <p className="text-[11px] text-foreground/50">{isAdmin ? 'Administrador' : isManager ? 'Supervisor' : 'Analista'}</p>
                                </div>
                            </div>
                        )}

                        <div className="flex-1 overflow-y-auto py-2">
                            <MobileMenuLink icon={LayoutDashboard} label="Dashboard" active={activePage === 'dashboard'} href="/dashboard" onClick={closeMobile} brandColor={brandColor} />
                            <MobileMenuLink icon={MessageSquare} label="Chat" active={activePage === 'chat'} href="/chat/functional" onClick={closeMobile} brandColor={brandColor} />
                            <MobileMenuLink icon={Bell} label={`Notificações${alertCount > 0 ? ` (${alertCount})` : ''}`} active={activePage === 'notifications'} href="/notifications" onClick={closeMobile} brandColor={brandColor} />
                            <MobileMenuLink icon={BookUser} label="Contatos" active={activePage === 'contacts'} href="/contacts" onClick={closeMobile} brandColor={brandColor} />
                            {isAdminOrManager && <MobileMenuLink icon={Columns} label="Triagem" active={activePage === 'distribution'} href="/distribution" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdminOrManager && <MobileMenuLink icon={Users} label="Minha Equipe" active={activePage === 'team'} href="/team" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && <MobileMenuLink icon={Building2} label="Departamentos" active={activePage === 'departments'} href="/departments" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && features.featureBot && <MobileMenuLink icon={Bot} label="Config. Bot" active={activePage === 'bot-config'} href="/bot-config" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && features.featureBot && features.featureFlowBuilder && <MobileMenuLink icon={Workflow} label="Editor de Fluxo" active={activePage === 'flow-builder'} href="/flow-builder" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && features.featureBot && <MobileMenuLink icon={PlayCircle} label="Simulador Bot" active={activePage === 'bot-simulator'} href="/bot-simulator" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && features.featureBot && <MobileMenuLink icon={Target} label="Regras de Intenção" active={activePage === 'intent-rules'} href="/intent-rules" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && features.featureBot && features.featureRag && <MobileMenuLink icon={BookOpen} label="Base de Conhecimento" active={activePage === 'knowledge-base'} href="/knowledge-base" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && features.featureBot && <MobileMenuLink icon={FileText} label="Templates WhatsApp" active={activePage === 'templates'} href="/templates" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && features.featureCommercial && features.tenantType !== 'rh' && <MobileMenuLink icon={ShoppingCart} label="Fluxo Comercial" active={activePage === 'commercial-config'} href="/commercial-config" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && features.featureCommercial && features.tenantType !== 'rh' && <MobileMenuLink icon={Package} label="Produtos" active={activePage === 'products'} href="/products" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && features.featureCommercial && features.tenantType !== 'rh' && <MobileMenuLink icon={FlaskConical} label="Fórmula Certa" active={activePage === 'fcerta-config'} href="/admin/fcerta" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && features.featureCommercial && features.tenantType !== 'rh' && <MobileMenuLink icon={Calculator} label="Precificação" active={activePage === 'pricing-config'} href="/admin/pricing" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && features.featureVehicles && <MobileMenuLink icon={Car} label="Veículos" active={activePage === 'vehicles'} href="/vehicles" onClick={closeMobile} brandColor={brandColor} />}
                            {features.featureReports && <MobileMenuLink icon={BarChart3} label="Relatórios" active={activePage === 'reports'} href="/reports" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdminOrManager && features.featureSla && <MobileMenuLink icon={Shield} label="Dashboard SLA" active={activePage === 'sla-dashboard'} href="/sla-dashboard" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdminOrManager && <MobileMenuLink icon={Monitor} label="Painel TV" active={activePage === 'wallboard'} href="/wallboard" onClick={closeMobile} brandColor={brandColor} />}
                            <MobileMenuLink icon={Activity} label="Atividades" active={activePage === 'activity'} href="/activity" onClick={closeMobile} brandColor={brandColor} />
                            {isAdmin && features.featureTeams && <MobileMenuLink icon={Network} label="Hierarquia" active={activePage === 'hierarchy'} href="/hierarchy" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && features.featureTeams && <MobileMenuLink icon={Briefcase} label="Gestão de Equipe" active={activePage === 'admin-team'} href="/admin/team" onClick={closeMobile} brandColor={brandColor} />}
                            {isAdmin && <MobileMenuLink icon={Settings} label="Configurações" active={activePage === 'settings'} href="/settings" onClick={closeMobile} brandColor={brandColor} />}
                        </div>

                        <div className="border-t border-foreground/10 p-4 flex items-center justify-between">
                            <ThemeToggle />
                            <button onClick={handleLogout} className="flex items-center gap-2 text-sm text-red-500/70 hover:text-red-500 transition-colors">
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
