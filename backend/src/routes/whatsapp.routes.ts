import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validate } from '../middleware/validate.middleware';
import { sendMessageSchema } from '../schemas/common.schema';
import { presenceService } from '../services/presence.service';
import { checkMessageQuota } from '../middleware/quota.middleware';
import { auditService } from '../services/audit.service.simple';
import { getProviderForTenant, getProviderByName, getMetaProvider, getBaileysProvider } from '../services/whatsapp';
import logger from '../lib/logger';
import { getSubordinateIds, getVisibleDepartmentIds, getVisibleDeptIdsFromHierarchy } from '../lib/hierarchy-cache';

const router = Router();

const sendLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many messages sent, please slow down.' }
});

const mediaUploadDir = path.join(process.cwd(), 'public', 'media', 'uploads');
if (!fs.existsSync(mediaUploadDir)) fs.mkdirSync(mediaUploadDir, { recursive: true });

const mediaStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, mediaUploadDir),
    filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname) || '';
        cb(null, `${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
});

const mediaUpload = multer({
    storage: mediaStorage,
    limits: { fileSize: 16 * 1024 * 1024 },
    fileFilter: (_req, file, cb) => {
        const allowed = [
            'image/jpeg', 'image/png', 'image/webp', 'image/gif',
            'video/mp4', 'video/3gpp',
            'audio/aac', 'audio/mp4', 'audio/mpeg', 'audio/amr', 'audio/ogg', 'audio/webm',
            'application/pdf',
            'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'text/plain', 'text/csv',
        ];
        const baseMime = file.mimetype.split(';')[0].trim();
        cb(null, allowed.includes(baseMime));
    },
});

function stripPassword(user: any): any {
    if (!user) return user;
    const { password, ...rest } = user;
    if (rest.subordinates && Array.isArray(rest.subordinates)) {
        rest.subordinates = rest.subordinates.map(stripPassword);
    }
    if (rest.manager && typeof rest.manager === 'object') {
        rest.manager = stripPassword(rest.manager);
    }
    if (rest.assignedUser && typeof rest.assignedUser === 'object') {
        rest.assignedUser = stripPassword(rest.assignedUser);
    }
    return rest;
}

router.get('/status', async (req: AuthRequest, res) => {
    try {
        const tenantId = req.user?.tenantId;
        const provider = tenantId ? await getProviderForTenant(tenantId) : getMetaProvider();

        let status;
        if (tenantId && provider.providerName === 'meta' && typeof (provider as any).getStatusForTenant === 'function') {
            status = await (provider as any).getStatusForTenant(tenantId);
        } else {
            status = provider.getStatus();
        }

        res.json({
            instance: { state: status.status },
            qrcode: { count: status.qrCode ? 1 : 0, base64: status.qrCode || null },
            provider: status.provider,
            configured: status.configured,
        });
    } catch (error) {
        logger.error({ err: error }, 'Status error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/connect', async (req: AuthRequest, res) => {
    if (!req.user || !['ADMIN', 'MANAGER'].includes(req.user.role)) {
        return res.status(403).json({ error: 'Apenas administradores podem iniciar conexão WhatsApp' });
    }
    try {
        const tenantId = req.user?.tenantId;
        const provider = tenantId ? await getProviderForTenant(tenantId) : getMetaProvider();

        let result;
        if (tenantId && provider.providerName === 'meta' && typeof (provider as any).connectForTenant === 'function') {
            result = await (provider as any).connectForTenant(tenantId);
        } else {
            result = await provider.connect();
        }

        res.json(result);
    } catch (error) {
        logger.error({ err: error }, 'Connect error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/sync', async (req: AuthRequest, res) => {
    if (!req.user || !['ADMIN', 'MANAGER'].includes(req.user.role)) {
        return res.status(403).json({ error: 'Apenas administradores podem sincronizar contatos' });
    }
    try {
        const tenantId = req.user?.tenantId;
        const provider = tenantId ? await getProviderForTenant(tenantId) : getMetaProvider();
        const result = await provider.syncToDb();
        res.json(result);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/users', async (req: AuthRequest, res) => {
    try {
        const user = req.user;
        let where: any = {};

        if (user && user.role === 'MANAGER') {
            const subIds = await getSubordinateIds(user.id, user.tenantId);
            where.id = { in: [user.id, ...subIds] };
        } else if (user && user.role === 'AGENT') {
            where.id = user.id;
        }

        const users = await (prisma.user as any).findMany({
            where: { ...where, tenantId: req.user!.tenantId },
            include: { department: true, manager: true },
            orderBy: { name: 'asc' }
        });
        res.json(users.map(stripPassword));
    } catch (error: any) {
        logger.error({ err: error }, 'Error fetching users');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/chats', async (req: AuthRequest, res) => {
    try {
        const user = req.user;
        const tenantId = req.user!.tenantId;

        let where: any = { tenantId };

        if (user) {
            if (user.role === 'AGENT') {
                where.assignedUserId = user.id;
            } else if (user.role === 'MANAGER') {
                const subIds = await getSubordinateIds(user.id, user.tenantId);
                const visibleUserIds = [user.id, ...subIds];
                const visibleDeptIds = await getVisibleDepartmentIds(user.id, user.tenantId);
                where.OR = [
                    { assignedUserId: { in: visibleUserIds } },
                    ...(visibleDeptIds.length > 0 ? [{ departmentId: { in: visibleDeptIds } }] : []),
                ];
            }
        }

        const dbContacts = await (prisma.contact as any).findMany({
            where,
            orderBy: { lastMessageAt: 'desc' },
            take: 100,
            include: {
                department: true,
                assignedUser: { select: { id: true, name: true } },
                messages: {
                    orderBy: { timestamp: 'desc' },
                    take: 1,
                    select: { content: true, type: true, senderId: true, timestamp: true, mediaType: true, mediaUrl: true }
                }
            }
        });

        if (dbContacts.length === 0) {
            const provider = await getProviderForTenant(tenantId);
            if (provider.providerName === 'baileys') {
                const cachedChats = provider.getChats();
                if (cachedChats.length > 0 && (!user || user.role === 'ADMIN')) {
                    provider.syncToDb().catch(() => { });
                    return res.json(cachedChats.map((chat: any) => {
                        const jid = chat.id || chat.remoteJid;
                        const name = chat.name || chat.verifiedName || chat.notify || (jid ? jid.split('@')[0] : 'Desconhecido');
                        return {
                            id: jid,
                            remoteJid: jid,
                            name,
                            pushName: name,
                            avatar: chat.profilePictureUrl || null,
                            profilePictureUrl: chat.profilePictureUrl || null,
                            lastMessagePreview: chat.lastMessage?.message?.conversation || 'Conversa iniciada',
                            lastMessageTimestamp: chat.conversationTimestamp ? new Date(Number(chat.conversationTimestamp) * 1000) : new Date(),
                            unreadCount: chat.unreadCount || 0,
                            isBotActive: false,
                            status: 'human',
                            lifecycleStatus: 'New',
                            department: null,
                            assignedUser: null,
                            departmentId: null,
                            assignedUserId: null,
                            tags: '',
                            conversationTimestamp: chat.conversationTimestamp || 0,
                        };
                    }));
                }
            }
            return res.json([]);
        }

        const enrichedContacts = dbContacts.map((c: any) => {
            const lastMsg = c.messages?.[0];
            let lastMsgPreview = 'Conversa iniciada';
            if (lastMsg) {
                if (lastMsg.type === 'text') lastMsgPreview = lastMsg.content;
                else if (lastMsg.type === 'image') lastMsgPreview = '📷 Imagem';
                else if (lastMsg.type === 'audio') lastMsgPreview = '🎵 Áudio';
                else if (lastMsg.type === 'video') lastMsgPreview = '🎬 Vídeo';
                else if (lastMsg.type === 'document') lastMsgPreview = '📄 Documento';
                else if (lastMsg.type === 'sticker') lastMsgPreview = '🎨 Sticker';
                else lastMsgPreview = lastMsg.content || 'Mensagem';
            }

            return {
                id: c.id,
                remoteJid: c.remoteJid,
                name: c.name,
                pushName: c.pushName || c.name,
                avatar: c.avatar,
                profilePictureUrl: c.avatar,
                lastMessagePreview: lastMsgPreview,
                lastMessageTimestamp: lastMsg?.timestamp || c.lastMessageAt,
                unreadCount: c.unreadCount || 0,
                isBotActive: c.isBotActive ?? false,
                status: c.status || 'human',
                lifecycleStatus: c.lifecycleStatus || 'New',
                department: c.department ? { id: c.department.id, name: c.department.name } : null,
                departmentId: c.departmentId || null,
                assignedUser: c.assignedUser ? { id: c.assignedUser.id, name: c.assignedUser.name } : null,
                assignedUserId: c.assignedUserId || null,
                tags: c.tags || '',
                conversationTimestamp: lastMsg?.timestamp ? Math.floor(new Date(lastMsg.timestamp).getTime() / 1000) : (c.lastMessageAt ? Math.floor(new Date(c.lastMessageAt).getTime() / 1000) : 0),
            };
        });

        res.json(enrichedContacts);
    } catch (error) {
        logger.error({ err: error }, 'Error fetching chats');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/mark-read', async (req: AuthRequest, res) => {
    const { contactId } = req.body;
    if (!contactId) return res.status(400).json({ error: 'Missing contactId' });

    try {
        const tenantId = req.user?.tenantId || '';
        await prisma.contact.update({
            where: { id: contactId, tenantId },
            data: { unreadCount: 0 },
        });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: 'Failed to mark as read' });
    }
});

router.get('/messages', async (req: AuthRequest, res) => {
    let { remoteJid } = req.query;
    if (!remoteJid) return res.status(400).json({ error: 'Missing remoteJid' });

    try {
        let jid = remoteJid as string;
        const user = req.user;
        const tenantId = user?.tenantId || '';

        if (!jid.includes('@')) {
            const contact = await prisma.contact.findFirst({
                where: { id: jid, tenantId },
                select: { remoteJid: true, assignedUserId: true, departmentId: true }
            });

            if (!contact) return res.status(404).json({ error: 'Contact not found' });

            if (user) {
                if (user.role === 'AGENT' && contact.assignedUserId !== user.id) {
                    return res.status(403).json({ error: 'Sem permissão para este chat' });
                }
                if (user.role === 'MANAGER') {
                    const subIds = await getSubordinateIds(user.id, user.tenantId);
                    const visibleUserIds = [user.id, ...subIds];
                    const visibleDeptIds = await getVisibleDepartmentIds(user.id, user.tenantId);
                    const canSee = (contact.assignedUserId && visibleUserIds.includes(contact.assignedUserId))
                        || (contact.departmentId && visibleDeptIds.includes(contact.departmentId))
                        || (!contact.assignedUserId && !contact.departmentId);
                    if (!canSee) return res.status(403).json({ error: 'Sem permissão para este chat' });
                }
            }

            if (!contact.remoteJid) return res.status(400).json({ error: 'Contact has no JID' });
            jid = contact.remoteJid;
        } else {
            const contact = await prisma.contact.findFirst({
                where: { remoteJid: jid, tenantId },
                select: { departmentId: true, assignedUserId: true }
            });

            if (contact && user) {
                if (user.role === 'AGENT' && contact.assignedUserId !== user.id) {
                    return res.status(403).json({ error: 'Sem permissão para este chat' });
                }
                if (user.role === 'MANAGER') {
                    const subIds = await getSubordinateIds(user.id, user.tenantId);
                    const visibleUserIds = [user.id, ...subIds];
                    const visibleDeptIds = await getVisibleDepartmentIds(user.id, user.tenantId);
                    const canSee = (contact.assignedUserId && visibleUserIds.includes(contact.assignedUserId))
                        || (contact.departmentId && visibleDeptIds.includes(contact.departmentId))
                        || (!contact.assignedUserId && !contact.departmentId);
                    if (!canSee) return res.status(403).json({ error: 'Sem permissão para este chat' });
                }
            }
        }

        const dbMessages = await prisma.message.findMany({
            where: {
                tenantId,
                contact: { remoteJid: jid, tenantId }
            },
            orderBy: { timestamp: 'desc' },
            take: 100
        });
        dbMessages.reverse();

        const provider = tenantId ? await getProviderForTenant(tenantId) : getMetaProvider();
        const cacheMessages = provider.providerName === 'baileys' ? provider.getMessages(jid) : [];

        const mappedDbMessages = dbMessages.map(m => {
            const isMedia = m.type !== 'text' && m.mediaUrl;
            return {
                key: {
                    remoteJid: jid,
                    fromMe: m.isFromMe,
                    id: m.id
                },
                message: m.type === 'text' ? { conversation: m.content } : (isMedia ? { [`${m.type}Message`]: { caption: m.content !== '[Mídia/Outro]' ? m.content : '' } } : { conversation: m.content }),
                messageTimestamp: Math.floor(m.timestamp.getTime() / 1000),
                status: m.status === 'read' ? 4 : m.status === 'delivered' ? 3 : 2,
                virtualMedia: m.mediaUrl ? {
                    url: m.mediaUrl,
                    type: m.type,
                    mimetype: m.mediaType,
                    fileName: m.mediaUrl.split('/').pop()
                } : undefined
            };
        });

        const allMessagesMap = new Map();
        mappedDbMessages.forEach(m => allMessagesMap.set(m.key.id, m));
        cacheMessages.forEach((m: any) => allMessagesMap.set(m.key.id, m));

        const sortedMessages = Array.from(allMessagesMap.values()).sort((a: any, b: any) =>
            (a.messageTimestamp || 0) - (b.messageTimestamp || 0)
        );

        res.json(sortedMessages);
    } catch (error: any) {
        logger.error({ err: error }, 'Error fetching messages');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/send', sendLimiter, checkMessageQuota, validate({ body: sendMessageSchema }), async (req: AuthRequest, res) => {
    let { remoteJid, text, templateName, templateLanguage, templateComponents, to, body } = req.body;
    if (!remoteJid && to) remoteJid = to;
    if (!text && body) text = body;
    try {
        let contactId: string | null = null;
        const senderUserId = req.user?.id;
        const tenantId = req.user?.tenantId || '';

        if (remoteJid && !remoteJid.includes('@')) {
            const contact = await prisma.contact.findFirst({
                where: { id: remoteJid, tenantId },
                select: { id: true, remoteJid: true }
            });
            if (contact?.remoteJid) {
                contactId = contact.id;
                remoteJid = contact.remoteJid;
            }
        } else if (remoteJid) {
            const contact = await prisma.contact.findFirst({
                where: { remoteJid, tenantId },
                select: { id: true }
            });
            if (contact) contactId = contact.id;
        }

        const provider = await getProviderForTenant(tenantId);

        if (provider.providerName === 'meta' && contactId) {
            const windowStatus = await provider.checkConversationWindow(contactId);
            if (!windowStatus.isOpen && !templateName) {
                return res.status(403).json({
                    error: 'WINDOW_CLOSED',
                    message: 'A janela de 24h expirou. Use um template aprovado para retomar a conversa.',
                    windowStatus
                });
            }
        }

        if (templateName) {
            const result = await provider.sendTemplateMessage(
                remoteJid,
                templateName,
                templateLanguage || 'pt_BR',
                templateComponents || [],
                senderUserId,
                tenantId
            );
            return res.json(result);
        }

        const result = await provider.sendTextMessage(remoteJid, text, senderUserId, tenantId);
        res.json(result);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/send-media', sendLimiter, checkMessageQuota, (req: AuthRequest, res, next) => {
    mediaUpload.single('file')(req, res, (err: any) => {
        if (err) {
            logger.error({ err: err.message, code: err.code }, 'Multer upload error');
            return res.status(400).json({ error: `Upload falhou: ${err.message}` });
        }
        next();
    });
}, async (req: AuthRequest, res) => {
    try {
        let { remoteJid, caption, mediaType } = req.body;
        const file = req.file;
        if (!file) {
            logger.warn({ contentType: req.headers['content-type'], bodyKeys: Object.keys(req.body || {}) }, 'send-media: no file received');
            return res.status(400).json({ error: 'Nenhum arquivo enviado' });
        }
        if (!remoteJid) return res.status(400).json({ error: 'remoteJid é obrigatório' });

        const senderUserId = req.user?.id;
        const tenantId = req.user?.tenantId || '';

        if (remoteJid && !remoteJid.includes('@')) {
            const contact = await prisma.contact.findFirst({
                where: { id: remoteJid, tenantId },
                select: { id: true, remoteJid: true }
            });
            if (contact?.remoteJid) remoteJid = contact.remoteJid;
        }

        const provider = await getProviderForTenant(tenantId);

        if (!mediaType) {
            if (file.mimetype.startsWith('image/')) mediaType = 'image';
            else if (file.mimetype.startsWith('video/')) mediaType = 'video';
            else if (file.mimetype.startsWith('audio/')) mediaType = 'audio';
            else mediaType = 'document';
        }

        const protocol = req.headers['x-forwarded-proto'] || 'https';
        const host = req.headers['host'] || req.headers['x-forwarded-host'] || 'localhost';
        const mediaUrl = `${protocol}://${host}/media/uploads/${file.filename}`;

        if (typeof (provider as any).sendMediaMessage === 'function') {
            const result = await (provider as any).sendMediaMessage(
                remoteJid, mediaType, mediaUrl, caption || undefined, file.originalname, senderUserId, tenantId
            );
            return res.json(result);
        }

        return res.status(400).json({ error: 'Envio de mídia não suportado neste provedor' });
    } catch (error: any) {
        logger.error({ err: error }, 'Error sending media');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/window/:contactId', async (req: AuthRequest, res) => {
    try {
        const { contactId } = req.params;
        const tenantId = req.user?.tenantId || '';
        const provider = await getProviderForTenant(tenantId);
        const windowStatus = await provider.checkConversationWindow(contactId);
        res.json(windowStatus);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/templates', async (req: AuthRequest, res) => {
    try {
        const tenantId = req.user?.tenantId || '';
        const provider = await getProviderForTenant(tenantId);
        const templates = await provider.fetchTemplates(tenantId);
        res.json(templates);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/templates/send', async (req: AuthRequest, res) => {
    try {
        const tenantId = req.user?.tenantId || '';
        const { templateName, language, contactId, variables } = req.body;
        if (!templateName || !contactId) return res.status(400).json({ error: 'templateName e contactId são obrigatórios' });

        const contact = await prisma.contact.findUnique({ where: { id: contactId, tenantId }, select: { remoteJid: true } });
        if (!contact) return res.status(404).json({ error: 'Contato não encontrado' });

        const provider = await getProviderForTenant(tenantId);

        const components: any[] = [];
        if (variables && variables.length > 0) {
            const bodyParams = variables.filter((v: any) => v.value).map((v: any) => ({ type: 'text', text: v.value }));
            if (bodyParams.length > 0) components.push({ type: 'body', parameters: bodyParams });
        }

        await provider.sendTemplateMessage(contact.remoteJid, templateName, language || 'pt_BR', components);
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/reset', async (req: AuthRequest, res) => {
    if (!req.user || req.user.role !== 'ADMIN') {
        return res.status(403).json({ error: 'Apenas administradores podem resetar a conexão WhatsApp' });
    }
    try {
        const tenantId = req.user?.tenantId || '';
        const provider = await getProviderForTenant(tenantId);
        await provider.logout();
        res.json({ status: 'reset' });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/triage/:contactId', async (req: AuthRequest, res) => {
    try {
        const { contactId } = req.params;
        const tenantId = req.user!.tenantId;

        const contact = await prisma.contact.findFirst({
            where: { id: contactId, tenantId },
            select: { remoteJid: true }
        });

        if (!contact) return res.status(404).json({ error: 'Contact not found' });

        const provider = await getProviderForTenant(tenantId);

        const departments = await prisma.department.findMany({
            where: { tenantId },
            select: { id: true, name: true, description: true },
            orderBy: { name: 'asc' }
        });

        if (departments.length === 0) {
            return res.status(400).json({ error: 'No departments configured' });
        }

        if (departments.length <= 3) {
            await provider.sendInteractiveButtons(
                contact.remoteJid,
                '👋 Olá! Por favor, escolha o departamento para seu atendimento:',
                departments.map((d: any) => ({
                    id: `dept_${d.id}`,
                    title: d.name.substring(0, 20)
                })),
                req.user?.id,
                tenantId
            );
        } else {
            await provider.sendInteractiveList(
                contact.remoteJid,
                '📋 Atendimento',
                '👋 Olá! Escolha o departamento para seu atendimento:',
                'Ver Departamentos',
                [{
                    title: 'Departamentos Disponíveis',
                    rows: departments.map((d: any) => ({
                        id: `dept_${d.id}`,
                        title: d.name.substring(0, 24),
                        description: d.description?.substring(0, 72) || undefined
                    }))
                }],
                req.user?.id,
                tenantId
            );
        }

        res.json({ success: true, departmentCount: departments.length });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/agents', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const where: any = { role: { in: ['ANALYST', 'AGENT'] }, tenantId: user.tenantId };
        if (user.role === 'MANAGER') {
            const deptIds = user.departmentIds && user.departmentIds.length > 0
                ? user.departmentIds
                : (user.departmentId ? [user.departmentId] : []);
            if (deptIds.length > 0) {
                where.OR = [
                    { departmentId: { in: deptIds } },
                    { userDepartments: { some: { departmentId: { in: deptIds } } } },
                ];
            }
        }

        const agents = await (prisma.user as any).findMany({
            where,
            include: {
                department: true,
                _count: {
                    select: { assignedContacts: true }
                }
            }
        });
        const agentsWithPresence = agents.map((a: any) => ({
            ...stripPassword(a),
            status: presenceService.isOnline(a.id) ? 'Online' : 'Offline',
        }));
        res.json(agentsWithPresence);
    } catch (error) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/departments', async (req: AuthRequest, res) => {
    try {
        const departments = await prisma.department.findMany({ where: { tenantId: req.user!.tenantId } });
        res.json(departments);
    } catch (error) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.patch('/chats/:id', async (req: AuthRequest, res: any) => {
    const { id } = req.params;
    const { departmentId, assignedUserId } = req.body;
    const user = req.user;

    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const currentChat = await prisma.contact.findFirst({
            where: { id, tenantId: user.tenantId }
        });

        if (!currentChat) return res.status(404).json({ error: 'Chat not found' });

        if (user.role === 'MANAGER') {
            const myDeptIds = user.departmentIds && user.departmentIds.length > 0
                ? user.departmentIds
                : (user.departmentId ? [user.departmentId] : []);
            if (!currentChat.departmentId || !myDeptIds.includes(currentChat.departmentId)) {
                return res.status(403).json({ error: 'Sem permissão para alterar chat de outro departamento ou sem departamento' });
            }

            if (assignedUserId) {
                const targetAgent = await prisma.user.findFirst({
                    where: { id: assignedUserId, tenantId: user.tenantId },
                    include: { userDepartments: { select: { departmentId: true } } },
                });
                const targetDeptIds = targetAgent
                    ? [targetAgent.departmentId, ...targetAgent.userDepartments.map((ud: any) => ud.departmentId)].filter(Boolean)
                    : [];
                const hasOverlap = myDeptIds.some((d: string) => targetDeptIds.includes(d));
                if (!targetAgent || !hasOverlap) {
                    return res.status(403).json({ error: 'Não é possível atribuir a agentes de outros departamentos' });
                }
            }
        }

        const updated = await prisma.contact.update({
            where: { id: currentChat.id },
            data: {
                departmentId: departmentId !== undefined ? departmentId : undefined,
                assignedUserId: assignedUserId !== undefined ? assignedUserId : undefined,
            },
            include: { department: true }
        });

        logger.info({ contactId: id, departmentId, assignedUserId }, 'Contato atualizado');

        res.json(updated);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
