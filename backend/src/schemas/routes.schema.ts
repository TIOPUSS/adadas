import { z } from 'zod';

export const aiGenerateFlowSchema = z.object({
  prompt: z.string().min(5, 'Prompt deve ter no mínimo 5 caracteres').max(2000, 'Prompt muito longo'),
  history: z.array(z.object({
    role: z.enum(['user', 'assistant']),
    content: z.string(),
  })).optional(),
  currentGraph: z.object({
    nodes: z.array(z.any()),
    edges: z.array(z.any()),
  }).optional(),
});

export const uuidParam = z.object({
  id: z.string().uuid('ID inválido'),
});

export const contactUpdateSchema = z.object({
  assignedUserId: z.string().uuid().nullable().optional(),
  departmentId: z.string().uuid().nullable().optional(),
  status: z.enum(['new', 'active', 'waiting', 'resolved', 'human', 'bot']).optional(),
  lifecycleStatus: z.string().optional(),
});

export const contactProfileSchema = z.object({
  name: z.string().max(200).optional(),
  contactType: z.enum(['cliente', 'candidato', 'lead']).optional(),
  linkedinUrl: z.string().url('URL do LinkedIn inválida').max(500).nullable().optional(),
  expectedSalary: z.number().positive('Salário deve ser positivo').nullable().optional(),
  skills: z.string().max(1000).nullable().optional(),
  resumeUrl: z.string().url('URL do currículo inválida').max(500).nullable().optional(),
  employmentStatus: z.enum(['buscando', 'empregado', 'freelancer']).nullable().optional(),
  tags: z.string().nullable().optional(),
});

export const lgpdConsentSchema = z.object({
  consent: z.boolean({ message: 'Campo consent (boolean) é obrigatório' }),
});

export const returnToBotSchema = z.object({
  closingMessage: z.string().max(1000).optional(),
});

export const botConfigUpdateSchema = z.object({
  botName: z.string().max(100).optional(),
  companyName: z.string().max(200).optional(),
  avatarUrl: z.string().max(500).optional(),
  personality: z.string().max(50).optional(),
  temperature: z.number().min(0).max(2).optional(),
  greetingMessage: z.string().max(2000).optional(),
  fallbackMessage: z.string().max(2000).optional(),
  transferMessage: z.string().max(2000).optional(),
  offlineMessage: z.string().max(2000).optional(),
  persona: z.string().max(5000).optional(),
  enabled: z.boolean().optional(),
  businessHoursStart: z.string().max(10).optional(),
  businessHoursEnd: z.string().max(10).optional(),
  priceHandling: z.string().max(200).optional(),
  transferOnDiscount: z.boolean().optional(),
  maxRetries: z.number().int().min(0).max(10).optional(),
  confidenceThreshold: z.number().min(0).max(1).optional(),
  ragEnabled: z.boolean().optional(),
  ragTopK: z.number().int().min(1).max(20).optional(),
  ragMinScore: z.number().min(0).max(1).optional(),
  ragPromptTemplate: z.string().max(5000).optional(),
});

export const botPreviewSchema = z.object({
  message: z.string().min(1, 'Mensagem é obrigatória').max(2000),
  history: z.array(z.object({
    role: z.string(),
    content: z.string(),
  })).optional().default([]),
});

export const intentRuleCreateSchema = z.object({
  intentName: z.string().min(1, 'Nome da intenção é obrigatório').max(100),
  description: z.string().max(500).nullable().optional(),
  keywords: z.string().min(1, 'Palavras-chave são obrigatórias'),
  departmentId: z.string().uuid('ID de departamento inválido'),
  priority: z.number().int().min(0).max(100).optional().default(0),
  autoAssign: z.boolean().optional().default(false),
});

export const intentRuleUpdateSchema = z.object({
  intentName: z.string().min(1).max(100).optional(),
  description: z.string().max(500).nullable().optional(),
  keywords: z.string().optional(),
  departmentId: z.string().uuid().optional(),
  priority: z.number().int().min(0).max(100).optional(),
  active: z.boolean().optional(),
  autoAssign: z.boolean().optional(),
});

export const productCreateSchema = z.object({
  name: z.string().min(1, 'Nome do produto é obrigatório').max(200),
  category: z.string().max(100).optional().default(''),
  description: z.string().max(2000).optional().default(''),
  concentration: z.string().max(100).optional().default(''),
  unit: z.string().max(50).optional().default('cápsulas'),
  defaultQuantity: z.string().max(20).optional().default('60'),
  unitPrice: z.number().min(0).optional().default(0),
  available: z.boolean().optional().default(true),
  notes: z.string().max(2000).optional().default(''),
});

export const productUpdateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  category: z.string().max(100).optional(),
  description: z.string().max(2000).optional(),
  concentration: z.string().max(100).optional(),
  unit: z.string().max(50).optional(),
  defaultQuantity: z.string().max(20).optional(),
  unitPrice: z.number().min(0).optional(),
  available: z.boolean().optional(),
  notes: z.string().max(2000).optional(),
});

export const knowledgeDocCreateSchema = z.object({
  title: z.string().min(1, 'Título é obrigatório').max(200),
  content: z.string().min(1, 'Conteúdo é obrigatório').max(500000, 'Conteúdo muito grande. Máximo 500.000 caracteres.'),
  description: z.string().max(500).optional(),
  fileType: z.enum(['text', 'markdown', 'pdf', 'csv']).optional().default('text'),
});

export const knowledgeSearchSchema = z.object({
  query: z.string().min(1, 'Query é obrigatório').max(500),
  topK: z.number().int().min(1).max(50).optional().default(5),
  minScore: z.number().min(0).max(1).optional().default(0.1),
});

export const hierarchyGraphSchema = z.object({
  nodes: z.array(z.object({
    id: z.string().optional(),
    type: z.string(),
    label: z.string().max(200).optional(),
    color: z.string().max(20).optional(),
    status: z.string().max(20).optional(),
    parentId: z.string().nullable().optional(),
    userId: z.string().nullable().optional(),
    departmentId: z.string().nullable().optional(),
    positionX: z.number().optional(),
    positionY: z.number().optional(),
  })).optional().default([]),
  edges: z.array(z.any()).optional().default([]),
});

export const hierarchyNodeCreateSchema = z.object({
  type: z.string().min(1).max(50),
  label: z.string().max(200).optional(),
  color: z.string().max(20).optional().default('blue'),
  status: z.string().max(20).optional().default('online'),
  parentId: z.string().uuid().nullable().optional(),
  userId: z.string().uuid().nullable().optional(),
  departmentId: z.string().uuid().nullable().optional(),
  positionX: z.number().optional().default(0),
  positionY: z.number().optional().default(0),
});

export const hierarchyNodeUpdateSchema = z.object({
  type: z.string().max(50).optional(),
  label: z.string().max(200).optional(),
  color: z.string().max(20).optional(),
  status: z.string().max(20).optional(),
  parentId: z.string().uuid().nullable().optional(),
  userId: z.string().uuid().nullable().optional(),
  departmentId: z.string().uuid().nullable().optional(),
  positionX: z.number().optional(),
  positionY: z.number().optional(),
});

export const hierarchyBulkSchema = z.object({
  nodes: z.array(z.object({
    id: z.string(),
    type: z.string(),
    label: z.string().max(200).optional(),
    color: z.string().max(20).optional(),
    status: z.string().max(20).optional(),
    parentId: z.string().nullable().optional(),
    userId: z.string().uuid().nullable().optional(),
    departmentId: z.string().uuid().nullable().optional(),
    positionX: z.number().optional(),
    positionY: z.number().optional(),
  })),
});

export const tenantUpdateSchema = z.object({
  name: z.string().min(1).max(200).optional(),
  phone: z.string().max(20).optional(),
  logoUrl: z.string().max(500).optional(),
  whatsappProvider: z.enum(['meta', 'baileys']).optional(),
});

export const tenantSettingsSchema = z.object({
  ai: z.object({
    googleApiKey: z.string().optional(),
    openaiApiKey: z.string().optional(),
    groqApiKey: z.string().optional(),
    llmProvider: z.enum(['gemini', 'openai', 'groq']).optional(),
    llmFallback: z.enum(['gemini', 'openai', 'groq', 'none']).optional(),
  }).optional(),
  whatsapp: z.object({
    provider: z.enum(['meta', 'baileys']).optional(),
    metaAccessToken: z.string().optional(),
    metaPhoneId: z.string().max(50).optional(),
    metaWabaId: z.string().max(50).optional(),
    metaVerifyToken: z.string().optional(),
    metaAppSecret: z.string().optional(),
    metaAppId: z.string().optional(),
  }).optional(),
  payment: z.object({
    provider: z.enum(['manual', 'mercadopago', 'asaas']).optional(),
    apiKey: z.string().optional(),
    secret: z.string().optional(),
    webhookSecret: z.string().optional(),
    sandbox: z.boolean().optional(),
  }).optional(),
  timezone: z.string().optional(),
});

export const testAiSchema = z.object({
  provider: z.enum(['gemini', 'google', 'openai', 'groq']),
});

export const quoteStatusSchema = z.object({
  status: z.enum(['pending', 'accepted', 'rejected', 'expired']),
});

export const aiProcessSchema = z.object({
  contactId: z.string().uuid('ID de contato inválido'),
  message: z.string().min(1, 'Mensagem é obrigatória').max(5000),
  pushName: z.string().max(200).optional(),
});

export const aiToggleSchema = z.object({
  active: z.boolean(),
});

export const contactIdParam = z.object({
  contactId: z.string().uuid('ID de contato inválido'),
});
