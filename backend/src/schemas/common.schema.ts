import { z } from 'zod';

export const uuidParamSchema = z.object({
  id: z.string().uuid('ID inválido'),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(100).optional().default(20),
});

export const contactIdParamSchema = z.object({
  contactId: z.string().uuid('ID de contato inválido'),
});

export const tenantIdParamSchema = z.object({
  tenantId: z.string().uuid('ID de tenant inválido'),
});

export const sendMessageSchema = z.object({
  remoteJid: z.string().min(1, 'Destinatário é obrigatório').optional(),
  to: z.string().min(1).optional(),
  text: z.string().optional(),
  body: z.string().optional(),
  type: z.enum(['text', 'template', 'image', 'document', 'audio', 'video']).optional().default('text'),
  templateName: z.string().optional(),
  templateLanguage: z.string().optional(),
  templateComponents: z.any().optional(),
  mediaUrl: z.string().url().optional(),
  caption: z.string().optional(),
}).refine(data => data.remoteJid || data.to, {
  message: 'Destinatário é obrigatório (remoteJid ou to)',
  path: ['remoteJid'],
});

export const createDepartmentSchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório'),
  description: z.string().optional().default(''),
  color: z.string().optional().default('#3B82F6'),
});

export const createPositionSchema = z.object({
  name: z.string().min(1, 'Nome é obrigatório'),
  level: z.number().int().min(0).optional().default(0),
  departmentId: z.string().uuid().optional().nullable(),
});

export const updateUserSchema = z.object({
  name: z.string().min(2).optional(),
  email: z.string().email().optional(),
  role: z.enum(['ADMIN', 'SUPERVISOR', 'ANALYST']).optional(),
  departmentId: z.string().uuid().optional().nullable(),
  departmentIds: z.array(z.string().uuid()).optional(),
  positionId: z.string().uuid().optional().nullable(),
  managerId: z.string().uuid().optional().nullable(),
  status: z.string().optional(),
  maxChats: z.number().int().min(1).max(50).optional(),
  password: z.string().min(6).optional(),
});
