"use client"

import React, { useState, useEffect, useCallback } from 'react';
import {
    DragDropContext,
    Droppable,
    Draggable,
    DropResult
} from '@hello-pangea/dnd';
import {
    Users,
    Building2,
    UserPlus,
    Clock,
    MessageCircle,
    Search,
    ChevronRight,
    Filter,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { QuickViewModal } from '@/components/ui/QuickViewModal';
import { AvatarWithFallback } from '@/components/ui/AvatarWithFallback';
import { Contact, Message } from '@/types/chat';
import { getAuthHeaders, getUserRole, getUserId, getUserDeptId } from '@/lib/auth';

const API_URL = '/api';

interface Column {
    id: string;
    title: string;
    description?: string;
    chatIds: string[];
    type: 'source' | 'target';
    meta?: any;
}

export function DistributionKanban({ hideHeader = false }: { hideHeader?: boolean }) {
    const [userRole, setUserRole] = useState<string>('');
    const [userDept, setUserDept] = useState<string>('');

    const [columns, setColumns] = useState<Record<string, Column>>({});
    const [columnOrder, setColumnOrder] = useState<string[]>([]);
    const [chats, setChats] = useState<Record<string, any>>({});

    // Quick View State
    const [selectedChat, setSelectedChat] = useState<any>(null);
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [modalMessages, setModalMessages] = useState<Message[]>([]);

    const fetchData = useCallback(async (role: string) => {
        try {
            // 1. Fetch Chats
            const chatsRes = await fetch(`${API_URL}/whatsapp/chats`, {
                headers: { ...getAuthHeaders() }
            });
            const allChats = await chatsRes.json();
            const chatsMap = Array.isArray(allChats) ? allChats.reduce((acc: any, chat: any) => {
                acc[chat.id] = chat;
                return acc;
            }, {}) : {};
            setChats(chatsMap);

            if (role === 'ADMIN') {
                // Fetch Departments
                const deptsRes = await fetch(`${API_URL}/whatsapp/departments`, {
                    headers: { ...getAuthHeaders() },
                });
                const depts = await deptsRes.json();

                const initialColumns: Record<string, Column> = {
                    'triagem': {
                        id: 'triagem',
                        title: 'Triagem Global',
                        description: 'Novos contatos sem setor',
                        type: 'source',
                        chatIds: allChats.filter((c: any) => !c.departmentId).map((c: any) => c.id)
                    }
                };

                const order = ['triagem'];
                if (Array.isArray(depts)) {
                    depts.forEach((dept: any) => {
                        initialColumns[dept.id] = {
                            id: dept.id,
                            title: dept.name,
                            type: 'target',
                            chatIds: (Array.isArray(allChats) ? allChats : []).filter((c: any) => c.departmentId === dept.id).map((c: any) => c.id)
                        };
                        order.push(dept.id);
                    });
                }

                setColumns(initialColumns);
                setColumnOrder(order);

            } else if (role === 'MANAGER') {
                // Fetch Agents of this manager's department
                const agentsRes = await fetch(`${API_URL}/whatsapp/agents`, {
                    headers: { ...getAuthHeaders() }
                });
                const agents = await agentsRes.json();

                // Triagem do departamento: contatos COM departmentId do gerente MAS SEM assignedUserId
                const initialColumns: Record<string, Column> = {
                    'triagem': {
                        id: 'triagem',
                        title: 'Triagem do Departamento',
                        description: 'Contatos direcionados pelo Admin, aguardando atribuição',
                        type: 'source',
                        chatIds: allChats.filter((c: any) => c.departmentId && !c.assignedUserId).map((c: any) => c.id)
                    }
                };

                const order = ['triagem'];
                if (Array.isArray(agents)) {
                    agents.forEach((agent: any) => {
                        if (agent.role === 'AGENT') {
                            initialColumns[agent.id] = {
                                id: agent.id,
                                title: agent.name,
                                type: 'target',
                                meta: {
                                    load: agent._count?.assignedContacts || 0,
                                    avatar: agent.avatar
                                },
                                chatIds: (Array.isArray(allChats) ? allChats : []).filter((c: any) => c.assignedUserId === agent.id).map((c: any) => c.id)
                            };
                            order.push(agent.id);
                        }
                    });
                }

                setColumns(initialColumns);
                setColumnOrder(order);
            }
        } catch (err) {
            console.error('Failed to fetch Kanban data:', err);
        }
    }, []);

    useEffect(() => {
        const role = getUserRole() || '';
        const dept = localStorage.getItem('telos-user-dept') || '';
        setUserRole(role);
        setUserDept(dept);
        fetchData(role);

        const interval = setInterval(() => {
            fetchData(role);
        }, 8000);

        return () => clearInterval(interval);
    }, [fetchData]);

    const onDragEnd = async (result: DropResult) => {
        const { destination, source, draggableId } = result;

        if (!destination) return;
        if (destination.droppableId === source.droppableId && destination.index === source.index) return;

        const start = columns[source.droppableId];
        const finish = columns[destination.droppableId];

        // Se mover dentro da mesma coluna (reordenar)
        if (start === finish) {
            const newChatIds = Array.from(start.chatIds);
            newChatIds.splice(source.index, 1);
            newChatIds.splice(destination.index, 0, draggableId);

            const newColumn = { ...start, chatIds: newChatIds };
            setColumns({ ...columns, [newColumn.id]: newColumn });
            return;
        }

        // Mover entre colunas
        const startChatIds = Array.from(start.chatIds);
        startChatIds.splice(source.index, 1);
        const newStart = { ...start, chatIds: startChatIds };

        const finishChatIds = Array.from(finish.chatIds);
        finishChatIds.splice(destination.index, 0, draggableId);
        const newFinish = { ...finish, chatIds: finishChatIds };

        setColumns({
            ...columns,
            [newStart.id]: newStart,
            [newFinish.id]: newFinish,
        });

        try {
            const payload: any = {};
            if (userRole === 'ADMIN') {
                payload.departmentId = finish.id === 'triagem' ? null : finish.id;
            } else if (userRole === 'MANAGER') {
                payload.assignedUserId = finish.id === 'triagem' ? null : finish.id;
            }

            await fetch(`${API_URL}/whatsapp/chats/${draggableId}`, {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    ...getAuthHeaders(),
                },
                body: JSON.stringify(payload)
            });
        } catch (err) {
            console.error('Failed to update chat assignment:', err);
        }
    };

    const handleQuickView = async (chat: any) => {
        // Ensure chat has valid avatar mapping
        setSelectedChat({
            ...chat,
            avatar: chat.profilePictureUrl || chat.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(chat.name || 'U')}&background=1a1a1a&color=fff&bold=true`,
        });
        setIsModalOpen(true);

        // Fetch messages for modal
        try {
            const res = await fetch(`${API_URL}/whatsapp/messages?remoteJid=${chat.remoteJid}`, {
                headers: { ...getAuthHeaders() }
            });

            if (res.ok) {
                const rawMessages = await res.json();
                const mappedMessages = Array.isArray(rawMessages) ? rawMessages.map((m: any) => {
                    const baseMsg = {
                        id: m.key?.id || Math.random().toString(),
                        senderId: m.key?.fromMe ? 'me' : chat.remoteJid,
                        text: m.message?.conversation ||
                            m.message?.extendedTextMessage?.text ||
                            m.message?.imageMessage?.caption ||
                            (m.message?.audioMessage ? '🎵 Áudio' :
                                m.message?.documentMessage ? '📄 Documento' : 'Mensagem'),
                        timestamp: m.messageTimestamp ? new Date(Number(m.messageTimestamp) * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '',
                        type: (m.key?.fromMe ? 'sent' : 'received') as 'sent' | 'received',
                        status: (m.status === 4 ? 'read' : m.status === 3 ? 'delivered' : 'sent') as 'sent' | 'delivered' | 'read'
                    };

                    if (m.virtualMedia) {
                        return {
                            ...baseMsg,
                            mediaType: m.virtualMedia.type as any,
                            mediaUrl: `${API_URL}${m.virtualMedia.url}`,
                            mediaName: m.virtualMedia.fileName,
                            text: baseMsg.text === 'Mensagem' ? '' : baseMsg.text
                        };
                    }

                    return baseMsg;
                }) : [];

                setModalMessages(mappedMessages);
            }
        } catch (err) {
            console.error('Failed to fetch messages for Quick View:', err);
        }
    };

    return (
        <div className="h-full flex flex-col bg-background text-foreground">
            {!hideHeader && (
                <div className="px-3 md:px-6 py-3 md:py-4 glass-header flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-0 sm:justify-between">
                    <div className="min-w-0">
                        <h1 className="text-base md:text-xl font-bold flex items-center gap-2 md:gap-3">
                            <Users className="w-4 h-4 md:w-5 md:h-5 text-foreground/50 shrink-0" />
                            <span className="truncate">Distribuição de Atendimentos</span>
                        </h1>
                        <p className="text-xs md:text-sm text-foreground/50 mt-0.5 hidden sm:block">
                            {userRole === 'ADMIN' ? 'Direcione contatos para departamentos' : 'Atribua conversas para sua equipe'}
                        </p>
                    </div>

                    <div className="flex items-center gap-2 md:gap-3">
                        <div className="glass-input rounded-xl px-3 md:px-4 py-2 flex items-center gap-2 flex-1 sm:flex-initial">
                            <Search className="w-4 h-4 text-foreground/40 shrink-0" />
                            <input
                                type="text"
                                placeholder="Buscar contato..."
                                className="bg-transparent border-none focus:outline-none text-sm w-full sm:w-48"
                            />
                        </div>
                        <button className="p-2.5 rounded-xl glass-card hover:scale-105 transition-transform shrink-0">
                            <Filter className="w-4 h-4 text-foreground/60" />
                        </button>
                    </div>
                </div>
            )}

            <div className="flex-1 overflow-x-auto p-3 md:p-6 pb-16 md:pb-6 custom-scrollbar">
                <DragDropContext onDragEnd={onDragEnd}>
                    <div className="flex gap-3 md:gap-6 h-full min-w-max pb-4">
                        {columnOrder.map((columnId) => {
                            const column = columns[columnId];
                            const isSource = column.type === 'source';

                            return (
                                <div key={column.id} className="w-72 md:w-80 flex flex-col h-full group">
                                    <div className={cn(
                                        "mb-4 px-4 py-4 rounded-2xl flex flex-col gap-1 transition-all",
                                        isSource
                                            ? "glass-card border-blue-500/20 bg-blue-500/5"
                                            : "glass-card"
                                    )}>
                                        <div className="flex justify-between items-center">
                                            <h3 className="text-sm font-bold flex items-center gap-2">
                                                {isSource ? <Clock className="w-4 h-4 text-blue-500" /> : <Building2 className="w-4 h-4 text-foreground/50" />}
                                                {column.title}
                                            </h3>
                                            <span className="px-2 py-0.5 rounded-full bg-foreground/5 text-xs font-bold text-foreground/60">
                                                {column.chatIds.length}
                                            </span>
                                        </div>
                                        {column.description && (
                                            <p className="text-xs text-foreground/50">{column.description}</p>
                                        )}
                                        {column.meta?.load !== undefined && (
                                            <div className="mt-2 flex items-center justify-between">
                                                <div className="h-1.5 flex-1 bg-foreground/5 rounded-full overflow-hidden mr-3">
                                                    <div
                                                        className="h-full bg-gradient-to-r from-brand-gold to-blue-500 transition-all duration-500 rounded-full"
                                                        style={{ width: `${Math.min(column.meta.load * 20, 100)}%` }}
                                                    />
                                                </div>
                                                <span className="text-xs text-brand-gold font-bold">{column.meta.load}</span>
                                            </div>
                                        )}
                                    </div>

                                    <Droppable droppableId={column.id}>
                                        {(provided, snapshot) => (
                                            <div
                                                {...provided.droppableProps}
                                                ref={provided.innerRef}
                                                className={cn(
                                                    "flex-1 rounded-2xl p-2 transition-all duration-300 min-h-[150px]",
                                                    snapshot.isDraggingOver ? "bg-brand-gold/5 ring-2 ring-brand-gold/20" : "bg-transparent"
                                                )}
                                            >
                                                <div className="space-y-3">
                                                    {column.chatIds.map((chatId, index) => {
                                                        const chat = chats[chatId];
                                                        if (!chat) return null;

                                                        return (
                                                            <Draggable key={chat.id} draggableId={chat.id} index={index}>
                                                                {(provided, snapshot) => (
                                                                    <div
                                                                        ref={provided.innerRef}
                                                                        {...provided.draggableProps}
                                                                        {...provided.dragHandleProps}
                                                                        onClick={() => handleQuickView(chat)}
                                                                        className={cn(
                                                                            "group/card relative p-3 md:p-4 rounded-xl glass-card transition-all duration-300 cursor-pointer overflow-hidden",
                                                                            snapshot.isDragging
                                                                                ? "scale-[1.02] shadow-2xl ring-2 ring-brand-gold/30"
                                                                                : "hover:shadow-xl hover:-translate-y-0.5"
                                                                        )}
                                                                    >

                                                                        <div className="flex items-start justify-between mb-3">
                                                                            <div className="flex items-center gap-3 min-w-0">
                                                                                <div className="relative flex-shrink-0">
                                                                                    <AvatarWithFallback
                                                                                        src={chat.profilePictureUrl || chat.avatar}
                                                                                        name={chat.name || 'U'}
                                                                                        size={40}
                                                                                        className="ring-2 ring-background shadow-lg"
                                                                                    />
                                                                                    <div className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-emerald-500 border-2 border-background rounded-full" />
                                                                                </div>
                                                                                <div className="min-w-0 flex-1">
                                                                                    <p className="text-sm font-semibold truncate">{chat.name || 'Contato'}</p>
                                                                                    <p className="text-xs text-foreground/50 truncate">+{chat.remoteJid?.split('@')[0]}</p>
                                                                                </div>
                                                                            </div>
                                                                            <ChevronRight className="w-4 h-4 text-foreground/30 group-hover/card:text-foreground/60 group-hover/card:translate-x-0.5 transition-all flex-shrink-0" />
                                                                        </div>

                                                                        {chat.department && (
                                                                            <div className="flex flex-wrap gap-1.5 mb-3">
                                                                                <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-brand-gold/10 text-brand-gold flex items-center gap-1">
                                                                                    <Building2 className="w-3 h-3" />
                                                                                    {chat.department.name}
                                                                                </span>
                                                                            </div>
                                                                        )}

                                                                        <div className="flex items-center justify-between pt-3 border-t border-foreground/5">
                                                                            <span className="flex items-center gap-1.5 text-xs font-medium text-emerald-500">
                                                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                                                                                Online
                                                                            </span>
                                                                            <span className="text-xs text-foreground/40">
                                                                                Agora
                                                                            </span>
                                                                        </div>
                                                                    </div>
                                                                )}
                                                            </Draggable>
                                                        );
                                                    })}
                                                    {provided.placeholder}
                                                </div>
                                            </div>
                                        )}
                                    </Droppable>
                                </div>
                            );
                        })}
                    </div>
                </DragDropContext>
            </div>

            {/* Quick View Modal */}
            <QuickViewModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                contact={selectedChat}
                messages={modalMessages}
                onSendMessage={() => { }}
                onToggleBot={() => { }}
            />
        </div>
    );
}
