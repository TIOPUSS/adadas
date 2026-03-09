"use client";
import { useState, useEffect, useCallback } from 'react';
import { useNotifications } from '@/hooks/useNotifications';
import { getUserId, getUserRole, getLoginUrl } from '@/lib/auth';
import { useRouter } from 'next/navigation';
import {
    Bell,
    BellOff,
    Volume2,
    VolumeX,
    AlertTriangle,
    AlertCircle,
    Clock,
    User,
    Building2,
    RefreshCw,
    CheckCircle,
    Settings,
    ChevronRight,
} from 'lucide-react';

interface Violation {
    id: string;
    contactId: string;
    contactName: string;
    departmentName?: string;
    assignedAgent?: string;
    waitingTime: number;
    slaLevel: 'YELLOW' | 'RED';
    lastMessageAt: string;
}

export default function NotificationsPage() {
    const router = useRouter();
    const {
        settings,
        updateSettings,
        permissionStatus,
        requestPermission,
        violations,
        criticalCount,
        warningCount,
    } = useNotifications();

    const [showSettings, setShowSettings] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [filter, setFilter] = useState<'all' | 'critical' | 'warning'>('all');

    useEffect(() => {
        const id = getUserId();
        if (!id) {
            router.push(getLoginUrl());
            return;
        }
        const role = getUserRole();
        if (role === 'AGENT') {
            router.push('/dashboard');
        }
    }, [router]);

    const filteredViolations = violations.filter((v: Violation) => {
        if (filter === 'critical') return v.slaLevel === 'RED';
        if (filter === 'warning') return v.slaLevel === 'YELLOW';
        return true;
    });

    const handleRefresh = useCallback(() => {
        setRefreshing(true);
        setTimeout(() => setRefreshing(false), 1500);
    }, []);

    const formatTime = (minutes: number) => {
        if (minutes < 60) return `${minutes}min`;
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        return `${hours}h ${mins}min`;
    };

    const formatDate = (dateStr: string) => {
        try {
            const date = new Date(dateStr);
            return date.toLocaleString('pt-BR', {
                day: '2-digit',
                month: '2-digit',
                hour: '2-digit',
                minute: '2-digit',
            });
        } catch {
            return '-';
        }
    };

    return (
        <div className="flex-1 overflow-y-auto pb-20 md:pb-8 bg-background">
                <div className="p-4 md:p-8 max-w-5xl mx-auto">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
                        <div>
                            <h1 className="text-2xl font-bold text-foreground flex items-center gap-3">
                                <div className="p-2 bg-brand-gold/10 rounded-xl">
                                    <Bell className="w-6 h-6 text-brand-gold" />
                                </div>
                                Central de Notificações
                            </h1>
                            <p className="text-sm text-foreground/50 mt-1">
                                Alertas de SLA e violações em tempo real
                            </p>
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                onClick={handleRefresh}
                                className={`p-2 rounded-lg border border-foreground/10 hover:bg-foreground/5 transition-colors ${refreshing ? 'animate-spin' : ''}`}
                                title="Atualizar"
                            >
                                <RefreshCw className="w-4 h-4 text-foreground/50" />
                            </button>
                            <button
                                onClick={() => setShowSettings(!showSettings)}
                                className={`p-2 rounded-lg border border-foreground/10 hover:bg-foreground/5 transition-colors ${showSettings ? 'bg-foreground/5' : ''}`}
                                title="Configurações"
                            >
                                <Settings className="w-4 h-4 text-foreground/50" />
                            </button>
                        </div>
                    </div>

                    {showSettings && (
                        <div className="mb-6 p-5 bg-foreground/[0.02] border border-foreground/10 rounded-xl space-y-4">
                            <h3 className="font-semibold text-sm text-foreground/70 uppercase tracking-wider">Configurações de Notificação</h3>

                            <div className="grid sm:grid-cols-2 gap-4">
                                <div className="flex items-center justify-between p-3 bg-background rounded-lg border border-foreground/5">
                                    <div className="flex items-center gap-3">
                                        {settings.enabled ? <Bell className="w-4 h-4 text-brand-gold" /> : <BellOff className="w-4 h-4 text-foreground/30" />}
                                        <div>
                                            <p className="text-sm font-medium">Notificações Desktop</p>
                                            <p className="text-[11px] text-foreground/40">
                                                {permissionStatus === 'granted' ? 'Permitidas pelo navegador' :
                                                 permissionStatus === 'denied' ? 'Bloqueadas pelo navegador' : 'Necessita permissão'}
                                            </p>
                                        </div>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={settings.enabled}
                                            onChange={(e) => updateSettings({ enabled: e.target.checked })}
                                            className="sr-only peer"
                                        />
                                        <div className="w-9 h-5 bg-foreground/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-gold"></div>
                                    </label>
                                </div>

                                <div className="flex items-center justify-between p-3 bg-background rounded-lg border border-foreground/5">
                                    <div className="flex items-center gap-3">
                                        {settings.soundEnabled ? <Volume2 className="w-4 h-4 text-brand-gold" /> : <VolumeX className="w-4 h-4 text-foreground/30" />}
                                        <div>
                                            <p className="text-sm font-medium">Som de Alerta</p>
                                            <p className="text-[11px] text-foreground/40">Beep sonoro para alertas críticos</p>
                                        </div>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={settings.soundEnabled}
                                            onChange={(e) => updateSettings({ soundEnabled: e.target.checked })}
                                            className="sr-only peer"
                                        />
                                        <div className="w-9 h-5 bg-foreground/10 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full after:content-[''] after:absolute after:top-[2px] after:start-[2px] after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-brand-gold"></div>
                                    </label>
                                </div>
                            </div>

                            {permissionStatus !== 'granted' && (
                                <button
                                    onClick={requestPermission}
                                    className="w-full py-2.5 bg-brand-gold text-white rounded-lg font-medium hover:bg-brand-gold/90 transition-colors text-sm"
                                >
                                    Permitir Notificações no Navegador
                                </button>
                            )}

                            <div className="pt-2">
                                <label className="text-sm text-foreground/50 block mb-2">
                                    Volume do alerta: {Math.round(settings.soundVolume * 100)}%
                                </label>
                                <input
                                    type="range"
                                    min="0"
                                    max="1"
                                    step="0.1"
                                    value={settings.soundVolume}
                                    onChange={(e) => updateSettings({ soundVolume: parseFloat(e.target.value) })}
                                    className="w-full accent-brand-gold"
                                />
                            </div>
                        </div>
                    )}

                    <div className="grid grid-cols-3 gap-3 mb-6">
                        <div className="p-4 bg-foreground/[0.02] border border-foreground/10 rounded-xl text-center">
                            <div className="text-2xl font-bold text-foreground">{violations.length}</div>
                            <div className="text-[11px] text-foreground/40 uppercase tracking-wider mt-1">Total</div>
                        </div>
                        <div className="p-4 bg-red-500/5 border border-red-500/20 rounded-xl text-center">
                            <div className="text-2xl font-bold text-red-500">{criticalCount}</div>
                            <div className="text-[11px] text-red-400/60 uppercase tracking-wider mt-1">Críticos</div>
                        </div>
                        <div className="p-4 bg-blue-500/5 border border-blue-500/20 rounded-xl text-center">
                            <div className="text-2xl font-bold text-blue-500">{warningCount}</div>
                            <div className="text-[11px] text-blue-400/60 uppercase tracking-wider mt-1">Atenção</div>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 mb-4">
                        {(['all', 'critical', 'warning'] as const).map((f) => (
                            <button
                                key={f}
                                onClick={() => setFilter(f)}
                                className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                                    filter === f
                                        ? 'bg-brand-gold text-white'
                                        : 'bg-foreground/5 text-foreground/50 hover:bg-foreground/10'
                                }`}
                            >
                                {f === 'all' ? 'Todos' : f === 'critical' ? 'Críticos' : 'Atenção'}
                            </button>
                        ))}
                    </div>

                    {filteredViolations.length === 0 ? (
                        <div className="text-center py-16 bg-foreground/[0.02] border border-foreground/10 rounded-xl">
                            <CheckCircle className="w-12 h-12 mx-auto mb-4 text-emerald-500/50" />
                            <h3 className="text-lg font-semibold text-foreground/70 mb-2">
                                {violations.length === 0 ? 'Nenhuma violação ativa' : 'Nenhum resultado para o filtro'}
                            </h3>
                            <p className="text-sm text-foreground/40 max-w-sm mx-auto">
                                {violations.length === 0
                                    ? 'Todos os atendimentos estão dentro dos limites de SLA. Continue monitorando.'
                                    : 'Tente alterar o filtro para ver outros alertas.'}
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {filteredViolations.map((v: Violation) => (
                                <div
                                    key={v.id}
                                    className={`p-4 rounded-xl border transition-colors ${
                                        v.slaLevel === 'RED'
                                            ? 'bg-red-500/5 border-red-500/20 hover:border-red-500/40'
                                            : 'bg-blue-500/5 border-blue-500/20 hover:border-blue-500/40'
                                    }`}
                                >
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="flex items-start gap-3 min-w-0">
                                            <div className={`p-2 rounded-lg shrink-0 ${
                                                v.slaLevel === 'RED' ? 'bg-red-500/10' : 'bg-blue-500/10'
                                            }`}>
                                                {v.slaLevel === 'RED' ? (
                                                    <AlertCircle className="w-5 h-5 text-red-500" />
                                                ) : (
                                                    <AlertTriangle className="w-5 h-5 text-blue-500" />
                                                )}
                                            </div>

                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className={`text-xs font-bold uppercase px-2 py-0.5 rounded ${
                                                        v.slaLevel === 'RED'
                                                            ? 'bg-red-500/20 text-red-500'
                                                            : 'bg-blue-500/20 text-blue-500'
                                                    }`}>
                                                        {v.slaLevel === 'RED' ? 'Crítico' : 'Atenção'}
                                                    </span>
                                                </div>

                                                <h4 className="font-semibold text-foreground truncate">
                                                    {v.contactName}
                                                </h4>

                                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-[12px] text-foreground/40">
                                                    <span className="flex items-center gap-1">
                                                        <Clock className="w-3 h-3" />
                                                        Aguardando há {formatTime(v.waitingTime)}
                                                    </span>
                                                    {v.departmentName && (
                                                        <span className="flex items-center gap-1">
                                                            <Building2 className="w-3 h-3" />
                                                            {v.departmentName}
                                                        </span>
                                                    )}
                                                    {v.assignedAgent && (
                                                        <span className="flex items-center gap-1">
                                                            <User className="w-3 h-3" />
                                                            {v.assignedAgent}
                                                        </span>
                                                    )}
                                                    <span className="flex items-center gap-1">
                                                        Última msg: {formatDate(v.lastMessageAt)}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>

                                        <button
                                            onClick={() => router.push('/chat/functional')}
                                            className="shrink-0 p-2 rounded-lg hover:bg-foreground/5 transition-colors"
                                            title="Abrir chat"
                                        >
                                            <ChevronRight className="w-5 h-5 text-foreground/30" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="mt-6 p-4 bg-foreground/[0.02] border border-foreground/10 rounded-xl">
                        <div className="flex items-center gap-2 text-[11px] text-foreground/30 uppercase tracking-wider">
                            <RefreshCw className="w-3 h-3" />
                            Atualização automática a cada 30 segundos
                        </div>
                    </div>
                </div>
        </div>
    );
}
