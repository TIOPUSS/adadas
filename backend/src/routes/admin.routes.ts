import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validate } from '../middleware/validate.middleware';
import { registerSchema } from '../schemas/auth.schema';
import { updateUserSchema, createDepartmentSchema } from '../schemas/common.schema';
import { presenceService } from '../services/presence.service';
import { setUserDepartments } from '../lib/user-departments';

function stripPassword(user: any): any {
    if (!user) return user;
    const { password, ...rest } = user;
    return rest;
}

const router = Router();

router.post('/create-bootstrap', async (req: AuthRequest, res) => {
    const IS_PRODUCTION = process.env.NODE_ENV === 'production';
    if (IS_PRODUCTION) {
        return res.status(403).json({ error: 'Bootstrap com credenciais padrão desativado em produção. Use /auth/bootstrap com SETUP_TOKEN.' });
    }

    try {
        const count = await (prisma.user as any).count();
        if (count > 0) {
            return res.status(400).json({ error: 'Já existem usuários cadastrados. Bootstrap não permitido.' });
        }

        let tenant = await prisma.tenant.findFirst();
        if (!tenant) {
            tenant = await prisma.tenant.create({
                data: { slug: 'default', name: 'Empresa' }
            });
        }

        const hashedPassword = await bcrypt.hash('admin123', 10);
        const admin = await (prisma.user as any).create({
            data: {
                name: 'Administrador',
                email: 'admin@empresa.com',
                password: hashedPassword,
                role: 'ADMIN',
                status: 'Online',
                tenantId: tenant.id,
            },
            include: { department: true, position: true }
        });
        const { password: _pw, ...safeAdmin } = admin;
        res.json(safeAdmin);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/users', validate({ body: registerSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { name, email, password, role, departmentId, departmentIds, positionId, managerId } = req.body;
    try {
        const finalRole = role || 'ANALYST';
        if (!password || password.length < 8 || !/\d/.test(password)) {
            return res.status(400).json({ error: 'Senha obrigatória com mínimo 8 caracteres e ao menos 1 número' });
        }
        const hashedPw = await bcrypt.hash(password, 10);
        const tenantId = user.tenantId;

        const deptIds: string[] = Array.isArray(departmentIds) && departmentIds.length > 0
            ? departmentIds
            : (departmentId ? [departmentId] : []);
        const primaryDeptId = departmentId || deptIds[0] || null;

        const newUser = await prisma.$transaction(async (tx) => {
            await tx.$queryRaw`SELECT 1 FROM tenants WHERE id = ${tenantId} FOR UPDATE`;
            const quotaResult = await tx.$queryRaw<{ maxUsers: number; current_count: bigint }[]>`
                SELECT t."maxUsers", COUNT(u.id) as current_count
                FROM tenants t
                LEFT JOIN users u ON u."tenantId" = t.id
                WHERE t.id = ${tenantId}
                GROUP BY t."maxUsers"
            `;
            if (quotaResult.length > 0) {
                const { maxUsers, current_count } = quotaResult[0];
                if (Number(current_count) >= maxUsers) {
                    const err: any = new Error(`Limite de usuários atingido (${current_count}/${maxUsers})`);
                    err.quotaExceeded = true;
                    err.current = Number(current_count);
                    err.max = maxUsers;
                    throw err;
                }
            }

            return (tx.user as any).create({
                data: {
                    name, email, password: hashedPw, role: finalRole,
                    departmentId: primaryDeptId,
                    positionId: positionId || null,
                    managerId: managerId || null,
                    status: 'Offline', tenantId,
                },
                include: { department: true, position: true, manager: true },
            });
        });

        if (deptIds.length > 0) {
            await setUserDepartments(newUser.id, deptIds, primaryDeptId);
        }

        const { password: _, ...safeUser } = newUser;
        res.json(safeUser);
    } catch (error: any) {
        if (error.quotaExceeded) {
            return res.status(429).json({
                error: error.message,
                quota: { current: error.current, max: error.max, resource: 'users' },
            });
        }
        if (error.code === 'P2002') {
            return res.status(400).json({ error: 'Email já está em uso' });
        }
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.put('/users/:id', validate({ body: updateUserSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { id } = req.params;
    const { name, email, password, role, departmentId, departmentIds, positionId, managerId, status } = req.body;
    try {
        const existing = await (prisma.user as any).findFirst({ where: { id, tenantId: user.tenantId } });
        if (!existing) return res.status(404).json({ error: 'User not found' });

        const data: any = {};
        if (name !== undefined) data.name = name;
        if (email !== undefined) data.email = email;
        if (password !== undefined) data.password = await bcrypt.hash(password, 10);
        if (role !== undefined) data.role = role;

        const deptIds: string[] | undefined = Array.isArray(departmentIds) ? departmentIds : undefined;
        if (deptIds !== undefined) {
            const primaryDeptId = departmentId || deptIds[0] || null;
            data.departmentId = primaryDeptId;
        } else if (departmentId !== undefined) {
            data.departmentId = departmentId || null;
        }

        if (positionId !== undefined) data.positionId = positionId || null;
        if (managerId !== undefined) data.managerId = managerId || null;
        if (status !== undefined) data.status = status;

        if (positionId && role === undefined) {
            const pos = await prisma.position.findFirst({ where: { id: positionId, tenantId: user.tenantId } });
            if (pos) {
                data.role = pos.level <= 1 ? 'SUPERVISOR' : 'ANALYST';
            }
        }

        const updated = await (prisma.user as any).update({
            where: { id, tenantId: user.tenantId },
            data,
            include: { department: true, position: true, manager: true, userDepartments: { include: { department: true } } }
        });

        if (deptIds !== undefined) {
            await setUserDepartments(id, deptIds, data.departmentId);
        } else if (departmentId !== undefined) {
            const singleDept = departmentId || null;
            if (singleDept) {
                await setUserDepartments(id, [singleDept], singleDept);
            } else {
                await setUserDepartments(id, []);
            }
        }

        const { password: _pw, ...safeUpdated } = updated;
        res.json(safeUpdated);
    } catch (error: any) {
        if (error.code === 'P2002') {
            return res.status(400).json({ error: 'Email já está em uso' });
        }
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.delete('/users/:id', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { id } = req.params;
    try {
        const existing = await (prisma.user as any).findFirst({ where: { id, tenantId: user.tenantId } });
        if (!existing) return res.status(404).json({ error: 'User not found' });

        await prisma.contact.updateMany({ where: { assignedUserId: id, tenantId: user.tenantId }, data: { assignedUserId: null } });
        await (prisma.user as any).updateMany({ where: { managerId: id, tenantId: user.tenantId }, data: { managerId: null } });
        await prisma.user.deleteMany({ where: { id, tenantId: user.tenantId } });
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/users', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    try {
        const users = await (prisma.user as any).findMany({
            where: { tenantId: user.tenantId },
            include: {
                department: true,
                position: true,
                manager: true,
                userDepartments: { include: { department: true }, orderBy: { isPrimary: 'desc' } },
                _count: { select: { assignedContacts: true } },
            },
            orderBy: { name: 'asc' }
        });
        const usersWithPresence = users.map((u: any) => {
            const { password: _, ...rest } = u;
            return { ...rest, status: presenceService.isOnline(u.id) ? 'Online' : 'Offline' };
        });
        res.json(usersWithPresence);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/departments', validate({ body: createDepartmentSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { name, color } = req.body;
    try {
        const dept = await prisma.department.create({
            data: { name, color: color || 'blue', tenantId: user.tenantId }
        });
        res.json(dept);
    } catch (error: any) {
        if (error.code === 'P2002') {
            return res.status(400).json({ error: 'Departamento já existe' });
        }
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.put('/departments/:id', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { id } = req.params;
    const { name, color } = req.body;
    try {
        const existing = await prisma.department.findFirst({ where: { id, tenantId: user.tenantId } });
        if (!existing) return res.status(404).json({ error: 'Department not found' });

        const dept = await prisma.department.update({
            where: { id },
            data: { ...(name && { name }), ...(color && { color }) }
        });
        res.json(dept);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.delete('/departments/:id', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { id } = req.params;
    try {
        const existing = await prisma.department.findFirst({ where: { id, tenantId: user.tenantId } });
        if (!existing) return res.status(404).json({ error: 'Department not found' });

        await prisma.userDepartment.deleteMany({ where: { departmentId: id } });
        await prisma.user.updateMany({ where: { departmentId: id, tenantId: user.tenantId }, data: { departmentId: null } });
        await prisma.contact.updateMany({ where: { departmentId: id, tenantId: user.tenantId }, data: { departmentId: null } });
        await prisma.department.deleteMany({ where: { id, tenantId: user.tenantId } });
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
