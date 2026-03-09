'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
    Building2, ArrowLeft, Loader2, Shield, Save, UserPlus,
    Palette, ToggleLeft, ToggleRight, Settings, Users, MessageSquare, Contact, Clock
} from 'lucide-react';
import { superadminFetch } from '@/lib/superadmin-auth';
import SuperAdminHeader from '@/components/superadmin/SuperAdminHeader';

function slugify(text: string): string {
    return text
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

const FEATURES = [
    { key: 'bot', label: 'Bot' },
    { key: 'commercial', label: 'Comercial' },
    { key: 'financial', label: 'Financeiro' },
    { key: 'rag', label: 'RAG' },
    { key: 'flowBuilder', label: 'Flow Builder' },
    { key: 'reports', label: 'Relatórios' },
    { key: 'sla', label: 'SLA' },
    { key: 'teams', label: 'Equipes' },
];

export default function NewTenantPage() {
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [createdTenantId, setCreatedTenantId] = useState<string | null>(null);

    const [name, setName] = useState('');
    const [slug, setSlug] = useState('');
    const [phone, setPhone] = useState('');
    const [plan, setPlan] = useState('free');
    const [primaryColor, setPrimaryColor] = useState('#2563EB');
    const [secondaryColor, setSecondaryColor] = useState('#1e40af');
    const [accentColor, setAccentColor] = useState('#3b82f6');
    const [features, setFeatures] = useState<Record<string, boolean>>({
        bot: true, commercial: true, financial: false, rag: false,
        flowBuilder: false, reports: true, sla: false, teams: true,
    });
    const [isTrial, setIsTrial] = useState(false);
    const [trialDays, setTrialDays] = useState(3);
    const [maxUsers, setMaxUsers] = useState(5);
    const [maxContacts, setMaxContacts] = useState(1000);
    const [maxMessages, setMaxMessages] = useState(10000);
    const [notes, setNotes] = useState('');

    const [adminName, setAdminName] = useState('');
    const [adminEmail, setAdminEmail] = useState('');
    const [adminPassword, setAdminPassword] = useState('');
    const [adminCreating, setAdminCreating] = useState(false);
    const [adminCreated, setAdminCreated] = useState(false);
    const [adminError, setAdminError] = useState('');

    const handleNameChange = (value: string) => {
        setName(value);
        setSlug(slugify(value));
    };

    const toggleFeature = (key: string) => {
        setFeatures((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!name.trim() || !slug.trim()) {
            setError('Nome e slug são obrigatórios');
            return;
        }
        setError('');
        setSubmitting(true);
        try {
            const res = await superadminFetch('/api/superadmin/tenants', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name, slug, phone, plan, isTrial, trialDays,
                    primaryColor, secondaryColor, accentColor,
                    features, maxUsers, maxContacts, maxMessages, notes,
                }),
            });
            const data = await res.json();
            if (res.ok) {
                setCreatedTenantId(data.id || data.tenant?.id);
            } else {
                setError(data.error || 'Erro ao criar empresa');
            }
        } catch {
            setError('Erro de conexão. Tente novamente.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleCreateAdmin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!adminName.trim() || !adminEmail.trim() || !adminPassword.trim()) {
            setAdminError('Preencha todos os campos');
            return;
        }
        if (adminPassword.length < 8) {
            setAdminError('A senha deve ter no mínimo 8 caracteres');
            return;
        }
        setAdminError('');
        setAdminCreating(true);
        try {
            const res = await superadminFetch(`/api/superadmin/tenants/${createdTenantId}/bootstrap-admin`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: adminName, email: adminEmail, password: adminPassword }),
            });
            const data = await res.json();
            if (res.ok) {
                setAdminCreated(true);
            } else {
                setAdminError(data.error || 'Erro ao criar administrador');
            }
        } catch {
            setAdminError('Erro de conexão. Tente novamente.');
        } finally {
            setAdminCreating(false);
        }
    };

    if (createdTenantId) {
        return (
            <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
                <div className="max-w-2xl mx-auto px-4 py-12">
                    <div className="bg-white dark:bg-gray-900 rounded-2xl border border-gray-200 dark:border-gray-800 p-8 shadow-sm">
                        <div className="flex items-center gap-3 mb-6">
                            <div className="w-10 h-10 rounded-lg bg-green-500 flex items-center justify-center">
                                <Building2 className="w-5 h-5 text-white" />
                            </div>
                            <div>
                                <h2 className="text-lg font-bold text-gray-900 dark:text-white">Empresa criada com sucesso!</h2>
                                <p className="text-sm text-gray-500 dark:text-gray-400">Agora você pode criar um administrador para esta empresa.</p>
                            </div>
                        </div>

                        {!adminCreated ? (
                            <form onSubmit={handleCreateAdmin} className="space-y-4">
                                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 flex items-center gap-2">
                                    <UserPlus className="w-4 h-4" /> Criar Administrador
                                </h3>
                                {adminError && (
                                    <div className="px-4 py-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-sm">
                                        {adminError}
                                    </div>
                                )}
                                <input type="text" value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="Nome do administrador" className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]" />
                                <input type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="E-mail do administrador" className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]" />
                                <input type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} placeholder="Senha (mínimo 8 caracteres)" className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]" />
                                <div className="flex gap-3">
                                    <button type="submit" disabled={adminCreating} className="flex-1 py-3 rounded-xl bg-[#2563EB] text-white font-semibold text-sm hover:bg-[#1d4ed8] disabled:opacity-50 flex items-center justify-center gap-2 transition-colors">
                                        {adminCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                                        {adminCreating ? 'Criando...' : 'Criar Administrador'}
                                    </button>
                                    <Link href={`/superadmin/tenants/${createdTenantId}`} className="px-6 py-3 rounded-xl bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 text-sm font-medium hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors">
                                        Pular
                                    </Link>
                                </div>
                            </form>
                        ) : (
                            <div className="space-y-4">
                                <div className="px-4 py-3 rounded-xl bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/20 text-green-700 dark:text-green-400 text-sm">
                                    Administrador criado com sucesso!
                                </div>
                                <Link href={`/superadmin/tenants/${createdTenantId}`} className="block w-full py-3 rounded-xl bg-[#2563EB] text-white font-semibold text-sm text-center hover:bg-[#1d4ed8] transition-colors">
                                    Ir para a Empresa
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
            <SuperAdminHeader />
            <div className="max-w-3xl mx-auto px-4 py-8">
                <div className="flex items-center gap-3 mb-6">
                    <Link href="/superadmin/tenants" className="p-2 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors">
                        <ArrowLeft className="w-5 h-5" />
                    </Link>
                    <h1 className="text-xl font-bold text-gray-900 dark:text-white">Nova Empresa</h1>
                </div>

                {error && (
                    <div className="mb-6 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-sm">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-6">
                    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-6 shadow-sm">
                        <h2 className="font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                            <Building2 className="w-4 h-4 text-[#2563EB]" /> Informações Básicas
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">Nome *</label>
                                <input type="text" value={name} onChange={(e) => handleNameChange(e.target.value)} placeholder="Nome da empresa" required className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">Slug *</label>
                                <input type="text" value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="nome-da-empresa" required className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">Telefone</label>
                                <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="(11) 99999-9999" className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">Plano</label>
                                <select value={plan} onChange={(e) => setPlan(e.target.value)} className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]">
                                    <option value="free">Free</option>
                                    <option value="basic">Basic</option>
                                    <option value="pro">Pro</option>
                                    <option value="enterprise">Enterprise</option>
                                </select>
                            </div>
                        </div>

                        <div className="mt-4 p-4 rounded-xl border" style={{ borderColor: isTrial ? 'rgba(234,179,8,0.4)' : 'rgba(229,231,235,1)', background: isTrial ? 'rgba(234,179,8,0.05)' : 'transparent' }}>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-yellow-500" />
                                    <span className="text-sm font-bold text-gray-700 dark:text-gray-200">Modo Trial (Teste Grátis)</span>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setIsTrial(!isTrial)}
                                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${isTrial ? 'bg-yellow-500' : 'bg-gray-300 dark:bg-gray-600'}`}
                                    data-testid="toggle-trial-new"
                                >
                                    <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${isTrial ? 'translate-x-6' : 'translate-x-1'}`} />
                                </button>
                            </div>
                            {isTrial && (
                                <div className="mt-3 flex items-center gap-3">
                                    <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">Dias de trial:</label>
                                    <input
                                        type="number"
                                        value={trialDays}
                                        onChange={(e) => setTrialDays(Number(e.target.value))}
                                        min={1}
                                        max={90}
                                        className="w-20 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-yellow-400/30 focus:border-yellow-400"
                                        data-testid="input-trial-days-new"
                                    />
                                    <span className="text-xs text-yellow-600 dark:text-yellow-400">O bot para automaticamente ao expirar</span>
                                </div>
                            )}
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-6 shadow-sm">
                        <h2 className="font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                            <Palette className="w-4 h-4 text-[#2563EB]" /> Cores
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">Cor Primária</label>
                                <div className="flex items-center gap-3">
                                    <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="w-10 h-10 rounded-lg cursor-pointer border-0" />
                                    <input type="text" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="flex-1 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm font-mono text-gray-900 dark:text-white" />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">Cor Secundária</label>
                                <div className="flex items-center gap-3">
                                    <input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="w-10 h-10 rounded-lg cursor-pointer border-0" />
                                    <input type="text" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="flex-1 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm font-mono text-gray-900 dark:text-white" />
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider">Cor de Destaque</label>
                                <div className="flex items-center gap-3">
                                    <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="w-10 h-10 rounded-lg cursor-pointer border-0" />
                                    <input type="text" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="flex-1 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm font-mono text-gray-900 dark:text-white" />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-6 shadow-sm">
                        <h2 className="font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                            <Settings className="w-4 h-4 text-[#2563EB]" /> Funcionalidades
                        </h2>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            {FEATURES.map((f) => (
                                <button
                                    key={f.key}
                                    type="button"
                                    onClick={() => toggleFeature(f.key)}
                                    className={`flex items-center gap-2 px-4 py-3 rounded-xl border text-sm font-medium transition-all ${
                                        features[f.key]
                                            ? 'bg-[#2563EB]/10 border-[#2563EB]/30 text-[#2563EB] dark:bg-[#2563EB]/20 dark:text-blue-300'
                                            : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500 dark:text-gray-400'
                                    }`}
                                >
                                    {features[f.key] ? <ToggleRight className="w-4 h-4" /> : <ToggleLeft className="w-4 h-4" />}
                                    {f.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-6 shadow-sm">
                        <h2 className="font-semibold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
                            <ToggleRight className="w-4 h-4 text-[#2563EB]" /> Limites
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider flex items-center gap-1">
                                    <Users className="w-3 h-3" /> Máx Usuários
                                </label>
                                <input type="number" value={maxUsers} onChange={(e) => setMaxUsers(Number(e.target.value))} min={1} className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider flex items-center gap-1">
                                    <Contact className="w-3 h-3" /> Máx Contatos
                                </label>
                                <input type="number" value={maxContacts} onChange={(e) => setMaxContacts(Number(e.target.value))} min={1} className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]" />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider flex items-center gap-1">
                                    <MessageSquare className="w-3 h-3" /> Máx Mensagens/Mês
                                </label>
                                <input type="number" value={maxMessages} onChange={(e) => setMaxMessages(Number(e.target.value))} min={1} className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB]" />
                            </div>
                        </div>
                    </div>

                    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-6 shadow-sm">
                        <h2 className="font-semibold text-gray-900 dark:text-white mb-4">Notas Internas</h2>
                        <textarea
                            value={notes}
                            onChange={(e) => setNotes(e.target.value)}
                            placeholder="Observações internas sobre esta empresa..."
                            rows={4}
                            className="w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] resize-none"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={submitting}
                        className="w-full py-3.5 rounded-xl bg-[#2563EB] text-white font-semibold text-sm hover:bg-[#1d4ed8] active:scale-[0.98] transition-all duration-150 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 shadow-lg shadow-[#2563EB]/20"
                    >
                        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        {submitting ? 'Criando empresa...' : 'Criar Empresa'}
                    </button>
                </form>
            </div>
        </div>
    );
}
