import { Router } from 'express';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { slaService } from '../services/sla.service';
import { presenceService } from '../services/presence.service';
import { auditService } from '../services/audit.service.simple';
import logger from '../lib/logger';
import { getVisibleUserIdsFromHierarchy, getVisibleDeptIdsFromHierarchy } from '../lib/hierarchy-cache';

const router = Router();

router.get('/metrics', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const tenantId = user.tenantId;
        const visibleUserIds = user.role === 'ADMIN'
            ? (await (prisma.user as any).findMany({ where: { tenantId }, select: { id: true } })).map((u: any) => u.id)
            : await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);

        const visibleDeptIds = user.role === 'ADMIN'
            ? (await (prisma.department as any).findMany({ where: { tenantId }, select: { id: true } })).map((d: any) => d.id)
            : await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);

        const contactWhere: any = { tenantId };
        if (user.role === 'AGENT') {
            contactWhere.assignedUserId = user.id;
        } else if (user.role === 'MANAGER') {
            contactWhere.OR = [
                { assignedUserId: { in: visibleUserIds } },
                { departmentId: { in: visibleDeptIds } },
            ];
        }

        const [totalContacts, activeChats, totalMessages, userCount, deptCount, onlineUsers, contactsByDept, contactsByAgent, recentContacts] = await Promise.all([
            prisma.contact.count({ where: contactWhere }),
            prisma.contact.count({ where: { ...contactWhere, status: 'human' } }),
            prisma.message.count({ where: { contact: contactWhere } }),
            (prisma.user as any).count({ where: user.role === 'ADMIN' ? { tenantId } : { id: { in: visibleUserIds } } }),
            (prisma.department as any).count({ where: user.role === 'ADMIN' ? { tenantId } : { id: { in: visibleDeptIds } } }),
            Promise.resolve(presenceService.getOnlineFromList(visibleUserIds).length),
            (prisma.contact as any).groupBy({
                by: ['departmentId'],
                _count: true,
                where: contactWhere,
            }),
            (prisma.contact as any).groupBy({
                by: ['assignedUserId'],
                _count: true,
                where: { ...contactWhere, assignedUserId: { not: null } },
            }),
            prisma.contact.findMany({
                where: contactWhere,
                orderBy: { lastMessageAt: 'desc' },
                take: 5,
                include: { assignedUser: { select: { id: true, name: true } }, department: { select: { id: true, name: true } } },
            }),
        ]);

        const unassigned = await prisma.contact.count({ where: { ...contactWhere, assignedUserId: null } });

        const departments = visibleDeptIds.length > 0 ? await (prisma.department as any).findMany({
            where: { id: { in: visibleDeptIds } },
            select: { id: true, name: true, color: true },
        }) : [];

        const deptMetrics = contactsByDept.map((g: any) => {
            const dept = departments.find((d: any) => d.id === g.departmentId);
            return { departmentId: g.departmentId, name: dept?.name || 'Sem Depto', color: dept?.color || 'gray', count: g._count };
        });

        const agents = visibleUserIds.length > 0 ? await (prisma.user as any).findMany({
            where: { id: { in: visibleUserIds }, role: { in: ['ANALYST', 'SUPERVISOR', 'AGENT', 'MANAGER'] } },
            select: { id: true, name: true, status: true, role: true, department: { select: { name: true } } },
        }) : [];

        const agentMetrics = agents.map((a: any) => {
            const chatCount = contactsByAgent.find((g: any) => g.assignedUserId === a.id)?._count || 0;
            const realStatus = presenceService.isOnline(a.id) ? 'Online' : 'Offline';
            return { id: a.id, name: a.name, status: realStatus, role: a.role, department: a.department?.name, chatCount };
        }).sort((a: any, b: any) => b.chatCount - a.chatCount);

        res.json({
            totalContacts,
            activeChats,
            totalMessages,
            unassigned,
            userCount,
            deptCount,
            onlineUsers,
            deptMetrics,
            agentMetrics,
            recentContacts,
            avgResponseTime: '4.2min',
        });
    } catch (error: any) {
        logger.error({ err: error }, 'Dashboard metrics error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/sla-metrics', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const { period = '24h', departmentId, userId } = req.query;

        let targetDepartmentId = departmentId as string | undefined;
        let targetUserId = userId as string | undefined;

        if (user.role === 'AGENT') {
            targetUserId = user.id;
            targetDepartmentId = undefined;
        } else if (user.role === 'MANAGER') {
            const visibleDeptIds = await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);
            if (targetDepartmentId && !visibleDeptIds.includes(targetDepartmentId)) {
                return res.status(403).json({ error: 'Acesso negado a este departamento' });
            }
        }

        const metrics = await slaService.getSLAMetrics(targetDepartmentId, targetUserId);

        await auditService.log({
            userId: user.id,
            action: 'VIEW_CHAT',
            resource: 'REPORT',
            resourceId: 'sla-metrics',
            departmentId: user.departmentId,
            metadata: { period, targetDepartmentId, targetUserId }
        });

        res.json(metrics);
    } catch (error: any) {
        logger.error({ err: error }, 'SLA metrics error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/sla-violations', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        let targetDepartmentId: string | undefined;

        if (user.role === 'AGENT') {
            targetDepartmentId = user.departmentId || undefined;
        } else if (user.role === 'MANAGER') {
            const visibleDeptIds = await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);
            targetDepartmentId = req.query.departmentId as string;
            if (targetDepartmentId && !visibleDeptIds.includes(targetDepartmentId)) {
                return res.status(403).json({ error: 'Acesso negado a este departamento' });
            }
        }

        const violations = await slaService.checkSLAViolations(targetDepartmentId);

        let filteredViolations = violations;
        if (user.role === 'AGENT') {
            const currentUser = await (prisma.user as any).findUnique({
                where: { id: user.id },
                select: { name: true }
            });
            filteredViolations = violations.filter(v => v.assignedAgent === currentUser?.name);
        } else if (user.role === 'MANAGER') {
            const visibleUserIds = await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);
            const visibleUsers = await (prisma.user as any).findMany({
                where: { id: { in: visibleUserIds } },
                select: { id: true, name: true }
            });

            filteredViolations = violations.filter(v => {
                return visibleUsers.some((u: any) => u.name === v.assignedAgent);
            });
        }

        res.json(filteredViolations);
    } catch (error: any) {
        logger.error({ err: error }, 'SLA violations error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/operation-funnel', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const tenantId = user.tenantId;
        const visibleUserIds = user.role === 'ADMIN'
            ? (await (prisma.user as any).findMany({ where: { tenantId }, select: { id: true } })).map((u: any) => u.id)
            : await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);

        const visibleDeptIds = user.role === 'ADMIN'
            ? (await (prisma.department as any).findMany({ where: { tenantId }, select: { id: true } })).map((d: any) => d.id)
            : await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);

        const contactWhere: any = { tenantId };
        if (user.role === 'AGENT') {
            contactWhere.assignedUserId = user.id;
        } else if (user.role === 'MANAGER') {
            contactWhere.OR = [
                { assignedUserId: { in: visibleUserIds } },
                { departmentId: { in: visibleDeptIds } },
            ];
        }

        const [totalContacts, byLifecycle, unassignedCount, byDeptLifecycle] = await Promise.all([
            prisma.contact.count({ where: contactWhere }),
            (prisma.contact as any).groupBy({ by: ['lifecycleStatus'], _count: true, where: contactWhere }),
            prisma.contact.count({ where: { ...contactWhere, assignedUserId: null } }),
            (prisma.contact as any).groupBy({ by: ['departmentId', 'lifecycleStatus'], _count: true, where: { ...contactWhere, departmentId: { not: null } } }),
        ]);

        const lifecycleMap: Record<string, number> = {};
        byLifecycle.forEach((l: any) => { lifecycleMap[l.lifecycleStatus] = l._count; });

        const departments = await (prisma.department as any).findMany({ where: { id: { in: visibleDeptIds } }, select: { id: true, name: true, color: true } });

        const deptMap: Record<string, { departmentId: string; name: string; color: string; new: number; active: number; resolved: number; inactive: number; total: number }> = {};
        departments.forEach((d: any) => {
            deptMap[d.id] = { departmentId: d.id, name: d.name, color: d.color || 'gray', new: 0, active: 0, resolved: 0, inactive: 0, total: 0 };
        });
        byDeptLifecycle.forEach((item: any) => {
            if (item.departmentId && deptMap[item.departmentId]) {
                const key = (item.lifecycleStatus || '').toLowerCase() as string;
                if (key === 'new') deptMap[item.departmentId].new += item._count;
                else if (key === 'active') deptMap[item.departmentId].active += item._count;
                else if (key === 'resolved') deptMap[item.departmentId].resolved += item._count;
                else if (key === 'inactive') deptMap[item.departmentId].inactive += item._count;
                deptMap[item.departmentId].total += item._count;
            }
        });

        res.json({
            totalContacts,
            newContacts: lifecycleMap['New'] || 0,
            activeContacts: lifecycleMap['Active'] || 0,
            resolvedContacts: lifecycleMap['Resolved'] || 0,
            inactiveContacts: lifecycleMap['Inactive'] || 0,
            unassigned: unassignedCount,
            byDepartment: Object.values(deptMap),
        });
    } catch (error: any) {
        logger.error({ err: error }, 'Operation funnel error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/sla-overview', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        if (user.role === 'AGENT') {
            const [agentMetrics, agentUser] = await Promise.all([
                slaService.getSLAMetrics(undefined, user.id),
                (prisma.user as any).findUnique({ where: { id: user.id }, select: { id: true, name: true, department: { select: { name: true } } } }),
            ]);
            const chatCount = await prisma.contact.count({ where: { assignedUserId: user.id } });

            return res.json({
                global: {
                    tmt: agentMetrics.tmt,
                    responseRate: agentMetrics.responseRate,
                    slaLevel: agentMetrics.slaLevel,
                    totalMessages: agentMetrics.totalMessages,
                    answeredMessages: agentMetrics.answeredMessages,
                    violations: 0,
                },
                byDepartment: [],
                byAgent: [{
                    userId: user.id,
                    name: agentUser?.name || 'Unknown',
                    department: agentUser?.department?.name || null,
                    tmt: agentMetrics.tmt,
                    responseRate: agentMetrics.responseRate,
                    slaLevel: agentMetrics.slaLevel,
                    chatCount,
                }],
            });
        }

        const visibleDeptIds = user.role === 'ADMIN'
            ? (await (prisma.department as any).findMany({ where: { tenantId: user.tenantId }, select: { id: true } })).map((d: any) => d.id)
            : await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);

        const visibleUserIds = user.role === 'ADMIN'
            ? (await (prisma.user as any).findMany({ where: { tenantId: user.tenantId }, select: { id: true } })).map((u: any) => u.id)
            : await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);

        const departments = await (prisma.department as any).findMany({ where: { id: { in: visibleDeptIds } }, select: { id: true, name: true, color: true } });
        const agents = await (prisma.user as any).findMany({ where: { id: { in: visibleUserIds }, role: { in: ['ANALYST', 'SUPERVISOR', 'AGENT', 'MANAGER'] } }, select: { id: true, name: true, department: { select: { name: true } } } });

        const [globalMetrics, allViolations, deptMetricsResults, agentMetricsResults, agentChatCounts] = await Promise.all([
            slaService.getSLAMetrics(),
            slaService.checkSLAViolations(),
            Promise.all(departments.map((d: any) => slaService.getSLAMetrics(d.id).then(m => ({ departmentId: d.id, name: d.name, color: d.color || 'gray', ...m })))),
            Promise.all(agents.map((a: any) => slaService.getSLAMetrics(undefined, a.id).then(m => ({ userId: a.id, name: a.name, department: a.department?.name || null, ...m })))),
            (prisma.contact as any).groupBy({ by: ['assignedUserId'], _count: true, where: { assignedUserId: { in: visibleUserIds } } }),
        ]);

        const chatCountMap: Record<string, number> = {};
        agentChatCounts.forEach((c: any) => { if (c.assignedUserId) chatCountMap[c.assignedUserId] = c._count; });

        const violationsByDept: Record<string, number> = {};
        allViolations.forEach((v: any) => {
            const deptName = v.departmentName;
            if (deptName) {
                const dept = departments.find((d: any) => d.name === deptName);
                if (dept) violationsByDept[dept.id] = (violationsByDept[dept.id] || 0) + 1;
            }
        });

        res.json({
            global: {
                tmt: globalMetrics.tmt,
                responseRate: globalMetrics.responseRate,
                slaLevel: globalMetrics.slaLevel,
                totalMessages: globalMetrics.totalMessages,
                answeredMessages: globalMetrics.answeredMessages,
                violations: allViolations.length,
            },
            byDepartment: deptMetricsResults.map((d: any) => ({
                departmentId: d.departmentId,
                name: d.name,
                color: d.color,
                tmt: d.tmt,
                responseRate: d.responseRate,
                slaLevel: d.slaLevel,
                violationCount: violationsByDept[d.departmentId] || 0,
            })),
            byAgent: agentMetricsResults.map((a: any) => ({
                userId: a.userId,
                name: a.name,
                department: a.department,
                tmt: a.tmt,
                responseRate: a.responseRate,
                slaLevel: a.slaLevel,
                chatCount: chatCountMap[a.userId] || 0,
            })),
        });
    } catch (error: any) {
        logger.error({ err: error }, 'SLA overview error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/wallboard', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    if (user.role === 'AGENT') {
        return res.status(403).json({ error: 'Acesso negado' });
    }

    try {
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);

        const tenantId = user.tenantId;
        const visibleDeptIds = user.role === 'ADMIN'
            ? (await (prisma.department as any).findMany({ where: { tenantId }, select: { id: true } })).map((d: any) => d.id)
            : await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);

        const visibleUserIds = user.role === 'ADMIN'
            ? (await (prisma.user as any).findMany({ where: { tenantId }, select: { id: true } })).map((u: any) => u.id)
            : await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);

        const contactWhere: any = { tenantId };
        if (user.role === 'MANAGER') {
            contactWhere.OR = [
                { assignedUserId: { in: visibleUserIds } },
                { departmentId: { in: visibleDeptIds } },
            ];
        }

        const pendingContacts = await (prisma.contact as any).findMany({
            where: {
                ...contactWhere,
                lastMessageAt: { gte: last24h },
            },
            include: {
                messages: {
                    orderBy: { timestamp: 'desc' },
                    take: 1,
                    select: { senderId: true, timestamp: true },
                },
            },
        });

        const pendingWithWait = pendingContacts.filter((c: any) => {
            const lastMsg = c.messages?.[0];
            return lastMsg && lastMsg.senderId === null;
        });

        const pendingMessages = pendingWithWait.length;
        let avgWaitTime = 0;
        if (pendingWithWait.length > 0) {
            const totalWait = pendingWithWait.reduce((sum: number, c: any) => {
                const lastMsg = c.messages?.[0];
                if (lastMsg) {
                    return sum + (now.getTime() - new Date(lastMsg.timestamp).getTime()) / (1000 * 60);
                }
                return sum;
            }, 0);
            avgWaitTime = Math.round((totalWait / pendingWithWait.length) * 100) / 100;
        }

        const [totalActiveChats, resolvedToday] = await Promise.all([
            prisma.contact.count({ where: { ...contactWhere, lifecycleStatus: 'Active' } }),
            prisma.contact.count({ where: { ...contactWhere, lifecycleStatus: 'Resolved', updatedAt: { gte: todayStart } } }),
        ]);

        const departments = await (prisma.department as any).findMany({ where: { id: { in: visibleDeptIds } }, select: { id: true, name: true, color: true } });
        const agents = await (prisma.user as any).findMany({
            where: { id: { in: visibleUserIds }, role: { in: ['ANALYST', 'SUPERVISOR', 'AGENT', 'MANAGER'] } },
            select: { id: true, name: true, departmentId: true, department: { select: { name: true } } },
        });

        const [agentChatCounts, agentMetricsResults] = await Promise.all([
            (prisma.contact as any).groupBy({ by: ['assignedUserId'], _count: true, where: { assignedUserId: { in: agents.map((a: any) => a.id) } } }),
            Promise.all(agents.map((a: any) => slaService.getSLAMetrics(undefined, a.id).then(m => ({ userId: a.id, ...m })))),
        ]);

        const chatCountMap: Record<string, number> = {};
        agentChatCounts.forEach((c: any) => { if (c.assignedUserId) chatCountMap[c.assignedUserId] = c._count; });

        const agentMetricsMap: Record<string, any> = {};
        agentMetricsResults.forEach((m: any) => { agentMetricsMap[m.userId] = m; });

        const agentRanking = agents.map((a: any) => {
            const metrics = agentMetricsMap[a.id] || {};
            return {
                id: a.id,
                name: a.name,
                department: a.department?.name || null,
                chatCount: chatCountMap[a.id] || 0,
                responseRate: metrics.responseRate || 0,
                isOnline: presenceService.isOnline(a.id),
                slaLevel: metrics.slaLevel || 'GREEN',
            };
        }).sort((a: any, b: any) => b.chatCount - a.chatCount);

        const deptContactCounts = await (prisma.contact as any).groupBy({
            by: ['departmentId', 'lifecycleStatus'],
            _count: true,
            where: { departmentId: { in: visibleDeptIds } },
        });

        const deptAgentCounts: Record<string, { total: number; online: number }> = {};
        agents.forEach((a: any) => {
            if (a.departmentId) {
                if (!deptAgentCounts[a.departmentId]) deptAgentCounts[a.departmentId] = { total: 0, online: 0 };
                deptAgentCounts[a.departmentId].total++;
                if (presenceService.isOnline(a.id)) deptAgentCounts[a.departmentId].online++;
            }
        });

        const deptPendingMap: Record<string, { count: number; totalWait: number }> = {};
        pendingWithWait.forEach((c: any) => {
            if (c.departmentId) {
                if (!deptPendingMap[c.departmentId]) deptPendingMap[c.departmentId] = { count: 0, totalWait: 0 };
                deptPendingMap[c.departmentId].count++;
                const lastMsg = c.messages?.[0];
                if (lastMsg) {
                    deptPendingMap[c.departmentId].totalWait += (now.getTime() - new Date(lastMsg.timestamp).getTime()) / (1000 * 60);
                }
            }
        });

        const deptMetricsResults = await Promise.all(departments.map((d: any) => slaService.getSLAMetrics(d.id).then(m => ({ departmentId: d.id, ...m }))));
        const deptSlaMap: Record<string, any> = {};
        deptMetricsResults.forEach((m: any) => { deptSlaMap[m.departmentId] = m; });

        const departmentLoad = departments.map((d: any) => {
            const activeChats = deptContactCounts
                .filter((c: any) => c.departmentId === d.id && c.lifecycleStatus === 'Active')
                .reduce((sum: number, c: any) => sum + c._count, 0);
            const pending = deptPendingMap[d.id] || { count: 0, totalWait: 0 };
            const agentInfo = deptAgentCounts[d.id] || { total: 0, online: 0 };
            const slaMetrics = deptSlaMap[d.id] || {};

            return {
                id: d.id,
                name: d.name,
                color: d.color || 'gray',
                activeChats,
                pendingChats: pending.count,
                avgWaitTime: pending.count > 0 ? Math.round((pending.totalWait / pending.count) * 100) / 100 : 0,
                slaLevel: slaMetrics.slaLevel || 'GREEN',
                agentCount: agentInfo.total,
                onlineAgentCount: agentInfo.online,
            };
        });

        let slaGreen = 0, slaYellow = 0, slaRed = 0;
        const allContacts = await (prisma.contact as any).findMany({
            where: { ...contactWhere, lastMessageAt: { gte: last24h } },
            include: {
                messages: {
                    orderBy: { timestamp: 'desc' },
                    take: 1,
                    select: { senderId: true, timestamp: true },
                },
            },
        });

        allContacts.forEach((c: any) => {
            const lastMsg = c.messages?.[0];
            if (lastMsg && lastMsg.senderId === null) {
                const waitMinutes = (now.getTime() - new Date(lastMsg.timestamp).getTime()) / (1000 * 60);
                if (waitMinutes > 30) slaRed++;
                else if (waitMinutes > 15) slaYellow++;
                else slaGreen++;
            } else {
                slaGreen++;
            }
        });

        const handoffContacts = await prisma.contact.count({ where: { ...contactWhere, conversationState: 'HUMAN_HANDOFF' } });

        res.json({
            timestamp: now.toISOString(),
            pendingMessages,
            avgWaitTime,
            totalActiveChats,
            resolvedToday,
            agentRanking,
            departmentLoad,
            slaOverview: { green: slaGreen, yellow: slaYellow, red: slaRed },
            handoffContacts,
        });
    } catch (error: any) {
        logger.error({ err: error }, 'Wallboard error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});


import { commercialDashboardService } from '../services/commercial-dashboard.service';

router.get('/pharmacy-metrics', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const metrics = await commercialDashboardService.getMetrics(user.tenantId);
        res.json(metrics);
    } catch (error: any) {
        logger.error({ err: error }, 'Pharmacy metrics error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/rh-metrics', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const tenantId = user.tenantId;
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startOfWeek = new Date(todayStart);
        startOfWeek.setDate(startOfWeek.getDate() - startOfWeek.getDay());

        const visibleUserIds = user.role === 'ADMIN'
            ? (await (prisma.user as any).findMany({ where: { tenantId }, select: { id: true } })).map((u: any) => u.id)
            : await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);

        const visibleDeptIds = user.role === 'ADMIN'
            ? (await (prisma.department as any).findMany({ where: { tenantId }, select: { id: true } })).map((d: any) => d.id)
            : await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);

        const contactWhere: any = { tenantId };
        if (user.role === 'AGENT') {
            contactWhere.assignedUserId = user.id;
        } else if (user.role === 'MANAGER') {
            contactWhere.OR = [
                { assignedUserId: { in: visibleUserIds } },
                { departmentId: { in: visibleDeptIds } },
            ];
        }

        const last7Days = Array.from({ length: 7 }, (_, i) => {
            const d = new Date(now);
            d.setDate(d.getDate() - (6 - i));
            return d;
        });

        const [
            activeVacancies, closedVacancies, activeCandidates,
            openChats, resolvedMonth, resolvedToday,
            slaMetricsRaw, totalContacts, botContacts,
            unassignedContacts, messagesToday, messagesWeek, messagesMonth,
        ] = await Promise.all([
            (prisma as any).vacancy.count({ where: { tenantId, status: 'open' } }),
            (prisma as any).vacancy.count({ where: { tenantId, status: 'filled' } }),
            (prisma as any).jobApplication.count({ where: { tenantId, stage: { notIn: ['aprovado', 'reprovado'] } } }),
            prisma.contact.count({ where: { ...contactWhere, status: 'human' } }),
            prisma.contact.count({ where: { ...contactWhere, lifecycleStatus: 'Resolved', updatedAt: { gte: startOfMonth } } }),
            prisma.contact.count({ where: { ...contactWhere, lifecycleStatus: 'Resolved', updatedAt: { gte: todayStart } } }),
            slaService.getSLAMetrics(),
            prisma.contact.count({ where: contactWhere }),
            prisma.contact.count({ where: { ...contactWhere, status: 'bot' } }),
            prisma.contact.count({ where: { ...contactWhere, status: 'human', assignedUserId: null } }),
            prisma.message.count({ where: { tenantId, contact: contactWhere, timestamp: { gte: todayStart } } }),
            prisma.message.count({ where: { tenantId, contact: contactWhere, timestamp: { gte: startOfWeek } } }),
            prisma.message.count({ where: { tenantId, contact: contactWhere, timestamp: { gte: startOfMonth } } }),
        ]);

        const candidatesByStage = await (prisma as any).jobApplication.groupBy({
            by: ['stage'],
            _count: true,
            where: { tenantId },
        });

        const stageMap: Record<string, number> = {};
        candidatesByStage.forEach((s: any) => { stageMap[s.stage] = s._count; });

        const deptWhere: any = { ...contactWhere, status: { in: ['human', 'bot'] } };
        const deptDistribution = await prisma.contact.groupBy({
            by: ['departmentId'],
            _count: true,
            where: deptWhere,
        });

        const deptIds = deptDistribution.map((d: any) => d.departmentId).filter(Boolean);
        const departments = deptIds.length > 0
            ? await prisma.department.findMany({ where: { id: { in: deptIds } }, select: { id: true, name: true } })
            : [];
        const deptNameMap: Record<string, string> = {};
        departments.forEach((d: any) => { deptNameMap[d.id] = d.name; });

        const contactsByDepartment = deptDistribution
            .filter((d: any) => d.departmentId)
            .map((d: any) => ({ name: deptNameMap[d.departmentId] || 'Sem dept.', count: d._count }))
            .sort((a: any, b: any) => b.count - a.count);

        const messageTrend = await Promise.all(last7Days.map(async (day) => {
            const nextDay = new Date(day);
            nextDay.setDate(nextDay.getDate() + 1);
            const count = await prisma.message.count({ where: { tenantId, contact: contactWhere, timestamp: { gte: day, lt: nextDay } } });
            return { date: day.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), value: count };
        }));

        const agentWhere: any = { ...contactWhere, status: 'human', assignedUserId: { not: null } };
        const agentStats = await prisma.contact.groupBy({
            by: ['assignedUserId'],
            _count: true,
            where: agentWhere,
            orderBy: { _count: { assignedUserId: 'desc' } },
            take: 10,
        });
        const agentIds = agentStats.map((a: any) => a.assignedUserId).filter(Boolean);
        const agents = agentIds.length > 0
            ? await prisma.user.findMany({ where: { id: { in: agentIds } }, select: { id: true, name: true } })
            : [];
        const agentNameMap: Record<string, string> = {};
        agents.forEach((a: any) => { agentNameMap[a.id] = a.name; });

        const agentMsgCounts = agentIds.length > 0
            ? await prisma.message.groupBy({
                by: ['senderId'],
                _count: true,
                where: { tenantId, senderId: { in: agentIds }, isFromMe: true, timestamp: { gte: startOfMonth } },
            })
            : [];
        const agentMsgMap: Record<string, number> = {};
        agentMsgCounts.forEach((m: any) => { if (m.senderId) agentMsgMap[m.senderId] = m._count; });

        const agentPerformance = agentStats
            .filter((a: any) => a.assignedUserId)
            .map((a: any) => ({
                name: agentNameMap[a.assignedUserId] || 'Desconhecido',
                chats: a._count,
                messages: agentMsgMap[a.assignedUserId] || 0,
            }));

        res.json({
            activeVacancies,
            closedVacancies,
            activeCandidates,
            openChats,
            resolvedMonth,
            resolvedToday,
            avgSlaMinutes: slaMetricsRaw.tmt || 0,
            totalContacts,
            botContacts,
            unassignedContacts,
            messagesToday,
            messagesWeek,
            messagesMonth,
            candidatesByStage: [
                { stage: 'novo', label: 'Novos', count: stageMap['novo'] || 0 },
                { stage: 'triagem', label: 'Triagem', count: stageMap['triagem'] || 0 },
                { stage: 'entrevista', label: 'Entrevista', count: stageMap['entrevista'] || 0 },
                { stage: 'aprovado', label: 'Aprovados', count: stageMap['aprovado'] || 0 },
                { stage: 'reprovado', label: 'Reprovados', count: stageMap['reprovado'] || 0 },
            ],
            contactsByDepartment,
            messageTrend,
            agentPerformance,
        });
    } catch (error: any) {
        logger.error({ err: error }, 'RH metrics error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/general-metrics', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const tenantId = user.tenantId;
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const last7Days = Array.from({ length: 7 }, (_, i) => {
            const d = new Date(now);
            d.setDate(d.getDate() - (6 - i));
            return d;
        });

        const [totalMessagesToday, openChats, resolvedToday, slaRaw] = await Promise.all([
            prisma.message.count({ where: { tenantId, timestamp: { gte: todayStart } } }),
            prisma.contact.count({ where: { tenantId, status: 'human' } }),
            prisma.contact.count({ where: { tenantId, lifecycleStatus: 'Resolved', updatedAt: { gte: todayStart } } }),
            slaService.getSLAMetrics(),
        ]);

        const trendData = await Promise.all(last7Days.map(async (day) => {
            const nextDay = new Date(day);
            nextDay.setDate(nextDay.getDate() + 1);
            const count = await prisma.message.count({ where: { tenantId, timestamp: { gte: day, lt: nextDay } } });
            return { date: day.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), value: count };
        }));

        res.json({
            totalMessagesToday,
            openChats,
            resolvedToday,
            avgSlaMinutes: slaRaw.tmt || 0,
            messagesTrend: trendData,
        });
    } catch (error: any) {
        logger.error({ err: error }, 'General metrics error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

const tenantTypeCache = new Map<string, { type: string; expires: number }>();

router.get('/metrics', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const tenantId = user.tenantId;

        let tenantType = 'geral';
        const cached = tenantTypeCache.get(tenantId);
        if (cached && cached.expires > Date.now()) {
            tenantType = cached.type;
        } else {
            const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { tenantType: true } });
            tenantType = (tenant as any)?.tenantType || 'geral';
            tenantTypeCache.set(tenantId, { type: tenantType, expires: Date.now() + 60_000 });
        }

        if (tenantType === 'farmacia') {
            const metrics = await commercialDashboardService.getMetrics(tenantId);
            return res.json({ type: 'farmacia', ...metrics });
        }

        if (tenantType === 'rh') {
            const now = new Date();
            const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

            const [activeVacancies, closedVacancies, activeCandidates, openChats, resolvedToday, slaMetricsRaw] = await Promise.all([
                (prisma as any).vacancy.count({ where: { tenantId, status: 'open' } }),
                (prisma as any).vacancy.count({ where: { tenantId, status: 'filled' } }),
                (prisma as any).jobApplication.count({ where: { tenantId, stage: { notIn: ['aprovado', 'reprovado'] } } }),
                prisma.contact.count({ where: { tenantId, status: 'human' } }),
                prisma.contact.count({ where: { tenantId, lifecycleStatus: 'Resolved', updatedAt: { gte: startOfMonth } } }),
                slaService.getSLAMetrics(),
            ]);

            const candidatesByStage = await (prisma as any).jobApplication.groupBy({ by: ['stage'], _count: true, where: { tenantId } });
            const stageMap: Record<string, number> = {};
            candidatesByStage.forEach((s: any) => { stageMap[s.stage] = s._count; });

            return res.json({
                type: 'rh',
                activeVacancies,
                closedVacancies,
                activeCandidates,
                openChats,
                resolvedToday,
                avgSlaMinutes: slaMetricsRaw.tmt || 0,
                candidatesByStage: [
                    { stage: 'novo', label: 'Novos', count: stageMap['novo'] || 0 },
                    { stage: 'triagem', label: 'Triagem', count: stageMap['triagem'] || 0 },
                    { stage: 'entrevista', label: 'Entrevista', count: stageMap['entrevista'] || 0 },
                    { stage: 'aprovado', label: 'Aprovados', count: stageMap['aprovado'] || 0 },
                    { stage: 'reprovado', label: 'Reprovados', count: stageMap['reprovado'] || 0 },
                ],
            });
        }

        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const last7Days = Array.from({ length: 7 }, (_, i) => {
            const d = new Date(now);
            d.setDate(d.getDate() - (6 - i));
            return d;
        });

        const [totalMessagesToday, openChats, resolvedToday, slaRaw] = await Promise.all([
            prisma.message.count({ where: { tenantId, timestamp: { gte: todayStart } } }),
            prisma.contact.count({ where: { tenantId, status: 'human' } }),
            prisma.contact.count({ where: { tenantId, lifecycleStatus: 'Resolved', updatedAt: { gte: todayStart } } }),
            slaService.getSLAMetrics(),
        ]);

        const trendData = await Promise.all(last7Days.map(async (day) => {
            const nextDay = new Date(day);
            nextDay.setDate(nextDay.getDate() + 1);
            const count = await prisma.message.count({ where: { tenantId, timestamp: { gte: day, lt: nextDay } } });
            return { date: day.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }), value: count };
        }));

        return res.json({ type: 'geral', totalMessagesToday, openChats, resolvedToday, avgSlaMinutes: slaRaw.tmt || 0, messagesTrend: trendData });
    } catch (error: any) {
        logger.error({ err: error }, 'Unified metrics error');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
