import { Response, NextFunction } from 'express';
import { AuthRequest } from './auth.middleware';
import { prisma } from '../lib/prisma';
import logger from '../lib/logger';

type FeatureFlag =
    | 'featureBot'
    | 'featureCommercial'
    | 'featureFinancial'
    | 'featureRag'
    | 'featureFlowBuilder'
    | 'featureReports'
    | 'featureSla'
    | 'featureTeams';

const featureCache = new Map<string, { flags: Record<string, boolean>; expiresAt: number }>();
const CACHE_TTL_MS = 5_000; // 5s TTL — propagates flag changes quickly without hammering the DB

async function getTenantFeatures(tenantId: string): Promise<Record<string, boolean>> {
    const cached = featureCache.get(tenantId);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.flags;
    }

    const tenant = await prisma.tenant.findUnique({
        where: { id: tenantId },
        select: {
            featureBot: true,
            featureCommercial: true,
            featureFinancial: true,
            featureRag: true,
            featureFlowBuilder: true,
            featureReports: true,
            featureSla: true,
            featureTeams: true,
        },
    });

    const flags = tenant ?? {};
    featureCache.set(tenantId, { flags: flags as Record<string, boolean>, expiresAt: Date.now() + CACHE_TTL_MS });
    return flags as Record<string, boolean>;
}

export function clearFeatureCache(tenantId: string) {
    featureCache.delete(tenantId);
}

export function requireFeature(flag: FeatureFlag) {
    return async (req: AuthRequest, res: Response, next: NextFunction) => {
        const tenantId = req.user?.tenantId;
        if (!tenantId) {
            return res.status(401).json({ error: 'Não autenticado' });
        }

        try {
            const flags = await getTenantFeatures(tenantId);
            if (!flags[flag]) {
                logger.warn({ tenantId, flag, path: req.path }, 'Feature flag blocked request');
                return res.status(403).json({
                    error: 'Funcionalidade não disponível no seu plano.',
                    feature: flag,
                });
            }
            next();
        } catch (err) {
            logger.error({ err, tenantId, flag }, 'Error checking feature flag');
            return res.status(500).json({ error: 'Erro ao verificar permissões' });
        }
    };
}
