"use client"

import { useState, useEffect, useRef, useCallback } from 'react';
import { Contact, Message } from '@/types/chat';
import { getAuthHeaders } from '@/lib/auth';
import { useSocket } from '@/hooks/useSocket';

export interface WindowStatus {
    isOpen: boolean;
    lastInboundAt: string | null;
    hoursRemaining: number;
}

export interface TemplateInfo {
    name: string;
    language: string;
    components?: any[];
    status?: string;
    category?: string;
}

export function useChat(selectedId?: string | null) {
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [messages, setMessages] = useState<Message[]>([]);
    const [status, setStatus] = useState<any>(null);
    const [qrCode, setQrCode] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [windowStatus, setWindowStatus] = useState<WindowStatus>({ isOpen: true, lastInboundAt: null, hoursRemaining: 24 });
    const [templates, setTemplates] = useState<TemplateInfo[]>([]);
    const [isMetaProvider, setIsMetaProvider] = useState(false);
    const isMounted = useRef(true);
    const prevContactsRef = useRef<string>('');
    const selectedIdRef = useRef<string | null | undefined>(selectedId);
    const fetchControllerRef = useRef<AbortController | null>(null);

    useEffect(() => {
        selectedIdRef.current = selectedId;
    }, [selectedId]);

    const getHeaders = useCallback(() => getAuthHeaders(), []);

    useEffect(() => {
        isMounted.current = true;
        return () => { isMounted.current = false; };
    }, []);

    const resolveMediaUrl = (url: string | undefined | null): string => {
        if (!url) return '';
        if (url.startsWith('http')) return url;
        if (url.startsWith('/media/')) return `/api${url}`;
        return url;
    };

    const mapChatToContact = useCallback((chat: any): Contact => {
        const isDbFormat = !!chat.lastMessagePreview || !!chat.lastMessageTimestamp;

        if (isDbFormat) {
            const ts = chat.lastMessageTimestamp || chat.lastMessageAt;
            const timestamp = ts ? new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--';

            return {
                id: chat.id,
                remoteJid: chat.remoteJid,
                name: chat.name || chat.pushName || (chat.remoteJid ? chat.remoteJid.split('@')[0] : 'Desconhecido'),
                avatar: chat.profilePictureUrl || chat.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(chat.name || 'U')}&background=1a1a1a&color=fff&bold=true`,
                lastMessage: chat.lastMessagePreview || 'Conversa iniciada',
                unreadCount: chat.unreadCount || 0,
                timestamp,
                isBotActive: chat.isBotActive ?? false,
                conversationState: chat.conversationState || 'IDLE',
                status: (chat.status as any) || 'human',
                lifecycleStatus: (chat.lifecycleStatus as any) || 'New',
                department: chat.department ? { id: chat.department.id, name: chat.department.name } : undefined,
                tags: chat.tags ? (typeof chat.tags === 'string' ? chat.tags.split(',').filter(Boolean) : chat.tags) : []
            } as Contact;
        }

        const jid = chat.id || chat.remoteJid;
        const name = chat.name || chat.pushName || chat.verifiedName || chat.notify || (jid ? jid.split('@')[0] : 'Desconhecido');

        let lastMsg = 'Conversa iniciada';
        const m = chat.lastMessage;
        if (m?.message) {
            lastMsg = m.message.conversation ||
                m.message.extendedTextMessage?.text ||
                (m.message.imageMessage ? '📷 Imagem' : '') ||
                (m.message.audioMessage ? '🎵 Áudio' : '') ||
                (m.message.videoMessage ? '🎬 Vídeo' : '') ||
                (m.message.documentMessage ? '📄 Documento' : '') ||
                (m.message.stickerMessage ? '🎨 Sticker' : '') ||
                'Mensagem';
        }

        const rawTs = chat.conversationTimestamp || (m ? m.messageTimestamp : null);
        const timestamp = rawTs ? new Date(Number(rawTs) * 1000).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '--:--';

        return {
            id: chat.id || jid || Math.random().toString(),
            remoteJid: jid,
            name,
            avatar: chat.profilePictureUrl || chat.avatar || `https://ui-avatars.com/api/?name=${encodeURIComponent(name)}&background=1a1a1a&color=fff&bold=true`,
            lastMessage: lastMsg,
            unreadCount: chat.unreadCount || 0,
            timestamp,
            isBotActive: chat.isBotActive ?? false,
            status: (chat.status as any) || 'human',
            lifecycleStatus: (chat.lifecycleStatus as any) || 'New',
            department: chat.department ? { id: chat.department.id, name: chat.department.name } : undefined,
            tags: chat.tags ? (typeof chat.tags === 'string' ? chat.tags.split(',').filter(Boolean) : chat.tags) : []
        } as Contact;
    }, []);

    const mapRawMessage = useCallback((m: any, fallbackJid: string): Message => {
        if (m.key?.id?.startsWith('system_history_') || m.type === 'system') {
            return {
                id: m.key?.id || m.id || `sys_${Math.random()}`,
                senderId: 'system',
                text: m.message?.conversation || m.content || 'Inicio do historico',
                timestamp: '',
                type: 'internal' as any,
                isSystem: true,
                status: 'read'
            };
        }

        let text = '';
        if (m.message?.conversation) text = m.message.conversation;
        else if (m.message?.extendedTextMessage?.text) text = m.message.extendedTextMessage.text;
        else if (m.message?.imageMessage?.caption) text = m.message.imageMessage.caption;
        else if (m.message?.videoMessage?.caption) text = m.message.videoMessage.caption;
        else if (m.message?.documentMessage?.title) text = m.message.documentMessage.title;
        else if (m.message?.audioMessage) text = '';
        else if (m.message?.stickerMessage) text = '';
        else if (m.virtualMedia && !m.message?.conversation) text = '';
        else text = m.virtualMedia ? '' : (m.message ? '' : 'Mensagem');

        let mediaType: 'image' | 'audio' | 'document' | 'video' | undefined;
        let mediaUrl: string | undefined;
        let mediaName: string | undefined;

        if (m.virtualMedia) {
            const vType = m.virtualMedia.type;
            if (vType === 'image' || vType === 'imageMessage') mediaType = 'image';
            else if (vType === 'audio' || vType === 'audioMessage') mediaType = 'audio';
            else if (vType === 'video' || vType === 'videoMessage') mediaType = 'video';
            else if (vType === 'document' || vType === 'documentMessage') mediaType = 'document';
            else if (vType === 'sticker' || vType === 'stickerMessage') mediaType = 'image';
            mediaUrl = resolveMediaUrl(m.virtualMedia.url);
            mediaName = m.virtualMedia.fileName;
        } else if (m.message) {
            if (m.message.imageMessage) {
                mediaType = 'image';
            } else if (m.message.audioMessage) {
                mediaType = 'audio';
            } else if (m.message.videoMessage) {
                mediaType = 'video';
            } else if (m.message.documentMessage) {
                mediaType = 'document';
                mediaName = m.message.documentMessage.fileName;
            } else if (m.message.stickerMessage) {
                mediaType = 'image';
            }
        }

        if (mediaType && !text && !mediaUrl) {
            if (mediaType === 'image') text = '📷 Imagem';
            else if (mediaType === 'audio') text = '🎵 Áudio';
            else if (mediaType === 'video') text = '🎬 Vídeo';
            else if (mediaType === 'document') text = `📄 ${mediaName || 'Documento'}`;
        }

        const rawTs = m.messageTimestamp;
        let timestamp = '';
        if (rawTs) {
            const ts = typeof rawTs === 'number' ? rawTs : Number(rawTs);
            const d = ts > 1e12 ? new Date(ts) : new Date(ts * 1000);
            timestamp = d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
        }

        return {
            id: m.key?.id || Math.random().toString(),
            senderId: m.key?.fromMe ? 'me' : (m.key?.remoteJid || fallbackJid),
            text,
            timestamp,
            type: (m.key?.fromMe ? 'sent' : 'received') as 'sent' | 'received',
            status: (m.status === 4 ? 'read' : m.status === 3 ? 'delivered' : 'sent') as 'sent' | 'delivered' | 'read',
            mediaType: mediaType as any,
            mediaUrl,
            mediaName,
        };
    }, []);

    const checkWindowStatus = useCallback(async (contactId: string) => {
        try {
            const res = await fetch(`/api/whatsapp/window/${contactId}`, {
                headers: getHeaders()
            });
            if (res.ok) {
                const data = await res.json();
                if (isMounted.current) {
                    setWindowStatus(data);
                }
                return data;
            }
        } catch (err) {
            console.error('Error checking window status:', err);
        }
        return { isOpen: true, lastInboundAt: null, hoursRemaining: 24 };
    }, [getHeaders]);

    const fetchTemplates = useCallback(async () => {
        try {
            const res = await fetch('/api/whatsapp/templates', {
                headers: getHeaders()
            });
            if (res.ok) {
                const data = await res.json();
                if (isMounted.current) {
                    setTemplates(Array.isArray(data) ? data : []);
                }
            }
        } catch (err) {
            console.error('Error fetching templates:', err);
        }
    }, [getHeaders]);

    const fetchContacts = useCallback(async () => {
        try {
            const resStatus = await fetch('/api/whatsapp/status', { headers: getHeaders() });
            if (!isMounted.current) return;
            const statusData = await resStatus.json();
            if (!statusData) return;

            setStatus(statusData);
            setIsMetaProvider(statusData.provider === 'meta');

            if (statusData.qrcode?.base64) {
                const base64 = statusData.qrcode.base64;
                setQrCode(base64.startsWith('data:') ? base64 : `data:image/png;base64,${base64}`);
            } else if (statusData.instance?.state === 'open') {
                setQrCode(null);
            }

            const state = statusData.instance?.state;
            if (state === 'close' || !state) {
                await fetch('/api/whatsapp/connect', { headers: getHeaders() });
            }

            if (state === 'open') {
                const chatsRes = await fetch('/api/whatsapp/chats', { headers: getHeaders() });

                if (chatsRes.ok && isMounted.current) {
                    const chatsData = await chatsRes.json();
                    const rawChats = Array.isArray(chatsData) ? chatsData : [];

                    const filteredChats = rawChats.filter((chat: any) => {
                        const jid = chat.remoteJid || chat.id || '';
                        return !jid.includes('status@broadcast') && !jid.includes('broadcast');
                    });

                    const seen = new Set<string>();
                    const uniqueChats = filteredChats.filter((chat: any) => {
                        const key = chat.remoteJid || chat.id;
                        if (!key || seen.has(key)) return false;
                        seen.add(key);
                        return true;
                    });

                    const mappedContacts = uniqueChats.map(mapChatToContact);
                    const newSignature = JSON.stringify(mappedContacts.map(c => `${c.id}:${c.lastMessage}:${c.unreadCount}`));

                    if (newSignature !== prevContactsRef.current) {
                        prevContactsRef.current = newSignature;
                        setContacts(mappedContacts);
                    }
                }
            }
        } catch (err) {
            console.error('Polling error:', err);
        } finally {
            if (isMounted.current) setLoading(false);
        }
    }, [getHeaders, mapChatToContact]);

    // WebSocket integration — real-time updates replace polling when socket is available
    const [socketConnected, setSocketConnected] = useState(false);

    useSocket({
        onNewMessage: useCallback((data: any) => {
            if (!isMounted.current) return;
            const currentSelected = selectedIdRef.current;
            // Update messages if this is for the selected contact
            if (currentSelected && (data.contactId === currentSelected || data.remoteJid === currentSelected)) {
                const mapped = mapRawMessage(data, data.remoteJid || currentSelected);
                const isFromMe = data.fromMe || data.key?.fromMe;
                setMessages(prev => {
                    const exists = prev.find(m => m.id === mapped.id);
                    if (exists) return prev;
                    let updated = prev;
                    if (isFromMe) {
                        const optimisticIdx = prev.findIndex(m =>
                            m.type === 'sent' && /^\d+$/.test(m.id) && m.text === mapped.text
                        );
                        if (optimisticIdx !== -1) {
                            updated = [...prev];
                            updated[optimisticIdx] = mapped;
                            return updated;
                        }
                    }
                    return [...prev, mapped];
                });
            }
            // Update contact list preview regardless
            setContacts(prev => prev.map(c => {
                if (c.id === data.contactId || c.remoteJid === data.remoteJid) {
                    const isFromMe = data.fromMe || data.key?.fromMe;
                    const isCurrentlyViewing = selectedIdRef.current === c.id || selectedIdRef.current === data.contactId;
                    return {
                        ...c,
                        lastMessage: data.text || data.content || c.lastMessage,
                        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                        unreadCount: (isFromMe || isCurrentlyViewing) ? 0 : (c.unreadCount || 0) + 1,
                    };
                }
                return c;
            }));
        }, [mapRawMessage]),
        onChatUpdated: useCallback((data: any) => {
            if (!isMounted.current) return;
            setContacts(prev => prev.map(c => {
                if (c.id === data.contactId || c.id === data.id) {
                    return { ...c, ...mapChatToContact(data) };
                }
                return c;
            }));
            // If updated contact is not in list yet, trigger a contacts refresh
            if (data.contactId && !contacts.find(c => c.id === data.contactId)) {
                fetchContacts();
            }
        }, [mapChatToContact, contacts, fetchContacts]),
        onContactStatusChanged: useCallback((data: any) => {
            if (!isMounted.current) return;
            setContacts(prev => prev.map(c => {
                if (c.id === data.contactId) {
                    return {
                        ...c,
                        status: data.status ?? c.status,
                        isBotActive: data.isBotActive ?? c.isBotActive,
                        conversationState: data.conversationState ?? c.conversationState,
                        assignedUserId: data.assignedUserId ?? (c as any).assignedUserId,
                    };
                }
                return c;
            }));
        }, []),
        onQrCode: useCallback((data: any) => {
            if (!isMounted.current) return;
            if (data?.base64) {
                const base64 = data.base64;
                setQrCode(base64.startsWith('data:') ? base64 : `data:image/png;base64,${base64}`);
            }
        }, []),
        onWhatsAppStatus: useCallback((data: any) => {
            if (!isMounted.current) return;
            setStatus((prev: any) => ({ ...prev, ...data }));
            if (data.state === 'open') {
                setQrCode(null);
                fetchContacts();
            }
            setSocketConnected(true);
        }, [fetchContacts]),
    });

    // Initial load + polling fallback (slower when socket is connected)
    useEffect(() => {
        fetchContacts();
        // Poll every 30s as fallback (was 10s). When socket works, this is just a safety net.
        const interval = setInterval(fetchContacts, 30000);
        return () => clearInterval(interval);
    }, [fetchContacts]);

    useEffect(() => {
        if (isMetaProvider) {
            fetchTemplates();
        }
    }, [isMetaProvider, fetchTemplates]);

    useEffect(() => {
        if (selectedId && isMetaProvider) {
            checkWindowStatus(selectedId);
            const windowInterval = setInterval(() => checkWindowStatus(selectedId), 60000);
            return () => clearInterval(windowInterval);
        } else {
            setWindowStatus({ isOpen: true, lastInboundAt: null, hoursRemaining: 24 });
        }
    }, [selectedId, isMetaProvider, checkWindowStatus]);

    const fetchMessages = useCallback(async (jidOrId: string) => {
        // Abort any in-flight fetch for the previous contact
        if (fetchControllerRef.current) {
            fetchControllerRef.current.abort();
        }
        const controller = new AbortController();
        fetchControllerRef.current = controller;

        try {
            const res = await fetch(`/api/whatsapp/messages?remoteJid=${encodeURIComponent(jidOrId)}`, {
                headers: getHeaders(),
                signal: controller.signal,
            });

            if (res.ok && isMounted.current && !controller.signal.aborted) {
                const data = await res.json();
                const rawMessages = Array.isArray(data) ? data : [];
                const mappedMessages = rawMessages.map((m: any) => mapRawMessage(m, jidOrId));

                const deduped = new Map<string, Message>();
                mappedMessages.forEach(m => deduped.set(m.id, m));

                setMessages(Array.from(deduped.values()));
            }
        } catch (err: any) {
            if (err.name !== 'AbortError') {
                console.error('Error fetching messages:', err);
            }
        }
    }, [getHeaders, mapRawMessage]);

    useEffect(() => {
        if (!selectedId) {
            setMessages([]);
            return;
        }

        fetchMessages(selectedId);

        setContacts(prev => prev.map(c =>
            c.id === selectedId ? { ...c, unreadCount: 0 } : c
        ));

        const headers = getHeaders();
        if (headers['Authorization']) {
            fetch('/api/whatsapp/mark-read', {
                method: 'POST',
                headers: { ...headers, 'Content-Type': 'application/json' },
                body: JSON.stringify({ contactId: selectedId }),
            }).catch(() => {});
        }

        const interval = setInterval(() => fetchMessages(selectedId), 20000);
        return () => {
            clearInterval(interval);
            if (fetchControllerRef.current) {
                fetchControllerRef.current.abort();
                fetchControllerRef.current = null;
            }
        };
    }, [selectedId, fetchMessages, getHeaders]);

    const sendMessage = useCallback(async (jid: string, text: string) => {
        try {
            const contact = contacts.find(c => c.id === jid);
            const sendJid = (contact as any)?.remoteJid || jid;

            const tempMsg: Message = {
                id: Date.now().toString(),
                senderId: 'me',
                text,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                type: 'sent',
                status: 'sent'
            };
            setMessages(prev => [...prev, tempMsg]);

            const res = await fetch('/api/whatsapp/send', {
                method: 'POST',
                headers: { ...getHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ remoteJid: sendJid, text })
            });

            if (!res.ok) {
                const errorData = await res.json();
                if (errorData.error === 'WINDOW_CLOSED') {
                    setMessages(prev => prev.filter(m => m.id !== tempMsg.id));
                    setWindowStatus({ isOpen: false, lastInboundAt: errorData.windowStatus?.lastInboundAt, hoursRemaining: 0 });
                    throw new Error('WINDOW_CLOSED');
                }
            }

            setTimeout(() => fetchMessages(jid), 1000);
        } catch (err: any) {
            if (err.message !== 'WINDOW_CLOSED') {
                console.error('Send error:', err);
            }
            throw err;
        }
    }, [contacts, getHeaders, fetchMessages]);

    const sendTemplateMessage = useCallback(async (jid: string, templateName: string, templateLanguage?: string, templateComponents?: any[]) => {
        try {
            const contact = contacts.find(c => c.id === jid);
            const sendJid = (contact as any)?.remoteJid || jid;

            const tempMsg: Message = {
                id: Date.now().toString(),
                senderId: 'me',
                text: `[Template: ${templateName}]`,
                timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
                type: 'sent',
                status: 'sent'
            };
            setMessages(prev => [...prev, tempMsg]);

            await fetch('/api/whatsapp/send', {
                method: 'POST',
                headers: { ...getHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    remoteJid: sendJid,
                    templateName,
                    templateLanguage: templateLanguage || 'pt_BR',
                    templateComponents: templateComponents || []
                })
            });

            setTimeout(() => fetchMessages(jid), 1000);
        } catch (err) {
            console.error('Template send error:', err);
        }
    }, [contacts, getHeaders, fetchMessages]);

    const toggleBot = useCallback((jid: string) => {
        setContacts(prev => prev.map(c =>
            c.id === jid ? { ...c, isBotActive: !c.isBotActive } : c
        ));
    }, []);

    const resetInstance = useCallback(async () => {
        await fetch('/api/whatsapp/reset', {
            method: 'GET',
            headers: getHeaders()
        });
    }, [getHeaders]);

    return {
        contacts,
        messages,
        status,
        qrCode,
        loading,
        socketConnected,
        sendMessage,
        sendTemplateMessage,
        toggleBot,
        resetInstance,
        fetchMessages,
        fetchContacts,
        windowStatus,
        templates,
        isMetaProvider,
        checkWindowStatus
    };
}
