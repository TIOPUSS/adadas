"use client"

import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import {
    Send,
    Paperclip,
    MoreVertical,
    Phone,
    Video,
    Info,
    ChevronLeft,
    Bot,
    Smile,
    Mic,
    Check,
    CheckCheck,
    Download,
    Play,
    Pause,
    Search,
    UserPlus,
    Image as ImageIcon,
    FileText,
    X,
    Clock,
    AlertCircle
} from 'lucide-react';
import { Contact, Message } from '@/types/chat';
import { cn } from '@/lib/utils';
import { UserAvatar } from '@/components/ui/UserAvatar';
import { motion, AnimatePresence } from 'framer-motion';
import { WindowStatus, TemplateInfo } from '@/hooks/useChat';
import { getUserRole } from '@/lib/auth';

function Tooltip({ children, text }: { children: React.ReactElement; text: string }) {
    const [show, setShow] = useState(false);
    const [pos, setPos] = useState({ x: 0, y: 0 });
    const ref = useRef<HTMLDivElement>(null);

    const handleEnter = useCallback(() => {
        if (ref.current) {
            const rect = ref.current.getBoundingClientRect();
            setPos({ x: rect.left + rect.width / 2, y: rect.bottom + 8 });
        }
        setShow(true);
    }, []);

    return (
        <div ref={ref} onMouseEnter={handleEnter} onMouseLeave={() => setShow(false)} className="inline-flex">
            {children}
            {show && typeof document !== 'undefined' && createPortal(
                <div
                    style={{ position: 'fixed', left: pos.x, top: pos.y, transform: 'translateX(-50%)', zIndex: 99999 }}
                    className="px-2.5 py-1.5 bg-gray-900 text-white text-[11px] font-medium rounded-lg whitespace-nowrap shadow-xl pointer-events-none"
                >
                    {text}
                </div>,
                document.body
            )}
        </div>
    );
}

interface ChatAreaProps {
    contact: Contact;
    messages: Message[];
    onSendMessage: (text: string) => void;
    onSendMedia?: (file: File, caption?: string) => Promise<void>;
    onSendTemplate?: (templateName: string, language?: string, components?: any[]) => void;
    onToggleBot: () => void;
    onBack: () => void;
    onViewProfile: () => void;
    onTransfer?: () => void;
    windowStatus?: WindowStatus;
    templates?: TemplateInfo[];
    isMetaProvider?: boolean;
}

const EMOJI_CATEGORIES: { name: string; emojis: string[] }[] = [
    { name: '😊', emojis: ['😀','😃','😄','😁','😆','😅','🤣','😂','🙂','😊','😇','🥰','😍','🤩','😘','😗','😋','😛','😜','🤪','😝','🤑','🤗','🤭','🤫','🤔','😐','😑','😶','😏','😒','🙄','😬','😮‍💨','🤥','😌','😔','😪','🤤','😴','😷','🤒','🤕','🤢','🤮','🥵','🥶','😵','🤯','😎','🥳','😱','😨','😰','😥','😢','😭','😤','😡','🤬','😈'] },
    { name: '👋', emojis: ['👋','🤚','🖐️','✋','🖖','👌','🤌','🤏','✌️','🤞','🤟','🤘','🤙','👈','👉','👆','🖕','👇','☝️','👍','👎','✊','👊','🤛','🤜','👏','🙌','👐','🤲','🤝','🙏','💪','🦾','🦿','🦵','🦶'] },
    { name: '❤️', emojis: ['❤️','🧡','💛','💚','💙','💜','🖤','🤍','🤎','💔','❤️‍🔥','❤️‍🩹','💕','💞','💓','💗','💖','💘','💝','💟','♥️','💯','💢','💥','💫','💦','💤','🔥','⭐','🌟','✨','⚡','🎉','🎊'] },
    { name: '📎', emojis: ['📎','📌','📍','📝','📋','📁','📂','📅','📆','🗓️','📊','📈','📉','✅','❌','⭕','❗','❓','💬','💭','🗯️','📢','📣','🔔','🔕','💡','🔑','🔒','🔓','📱','💻','🖥️','⌨️','🖨️','📧','✉️'] },
];

function AudioPlayer({ src, isMe }: { src: string; isMe: boolean }) {
    const audioRef = useRef<HTMLAudioElement>(null);
    const [playing, setPlaying] = useState(false);
    const [progress, setProgress] = useState(0);
    const [duration, setDuration] = useState('0:00');
    const [currentTime, setCurrentTime] = useState('0:00');

    const formatTime = (s: number) => {
        if (!s || isNaN(s)) return '0:00';
        const m = Math.floor(s / 60);
        const sec = Math.floor(s % 60);
        return `${m}:${sec.toString().padStart(2, '0')}`;
    };

    const toggle = () => {
        if (!audioRef.current) return;
        if (playing) {
            audioRef.current.pause();
        } else {
            audioRef.current.play().catch(() => {});
        }
        setPlaying(!playing);
    };

    return (
        <div className={cn(
            "p-3 rounded-2xl flex items-center gap-3 min-w-[220px]",
            isMe ? "chat-bubble-sent" : "chat-bubble-received"
        )}>
            <audio
                ref={audioRef}
                src={src}
                preload="metadata"
                onLoadedMetadata={() => {
                    if (audioRef.current) setDuration(formatTime(audioRef.current.duration));
                }}
                onTimeUpdate={() => {
                    if (audioRef.current) {
                        const pct = (audioRef.current.currentTime / audioRef.current.duration) * 100;
                        setProgress(pct || 0);
                        setCurrentTime(formatTime(audioRef.current.currentTime));
                    }
                }}
                onEnded={() => { setPlaying(false); setProgress(0); setCurrentTime('0:00'); }}
            />
            <button
                onClick={toggle}
                className={cn(
                    "w-10 h-10 rounded-full flex items-center justify-center flex-shrink-0 transition-colors",
                    isMe ? "bg-black/10 hover:bg-black/20" : "bg-brand-gold/20 hover:bg-brand-gold/30"
                )}
            >
                {playing ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5 ml-0.5" />}
            </button>
            <div className="flex-1 min-w-0">
                <div
                    className="h-1.5 bg-foreground/20 rounded-full overflow-hidden cursor-pointer"
                    onClick={(e) => {
                        if (!audioRef.current) return;
                        const rect = e.currentTarget.getBoundingClientRect();
                        const pct = (e.clientX - rect.left) / rect.width;
                        audioRef.current.currentTime = pct * audioRef.current.duration;
                    }}
                >
                    <div className="h-full bg-foreground/60 rounded-full transition-all" style={{ width: `${progress}%` }} />
                </div>
                <div className="flex justify-between mt-1">
                    <span className="text-[10px] text-foreground/50">{currentTime}</span>
                    <span className="text-[10px] text-foreground/50">{duration}</span>
                </div>
            </div>
        </div>
    );
}

function ImageViewer({ src, onClose }: { src: string; onClose: () => void }) {
    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[100] bg-black/90 flex items-center justify-center p-4"
            onClick={onClose}
        >
            <button
                onClick={onClose}
                className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
            >
                <X className="w-6 h-6" />
            </button>
            <img src={src} alt="Media" className="max-w-full max-h-full object-contain rounded-lg" onClick={(e) => e.stopPropagation()} />
            <a
                href={src}
                download
                target="_blank"
                rel="noopener noreferrer"
                className="absolute bottom-6 right-6 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
                onClick={(e) => e.stopPropagation()}
            >
                <Download className="w-5 h-5" />
            </a>
        </motion.div>
    );
}

export function ChatArea({ contact, messages, onSendMessage, onSendMedia, onSendTemplate, onToggleBot, onBack, onViewProfile, onTransfer, windowStatus, templates, isMetaProvider }: ChatAreaProps) {
    const [inputText, setInputText] = useState('');
    const [userRole, setUserRole] = useState('');
    const [showAssign, setShowAssign] = useState(false);
    const [viewImage, setViewImage] = useState<string | null>(null);
    const [showTemplateSelector, setShowTemplateSelector] = useState(false);
    const [showEmojiPicker, setShowEmojiPicker] = useState(false);
    const [showAttachMenu, setShowAttachMenu] = useState(false);
    const [emojiCategory, setEmojiCategory] = useState(0);
    const [windowError, setWindowError] = useState<string | null>(null);
    const [sendingMedia, setSendingMedia] = useState(false);
    const scrollRef = useRef<HTMLDivElement>(null);
    const prevMsgCountRef = useRef(0);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const fileTypeRef = useRef<string>('*/*');

    const isWindowClosed = isMetaProvider && windowStatus && !windowStatus.isOpen;

    useEffect(() => {
        const role = getUserRole() || '';
        setUserRole(role);
    }, []);

    const scrollToBottom = () => {
        if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
        }
    };

    useEffect(() => {
        if (messages.length > 0 && messages.length !== prevMsgCountRef.current) {
            prevMsgCountRef.current = messages.length;
            requestAnimationFrame(scrollToBottom);
            setTimeout(scrollToBottom, 100);
            setTimeout(scrollToBottom, 300);
        }
    }, [messages]);

    useEffect(() => {
        prevMsgCountRef.current = 0;
        requestAnimationFrame(scrollToBottom);
        setTimeout(scrollToBottom, 200);
        setTimeout(scrollToBottom, 500);
    }, [contact.id]);

    const handleSend = async () => {
        if (inputText.trim()) {
            try {
                setWindowError(null);
                await onSendMessage(inputText);
                setInputText('');
            } catch (err: any) {
                if (err.message === 'WINDOW_CLOSED') {
                    setWindowError('A janela de 24h expirou. Use um template para retomar.');
                    setShowTemplateSelector(true);
                }
            }
        }
    };

    const handleSendTemplate = (template: TemplateInfo) => {
        if (onSendTemplate) {
            onSendTemplate(template.name, template.language, template.components);
            setShowTemplateSelector(false);
            setWindowError(null);
        }
    };

    const handleAttachClick = (accept: string) => {
        fileTypeRef.current = accept;
        setShowAttachMenu(false);
        setTimeout(() => {
            if (fileInputRef.current) {
                fileInputRef.current.accept = accept;
                fileInputRef.current.click();
            }
        }, 50);
    };

    const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !onSendMedia) return;
        setSendingMedia(true);
        try {
            await onSendMedia(file);
        } catch (err) {
            console.error('Media send error:', err);
        } finally {
            setSendingMedia(false);
            if (fileInputRef.current) fileInputRef.current.value = '';
        }
    };

    const groupMessagesByDate = (msgs: Message[]) => {
        const groups: { date: string; messages: Message[] }[] = [];
        let currentDate = '';

        msgs.forEach(msg => {
            const msgDate = 'Hoje';
            if (msgDate !== currentDate) {
                currentDate = msgDate;
                groups.push({ date: msgDate, messages: [] });
            }
            if (groups.length > 0) {
                groups[groups.length - 1].messages.push(msg);
            } else {
                groups.push({ date: 'Hoje', messages: [msg] });
            }
        });

        return groups.length > 0 ? groups : [{ date: 'Hoje', messages: msgs }];
    };

    const messageGroups = groupMessagesByDate(messages);

    return (
        <div className="flex flex-col h-full bg-background relative overflow-hidden">
            <div className="absolute inset-0 opacity-[0.03] dark:opacity-[0.02] pointer-events-none z-0"
                 style={{ backgroundImage: "url('data:image/svg+xml,%3Csvg width=\"60\" height=\"60\" viewBox=\"0 0 60 60\" xmlns=\"http://www.w3.org/2000/svg\"%3E%3Cg fill=\"none\" fill-rule=\"evenodd\"%3E%3Cg fill=\"%239C92AC\" fill-opacity=\"0.4\"%3E%3Cpath d=\"M36 34v-4h-2v4h-4v2h4v4h2v-4h4v-2h-4zm0-30V0h-2v4h-4v2h4v4h2V6h4V4h-4zM6 34v-4H4v4H0v2h4v4h2v-4h4v-2H6zM6 4V0H4v4H0v2h4v4h2V6h4V4H6z\"/%3E%3C/g%3E%3C/g%3E%3C/svg%3E')" }} />

            <AnimatePresence>
                {viewImage && <ImageViewer src={viewImage} onClose={() => setViewImage(null)} />}
            </AnimatePresence>

            <header className="relative z-10 px-4 md:px-6 py-3 flex items-center justify-between bg-white dark:bg-[#0c0c0e] border-b border-gray-200 dark:border-white/10">
                <div className="flex items-center gap-3">
                    <button
                        onClick={onBack}
                        className="md:hidden p-2 -ml-2 rounded-full hover:bg-foreground/5 transition-colors"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>

                    <div className="relative cursor-pointer" onClick={onViewProfile}>
                        <UserAvatar
                            src={contact.avatar}
                            name={contact.name}
                            className="w-10 h-10 rounded-full ring-2 ring-background shadow-lg"
                        />
                        <span className="absolute bottom-0 right-0 w-3 h-3 bg-emerald-500 border-2 border-background rounded-full" />
                    </div>

                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <h2 className="font-semibold text-[15px] truncate">{contact.name}</h2>
                            {contact.isVip && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-bold bg-brand-gold/10 text-brand-gold border border-brand-gold/20">
                                    VIP
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-foreground/50">
                            {contact.department?.name || 'Online agora'}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-1">
                    {(userRole === 'MANAGER' || userRole === 'ADMIN') && onTransfer && (
                        <Tooltip text="Transferir atendimento">
                            <button
                                onClick={onTransfer}
                                className="p-2.5 rounded-full hover:bg-foreground/5 text-foreground/60 hover:text-foreground transition-colors"
                                data-testid="button-transfer"
                            >
                                <UserPlus className="w-5 h-5" />
                            </button>
                        </Tooltip>
                    )}

                    <Tooltip text={contact.isBotActive ? 'Desativar bot' : 'Ativar bot'}>
                        <button
                            onClick={onToggleBot}
                            className={cn(
                                "p-2.5 rounded-full transition-all",
                                contact.isBotActive
                                    ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                                    : "hover:bg-foreground/5 text-foreground/40"
                            )}
                            data-testid="button-toggle-bot"
                        >
                            <Bot className="w-5 h-5" />
                        </button>
                    </Tooltip>

                    <Tooltip text="Detalhes do contato">
                        <button
                            onClick={onViewProfile}
                            className="p-2.5 rounded-full hover:bg-foreground/5 text-foreground/60 hover:text-foreground transition-colors"
                            data-testid="button-context-panel"
                        >
                            <MoreVertical className="w-5 h-5" />
                        </button>
                    </Tooltip>
                </div>
            </header>

            <div
                ref={scrollRef}
                className="flex-1 overflow-y-auto px-4 md:px-6 py-4 space-y-4 relative z-10"
            >
                {messages.length === 0 && (
                    <div className="flex items-center justify-center h-full">
                        <div className="text-center">
                            <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-foreground/5 flex items-center justify-center">
                                <Send className="w-7 h-7 text-foreground/20" />
                            </div>
                            <p className="text-foreground/40 text-sm">Nenhuma mensagem ainda</p>
                            <p className="text-foreground/25 text-xs mt-1">Envie uma mensagem para iniciar a conversa</p>
                        </div>
                    </div>
                )}

                {messageGroups.map((group, groupIdx) => (
                    <div key={groupIdx} className="space-y-2">
                        {group.messages.length > 0 && (
                            <div className="flex justify-center mb-2">
                                <span className="px-3 py-1 rounded-lg glass-card text-xs font-medium text-foreground/60">
                                    {group.date}
                                </span>
                            </div>
                        )}

                        {group.messages.map((msg, idx) => {
                            const isSystem = (msg as any).isSystem || (msg as any).type === 'internal' || msg.senderId === 'system';

                            if (isSystem) {
                                return (
                                    <div key={msg.id || `sys-${idx}`} className="flex justify-center my-3">
                                        <div className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-500/10 border border-blue-500/20">
                                            <AlertCircle className="w-4 h-4 text-blue-500 flex-shrink-0" />
                                            <span className="text-xs text-blue-600 dark:text-blue-400 font-medium">
                                                {msg.text || 'Inicio do historico via API oficial'}
                                            </span>
                                        </div>
                                    </div>
                                );
                            }

                            const isMe = msg.senderId === 'me' || msg.type === 'sent';
                            const key = msg.id || `msg-${groupIdx}-${idx}`;
                            const hasMedia = msg.mediaType && msg.mediaUrl;
                            const hasText = msg.text && msg.text.trim() !== '';
                            const isMediaOnly = hasMedia && !hasText;

                            return (
                                <motion.div
                                    key={key}
                                    initial={{ opacity: 0, y: 10 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.15 }}
                                    className={cn("flex", isMe ? "justify-end" : "justify-start")}
                                >
                                    <div className={cn(
                                        "max-w-[85%] md:max-w-[70%] lg:max-w-[60%]",
                                        isMe ? "order-2" : "order-1"
                                    )}>
                                        {msg.mediaType === 'image' && msg.mediaUrl && (
                                            <div className={cn(
                                                "mb-1 rounded-2xl overflow-hidden cursor-pointer",
                                                isMe ? "chat-bubble-sent" : "chat-bubble-received"
                                            )}>
                                                <img
                                                    src={msg.mediaUrl}
                                                    alt="Imagem"
                                                    className="max-w-full h-auto max-h-72 object-cover"
                                                    loading="lazy"
                                                    onClick={() => setViewImage(msg.mediaUrl!)}
                                                    onError={(e) => {
                                                        (e.target as HTMLImageElement).style.display = 'none';
                                                    }}
                                                />
                                                {msg.text && (
                                                    <div className="px-3 py-2">
                                                        <p className="text-sm whitespace-pre-wrap break-words">{msg.text}</p>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {msg.mediaType === 'video' && msg.mediaUrl && (
                                            <div className={cn(
                                                "mb-1 rounded-2xl overflow-hidden",
                                                isMe ? "chat-bubble-sent" : "chat-bubble-received"
                                            )}>
                                                <video
                                                    src={msg.mediaUrl}
                                                    controls
                                                    className="max-w-full h-auto max-h-72"
                                                    preload="metadata"
                                                />
                                                {msg.text && (
                                                    <div className="px-3 py-2">
                                                        <p className="text-sm whitespace-pre-wrap break-words">{msg.text}</p>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        {msg.mediaType === 'audio' && msg.mediaUrl && (
                                            <AudioPlayer src={msg.mediaUrl} isMe={isMe} />
                                        )}

                                        {msg.mediaType === 'document' && msg.mediaUrl && (
                                            <a
                                                href={msg.mediaUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className={cn(
                                                    "mb-1 p-3 rounded-2xl flex items-center gap-3 cursor-pointer min-w-[200px] no-underline transition-all",
                                                    isMe ? "chat-bubble-sent hover:brightness-95" : "chat-bubble-received hover:brightness-95"
                                                )}
                                            >
                                                <div className={cn(
                                                    "w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0",
                                                    isMe ? "bg-black/10" : "bg-brand-gold/20"
                                                )}>
                                                    <FileText className="w-5 h-5" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-medium truncate">{msg.mediaName || 'Documento'}</p>
                                                    <p className="text-[10px] text-foreground/50">Clique para abrir</p>
                                                </div>
                                                <Download className="w-4 h-4 text-foreground/40 flex-shrink-0" />
                                            </a>
                                        )}

                                        {((hasText && msg.mediaType !== 'image' && msg.mediaType !== 'video') || (!hasMedia && !hasText)) && (
                                            <div className={cn(
                                                "px-4 py-2.5 relative group",
                                                isMe
                                                    ? "chat-bubble-sent text-gray-900 dark:text-white"
                                                    : "chat-bubble-received text-gray-900 dark:text-white"
                                            )}>
                                                <p className="text-[15px] leading-relaxed whitespace-pre-wrap break-words">
                                                    {msg.text || 'Mensagem'}
                                                </p>
                                                <div className={cn(
                                                    "flex items-center gap-1 justify-end mt-1 -mb-0.5",
                                                    isMe ? "text-gray-600 dark:text-white/50" : "text-gray-500 dark:text-white/40"
                                                )}>
                                                    <span className="text-[11px]">{msg.timestamp}</span>
                                                    {isMe && (
                                                        msg.status === 'read'
                                                            ? <CheckCheck className="w-4 h-4 text-blue-500" />
                                                            : msg.status === 'delivered'
                                                            ? <CheckCheck className="w-4 h-4" />
                                                            : <Check className="w-4 h-4" />
                                                    )}
                                                </div>
                                            </div>
                                        )}

                                        {isMediaOnly && msg.mediaType !== 'audio' && msg.mediaType !== 'document' && (
                                            <div className={cn(
                                                "flex items-center gap-1 justify-end px-2 py-0.5",
                                                isMe ? "text-gray-600 dark:text-white/50" : "text-gray-500 dark:text-white/40"
                                            )}>
                                                <span className="text-[11px]">{msg.timestamp}</span>
                                                {isMe && (
                                                    msg.status === 'read'
                                                        ? <CheckCheck className="w-4 h-4 text-blue-500" />
                                                        : <Check className="w-4 h-4" />
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </motion.div>
                            );
                        })}
                    </div>
                ))}
            </div>

            {isMetaProvider && windowStatus && (
                <div className={cn(
                    "relative z-10 px-4 py-2 flex items-center gap-2 text-xs border-t",
                    windowStatus.isOpen
                        ? "bg-emerald-500/5 border-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                        : "bg-blue-500/5 border-blue-500/10 text-blue-600 dark:text-blue-400"
                )}>
                    <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                    {windowStatus.isOpen ? (
                        <span>
                            <span className="hidden sm:inline">Janela aberta — </span>
                            {windowStatus.hoursRemaining}h restantes
                            {windowStatus.lastInboundAt && (
                                <span className="hidden md:inline text-foreground/40 ml-1">
                                    (última msg do cliente: {new Date(windowStatus.lastInboundAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })})
                                </span>
                            )}
                        </span>
                    ) : (
                        <span><span className="hidden sm:inline">Janela de 24h expirada — </span>Envie um template para retomar</span>
                    )}
                </div>
            )}

            {windowError && (
                <div className="relative z-10 px-4 py-2 bg-red-500/10 border-t border-red-500/20 text-xs text-red-600 dark:text-red-400 flex items-center gap-2">
                    <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
                    <span>{windowError}</span>
                    <button onClick={() => setWindowError(null)} className="ml-auto">
                        <X className="w-3.5 h-3.5" />
                    </button>
                </div>
            )}

            <AnimatePresence>
                {showTemplateSelector && templates && templates.length > 0 && (
                    <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        className="relative z-10 border-t border-foreground/10 bg-background overflow-hidden"
                    >
                        <div className="px-4 py-2 flex items-center justify-between">
                            <span className="text-xs font-medium text-foreground/60">Templates Aprovados</span>
                            <button onClick={() => setShowTemplateSelector(false)} className="p-1 rounded hover:bg-foreground/5">
                                <X className="w-4 h-4 text-foreground/40" />
                            </button>
                        </div>
                        <div className="px-4 pb-3 space-y-1.5 max-h-48 overflow-y-auto">
                            {templates.filter(t => t.status === 'APPROVED').map((template) => (
                                <button
                                    key={template.name}
                                    onClick={() => handleSendTemplate(template)}
                                    className="w-full text-left p-2.5 rounded-lg hover:bg-foreground/5 transition-colors border border-foreground/10"
                                >
                                    <div className="text-sm font-medium">{template.name}</div>
                                    <div className="text-xs text-foreground/50 mt-0.5">
                                        {template.language} - {template.category || 'Template'}
                                    </div>
                                </button>
                            ))}
                            {templates.filter(t => t.status === 'APPROVED').length === 0 && (
                                <p className="text-xs text-foreground/40 text-center py-2">Nenhum template aprovado disponivel</p>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            <input
                ref={fileInputRef}
                type="file"
                className="hidden"
                onChange={handleFileSelected}
                data-testid="input-file-upload"
            />

            <footer className="relative z-10 glass-header border-t-0 border-b-0 px-3 md:px-4 py-3">
                {showEmojiPicker && (
                    <div className="absolute bottom-full left-3 mb-2 bg-background border border-foreground/10 rounded-2xl shadow-xl w-[320px] z-50 overflow-hidden" data-testid="emoji-picker">
                        <div className="flex border-b border-foreground/10">
                            {EMOJI_CATEGORIES.map((cat, i) => (
                                <button
                                    key={i}
                                    onClick={() => setEmojiCategory(i)}
                                    className={cn(
                                        "flex-1 py-2 text-center text-lg transition-colors",
                                        emojiCategory === i ? "bg-foreground/5 border-b-2 border-brand-gold" : "hover:bg-foreground/5"
                                    )}
                                >
                                    {cat.name}
                                </button>
                            ))}
                        </div>
                        <div className="p-2 h-[200px] overflow-y-auto">
                            <div className="grid grid-cols-8 gap-0.5">
                                {EMOJI_CATEGORIES[emojiCategory].emojis.map(emoji => (
                                    <button
                                        key={emoji}
                                        onClick={() => setInputText(prev => prev + emoji)}
                                        className="w-9 h-9 flex items-center justify-center rounded-lg hover:bg-foreground/5 text-xl transition-colors"
                                    >
                                        {emoji}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>
                )}

                {showAttachMenu && (
                    <div className="absolute bottom-full left-12 mb-2 bg-background border border-foreground/10 rounded-2xl shadow-xl z-50 py-2 w-[200px]" data-testid="attach-menu">
                        <button
                            onClick={() => handleAttachClick('image/*')}
                            className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-foreground/5 transition-colors text-left"
                            data-testid="attach-image"
                        >
                            <div className="w-8 h-8 rounded-full bg-blue-500/10 flex items-center justify-center">
                                <ImageIcon className="w-4 h-4 text-blue-500" />
                            </div>
                            <span className="text-sm font-medium">Imagem</span>
                        </button>
                        <button
                            onClick={() => handleAttachClick('video/*')}
                            className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-foreground/5 transition-colors text-left"
                            data-testid="attach-video"
                        >
                            <div className="w-8 h-8 rounded-full bg-purple-500/10 flex items-center justify-center">
                                <Video className="w-4 h-4 text-purple-500" />
                            </div>
                            <span className="text-sm font-medium">Vídeo</span>
                        </button>
                        <button
                            onClick={() => handleAttachClick('.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt')}
                            className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-foreground/5 transition-colors text-left"
                            data-testid="attach-document"
                        >
                            <div className="w-8 h-8 rounded-full bg-amber-500/10 flex items-center justify-center">
                                <FileText className="w-4 h-4 text-amber-500" />
                            </div>
                            <span className="text-sm font-medium">Documento</span>
                        </button>
                        <button
                            onClick={() => handleAttachClick('audio/*')}
                            className="w-full flex items-center gap-3 px-4 py-2.5 hover:bg-foreground/5 transition-colors text-left"
                            data-testid="attach-audio"
                        >
                            <div className="w-8 h-8 rounded-full bg-emerald-500/10 flex items-center justify-center">
                                <Mic className="w-4 h-4 text-emerald-500" />
                            </div>
                            <span className="text-sm font-medium">Áudio</span>
                        </button>
                    </div>
                )}

                <div className="flex items-end gap-2">
                    <div className="flex gap-1">
                        <button
                            onClick={() => { setShowEmojiPicker(!showEmojiPicker); setShowTemplateSelector(false); setShowAttachMenu(false); }}
                            className={cn(
                                "p-2.5 rounded-full transition-colors",
                                showEmojiPicker
                                    ? "bg-brand-gold/10 text-brand-gold"
                                    : "hover:bg-foreground/5 text-foreground/50 hover:text-foreground"
                            )}
                            title="Emojis"
                            data-testid="button-emoji"
                        >
                            <Smile className="w-6 h-6" />
                        </button>
                        <button
                            onClick={() => { setShowAttachMenu(!showAttachMenu); setShowEmojiPicker(false); setShowTemplateSelector(false); }}
                            className={cn(
                                "p-2.5 rounded-full transition-colors",
                                showAttachMenu
                                    ? "bg-brand-gold/10 text-brand-gold"
                                    : "hover:bg-foreground/5 text-foreground/50 hover:text-foreground"
                            )}
                            title="Anexar arquivo"
                            data-testid="button-attach"
                        >
                            {sendingMedia ? (
                                <div className="w-6 h-6 border-2 border-brand-gold/30 border-t-brand-gold rounded-full animate-spin" />
                            ) : (
                                <Paperclip className="w-6 h-6" />
                            )}
                        </button>
                        {isMetaProvider && (
                            <button
                                onClick={() => { setShowTemplateSelector(!showTemplateSelector); setShowEmojiPicker(false); setShowAttachMenu(false); }}
                                className={cn(
                                    "p-2.5 rounded-full transition-colors",
                                    showTemplateSelector
                                        ? "bg-brand-gold/10 text-brand-gold"
                                        : "hover:bg-foreground/5 text-foreground/50 hover:text-foreground"
                                )}
                                title="Templates"
                                data-testid="button-templates"
                            >
                                <FileText className="w-6 h-6" />
                            </button>
                        )}
                    </div>

                    <div className={cn(
                        "flex-1 glass-input rounded-3xl px-4 py-2 flex items-center gap-2",
                        isWindowClosed && "opacity-50"
                    )}>
                        <input
                            type="text"
                            placeholder={isWindowClosed ? "Janela expirada - use um template" : "Digite uma mensagem..."}
                            className="flex-1 bg-transparent text-[15px] focus:outline-none placeholder-foreground/40"
                            value={inputText}
                            onChange={(e) => setInputText(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' && !e.shiftKey) {
                                    e.preventDefault();
                                    handleSend();
                                }
                            }}
                            disabled={!!isWindowClosed}
                            data-testid="input-message"
                        />
                    </div>

                    <button
                        onClick={inputText.trim() && !isWindowClosed ? handleSend : undefined}
                        disabled={!inputText.trim() || !!isWindowClosed}
                        className={cn(
                            "p-3 rounded-full transition-all flex-shrink-0",
                            inputText.trim() && !isWindowClosed
                                ? "bg-brand-gold text-white hover:bg-brand-gold/90 shadow-lg shadow-brand-gold/30"
                                : "bg-foreground/5 text-foreground/40 cursor-not-allowed"
                        )}
                        data-testid="button-send"
                        title="Enviar"
                    >
                        <Send className="w-5 h-5" />
                    </button>
                </div>
            </footer>
        </div>
    );
}
