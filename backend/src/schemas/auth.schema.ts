import { z } from 'zod';

export const loginSchema = z.object({
  email: z.string().email('Email inválido'),
  password: z.string().min(1, 'Senha é obrigatória'),
});

export const bootstrapSchema = z.object({
  name: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres'),
  email: z.string().email('Email inválido'),
  password: z.string().min(8, 'Senha deve ter pelo menos 8 caracteres').regex(/\d/, 'Senha deve conter ao menos 1 número'),
  confirmPassword: z.string().optional(),
  tenantName: z.string().optional(),
  tenantSlug: z.string().optional(),
  phone: z.string().optional(),
}).refine(data => {
  if (data.confirmPassword) {
    return data.password === data.confirmPassword;
  }
  return true;
}, { message: 'Senhas não coincidem', path: ['confirmPassword'] });

export const registerSchema = z.object({
  name: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres'),
  email: z.string().email('Email inválido'),
  password: z.string().min(8, 'Senha deve ter pelo menos 8 caracteres').regex(/\d/, 'Senha deve conter ao menos 1 número'),
  role: z.enum(['ADMIN', 'SUPERVISOR', 'ANALYST']).optional().default('ANALYST'),
  departmentId: z.string().uuid('ID de departamento inválido').optional().nullable(),
  departmentIds: z.array(z.string().uuid()).optional(),
  positionId: z.string().uuid().optional().nullable(),
  managerId: z.string().uuid().optional().nullable(),
  maxChats: z.number().int().min(1).max(50).optional().default(5),
});
