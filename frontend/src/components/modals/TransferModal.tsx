"use client"

import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Users, User, ArrowRight, Building2, Loader2, Search } from 'lucide-react';
import { cn } from '@/lib/utils';
import { getAuthHeaders } from '@/lib/auth';

interface Department {
    id: string;
    name: string;
    _count?: { users: number; contacts: number };
}

interface Agent {
    id: string;
    name: string;
    role: string;
    status?: string;
}

interface TransferModalProps {
    isOpen: boolean;
    onClose: () => void;
    contactId?: string;
    onTransfer: (type: 'department' | 'agent', targetId: string) => void;
}

export function TransferModal({ isOpen, onClose, contactId, onTransfer }: TransferModalProps) {
    const [tab, setTab] = useState<'department' | 'agent'>('department');
    const [departments, setDepartments] = useState<Department[]>([]);
    const [agents, setAgents] = useState<Agent[]>([]);
    const [loading, setLoading] = useState(false);
    const [transferring, setTransferring] = useState<string | null>(null);
    const [search, setSearch] = useState('');

    const fetchData = useCallback(async () => {
        if (!isOpen) return;
        setLoading(true);
        try {
            const headers = getAuthHeaders();
            const [deptRes, teamRes] = await Promise.all([
                fetch('/api/departments/visible', { headers }),
                fetch('/api/team/members', { headers }),
            ]);

            if (deptRes.ok) {
                const deptData = await deptRes.json();
                setDepartments(Array.isArray(deptData) ? deptData : []);
            }
            if (teamRes.ok) {
                const teamData = await teamRes.json();
                const members = Array.isArray(teamData) ? teamData : teamData.members || [];
                setAgents(members);
            }
        } catch (err) {
            console.error('Error fetching transfer data:', err);
        } finally {
            setLoading(false);
        }
    }, [isOpen]);

    useEffect(() => {
        if (isOpen) {
            fetchData();
            setSearch('');
        }
    }, [isOpen, fetchData]);

    const handleTransfer = async (type: 'department' | 'agent', targetId: string) => {
        if (!contactId) {
            onTransfer(type, targetId);
            return;
        }

        setTransferring(targetId);
        try {
            const headers = getAuthHeaders();
            const body: any = { contactId };
            if (type === 'department') {
                body.departmentId = targetId;
            } else {
                body.assignedUserId = targetId;
            }

            const res = await fetch('/api/contacts/visible', {
                method: 'PATCH',
                headers: { ...headers, 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });

            if (res.ok) {
                onTransfer(type, targetId);
            } else {
                const err = await res.json();
                alert(err.error || 'Erro ao transferir');
            }
        } catch {
            alert('Erro de conexão ao transferir');
        } finally {
            setTransferring(null);
        }
    };

    const filteredDepts = departments.filter(d =>
        d.name.toLowerCase().includes(search.toLowerCase())
    );
    const filteredAgents = agents.filter(a =>
        a.name.toLowerCase().includes(search.toLowerCase())
    );

    return (
        <AnimatePresence>
            {isOpen && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={onClose}
                        className="absolute inset-0 bg-black/80 backdrop-blur-sm"
                    />

                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        className="relative w-full max-w-md bg-background border border-foreground/10 rounded-xl shadow-2xl overflow-hidden"
                    >
                        <div className="px-6 py-4 border-b border-foreground/5 flex items-center justify-between">
                            <div>
                                <h3 className="text-[12px] font-black text-foreground/40 uppercase tracking-[0.2em]">Fluxo de Atendimento</h3>
                                <h2 className="text-lg font-light text-foreground tracking-widest uppercase mt-1">Transferir Chamada</h2>
                            </div>
                            <button onClick={onClose} className="p-2 hover:bg-foreground/5 rounded-md transition-colors">
                                <X className="w-5 h-5 text-foreground/50" />
                            </button>
                        </div>

                        <div className="flex border-b border-foreground/5">
                            <button
                                onClick={() => { setTab('department'); setSearch(''); }}
                                className={cn(
                                    "flex-1 py-4 text-[10px] font-black uppercase tracking-widest transition-all relative",
                                    tab === 'department' ? "text-brand-gold" : "text-foreground/30 hover:text-foreground/50"
                                )}
                            >
                                <Users className="w-4 h-4 mx-auto mb-2" />
                                Departamentos
                                {tab === 'department' && (
                                    <motion.div layoutId="transfer-tab" className="absolute bottom-0 left-0 right-0 h-[1px] bg-brand-gold" />
                                )}
                            </button>
                            <button
                                onClick={() => { setTab('agent'); setSearch(''); }}
                                className={cn(
                                    "flex-1 py-4 text-[10px] font-black uppercase tracking-widest transition-all relative",
                                    tab === 'agent' ? "text-brand-gold" : "text-foreground/30 hover:text-foreground/50"
                                )}
                            >
                                <User className="w-4 h-4 mx-auto mb-2" />
                                Analistas
                                {tab === 'agent' && (
                                    <motion.div layoutId="transfer-tab" className="absolute bottom-0 left-0 right-0 h-[1px] bg-brand-gold" />
                                )}
                            </button>
                        </div>

                        <div className="px-4 pt-3">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/30" />
                                <input
                                    type="text"
                                    placeholder="Buscar..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className="w-full pl-10 pr-4 py-2 bg-foreground/5 border border-foreground/10 rounded-lg text-sm text-foreground placeholder:text-foreground/30 focus:outline-none focus:border-brand-gold/50"
                                />
                            </div>
                        </div>

                        <div className="p-4 max-h-[400px] overflow-y-auto custom-scrollbar">
                            {loading ? (
                                <div className="flex items-center justify-center py-12">
                                    <Loader2 className="w-6 h-6 text-brand-gold animate-spin" />
                                    <span className="ml-3 text-sm text-foreground/50">Carregando...</span>
                                </div>
                            ) : (
                                <div className="space-y-1">
                                    {tab === 'department' ? (
                                        filteredDepts.length > 0 ? (
                                            filteredDepts.map((dept) => (
                                                <button
                                                    key={dept.id}
                                                    onClick={() => handleTransfer('department', dept.id)}
                                                    disabled={!!transferring}
                                                    className="w-full flex items-center justify-between p-4 bg-foreground/[0.02] hover:bg-foreground/[0.05] border border-foreground/5 rounded-lg transition-all group disabled:opacity-50"
                                                >
                                                    <div className="flex items-center gap-4">
                                                        <div className="p-2 bg-brand-gold/10 rounded-md">
                                                            <Building2 className="w-4 h-4 text-brand-gold" />
                                                        </div>
                                                        <div className="text-left">
                                                            <span className="text-sm font-medium text-foreground/70 group-hover:text-foreground transition-colors block">{dept.name}</span>
                                                            {dept._count && (
                                                                <span className="text-[11px] text-foreground/30">{dept._count.users} agentes</span>
                                                            )}
                                                        </div>
                                                    </div>
                                                    {transferring === dept.id ? (
                                                        <Loader2 className="w-4 h-4 text-brand-gold animate-spin" />
                                                    ) : (
                                                        <ArrowRight className="w-4 h-4 text-foreground/20 group-hover:text-brand-gold transition-all" />
                                                    )}
                                                </button>
                                            ))
                                        ) : (
                                            <p className="text-center py-8 text-sm text-foreground/30">Nenhum departamento encontrado</p>
                                        )
                                    ) : (
                                        filteredAgents.length > 0 ? (
                                            filteredAgents.map((agent) => (
                                                <button
                                                    key={agent.id}
                                                    onClick={() => handleTransfer('agent', agent.id)}
                                                    disabled={!!transferring}
                                                    className="w-full flex items-center justify-between p-3 bg-foreground/[0.02] hover:bg-foreground/[0.05] border border-foreground/5 rounded-lg transition-all group disabled:opacity-50"
                                                >
                                                    <div className="flex items-center gap-4">
                                                        <div className="w-10 h-10 rounded-md bg-foreground/10 flex items-center justify-center text-sm font-bold text-foreground/50 border border-foreground/10">
                                                            {agent.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                                                        </div>
                                                        <div className="text-left">
                                                            <span className="text-sm font-medium text-foreground/70 group-hover:text-foreground transition-colors block">{agent.name}</span>
                                                            <span className="text-[11px] text-foreground/30">
                                                                {agent.role === 'ADMIN' ? 'Administrador' : agent.role === 'MANAGER' ? 'Supervisor' : 'Analista'}
                                                            </span>
                                                        </div>
                                                    </div>
                                                    {transferring === agent.id ? (
                                                        <Loader2 className="w-4 h-4 text-brand-gold animate-spin" />
                                                    ) : (
                                                        <ArrowRight className="w-4 h-4 text-foreground/20 group-hover:text-brand-gold transition-all" />
                                                    )}
                                                </button>
                                            ))
                                        ) : (
                                            <p className="text-center py-8 text-sm text-foreground/30">Nenhum agente encontrado</p>
                                        )
                                    )}
                                </div>
                            )}
                        </div>

                        <div className="p-4 border-t border-foreground/5 bg-foreground/[0.01]">
                            <p className="text-[9px] text-foreground/30 font-bold uppercase tracking-[0.2em] text-center italic">
                                Protocolo • Transferência Monitorada
                            </p>
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}
