import { z } from 'zod';

export const superadminLoginSchema = z.object({
    email: z.string().email('Email inválido'),
    password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres'),
});

export const superadminBootstrapSchema = z.object({
    name: z.string().min(2, 'Nome deve ter no mínimo 2 caracteres'),
    email: z.string().email('Email inválido'),
    password: z.string().min(8, 'Senha deve ter no mínimo 8 caracteres'),
});

export const createTenantSchema = z.object({
    name: z.string().min(2, 'Nome da empresa deve ter no mínimo 2 caracteres'),
    slug: z.string().min(2, 'Slug deve ter no mínimo 2 caracteres')
        .regex(/^[a-z0-9-]+$/, 'Slug deve conter apenas letras minúsculas, números e hifens'),
    tenantType: z.enum(['farmacia', 'rh', 'geral']).optional(),
    phone: z.string().optional(),
    logoUrl: z.string().optional(),
    primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    secondaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    darkMode: z.boolean().optional(),
    plan: z.enum(['free', 'basic', 'pro', 'enterprise']).optional(),
    isTrial: z.boolean().optional(),
    trialDays: z.number().int().min(1).max(90).optional(),
    maxUsers: z.number().int().min(1).optional(),
    maxContacts: z.number().int().min(1).optional(),
    maxMessagesMonth: z.number().int().min(1).optional(),
    featureBot: z.boolean().optional(),
    featureCommercial: z.boolean().optional(),
    featureFinancial: z.boolean().optional(),
    featureRag: z.boolean().optional(),
    featureFlowBuilder: z.boolean().optional(),
    featureReports: z.boolean().optional(),
    featureSla: z.boolean().optional(),
    featureTeams: z.boolean().optional(),
    featureBilling: z.boolean().optional(),
    featureVehicles: z.boolean().optional(),
    internalNotes: z.string().optional(),
});

export const updateTenantSchema = z.object({
    name: z.string().min(2).optional(),
    tenantType: z.enum(['farmacia', 'rh', 'geral']).optional(),
    phone: z.string().optional(),
    logoUrl: z.string().optional(),
    primaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    secondaryColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    accentColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
    darkMode: z.boolean().optional(),
    customCss: z.string().optional(),
    favicon: z.string().optional(),
    loginBgUrl: z.string().optional(),
    plan: z.enum(['free', 'basic', 'pro', 'enterprise']).optional(),
    isTrial: z.boolean().optional(),
    trialDays: z.number().int().min(1).max(90).optional(),
    maxUsers: z.number().int().min(1).optional(),
    maxContacts: z.number().int().min(1).optional(),
    maxMessagesMonth: z.number().int().min(1).optional(),
    planExpiresAt: z.string().optional(),
    billingValuePerConversation: z.number().min(0).optional(),
    billingPercentExisting: z.number().min(0).max(100).optional(),
    billingPercentNew: z.number().min(0).max(100).optional(),
    billingSetupDone: z.boolean().optional(),
    legacyContactsLocked: z.boolean().optional(),
    featureBot: z.boolean().optional(),
    featureCommercial: z.boolean().optional(),
    featureFinancial: z.boolean().optional(),
    featureRag: z.boolean().optional(),
    featureFlowBuilder: z.boolean().optional(),
    featureReports: z.boolean().optional(),
    featureSla: z.boolean().optional(),
    featureTeams: z.boolean().optional(),
    featureBilling: z.boolean().optional(),
    featureVehicles: z.boolean().optional(),
    internalNotes: z.string().optional(),
    blockedReason: z.string().optional(),
});

export const updateFeaturesSchema = z.object({
    featureBot: z.boolean().optional(),
    featureCommercial: z.boolean().optional(),
    featureFinancial: z.boolean().optional(),
    featureRag: z.boolean().optional(),
    featureFlowBuilder: z.boolean().optional(),
    featureReports: z.boolean().optional(),
    featureSla: z.boolean().optional(),
    featureTeams: z.boolean().optional(),
    featureBilling: z.boolean().optional(),
    featureVehicles: z.boolean().optional(),
});

export const updatePlanSchema = z.object({
    plan: z.enum(['free', 'basic', 'pro', 'enterprise']),
    isTrial: z.boolean().optional(),
    trialDays: z.number().int().min(1).max(90).optional(),
    maxUsers: z.number().int().min(1).optional(),
    maxContacts: z.number().int().min(1).optional(),
    maxMessagesMonth: z.number().int().min(1).optional(),
    planExpiresAt: z.string().datetime().optional(),
});

export const bootstrapAdminSchema = z.object({
    name: z.string().min(2, 'Nome deve ter no mínimo 2 caracteres'),
    email: z.string().email('Email inválido'),
    password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres'),
});
