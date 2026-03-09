import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validateUUID } from '../middleware/sanitize.middleware';
import { validate } from '../middleware/validate.middleware';
import { contactUpdateSchema, contactProfileSchema, lgpdConsentSchema, returnToBotSchema } from '../schemas/routes.schema';
import { getProviderForTenant } from '../services/whatsapp';
import logger from '../lib/logger';
import { getVisibleUserIdsFromHierarchy, getVisibleDeptIdsFromHierarchy } from '../lib/hierarchy-cache';

const router = Router();

router.get('/export', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role === 'AGENT') return res.status(403).json({ error: 'Sem permissão' });

    try {
        const { status, contactType, tag, departmentId } = req.query;
        const where: any = { tenantId: user.tenantId };
        if (status) where.status = status;
        if (contactType) where.contactType = contactType;
        if (departmentId) where.departmentId = departmentId;
        if (tag) where.tags = { contains: tag as string };

        const contacts = await prisma.contact.findMany({
            where,
            orderBy: { createdAt: 'desc' },
            select: {
                name: true,
                remoteJid: true,
                contactType: true,
                tags: true,
                status: true,
                linkedinUrl: true,
                expectedSalary: true,
                skills: true,
                employmentStatus: true,
                createdAt: true,
            },
        });

        const escCsv = (v: any) => {
            if (v === null || v === undefined) return '';
            const s = String(v);
            if (s.includes(',') || s.includes('"') || s.includes('\n')) return `"${s.replace(/"/g, '""')}"`;
            return s;
        };

        const header = 'name,phone,contactType,tag,status,linkedinUrl,expectedSalary,skills,employmentStatus,createdAt\n';
        const rows = contacts.map(c => {
            const phone = c.remoteJid.replace('@s.whatsapp.net', '').replace('@g.us', '');
            let tag = '';
            try { const t = JSON.parse(c.tags || '[]'); tag = Array.isArray(t) ? t[0] || '' : ''; } catch { tag = c.tags || ''; }
            return [
                escCsv(c.name),
                escCsv(phone),
                escCsv(c.contactType),
                escCsv(tag),
                escCsv(c.status),
                escCsv(c.linkedinUrl),
                escCsv(c.expectedSalary),
                escCsv(c.skills),
                escCsv(c.employmentStatus),
                escCsv(c.createdAt?.toISOString().split('T')[0]),
            ].join(',');
        }).join('\n');

        const date = new Date().toISOString().split('T')[0];
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="contatos_${date}.csv"`);
        res.send('\uFEFF' + header + rows);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/visible', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        let where: any = { tenantId: user.tenantId };
        if (user.role === 'AGENT') {
            where.assignedUserId = user.id;
        } else if (user.role === 'MANAGER') {
            const visibleUserIds = await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);
            const visibleDeptIds = await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);
            where.OR = [
                { assignedUserId: { in: visibleUserIds } },
                { departmentId: { in: visibleDeptIds } },
            ];
        }

        const page = req.query.page ? Math.max(1, parseInt(req.query.page as string, 10)) : null;
        const limit = page ? Math.min(200, parseInt((req.query.limit as string) || '50', 10)) : null;
        const search = req.query.search as string | undefined;

        if (search) {
            where.OR = [
                ...(where.OR || []),
                { name: { contains: search, mode: 'insensitive' } },
                { remoteJid: { contains: search } },
            ];
        }

        const include = {
            assignedUser: { select: { id: true, name: true, role: true } },
            department: { select: { id: true, name: true, color: true } },
            _count: { select: { messages: true } },
        };

        if (page && limit) {
            const [total, contacts] = await Promise.all([
                prisma.contact.count({ where }),
                prisma.contact.findMany({
                    where,
                    include,
                    orderBy: { lastMessageAt: 'desc' },
                    skip: (page - 1) * limit,
                    take: limit,
                }),
            ]);
            return res.json({ data: contacts, total, page, totalPages: Math.ceil(total / limit) });
        }

        const contacts = await prisma.contact.findMany({
            where,
            include,
            orderBy: { lastMessageAt: 'desc' },
        });

        res.json(contacts);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.patch('/visible/:id', validateUUID('id'), validate({ body: contactUpdateSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role === 'AGENT') return res.status(403).json({ error: 'Sem permissão' });

    try {
        if (user.role === 'MANAGER') {
            const visibleUserIds = await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);
            const visibleDeptIds = await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);
            const existing = await prisma.contact.findFirst({ where: { id: req.params.id, tenantId: user.tenantId } });
            if (!existing) return res.status(404).json({ error: 'Contato não encontrado' });
            const inScope = (existing.assignedUserId && visibleUserIds.includes(existing.assignedUserId))
                || (existing.departmentId && visibleDeptIds.includes(existing.departmentId))
                || (!existing.assignedUserId && !existing.departmentId);
            if (!inScope) return res.status(403).json({ error: 'Contato fora do seu escopo de visibilidade' });
        }

        const { assignedUserId, departmentId, status, lifecycleStatus } = req.body;
        const data: any = {};
        if (assignedUserId !== undefined) data.assignedUserId = assignedUserId || null;
        if (departmentId !== undefined) data.departmentId = departmentId || null;
        if (status) data.status = status;
        if (lifecycleStatus) data.lifecycleStatus = lifecycleStatus;

        const contactCheck = await prisma.contact.findFirst({ where: { id: req.params.id, tenantId: user.tenantId } });
        if (!contactCheck) return res.status(404).json({ error: 'Contato não encontrado' });

        const contact = await prisma.contact.update({
            where: { id: contactCheck.id, tenantId: user.tenantId },
            data,
            include: {
                assignedUser: { select: { id: true, name: true } },
                department: { select: { id: true, name: true } },
            },
        });
        res.json(contact);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.put('/:id', validateUUID('id'), validate({ body: contactProfileSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    try {
        const { id } = req.params;
        const existing = await prisma.contact.findFirst({ where: { id, tenantId: user.tenantId } });
        if (!existing) return res.status(404).json({ error: 'Contato não encontrado' });

        const { name, contactType, linkedinUrl, expectedSalary, skills, resumeUrl, employmentStatus, tags } = req.body;
        const data: any = {};
        if (name !== undefined) data.name = name;
        if (contactType !== undefined) data.contactType = contactType;
        if (linkedinUrl !== undefined) data.linkedinUrl = linkedinUrl;
        if (expectedSalary !== undefined) data.expectedSalary = expectedSalary;
        if (skills !== undefined) data.skills = skills;
        if (resumeUrl !== undefined) data.resumeUrl = resumeUrl;
        if (employmentStatus !== undefined) data.employmentStatus = employmentStatus;
        if (tags !== undefined) data.tags = tags;

        const contact = await prisma.contact.update({
            where: { id },
            data,
            select: {
                id: true, name: true, contactType: true, linkedinUrl: true,
                expectedSalary: true, skills: true, resumeUrl: true,
                employmentStatus: true, tags: true, updatedAt: true,
            },
        });
        res.json(contact);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/:id/lgpd-consent', validateUUID('id'), validate({ body: lgpdConsentSchema }), async (req: AuthRequest, res) => {
    try {
        const { id } = req.params;
        const { consent } = req.body;

        if (typeof consent !== 'boolean') {
            return res.status(400).json({ error: 'Campo consent (boolean) é obrigatório' });
        }

        const existing = await prisma.contact.findFirst({ where: { id, tenantId: req.user!.tenantId } });
        if (!existing) return res.status(404).json({ error: 'Contato não encontrado' });

        const contact = await (prisma.contact as any).update({
            where: { id },
            data: {
                lgpdConsent: consent,
                lgpdConsentAt: consent ? new Date() : null,
                lgpdConsentIp: req.ip || null,
            },
            select: { id: true, lgpdConsent: true, lgpdConsentAt: true },
        });

        logger.info({ contactId: id, consent }, 'LGPD consent updated');
        res.json(contact);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/:id/lgpd-status', validateUUID('id'), async (req: AuthRequest, res) => {
    try {
        const { id } = req.params;
        const contact = await (prisma.contact as any).findFirst({
            where: { id, tenantId: req.user!.tenantId },
            select: { id: true, lgpdConsent: true, lgpdConsentAt: true, optIn: true },
        });

        if (!contact) return res.status(404).json({ error: 'Contato não encontrado' });
        res.json(contact);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/:id/details', validateUUID('id'), async (req: AuthRequest, res) => {
    try {
        const { id } = req.params;
        const contact = await prisma.contact.findFirst({
            where: { id, tenantId: req.user!.tenantId },
            select: {
                id: true,
                name: true,
                pushName: true,
                remoteJid: true,
                avatar: true,
                profilePictureUrl: true,
                isBotActive: true,
                status: true,
                lifecycleStatus: true,
                tags: true,
                contactType: true,
                cpf: true,
                empresa: true,
                linkedinUrl: true,
                expectedSalary: true,
                skills: true,
                resumeUrl: true,
                employmentStatus: true,
                blocked: true,
                optIn: true,
                lgpdConsent: true,
                lgpdConsentAt: true,
                conversationState: true,
                conversationContext: true,
                detectedIntent: true,
                createdAt: true,
                updatedAt: true,
                lastMessageAt: true,
                unreadCount: true,
                assignedUser: { select: { id: true, name: true, role: true } },
                department: { select: { id: true, name: true, color: true } },
                _count: { select: { messages: true } },
            }
        });
        if (!contact) return res.status(404).json({ error: 'Contato não encontrado' });

        let parsedTags: string[] = [];
        try { parsedTags = contact.tags ? JSON.parse(contact.tags) : []; } catch { parsedTags = contact.tags ? [contact.tags] : []; }

        let context: any = {};
        try { context = contact.conversationContext ? JSON.parse(contact.conversationContext as string) : {}; } catch { context = {}; }

        const phone = contact.remoteJid?.replace('@s.whatsapp.net', '').replace('@g.us', '') || '';

        res.json({
            ...contact,
            phone,
            tags: parsedTags,
            conversationContext: context,
        });
    } catch (error: any) {
        logger.error({ err: error }, '[Contact Details API] Error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/:id/context', validateUUID('id'), async (req: AuthRequest, res) => {
    try {
        const { id } = req.params;
        const contact = await prisma.contact.findFirst({
            where: { id, tenantId: req.user!.tenantId },
            select: {
                id: true,
                name: true,
                pushName: true,
                remoteJid: true,
                isBotActive: true,
                conversationState: true,
                conversationContext: true,
                assignedUserId: true,
                assignedUser: { select: { id: true, name: true } },
                department: { select: { id: true, name: true } },
            }
        });
        if (!contact) return res.status(404).json({ error: 'Contato não encontrado' });

        let context: any = {};
        try { context = contact.conversationContext ? JSON.parse(contact.conversationContext as string) : {}; } catch { context = {}; }

        res.json({
            contact: {
                id: contact.id,
                name: contact.name || contact.pushName,
                remoteJid: contact.remoteJid,
                isBotActive: contact.isBotActive,
                conversationState: contact.conversationState,
                assignedUser: contact.assignedUser,
                department: contact.department,
            },
            conversationContext: {
                handoffReason: context.handoffReason || null,
                detectedIntent: (contact as any).detectedIntent || null,
            },
        });
    } catch (error: any) {
        logger.error({ err: error }, '[Context API] Error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/:id/return-to-bot', validateUUID('id'), validate({ body: returnToBotSchema }), async (req: AuthRequest, res) => {
    try {
        const { id } = req.params;
        const { closingMessage } = req.body;

        const existing = await prisma.contact.findFirst({ where: { id, tenantId: req.user!.tenantId } });
        if (!existing) return res.status(404).json({ error: 'Contato não encontrado' });

        await prisma.contact.update({
            where: { id },
            data: {
                isBotActive: true,
                conversationState: 'IDLE',
                conversationContext: null,
                assignedUserId: null,
            }
        });

        if (closingMessage) {
            const contact = await prisma.contact.findFirst({ where: { id, tenantId: (req as any).user?.tenantId }, select: { remoteJid: true } });
            if (contact?.remoteJid) {
                try {
                    const tenantId = (req as any).user?.tenantId || '';
                    const provider = await getProviderForTenant(tenantId);
                    await provider.sendTextMessage(contact.remoteJid, closingMessage, undefined, tenantId);
                } catch (whatsappError) {
                    logger.error({ err: whatsappError }, '[Return to Bot] WhatsApp message failed');
                }
            }
        }

        res.json({ success: true });
    } catch (error: any) {
        logger.error({ err: error }, '[Return to Bot] Error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/import', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const { csvContent } = req.body;
        if (!csvContent || typeof csvContent !== 'string') {
            return res.status(400).json({ error: 'Forneça o conteúdo CSV no campo csvContent' });
        }

        const lines = csvContent.split('\n').map((l: string) => l.trim()).filter(Boolean);
        if (lines.length < 2) return res.status(400).json({ error: 'CSV deve ter cabeçalho e ao menos uma linha de dados' });

        const headers = lines[0].split(',').map((h: string) => h.trim().toLowerCase().replace(/['"]/g, ''));
        const phoneIdx = headers.indexOf('phone') !== -1 ? headers.indexOf('phone') : headers.indexOf('telefone');
        const nameIdx = headers.indexOf('name') !== -1 ? headers.indexOf('name') : headers.indexOf('nome');

        if (phoneIdx === -1) return res.status(400).json({ error: 'Coluna "phone" ou "telefone" é obrigatória' });

        const tagIdx = headers.indexOf('tag') !== -1 ? headers.indexOf('tag') : headers.indexOf('tags');
        const contactTypeIdx = headers.indexOf('contacttype') !== -1 ? headers.indexOf('contacttype') : headers.indexOf('tipo');

        const tenantId = user.tenantId;

        const records: any[] = [];
        const errors: { linha: number; motivo: string }[] = [];

        for (let i = 1; i < lines.length; i++) {
            const cols = lines[i].split(',').map((c: string) => c.trim().replace(/^["']|["']$/g, ''));
            const rawPhone = cols[phoneIdx] || '';
            const name = nameIdx !== -1 ? (cols[nameIdx] || '') : '';

            if (!rawPhone) {
                errors.push({ linha: i + 1, motivo: 'Telefone ausente' });
                continue;
            }

            const phone = rawPhone.replace(/\D/g, '');
            const remoteJid = phone.includes('@') ? rawPhone : `${phone}@s.whatsapp.net`;

            records.push({
                tenantId,
                remoteJid,
                name: name || rawPhone,
                tags: tagIdx !== -1 && cols[tagIdx] ? JSON.stringify([cols[tagIdx]]) : null,
                contactType: contactTypeIdx !== -1 ? (cols[contactTypeIdx] || 'lead') : 'lead',
            });
        }

        let imported = 0;
        let skipped = 0;

        await prisma.$transaction(async (tx) => {
            const quotaResult = await tx.$queryRaw<{ maxContacts: number; current_count: bigint }[]>`
                SELECT t."maxContacts", COUNT(c.id) as current_count
                FROM tenants t
                LEFT JOIN contacts c ON c."tenantId" = t.id
                WHERE t.id = ${tenantId}
                GROUP BY t."maxContacts"
                FOR UPDATE OF t
            `;

            const maxContacts = quotaResult[0]?.maxContacts ?? 1000;
            const currentCount = Number(quotaResult[0]?.current_count ?? 0);
            const available = maxContacts - currentCount;

            if (records.length > available) {
                const err: any = new Error(`Limite de contatos atingido. Disponível: ${available}, tentou importar: ${records.length}`);
                err.quotaExceeded = true;
                err.available = available;
                err.attempted = records.length;
                throw err;
            }

            const result = await tx.contact.createMany({
                data: records.map(r => ({ ...r, isBotActive: false })),
                skipDuplicates: true,
            });

            imported = result.count;
            skipped = records.length - result.count;
        });

        res.json({ imported, skipped, errors });
    } catch (error: any) {
        if (error.quotaExceeded) {
            return res.status(429).json({
                error: error.message,
                quota: { available: error.available, attempted: error.attempted, resource: 'contacts' },
            });
        }
        logger.error({ err: error }, 'CSV import error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/legacy-upload', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    if ((user.role as string).toUpperCase() !== 'ADMIN') return res.status(403).json({ error: 'Apenas administradores podem fazer upload de banco legado' });

    try {
        const { contacts } = req.body;
        if (!Array.isArray(contacts) || contacts.length === 0) {
            return res.status(400).json({ error: 'Envie uma lista de contatos com nome e telefone' });
        }

        const tenantId = user.tenantId;
        let imported = 0;
        let skipped = 0;
        const errors: { index: number; reason: string }[] = [];

        await prisma.$transaction(async (tx) => {
            const tenant = await tx.$queryRaw<{ legacyContactsLocked: boolean; tenantType: string }[]>`
                SELECT "legacyContactsLocked", "tenantType" FROM tenants WHERE id = ${tenantId} FOR UPDATE
            `;

            if (!tenant.length) throw Object.assign(new Error('Tenant não encontrado'), { status: 404 });
            if (tenant[0].legacyContactsLocked) {
                throw Object.assign(new Error('O banco de contatos legado já foi enviado e não pode ser alterado'), { status: 409 });
            }

            for (let i = 0; i < contacts.length; i++) {
                const { name, phone } = contacts[i];
                if (!phone) {
                    errors.push({ index: i, reason: 'Telefone ausente' });
                    continue;
                }

                const cleanPhone = String(phone).replace(/\D/g, '');
                if (cleanPhone.length < 10) {
                    errors.push({ index: i, reason: 'Telefone inválido' });
                    continue;
                }

                const remoteJid = `${cleanPhone}@s.whatsapp.net`;

                const existing = await tx.contact.findFirst({
                    where: { tenantId, remoteJid },
                });

                if (existing) {
                    if (!existing.isPreExisting) {
                        await tx.contact.update({
                            where: { id: existing.id },
                            data: { isPreExisting: true },
                        });
                        imported++;
                    } else {
                        skipped++;
                    }
                } else {
                    await tx.contact.create({
                        data: {
                            tenantId,
                            remoteJid,
                            name: name || cleanPhone,
                            isPreExisting: true,
                            contactType: 'customer',
                        },
                    });
                    imported++;
                }
            }

            await tx.tenant.update({
                where: { id: tenantId },
                data: {
                    legacyContactsLocked: true,
                    billingSetupDone: true,
                },
            });
        });

        logger.info({ tenantId, imported, skipped, errors: errors.length }, 'Legacy contacts uploaded and locked');

        res.json({
            success: true,
            imported,
            skipped,
            errors,
            message: `${imported} contatos legados importados. Banco travado permanentemente.`,
        });
    } catch (error: any) {
        if (error.status === 409 || error.status === 404) {
            return res.status(error.status).json({ error: error.message });
        }
        logger.error({ err: error }, 'Legacy upload error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/legacy-status', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    const tenant = await prisma.tenant.findUnique({
        where: { id: user.tenantId },
        select: { legacyContactsLocked: true, billingSetupDone: true, tenantType: true },
    });

    if (!tenant) return res.status(404).json({ error: 'Tenant não encontrado' });

    const legacyCount = await prisma.contact.count({
        where: { tenantId: user.tenantId, isPreExisting: true },
    });

    res.json({
        locked: tenant.legacyContactsLocked,
        setupDone: tenant.billingSetupDone,
        tenantType: tenant.tenantType,
        legacyCount,
    });
});

export default router;
