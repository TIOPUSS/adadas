import { prisma } from './prisma';

interface CacheEntry<T> {
    data: T;
    expiry: number;
}

const cache = new Map<string, CacheEntry<any>>();
const CACHE_TTL = 10_000;

function getCached<T>(key: string): T | null {
    const entry = cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiry) {
        cache.delete(key);
        return null;
    }
    return entry.data;
}

function setCache<T>(key: string, data: T): T {
    cache.set(key, { data, expiry: Date.now() + CACHE_TTL });
    return data;
}

export function invalidateHierarchyCache(tenantId?: string) {
    if (tenantId) {
        const keys = Array.from(cache.keys());
        for (const key of keys) {
            if (key.includes(tenantId)) cache.delete(key);
        }
    } else {
        cache.clear();
    }
}

export async function getDescendantNodeIds(nodeId: string, tenantId?: string): Promise<string[]> {
    const cacheKey = `desc:${nodeId}:${tenantId || ''}`;
    const cached = getCached<string[]>(cacheKey);
    if (cached) return cached;

    const where: any = {};
    if (tenantId) where.tenantId = tenantId;
    const allNodes = await prisma.hierarchyNode.findMany({
        where,
        select: { id: true, parentId: true }
    });
    const ids: string[] = [];
    const queue = [nodeId];
    const visited = new Set<string>();
    while (queue.length > 0) {
        const current = queue.shift()!;
        if (visited.has(current)) continue;
        visited.add(current);
        const children = allNodes.filter((n: any) => n.parentId === current);
        for (const child of children) {
            ids.push(child.id);
            queue.push(child.id);
        }
    }
    return setCache(cacheKey, ids);
}

export async function getSubordinateIds(userId: string, tenantId?: string): Promise<string[]> {
    const cacheKey = `sub:${userId}:${tenantId || ''}`;
    const cached = getCached<string[]>(cacheKey);
    if (cached) return cached;

    const nodeWhere: any = { userId, type: { in: ['manager', 'agent'] } };
    if (tenantId) nodeWhere.tenantId = tenantId;
    const myNode = await prisma.hierarchyNode.findFirst({ where: nodeWhere });
    if (myNode) {
        const nodesWhere: any = { select: { id: true, parentId: true, userId: true } };
        if (tenantId) nodesWhere.where = { tenantId };
        const allNodes = await prisma.hierarchyNode.findMany(nodesWhere);
        const ids: string[] = [];
        const queue = [myNode.id];
        const visited = new Set<string>();
        while (queue.length > 0) {
            const current = queue.shift()!;
            if (visited.has(current)) continue;
            visited.add(current);
            const children = allNodes.filter((n: any) => n.parentId === current);
            for (const child of children) {
                if (child.userId && child.userId !== userId) ids.push(child.userId);
                queue.push(child.id);
            }
        }
        if (ids.length > 0) return setCache(cacheKey, ids);
    }

    const userWhere: any = { select: { id: true, managerId: true } };
    if (tenantId) userWhere.where = { tenantId };
    const allUsers = await (prisma.user as any).findMany(userWhere);
    const ids: string[] = [];
    const queue = [userId];
    const visited = new Set<string>();
    while (queue.length > 0) {
        const current = queue.shift()!;
        if (visited.has(current)) continue;
        visited.add(current);
        const children = allUsers.filter((u: any) => u.managerId === current);
        for (const child of children) {
            ids.push(child.id);
            queue.push(child.id);
        }
    }
    return setCache(cacheKey, ids);
}

export async function getVisibleUserIdsFromHierarchy(userId: string, tenantId?: string): Promise<string[]> {
    const nodeWhere: any = { userId, type: { in: ['manager', 'agent'] } };
    if (tenantId) nodeWhere.tenantId = tenantId;
    const myNode = await prisma.hierarchyNode.findFirst({ where: nodeWhere });
    if (!myNode) return [userId];

    const descendantNodeIds = await getDescendantNodeIds(myNode.id, tenantId);
    const allNodeIds = [myNode.id, ...descendantNodeIds];

    const nodesWithUsers = await prisma.hierarchyNode.findMany({
        where: { id: { in: allNodeIds }, userId: { not: null }, ...(tenantId ? { tenantId } : {}) },
        select: { userId: true }
    });

    const userIds = new Set<string>();
    userIds.add(userId);
    for (const n of nodesWithUsers) {
        if (n.userId) userIds.add(n.userId);
    }
    return Array.from(userIds);
}

export async function getVisibleDeptIdsFromHierarchy(userId: string, tenantId?: string): Promise<string[]> {
    const nodeWhere: any = { userId, type: { in: ['manager', 'agent'] } };
    if (tenantId) nodeWhere.tenantId = tenantId;
    const myNode = await prisma.hierarchyNode.findFirst({ where: nodeWhere });
    if (!myNode) return [];

    const descendantNodeIds = await getDescendantNodeIds(myNode.id, tenantId);
    const allNodeIds = [myNode.id, ...descendantNodeIds];

    const nodesWithDepts = await prisma.hierarchyNode.findMany({
        where: { id: { in: allNodeIds }, departmentId: { not: null }, ...(tenantId ? { tenantId } : {}) },
        select: { departmentId: true }
    });

    const deptIds = new Set<string>();
    for (const n of nodesWithDepts) {
        if (n.departmentId) deptIds.add(n.departmentId);
    }
    return Array.from(deptIds);
}

export async function getVisibleDepartmentIds(userId: string, tenantId?: string): Promise<string[]> {
    const nodeWhere: any = { userId, type: { in: ['manager', 'agent'] } };
    if (tenantId) nodeWhere.tenantId = tenantId;
    const myNode = await prisma.hierarchyNode.findFirst({ where: nodeWhere });
    if (myNode) {
        const deptIds = await getVisibleDeptIdsFromHierarchy(userId, tenantId);
        if (deptIds.length > 0) {
            const userDepts = await prisma.userDepartment.findMany({
                where: { userId },
                select: { departmentId: true },
            });
            const allDepts = new Set(deptIds);
            for (const ud of userDepts) allDepts.add(ud.departmentId);
            return Array.from(allDepts);
        }
    }

    const subordinateIds = await getSubordinateIds(userId, tenantId);
    const allIds = [userId, ...subordinateIds];

    const [users, userDepts] = await Promise.all([
        (prisma.user as any).findMany({
            where: { id: { in: allIds }, ...(tenantId ? { tenantId } : {}) },
            select: { departmentId: true }
        }),
        prisma.userDepartment.findMany({
            where: { userId: { in: allIds } },
            select: { departmentId: true },
        }),
    ]);

    const deptIds = new Set<string>();
    for (const u of users) {
        if (u.departmentId) deptIds.add(u.departmentId);
    }
    for (const ud of userDepts) {
        deptIds.add(ud.departmentId);
    }
    return Array.from(deptIds);
}
