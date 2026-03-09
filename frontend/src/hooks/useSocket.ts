"use client"

import { useEffect, useRef, useCallback } from 'react';
import { io, Socket } from 'socket.io-client';
import { getToken } from '@/lib/auth';

type MessageHandler = (data: any) => void;

interface UseSocketOptions {
    onNewMessage?: MessageHandler;
    onChatUpdated?: MessageHandler;
    onContactStatusChanged?: MessageHandler;
    onQrCode?: MessageHandler;
    onWhatsAppStatus?: MessageHandler;
}

export function useSocket(options: UseSocketOptions = {}) {
    const socketRef = useRef<Socket | null>(null);
    const optionsRef = useRef(options);
    optionsRef.current = options;

    const connect = useCallback(() => {
        if (socketRef.current?.connected) return;

        const token = getToken();
        const backendUrl = process.env.NEXT_PUBLIC_BACKEND_URL || '';

        const socket = io(backendUrl, {
            auth: { token },
            transports: ['polling', 'websocket'],
            reconnectionAttempts: 10,
            reconnectionDelay: 2000,
            timeout: 15000,
            upgrade: false,
        });

        socket.on('connect', () => {
            console.debug('[Socket] Connected:', socket.id);
        });

        socket.on('disconnect', (reason) => {
            console.debug('[Socket] Disconnected:', reason);
        });

        socket.on('connect_error', (err) => {
            console.debug('[Socket] Connection error:', err.message);
        });

        socket.on('new_message', (data: any) => {
            optionsRef.current.onNewMessage?.(data);
        });

        socket.on('chat_updated', (data: any) => {
            optionsRef.current.onChatUpdated?.(data);
        });

        socket.on('contact_status_changed', (data: any) => {
            optionsRef.current.onContactStatusChanged?.(data);
        });

        socket.on('qr_code', (data: any) => {
            optionsRef.current.onQrCode?.(data);
        });

        socket.on('whatsapp_status', (data: any) => {
            optionsRef.current.onWhatsAppStatus?.(data);
        });

        socketRef.current = socket;
    }, []);

    const disconnect = useCallback(() => {
        if (socketRef.current) {
            socketRef.current.disconnect();
            socketRef.current = null;
        }
    }, []);

    useEffect(() => {
        connect();
        return () => {
            disconnect();
        };
    }, [connect, disconnect]);

    return { socket: socketRef, connect, disconnect };
}
