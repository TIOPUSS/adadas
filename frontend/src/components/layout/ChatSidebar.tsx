"use client"

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Search, Crown, MoreHorizontal, Plus, HeadphonesIcon } from 'lucide-react';
import { Contact } from '@/types/chat';
import { cn } from '@/lib/utils';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { useTenantBranding } from '@/hooks/useTenantBranding';

interface SidebarProps {
    contacts?: Contact[];
    selectedId: string | null;
    onSelect: (id: string, type?: 'person' | 'company') => void;
    loading?: boolean;
    qrCode?: string | null;
    status?: any;
    onReset?: () => Promise<void>;
    userRole?: string;
}

export function ChatSidebar({ contacts: propContacts, selectedId, onSelect }: SidebarProps) {
    const contacts = propContacts || [];
    const { branding } = useTenantBranding();

    const [search, setSearch] = useState('');
    const [filter, setFilter] = useState<'all' | 'unread' | 'vip' | 'waiting' | 'handoff'>('all');

    const filtered = (contacts || []).filter(c => {
        if (!c) return false;
        const name = (c.name || '').toLowerCase();
        const lastMsg = (c.lastMessage || '').toLowerCase();
        const query = search.toLowerCase();

        const matchesSearch = name.includes(query) || lastMsg.includes(query);

        const matchesFilter = filter === 'all' ||
            (filter === 'unread' && (c.unreadCount || 0) > 0) ||
            (filter === 'vip' && c.isVip) ||
            (filter === 'waiting' && c.status === 'alert') ||
            (filter === 'handoff' && c.conversationState === 'HUMAN_HANDOFF');

        return matchesSearch && matchesFilter;
    });

    const unreadCount = (contacts || []).filter(c => (c?.unreadCount || 0) > 0).length;
    const handoffCount = (contacts || []).filter(c => c?.conversationState === 'HUMAN_HANDOFF').length;

    return (
        <div className="flex flex-col h-full w-full glass-sidebar">
            <div className="p-4 border-b border-foreground/5">
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                        {branding?.logoUrl ? (
                            <img src={branding.logoUrl} alt={branding.name} className="h-8 w-8 object-contain" />
                        ) : (
                            <div className="h-8 w-8 rounded-md flex items-center justify-center text-white font-bold text-xs" style={{ backgroundColor: branding?.primaryColor || '#2563EB' }}>
                                {(branding?.name || 'A').substring(0, 2).toUpperCase()}
                            </div>
                        )}
                        <div>
                            <h1 className="font-bold text-lg">Mensagens</h1>
                            <p className="text-xs text-foreground/50">{filtered.length} conversas</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-1">
                        <button className="p-2 rounded-full hover:bg-foreground/5 text-foreground/60 transition-colors">
                            <Plus className="w-5 h-5" />
                        </button>
                        <button className="p-2 rounded-full hover:bg-foreground/5 text-foreground/60 transition-colors">
                            <MoreHorizontal className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
                    <input
                        type="text"
                        placeholder="Pesquisar conversas..."
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl glass-input text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/30 placeholder-foreground/40 transition-all"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>

                <div className="flex gap-2 mt-3 overflow-x-auto pb-1 scrollbar-hide">
                    {[
                        { id: 'all', label: 'Todas' },
                        { id: 'unread', label: 'Não lidas', count: unreadCount },
                        { id: 'handoff', label: 'Suporte', count: handoffCount },
                        { id: 'vip', label: 'VIP' }
                    ].map((f) => (
                        <button
                            key={f.id}
                            onClick={() => setFilter(f.id as any)}
                            className={cn(
                                "px-3 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition-all flex items-center gap-1.5",
                                filter === f.id
                                    ? "bg-brand-gold text-white"
                                    : "bg-foreground/5 text-foreground/60 hover:bg-foreground/10"
                            )}
                        >
                            {f.label}
                            {f.count != null && f.count > 0 && (
                                <span className={cn(
                                    "min-w-[18px] h-[18px] inline-flex items-center justify-center px-1 rounded-full text-[10px] font-bold leading-none",
                                    filter === f.id ? "bg-white/20 text-white" : "bg-brand-gold/15 text-brand-gold"
                                )}>
                                    {f.count}
                                </span>
                            )}
                        </button>
                    ))}
                </div>
            </div>

            <div className="flex-1 overflow-y-auto">
                <AnimatePresence mode="popLayout">
                    {filtered.map((contact, idx) => (
                        <motion.div
                            key={contact.id}
                            initial={{ opacity: 0, x: -20 }}
                            animate={{ opacity: 1, x: 0 }}
                            exit={{ opacity: 0, x: -20 }}
                            transition={{ delay: idx * 0.03 }}
                            onClick={() => onSelect(contact.id, contact.type)}
                            className={cn(
                                "flex items-center gap-3 px-4 py-3 cursor-pointer transition-all border-b border-foreground/[0.03]",
                                selectedId === contact.id
                                    ? "bg-brand-gold/10"
                                    : "hover:bg-foreground/[0.03]"
                            )}
                        >
                            <div className="relative flex-shrink-0">
                                <UserAvatar
                                    src={contact.avatar}
                                    name={contact.name}
                                    className={cn(
                                        "w-12 h-12 rounded-full ring-2 transition-all",
                                        selectedId === contact.id 
                                            ? "ring-brand-gold" 
                                            : "ring-transparent"
                                    )}
                                />
                                {contact.unreadCount > 0 && (
                                    <span className="absolute -top-0.5 -right-0.5 w-5 h-5 bg-brand-gold text-white text-[10px] font-bold rounded-full flex items-center justify-center shadow-lg">
                                        {contact.unreadCount > 9 ? '9+' : contact.unreadCount}
                                    </span>
                                )}
                            </div>

                            <div className="flex-1 min-w-0">
                                <div className="flex justify-between items-baseline gap-2">
                                    <h3 className={cn(
                                        "font-semibold text-[15px] truncate",
                                        contact.unreadCount > 0 ? "text-foreground" : "text-foreground/80"
                                    )}>
                                        {contact.name || 'Contato'}
                                    </h3>
                                    <span className={cn(
                                        "text-xs flex-shrink-0",
                                        contact.unreadCount > 0 ? "text-brand-gold font-semibold" : "text-foreground/40"
                                    )}>
                                        {contact.timestamp || '--:--'}
                                    </span>
                                </div>

                                <div className="flex items-center gap-1.5 mt-0.5">
                                    {contact.conversationState === 'HUMAN_HANDOFF' && (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-500/10 text-red-500 font-bold flex items-center gap-0.5">
                                            <HeadphonesIcon className="w-2.5 h-2.5" />
                                            Suporte
                                        </span>
                                    )}
                                    {contact.department?.name ? (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-foreground/5 text-foreground/50 font-medium">
                                            {contact.department.name}
                                        </span>
                                    ) : (
                                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-medium">
                                            Triagem
                                        </span>
                                    )}
                                    {contact.isVip && (
                                        <Crown className="w-3 h-3 text-brand-gold" />
                                    )}
                                </div>

                                <p className={cn(
                                    "text-sm truncate mt-0.5",
                                    contact.unreadCount > 0 
                                        ? "text-foreground/80 font-medium" 
                                        : "text-foreground/50"
                                )}>
                                    {contact.lastMessage || 'Sem mensagens'}
                                </p>
                            </div>
                        </motion.div>
                    ))}
                </AnimatePresence>

                {filtered.length === 0 && (
                    <div className="flex flex-col items-center justify-center h-40 text-center px-4">
                        <div className="w-16 h-16 rounded-full bg-foreground/5 flex items-center justify-center mb-3">
                            <Search className="w-6 h-6 text-foreground/30" />
                        </div>
                        <p className="text-sm text-foreground/50">Nenhuma conversa encontrada</p>
                        <p className="text-xs text-foreground/30 mt-1">Tente ajustar seus filtros</p>
                    </div>
                )}
            </div>

        </div>
    );
}
