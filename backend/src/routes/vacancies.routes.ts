import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';

const router = Router();

async function logAudit(tenantId: string, userId: string, action: string, metadata: Record<string, any>, ip: string, ua: string) {
    try {
        await (prisma as any).auditLog.create({
            data: { tenantId, userId, action, resource: 'SYSTEM', resourceId: 'ats', metadata: JSON.stringify(metadata), ipAddress: ip, userAgent: ua },
        });
    } catch { }
}

router.get('/', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    try {
        const { status, departmentId, search } = req.query;
        const page = req.query.page ? Math.max(1, parseInt(req.query.page as string, 10)) : 1;
        const limit = Math.min(100, parseInt((req.query.limit as string) || '20', 10));

        const where: any = { tenantId: user.tenantId };
        if (status) where.status = status;
        if (departmentId) where.departmentId = departmentId;
        if (search) where.title = { contains: search as string, mode: 'insensitive' };

        const [total, vacancies] = await Promise.all([
            (prisma as any).vacancy.count({ where }),
            (prisma as any).vacancy.findMany({
                where,
                orderBy: { createdAt: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
                include: {
                    department: { select: { id: true, name: true } },
                    _count: { select: { applications: true } },
                },
            }),
        ]);

        res.json({ data: vacancies, total, page, totalPages: Math.ceil(total / limit) });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const { title, description, departmentId, status, salary, location } = req.body;
        if (!title) return res.status(400).json({ error: 'Título é obrigatório' });

        const vacancy = await (prisma as any).vacancy.create({
            data: {
                tenantId: user.tenantId,
                title,
                description: description || null,
                departmentId: departmentId || null,
                status: status || 'open',
                salary: salary || null,
                location: location || null,
            },
            include: { department: { select: { id: true, name: true } }, _count: { select: { applications: true } } },
        });

        await logAudit(user.tenantId, user.id, 'vacancy_created', { title: vacancy.title, status: vacancy.status, location: vacancy.location }, req.ip || '', req.get('user-agent') || '');

        res.status(201).json(vacancy);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/:id', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    try {
        const vacancy = await (prisma as any).vacancy.findFirst({
            where: { id: req.params.id, tenantId: user.tenantId },
            include: {
                department: { select: { id: true, name: true } },
                applications: {
                    orderBy: { createdAt: 'desc' },
                    include: { contact: { select: { id: true, name: true, remoteJid: true, avatar: true, employmentStatus: true, expectedSalary: true, skills: true, resumeUrl: true, linkedinUrl: true } } },
                },
            },
        });
        if (!vacancy) return res.status(404).json({ error: 'Vaga não encontrada' });
        res.json(vacancy);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.put('/:id', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const existing = await (prisma as any).vacancy.findFirst({ where: { id: req.params.id, tenantId: user.tenantId } });
        if (!existing) return res.status(404).json({ error: 'Vaga não encontrada' });

        const { title, description, departmentId, status, salary, location } = req.body;
        const data: any = {};
        if (title !== undefined) data.title = title;
        if (description !== undefined) data.description = description;
        if (departmentId !== undefined) data.departmentId = departmentId || null;
        if (status !== undefined) data.status = status;
        if (salary !== undefined) data.salary = salary || null;
        if (location !== undefined) data.location = location;

        const vacancy = await (prisma as any).vacancy.update({
            where: { id: req.params.id },
            data,
            include: { department: { select: { id: true, name: true } }, _count: { select: { applications: true } } },
        });

        const action = status === 'closed' ? 'vacancy_closed' : 'vacancy_updated';
        const changes: any = {};
        Object.keys(data).forEach(k => { changes[k] = { from: (existing as any)[k], to: (data as any)[k] }; });
        await logAudit(user.tenantId, user.id, action, action === 'vacancy_closed' ? { title: vacancy.title } : { changes }, req.ip || '', req.get('user-agent') || '');

        res.json(vacancy);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.delete('/:id', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const existing = await (prisma as any).vacancy.findFirst({ where: { id: req.params.id, tenantId: user.tenantId } });
        if (!existing) return res.status(404).json({ error: 'Vaga não encontrada' });

        await (prisma as any).vacancy.update({ where: { id: req.params.id, tenantId: user.tenantId }, data: { status: 'closed' } });
        await logAudit(user.tenantId, user.id, 'vacancy_closed', { title: (existing as any).title }, req.ip || '', req.get('user-agent') || '');

        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/:id/applications', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    try {
        const vacancy = await (prisma as any).vacancy.findFirst({ where: { id: req.params.id, tenantId: user.tenantId } });
        if (!vacancy) return res.status(404).json({ error: 'Vaga não encontrada' });

        const applications = await (prisma as any).jobApplication.findMany({
            where: { vacancyId: req.params.id, tenantId: user.tenantId },
            orderBy: { createdAt: 'desc' },
            include: { contact: { select: { id: true, name: true, remoteJid: true, avatar: true, employmentStatus: true, expectedSalary: true, skills: true, resumeUrl: true, linkedinUrl: true } } },
        });
        res.json(applications);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/:id/applications', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const vacancy = await (prisma as any).vacancy.findFirst({ where: { id: req.params.id, tenantId: user.tenantId } });
        if (!vacancy) return res.status(404).json({ error: 'Vaga não encontrada' });

        const { contactId, notes, score, resumeUrl } = req.body;
        if (!contactId) return res.status(400).json({ error: 'contactId é obrigatório' });

        const contact = await prisma.contact.findFirst({ where: { id: contactId, tenantId: user.tenantId } });
        if (!contact) return res.status(404).json({ error: 'Contato não encontrado' });

        const application = await (prisma as any).jobApplication.create({
            data: {
                tenantId: user.tenantId,
                vacancyId: req.params.id,
                contactId,
                stage: 'novo',
                notes: notes || null,
                score: score || null,
                resumeUrl: resumeUrl || null,
            },
            include: { contact: { select: { id: true, name: true, remoteJid: true, avatar: true } } },
        });

        await logAudit(user.tenantId, user.id, 'application_added', { vacancyTitle: (vacancy as any).title, contactId, contactName: contact.name }, req.ip || '', req.get('user-agent') || '');

        res.status(201).json(application);
    } catch (error: any) {
        if (error.code === 'P2002') {
            return res.status(400).json({ error: 'Candidato já cadastrado nesta vaga' });
        }
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.patch('/:id/applications/:appId', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    try {
        const existing = await (prisma as any).jobApplication.findFirst({
            where: { id: req.params.appId, tenantId: user.tenantId, vacancyId: req.params.id },
        });
        if (!existing) return res.status(404).json({ error: 'Candidatura não encontrada' });

        const { stage, notes, score, resumeUrl } = req.body;
        const data: any = {};
        if (stage !== undefined) data.stage = stage;
        if (notes !== undefined) data.notes = notes;
        if (score !== undefined) data.score = score;
        if (resumeUrl !== undefined) data.resumeUrl = resumeUrl;

        const application = await (prisma as any).jobApplication.update({
            where: { id: req.params.appId },
            data,
            include: { contact: { select: { id: true, name: true, remoteJid: true, avatar: true } } },
        });

        if (stage !== undefined && stage !== (existing as any).stage) {
            await logAudit(user.tenantId, user.id, 'application_stage_changed', { applicationId: req.params.appId, from: (existing as any).stage, to: stage }, req.ip || '', req.get('user-agent') || '');
        }

        res.json(application);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
