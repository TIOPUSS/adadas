import { prisma } from '../lib/prisma';
import logger from '../lib/logger';
import type { WhatsAppProvider } from './whatsapp/types';
import type { LLMProvider } from './llm';

const rhLogger = logger.child({ service: 'rh-greeting' });

class RhGreetingService {
  async sendInitialGreeting(
    tenantId: string,
    contact: { id: string; remoteJid: string },
    provider: WhatsAppProvider,
    tenant: { name: string },
  ): Promise<void> {
    const bodyText = `Olá! Seja bem-vindo(a) à ${tenant.name} 👋\nComo posso te ajudar?`;

    const buttons = [
      { id: 'rh_employee', title: 'Sou funcionário' },
      { id: 'rh_candidate', title: 'Sou candidato' },
      { id: 'rh_other', title: 'Outra dúvida' },
    ];

    try {
      await provider.sendInteractiveButtons(
        contact.remoteJid,
        bodyText,
        buttons,
        undefined,
        tenantId,
      );
    } catch (err: any) {
      rhLogger.warn({ error: err.message }, 'Interactive buttons failed, sending text fallback');
      const fallbackText = `Olá! Seja bem-vindo(a) à ${tenant.name} 👋\nComo posso te ajudar?\n\n1️⃣ Sou funcionário / ex-funcionário\n2️⃣ Sou candidato\n3️⃣ Outra dúvida`;
      await provider.sendTextMessage(contact.remoteJid, fallbackText, undefined, tenantId);
    }

    await prisma.contact.update({
      where: { id: contact.id },
      data: {
        conversationState: 'RH_AWAITING_CATEGORY',
        isBotActive: true,
      },
    });

    rhLogger.info({ tenantId, contactId: contact.id }, 'RH initial greeting sent');
  }

  async askCompany(
    contact: { id: string; remoteJid: string },
    provider: WhatsAppProvider,
    tenantId: string,
  ): Promise<void> {
    await provider.sendTextMessage(
      contact.remoteJid,
      'Qual empresa você trabalha?',
      undefined,
      tenantId,
    );

    await prisma.contact.update({
      where: { id: contact.id },
      data: {
        conversationState: 'RH_AWAITING_COMPANY',
        isBotActive: true,
      },
    });

    rhLogger.info({ contactId: contact.id }, 'Asked company name');
  }

  async matchCompanyToDept(
    tenantId: string,
    userInput: string,
    llmProvider: LLMProvider,
  ): Promise<{ departmentId: string | null; confidence: number }> {
    const departments = await prisma.department.findMany({
      where: { tenantId, showInBot: true },
      select: { id: true, name: true, botKeywords: true },
    });

    if (departments.length === 0) {
      rhLogger.warn({ tenantId }, 'No departments with showInBot=true found');
      return { departmentId: null, confidence: 0 };
    }

    const deptList = departments.map(d => {
      const keywords = d.botKeywords ? ` (keywords: ${d.botKeywords})` : '';
      return `- "${d.name}"${keywords} [id: ${d.id}]`;
    }).join('\n');

    const prompt = `Dado que o usuário digitou: "${userInput}"

Departamentos disponíveis:
${deptList}

Identifique qual departamento corresponde à empresa mencionada pelo usuário.
Considere variações de nome, abreviações e as keywords listadas.

Responda SOMENTE com JSON:
{
  "departmentId": "<id do departamento ou null se nenhum corresponder>",
  "confidence": 0.0 a 1.0
}

Se a confiança for menor que 0.6, retorne departmentId: null.`;

    try {
      const result = await llmProvider.complete({
        messages: [
          { role: 'system', content: 'Você é um assistente que identifica empresas a partir de texto livre. Responda apenas em JSON.' },
          { role: 'user', content: prompt },
        ],
        temperature: 0.1,
        maxTokens: 150,
        jsonMode: true,
      });

      const parsed = JSON.parse(result.content);
      const confidence = typeof parsed.confidence === 'number' ? parsed.confidence : 0;
      const departmentId = confidence >= 0.6 ? (parsed.departmentId || null) : null;

      if (departmentId) {
        const validDept = departments.find(d => d.id === departmentId);
        if (!validDept) {
          rhLogger.warn({ tenantId, departmentId, userInput }, 'LLM returned invalid department ID');
          return { departmentId: null, confidence: 0 };
        }
      }

      rhLogger.info({ tenantId, userInput, departmentId, confidence }, 'Company matching result');
      return { departmentId, confidence };
    } catch (error: any) {
      rhLogger.error({ tenantId, userInput, error: error.message }, 'Company matching LLM call failed');
      return { departmentId: null, confidence: 0 };
    }
  }

  resolveRhCategory(messageText: string): 'employee' | 'candidate' | 'other' {
    const lower = messageText.toLowerCase().trim();

    if (lower === 'rh_employee' || lower === '1' || lower.includes('funcionário') || lower.includes('funcionario') || lower.includes('ex-funcionário') || lower.includes('ex-funcionario') || lower.includes('sou funcionário') || lower.includes('sou funcionario')) {
      return 'employee';
    }

    if (lower === 'rh_candidate' || lower === '2' || lower.includes('candidato') || lower.includes('candidata') || lower.includes('sou candidato') || lower.includes('sou candidata')) {
      return 'candidate';
    }

    return 'other';
  }
}

export const rhGreetingService = new RhGreetingService();
