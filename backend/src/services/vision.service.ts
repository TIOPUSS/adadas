import { GoogleGenerativeAI } from '@google/generative-ai';
import * as fs from 'fs';
import * as path from 'path';
import logger from '../lib/logger';

const visionLogger = logger.child({ service: 'vision' });

export interface RecipeValidationResult {
  isValid: boolean;
  confidence: number;
  compounds: CompoundInfo[];
  rawText: string;
  invalidReason?: string;
  suggestions?: string[];
}

export interface CompoundInfo {
  name: string;
  concentration: string;
  quantity: string;
  unit: string;
  notes?: string;
}

class VisionService {
  private getClient(apiKey?: string): GoogleGenerativeAI {
    const key = apiKey || process.env.GOOGLE_API_KEY || '';
    if (!key) {
      throw new Error('GOOGLE_API_KEY não configurada para serviço de visão');
    }
    return new GoogleGenerativeAI(key);
  }

  async validateRecipe(
    imagePath: string,
    apiKey?: string,
    additionalContext?: string
  ): Promise<RecipeValidationResult> {
    try {
      const client = this.getClient(apiKey);
      const model = client.getGenerativeModel({ model: 'gemini-2.5-flash' });

      let imageData: string;
      let mimeType: string;

      if (imagePath.startsWith('http')) {
        const response = await fetch(imagePath);
        const buffer = await response.arrayBuffer();
        imageData = Buffer.from(buffer).toString('base64');
        mimeType = response.headers.get('content-type') || 'image/jpeg';
      } else {
        let absolutePath = path.resolve(imagePath);
        if (!fs.existsSync(absolutePath) && imagePath.startsWith('/media/')) {
          absolutePath = path.resolve(__dirname, '../../public', imagePath.slice(1));
        }
        if (!fs.existsSync(absolutePath)) {
          throw new Error(`Arquivo de imagem não encontrado: ${absolutePath}`);
        }
        const fileBuffer = fs.readFileSync(absolutePath);
        imageData = fileBuffer.toString('base64');
        const ext = path.extname(absolutePath).toLowerCase();
        mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      }

      const prompt = `Você é um farmacêutico especialista em análise de receitas e fórmulas magistrais.

Analise esta imagem de receita/fórmula e extraia as informações.

TAREFAS:
1. Determine se é uma receita/fórmula válida (prescrita por profissional de saúde ou fórmula de manipulação)
2. Extraia todos os compostos/ingredientes ativos com suas concentrações e quantidades
3. Se a receita for inválida ou ilegível, explique o motivo

${additionalContext ? `CONTEXTO ADICIONAL: ${additionalContext}` : ''}

RESPONDA ESTRITAMENTE em JSON no formato:
{
  "isValid": true/false,
  "confidence": 0.0 a 1.0,
  "rawText": "transcrição do texto visível na imagem",
  "compounds": [
    {
      "name": "nome do composto",
      "concentration": "concentração (ex: 5%, 10mg/ml)",
      "quantity": "quantidade (ex: 30, 100)",
      "unit": "unidade (ex: ml, g, cápsulas, unidades)",
      "notes": "observações adicionais"
    }
  ],
  "invalidReason": "motivo se inválida, null se válida",
  "suggestions": ["sugestões se receita inválida"]
}`;

      const result = await model.generateContent([
        { text: prompt },
        {
          inlineData: {
            mimeType,
            data: imageData,
          },
        },
      ]);

      const responseText = result.response.text();
      visionLogger.info({ imagePath, responseLength: responseText.length }, 'Vision analysis completed');

      let parsed: any;
      try {
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        if (jsonMatch) {
          parsed = JSON.parse(jsonMatch[0]);
        } else {
          parsed = JSON.parse(responseText);
        }
      } catch {
        visionLogger.warn({ responseText: responseText.substring(0, 500) }, 'Failed to parse vision response as JSON');
        return {
          isValid: false,
          confidence: 0,
          compounds: [],
          rawText: responseText,
          invalidReason: 'Não foi possível analisar a imagem. Tente enviar uma foto mais clara.',
        };
      }

      return {
        isValid: parsed.isValid === true,
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0,
        compounds: Array.isArray(parsed.compounds) ? parsed.compounds.map((c: any) => ({
          name: c.name || '',
          concentration: c.concentration || '',
          quantity: c.quantity || '',
          unit: c.unit || '',
          notes: c.notes || undefined,
        })) : [],
        rawText: parsed.rawText || '',
        invalidReason: parsed.invalidReason || undefined,
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : undefined,
      };
    } catch (error: any) {
      visionLogger.error({ imagePath, error: error.message }, 'Vision analysis failed');
      throw error;
    }
  }

  async analyzeText(
    text: string,
    apiKey?: string
  ): Promise<RecipeValidationResult> {
    try {
      const client = this.getClient(apiKey);
      const model = client.getGenerativeModel({
        model: 'gemini-2.5-flash',
        generationConfig: { responseMimeType: 'application/json' },
      });

      const prompt = `Você é um farmacêutico especialista em análise de fórmulas magistrais.

O cliente enviou a seguinte fórmula por texto:
"${text}"

TAREFAS:
1. Determine se é uma fórmula válida de manipulação farmacêutica
2. Extraia todos os compostos/ingredientes com concentrações e quantidades
3. Se inválida, explique o motivo

RESPONDA em JSON:
{
  "isValid": true/false,
  "confidence": 0.0 a 1.0,
  "rawText": "${text}",
  "compounds": [
    {
      "name": "nome do composto",
      "concentration": "concentração",
      "quantity": "quantidade",
      "unit": "unidade",
      "notes": "observações"
    }
  ],
  "invalidReason": "motivo se inválida",
  "suggestions": ["sugestões"]
}`;

      const result = await model.generateContent(prompt);
      const responseText = result.response.text();

      let parsed: any;
      try {
        const jsonMatch = responseText.match(/\{[\s\S]*\}/);
        parsed = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(responseText);
      } catch {
        return {
          isValid: false,
          confidence: 0,
          compounds: [],
          rawText: text,
          invalidReason: 'Não foi possível interpretar a fórmula. Verifique o formato.',
        };
      }

      return {
        isValid: parsed.isValid === true,
        confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0,
        compounds: Array.isArray(parsed.compounds) ? parsed.compounds.map((c: any) => ({
          name: c.name || '',
          concentration: c.concentration || '',
          quantity: c.quantity || '',
          unit: c.unit || '',
          notes: c.notes || undefined,
        })) : [],
        rawText: parsed.rawText || text,
        invalidReason: parsed.invalidReason || undefined,
        suggestions: Array.isArray(parsed.suggestions) ? parsed.suggestions : undefined,
      };
    } catch (error: any) {
      visionLogger.error({ error: error.message }, 'Text analysis failed');
      throw error;
    }
  }

  async classifyImage(
    imagePath: string,
    apiKey?: string,
  ): Promise<{ isRecipe: boolean; confidence: number; description: string }> {
    try {
      const client = this.getClient(apiKey);
      const model = client.getGenerativeModel({
        model: 'gemini-2.5-flash',
        generationConfig: { responseMimeType: 'application/json' },
      });

      let imageData: string;
      let mimeType: string;

      if (imagePath.startsWith('http')) {
        const response = await fetch(imagePath);
        const buffer = await response.arrayBuffer();
        imageData = Buffer.from(buffer).toString('base64');
        mimeType = response.headers.get('content-type') || 'image/jpeg';
      } else {
        let absolutePath = path.resolve(imagePath);
        if (!fs.existsSync(absolutePath) && imagePath.startsWith('/media/')) {
          absolutePath = path.resolve(__dirname, '../../public', imagePath.slice(1));
        }
        if (!fs.existsSync(absolutePath)) {
          return { isRecipe: false, confidence: 0, description: 'Arquivo não encontrado' };
        }
        const fileBuffer = fs.readFileSync(absolutePath);
        imageData = fileBuffer.toString('base64');
        const ext = path.extname(absolutePath).toLowerCase();
        mimeType = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
      }

      const prompt = `Classifique esta imagem rapidamente. É uma receita médica, prescrição, fórmula farmacêutica ou lista de medicamentos/compostos para manipulação?

RESPONDA em JSON:
{
  "isRecipe": true/false,
  "confidence": 0.0 a 1.0,
  "description": "breve descrição do que a imagem contém (1 frase)"
}`;

      const result = await model.generateContent([
        { text: prompt },
        { inlineData: { mimeType, data: imageData } },
      ]);

      const responseText = result.response.text();
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        visionLogger.info({ imagePath, isRecipe: parsed.isRecipe, confidence: parsed.confidence }, 'Image classified');
        return {
          isRecipe: parsed.isRecipe === true,
          confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0,
          description: parsed.description || '',
        };
      }

      return { isRecipe: false, confidence: 0, description: 'Não foi possível classificar' };
    } catch (error: any) {
      visionLogger.error({ imagePath, error: error.message }, 'Image classification failed');
      return { isRecipe: false, confidence: 0, description: 'Erro na classificação' };
    }
  }

  async classifyRhDocument(
    imagePath: string,
    mimeType?: string,
    apiKey?: string,
  ): Promise<{
    documentType: 'atestado' | 'rg_ctps' | 'documento_assinado' | 'comprovante_pagamento' | 'declaracao' | 'exame_admissional' | 'outro';
    description: string;
    routingSuggestion: string;
    confidence: number;
    requiresHumanReview: boolean;
    extractedText?: string;
  }> {
    let resolvedMimeType: string = mimeType || 'image/jpeg';
    try {
      const client = this.getClient(apiKey);
      const model = client.getGenerativeModel({
        model: 'gemini-2.5-flash',
        generationConfig: { responseMimeType: 'application/json' },
      });

      let imageData: string;

      if (imagePath.startsWith('http')) {
        const response = await fetch(imagePath);
        const buffer = await response.arrayBuffer();
        imageData = Buffer.from(buffer).toString('base64');
        resolvedMimeType = mimeType || response.headers.get('content-type') || 'image/jpeg';
      } else {
        let absolutePath = path.resolve(imagePath);
        if (!fs.existsSync(absolutePath) && imagePath.startsWith('/media/')) {
          absolutePath = path.resolve(__dirname, '../../public', imagePath.slice(1));
        }
        if (!fs.existsSync(absolutePath)) {
          return {
            documentType: 'outro',
            description: 'Arquivo não encontrado',
            routingSuggestion: 'Encaminhar para atendente',
            confidence: 0,
            requiresHumanReview: true,
          };
        }
        const fileBuffer = fs.readFileSync(absolutePath);
        imageData = fileBuffer.toString('base64');
        const ext = path.extname(absolutePath).toLowerCase();
        const mimeMap: Record<string, string> = {
          '.png': 'image/png',
          '.webp': 'image/webp',
          '.jpg': 'image/jpeg',
          '.jpeg': 'image/jpeg',
          '.gif': 'image/gif',
          '.pdf': 'application/pdf',
          '.heic': 'image/heic',
          '.heif': 'image/heif',
        };
        resolvedMimeType = mimeType || mimeMap[ext] || 'image/jpeg';
      }

      const isPdf = resolvedMimeType === 'application/pdf';
      const mediaLabel = isPdf ? 'documento PDF' : 'imagem/documento';
      const prompt = `Você é um especialista em documentos de Recursos Humanos e Departamento Pessoal.

Analise este ${mediaLabel} e classifique o tipo de documento. Leia TODO o conteúdo visível e extraia as informações principais.

TIPOS POSSÍVEIS:
- "atestado": Atestado médico, declaração de comparecimento médico, licença médica
- "rg_ctps": RG, CPF, CTPS, CNH ou outro documento de identidade
- "documento_assinado": Contrato, termo de rescisão, acordo, documento com assinatura
- "comprovante_pagamento": Holerite, contracheque, comprovante de pagamento, recibo
- "declaracao": Declaração de empresa, carta, comunicado formal
- "exame_admissional": ASO (Atestado de Saúde Ocupacional), exame admissional/demissional
- "outro": Qualquer outro tipo de documento ou imagem não classificável

RESPONDA em JSON:
{
  "documentType": "tipo_do_documento",
  "description": "Descrição breve e objetiva do conteúdo do documento (2-3 frases). Inclua dados relevantes visíveis (nome, datas, valores, CID, etc).",
  "routingSuggestion": "Sugestão de setor para encaminhamento (ex: Ponto & Atestado, Folha de Pagamento, Admissão, Rescisão, Geral DP)",
  "confidence": 0.0 a 1.0,
  "requiresHumanReview": true/false,
  "extractedText": "Texto principal extraído do documento (resumo do conteúdo legível)"
}`;

      const result = await model.generateContent([
        { text: prompt },
        { inlineData: { mimeType: resolvedMimeType, data: imageData } },
      ]);

      const responseText = result.response.text();
      const jsonMatch = responseText.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        const validTypes = ['atestado', 'rg_ctps', 'documento_assinado', 'comprovante_pagamento', 'declaracao', 'exame_admissional', 'outro'];
        const docType = validTypes.includes(parsed.documentType) ? parsed.documentType : 'outro';

        visionLogger.info({ imagePath, documentType: docType, confidence: parsed.confidence, hasExtractedText: !!parsed.extractedText }, 'RH document classified');
        return {
          documentType: docType,
          description: parsed.description || '',
          routingSuggestion: parsed.routingSuggestion || 'Encaminhar para atendente',
          confidence: typeof parsed.confidence === 'number' ? parsed.confidence : 0,
          requiresHumanReview: parsed.requiresHumanReview !== false,
          extractedText: parsed.extractedText || undefined,
        };
      }

      return {
        documentType: 'outro',
        description: 'Não foi possível classificar o documento',
        routingSuggestion: 'Encaminhar para atendente',
        confidence: 0,
        requiresHumanReview: true,
      };
    } catch (error: any) {
      visionLogger.error({ imagePath, error: error.message }, 'RH document classification failed');

      if (resolvedMimeType === 'application/pdf' || imagePath.toLowerCase().endsWith('.pdf')) {
        try {
          const pdfText = await this.extractPdfText(imagePath);
          if (pdfText && pdfText.length > 10) {
            visionLogger.info({ imagePath, textLength: pdfText.length }, 'PDF fallback: extracted text directly');
            return {
              documentType: 'outro',
              description: `Documento PDF com conteúdo extraído (${pdfText.length} caracteres)`,
              routingSuggestion: 'Encaminhar para atendente',
              confidence: 0.3,
              requiresHumanReview: true,
              extractedText: pdfText.substring(0, 2000),
            };
          }
        } catch (pdfErr: any) {
          visionLogger.warn({ imagePath, error: pdfErr.message }, 'PDF text extraction fallback also failed');
        }
      }

      return {
        documentType: 'outro',
        description: 'Erro na classificação do documento',
        routingSuggestion: 'Encaminhar para atendente',
        confidence: 0,
        requiresHumanReview: true,
      };
    }
  }

  private async extractPdfText(filePath: string): Promise<string | null> {
    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const pdfParse = require('pdf-parse');
      let absolutePath = path.resolve(filePath);
      if (!fs.existsSync(absolutePath) && filePath.startsWith('/media/')) {
        absolutePath = path.resolve(__dirname, '../../public', filePath.slice(1));
      }
      if (!fs.existsSync(absolutePath)) return null;
      const buffer = fs.readFileSync(absolutePath);
      const data = await pdfParse(buffer);
      return data.text?.trim() || null;
    } catch {
      return null;
    }
  }

  isAvailable(apiKey?: string): boolean {
    return !!(apiKey || process.env.GOOGLE_API_KEY);
  }
}

export const visionService = new VisionService();
