import { prisma } from '../lib/prisma';
import { getTenantApiKeys } from '../lib/tenant-keys';
import logger from '../lib/logger';

const ragLogger = logger.child({ service: 'rag' });

interface ChunkResult {
  id: string;
  content: string;
  chunkIndex: number;
  documentId: string;
  rank: number;
  method?: 'vector' | 'tsvector' | 'rrf';
}

interface ChunkWithEmbedding extends ChunkResult {
  embedding?: number[];
}

interface RAGStats {
  documents: number;
  chunks: number;
  chunksWithEmbedding: number;
  embeddingCoverage: number;
  avgChunkLength: number;
  indexType: string;
  indexParams: { m: number; efConstruction: number };
  documentsByStatus: Record<string, number>;
  topDocuments: { id: string; title: string; chunks: number; hasEmbeddings: boolean }[];
}

const EMBEDDING_MODEL = 'gemini-embedding-001';
const EMBEDDING_DIMENSION = 3072;

async function generateEmbedding(text: string, googleApiKey: string): Promise<number[]> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${EMBEDDING_MODEL}:embedContent?key=${googleApiKey}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: `models/${EMBEDDING_MODEL}`,
      content: { parts: [{ text }] },
    }),
  });

  if (!response.ok) {
    const errorBody = await response.text();
    throw new Error(`Embedding API error (${response.status}): ${errorBody}`);
  }

  const data = await response.json();
  const values: number[] = data?.embedding?.values;

  if (!values || values.length !== EMBEDDING_DIMENSION) {
    throw new Error(`Embedding retornou dimensão inesperada: ${values?.length ?? 0} (esperado: ${EMBEDDING_DIMENSION})`);
  }

  return values;
}

function vectorToSql(vec: number[]): string {
  return `[${vec.join(',')}]`;
}

function cosineSimilarity(a: number[], b: number[]): number {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom === 0 ? 0 : dot / denom;
}

async function resolveGoogleApiKey(tenantId: string): Promise<string | null> {
  const keys = await getTenantApiKeys(tenantId);
  return keys.googleApiKey || process.env.GOOGLE_API_KEY || null;
}

class RAGService {
  private chunkSize = 800;
  private chunkOverlap = 100;
  private rrfK = 60;

  splitIntoChunks(text: string): string[] {
    const cleaned = text.replace(/\r\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (cleaned.length <= this.chunkSize) {
      return [cleaned];
    }

    const paragraphs = cleaned.split(/\n\n+/);
    const chunks: string[] = [];
    let currentChunk = '';

    for (const paragraph of paragraphs) {
      if (paragraph.length > this.chunkSize) {
        if (currentChunk.trim()) {
          chunks.push(currentChunk.trim());
          currentChunk = '';
        }
        const sentences = paragraph.split(/(?<=[.!?])\s+/);
        let sentenceChunk = '';
        for (const sentence of sentences) {
          if ((sentenceChunk + ' ' + sentence).length > this.chunkSize && sentenceChunk.trim()) {
            chunks.push(sentenceChunk.trim());
            const words = sentenceChunk.split(' ');
            sentenceChunk = words.slice(-Math.ceil(this.chunkOverlap / 6)).join(' ') + ' ' + sentence;
          } else {
            sentenceChunk = sentenceChunk ? sentenceChunk + ' ' + sentence : sentence;
          }
        }
        if (sentenceChunk.trim()) {
          currentChunk = sentenceChunk;
        }
      } else if ((currentChunk + '\n\n' + paragraph).length > this.chunkSize && currentChunk.trim()) {
        chunks.push(currentChunk.trim());
        const words = currentChunk.split(' ');
        currentChunk = words.slice(-Math.ceil(this.chunkOverlap / 6)).join(' ') + '\n\n' + paragraph;
      } else {
        currentChunk = currentChunk ? currentChunk + '\n\n' + paragraph : paragraph;
      }
    }

    if (currentChunk.trim()) {
      chunks.push(currentChunk.trim());
    }

    return chunks.filter(c => c.length > 20);
  }

  async ingestDocument(tenantId: string, title: string, content: string, description?: string, fileType: string = 'text'): Promise<any> {
    const chunks = this.splitIntoChunks(content);

    try {
      const result = await prisma.$transaction(async (tx) => {
        const document = await tx.knowledgeDocument.create({
          data: {
            tenantId,
            title,
            description: description || null,
            content,
            fileType,
            status: 'processing',
          },
        });

        if (chunks.length > 0) {
          await tx.knowledgeChunk.createMany({
            data: chunks.map((chunk, i) => ({
              tenantId,
              documentId: document.id,
              content: chunk,
              chunkIndex: i,
            })),
            skipDuplicates: true,
          });
        }

        return tx.knowledgeDocument.update({
          where: { id: document.id },
          data: {
            totalChunks: chunks.length,
            status: 'ready',
          },
        });
      });

      ragLogger.info({ tenantId, documentId: result.id, title, totalChunks: chunks.length }, 'Document ingested successfully');

      this.generateEmbeddingsForDocument(tenantId, result.id).catch((err) => {
        ragLogger.warn({ tenantId, documentId: result.id, error: err.message }, 'Background embedding generation failed');
      });

      return result;
    } catch (error: any) {
      ragLogger.error({ tenantId, title, error: error.message }, 'Document ingestion failed');
      throw error;
    }
  }

  private async generateEmbeddingsForDocument(tenantId: string, documentId: string): Promise<void> {
    const apiKey = await resolveGoogleApiKey(tenantId);
    if (!apiKey) {
      ragLogger.warn({ tenantId, documentId }, 'Sem Google API key — embeddings não gerados');
      return;
    }

    const chunks = await prisma.knowledgeChunk.findMany({
      where: { documentId, tenantId },
      select: { id: true, content: true },
      orderBy: { chunkIndex: 'asc' },
    });

    let generated = 0;
    for (const chunk of chunks) {
      try {
        const embedding = await generateEmbedding(chunk.content, apiKey);
        const vecStr = vectorToSql(embedding);

        await prisma.$executeRawUnsafe(
          `UPDATE knowledge_chunks SET embedding = $1::vector WHERE id = $2`,
          vecStr, chunk.id,
        );
        generated++;
      } catch (err: any) {
        ragLogger.warn({ chunkId: chunk.id, error: err.message }, 'Falha ao gerar embedding para chunk');
      }
    }

    ragLogger.info({ tenantId, documentId, generated, total: chunks.length }, 'Embeddings gerados para documento');
  }

  async searchChunks(tenantId: string, query: string, topK: number = 5, minScore: number = 0.1): Promise<ChunkResult[]> {
    const apiKey = await resolveGoogleApiKey(tenantId);
    const fetchK = topK * 3;

    let vectorResults: ChunkWithEmbedding[] = [];
    let tsResults: ChunkResult[] = [];
    let queryEmbedding: number[] | null = null;

    if (apiKey) {
      try {
        const hasEmbeddings: any[] = await prisma.$queryRaw`
          SELECT 1 FROM knowledge_chunks
          WHERE "tenantId" = ${tenantId} AND embedding IS NOT NULL
          LIMIT 1
        `;

        if (hasEmbeddings.length > 0) {
          queryEmbedding = await generateEmbedding(query, apiKey);
          vectorResults = await this.searchByVector(tenantId, queryEmbedding, fetchK);
        }
      } catch (err: any) {
        ragLogger.warn({ tenantId, error: err.message }, 'Busca vetorial falhou');
      }
    }

    tsResults = await this.searchByTsVector(tenantId, query, fetchK, 0.01);

    let merged: ChunkResult[];

    if (vectorResults.length > 0 && tsResults.length > 0) {
      merged = this.reciprocalRankFusion(vectorResults, tsResults, topK * 2);
      ragLogger.info({ tenantId, method: 'rrf', vectorHits: vectorResults.length, tsHits: tsResults.length, merged: merged.length }, 'RRF fusion executada');
    } else if (vectorResults.length > 0) {
      merged = vectorResults;
      ragLogger.info({ tenantId, method: 'vector', results: merged.length }, 'Busca semântica (sem tsvector hits)');
    } else if (tsResults.length > 0) {
      merged = tsResults;
      ragLogger.info({ tenantId, method: 'tsvector', results: merged.length }, 'Busca tsvector (sem vector hits)');
    } else {
      return [];
    }

    let diverseResults: ChunkResult[];
    if (queryEmbedding && vectorResults.length > 0) {
      diverseResults = this.mmrRerank(merged, vectorResults, queryEmbedding, topK, 0.7);
      ragLogger.info({ tenantId, method: 'mmr', input: merged.length, output: diverseResults.length }, 'MMR reranking aplicado');
    } else {
      diverseResults = merged.slice(0, topK);
    }

    const withParent = await this.attachParentContext(tenantId, diverseResults);

    return withParent;
  }

  private reciprocalRankFusion(vectorResults: ChunkResult[], tsResults: ChunkResult[], limit: number): ChunkResult[] {
    const scoreMap = new Map<string, { score: number; chunk: ChunkResult }>();
    const k = this.rrfK;

    vectorResults.forEach((chunk, rank) => {
      const rrfScore = 1 / (k + rank + 1);
      scoreMap.set(chunk.id, { score: rrfScore, chunk: { ...chunk, method: 'rrf' } });
    });

    tsResults.forEach((chunk, rank) => {
      const rrfScore = 1 / (k + rank + 1);
      const existing = scoreMap.get(chunk.id);
      if (existing) {
        existing.score += rrfScore;
      } else {
        scoreMap.set(chunk.id, { score: rrfScore, chunk: { ...chunk, method: 'rrf' } });
      }
    });

    return Array.from(scoreMap.values())
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map(entry => ({ ...entry.chunk, rank: entry.score }));
  }

  private mmrRerank(
    candidates: ChunkResult[],
    vectorResults: ChunkWithEmbedding[],
    queryEmbedding: number[],
    topK: number,
    lambda: number = 0.7,
  ): ChunkResult[] {
    const embeddingMap = new Map<string, number[]>();
    vectorResults.forEach(r => {
      if (r.embedding) embeddingMap.set(r.id, r.embedding);
    });

    const candidatesWithEmb = candidates.filter(c => embeddingMap.has(c.id));
    const candidatesWithoutEmb = candidates.filter(c => !embeddingMap.has(c.id));

    if (candidatesWithEmb.length === 0) {
      return candidates.slice(0, topK);
    }

    const selected: ChunkResult[] = [];
    const remaining = [...candidatesWithEmb];

    while (selected.length < topK && remaining.length > 0) {
      let bestIdx = 0;
      let bestScore = -Infinity;

      for (let i = 0; i < remaining.length; i++) {
        const candidate = remaining[i];
        const candEmb = embeddingMap.get(candidate.id)!;

        const relevance = cosineSimilarity(queryEmbedding, candEmb);

        let maxSimilarity = 0;
        for (const sel of selected) {
          const selEmb = embeddingMap.get(sel.id);
          if (selEmb) {
            const sim = cosineSimilarity(candEmb, selEmb);
            if (sim > maxSimilarity) maxSimilarity = sim;
          }
        }

        const mmrScore = lambda * relevance - (1 - lambda) * maxSimilarity;

        if (mmrScore > bestScore) {
          bestScore = mmrScore;
          bestIdx = i;
        }
      }

      selected.push(remaining[bestIdx]);
      remaining.splice(bestIdx, 1);
    }

    const slotsLeft = topK - selected.length;
    if (slotsLeft > 0 && candidatesWithoutEmb.length > 0) {
      selected.push(...candidatesWithoutEmb.slice(0, slotsLeft));
    }

    return selected;
  }

  private async attachParentContext(tenantId: string, chunks: ChunkResult[]): Promise<ChunkResult[]> {
    if (chunks.length === 0) return chunks;

    const docChunkPairs = chunks.map(c => ({ documentId: c.documentId, chunkIndex: c.chunkIndex }));
    const adjacentIndices: Set<string> = new Set();
    const existingIds = new Set(chunks.map(c => `${c.documentId}:${c.chunkIndex}`));

    for (const pair of docChunkPairs) {
      const prevKey = `${pair.documentId}:${pair.chunkIndex - 1}`;
      const nextKey = `${pair.documentId}:${pair.chunkIndex + 1}`;
      if (pair.chunkIndex > 0 && !existingIds.has(prevKey)) adjacentIndices.add(prevKey);
      if (!existingIds.has(nextKey)) adjacentIndices.add(nextKey);
    }

    if (adjacentIndices.size === 0) return chunks;

    const conditions = Array.from(adjacentIndices).map(key => {
      const [docId, idx] = key.split(':');
      return { documentId: docId, chunkIndex: parseInt(idx) };
    });

    const orConditions = conditions.map(c => ({
      documentId: c.documentId,
      chunkIndex: c.chunkIndex,
      tenantId,
    }));

    try {
      const adjacentChunks = await prisma.knowledgeChunk.findMany({
        where: { OR: orConditions },
        select: { id: true, content: true, chunkIndex: true, documentId: true },
      });

      const adjacentMap = new Map<string, string>();
      for (const adj of adjacentChunks) {
        adjacentMap.set(`${adj.documentId}:${adj.chunkIndex}`, adj.content);
      }

      return chunks.map(chunk => {
        const prevContent = adjacentMap.get(`${chunk.documentId}:${chunk.chunkIndex - 1}`);
        const nextContent = adjacentMap.get(`${chunk.documentId}:${chunk.chunkIndex + 1}`);

        let enriched = chunk.content;
        if (prevContent) {
          const tail = prevContent.slice(-200).trim();
          if (tail) enriched = `...${tail}\n\n${enriched}`;
        }
        if (nextContent) {
          const head = nextContent.slice(0, 200).trim();
          if (head) enriched = `${enriched}\n\n${head}...`;
        }

        return { ...chunk, content: enriched };
      });
    } catch (err: any) {
      ragLogger.warn({ error: err.message }, 'Parent context attachment failed, returning original chunks');
      return chunks;
    }
  }

  private async searchByVector(tenantId: string, queryEmbedding: number[], topK: number): Promise<ChunkWithEmbedding[]> {
    const vecStr = vectorToSql(queryEmbedding);

    const results: any[] = await prisma.$queryRawUnsafe(`
      SELECT
        kc.id,
        kc.content,
        kc."chunkIndex" AS "chunkIndex",
        kc."documentId" AS "documentId",
        1 - (kc.embedding <=> $1::vector) AS rank,
        kc.embedding::text AS embedding_text
      FROM knowledge_chunks kc
      INNER JOIN knowledge_documents kd ON kd.id = kc."documentId"
      WHERE kc."tenantId" = $2
        AND kd.status = 'ready'
        AND kc.embedding IS NOT NULL
      ORDER BY kc.embedding <=> $1::vector
      LIMIT $3
    `, vecStr, tenantId, topK);

    return results
      .filter((r: any) => Number(r.rank) >= 0.25)
      .map((r: any) => {
        let embedding: number[] | undefined;
        try {
          if (r.embedding_text) {
            const cleaned = r.embedding_text.replace(/[\[\]]/g, '');
            embedding = cleaned.split(',').map(Number);
          }
        } catch { /* ignore */ }

        return {
          id: r.id,
          content: r.content,
          chunkIndex: Number(r.chunkIndex),
          documentId: r.documentId,
          rank: Number(r.rank),
          method: 'vector' as const,
          embedding,
        };
      });
  }

  private async searchByTsVector(tenantId: string, query: string, topK: number, minScore: number): Promise<ChunkResult[]> {
    try {
      const tsQuery = this.buildTsQuery(query);
      if (!tsQuery) {
        return [];
      }

      const results: any[] = await prisma.$queryRaw`
        SELECT
          kc.id,
          kc.content,
          kc."chunkIndex" as "chunkIndex",
          kc."documentId" as "documentId",
          ts_rank_cd(kc.search_vector, to_tsquery('portuguese', ${tsQuery}), 32) as rank
        FROM knowledge_chunks kc
        INNER JOIN knowledge_documents kd ON kd.id = kc."documentId"
        WHERE kc."tenantId" = ${tenantId}
          AND kd.status = 'ready'
          AND kc.search_vector @@ to_tsquery('portuguese', ${tsQuery})
        ORDER BY rank DESC
        LIMIT ${topK}
      `;

      return results
        .filter((r: any) => Number(r.rank) >= minScore)
        .map((r: any) => ({
          id: r.id,
          content: r.content,
          chunkIndex: Number(r.chunkIndex),
          documentId: r.documentId,
          rank: Number(r.rank),
          method: 'tsvector' as const,
        }));
    } catch (error: any) {
      ragLogger.error({ tenantId, query, error: error.message }, 'Search chunks (tsvector) failed');
      return [];
    }
  }

  private buildTsQuery(query: string): string {
    const words = query
      .toLowerCase()
      .replace(/[^\w\sáéíóúãõâêîôûàèìòùç]/gi, '')
      .split(/\s+/)
      .filter(w => w.length > 2);

    if (words.length === 0) return '';

    return words.join(' | ');
  }

  async buildRAGContext(tenantId: string, userMessage: string, topK: number = 5, minScore: number = 0.1): Promise<string | null> {
    const chunks = await this.searchChunks(tenantId, userMessage, topK, minScore);

    if (chunks.length === 0) {
      return null;
    }

    const context = chunks.map((chunk, index) => {
      const methodTag = chunk.method ? ` [${chunk.method}]` : '';
      return `[Trecho ${index + 1}]${methodTag} (relevância: ${chunk.rank.toFixed(3)})\n${chunk.content}`;
    }).join('\n\n---\n\n');

    ragLogger.info({ tenantId, query: userMessage.substring(0, 100), chunksFound: chunks.length }, 'RAG context built');
    return context;
  }

  async backfillEmbeddings(tenantId: string): Promise<{ processed: number; generated: number; failed: number }> {
    const apiKey = await resolveGoogleApiKey(tenantId);
    if (!apiKey) {
      ragLogger.warn({ tenantId }, 'backfillEmbeddings: sem Google API key');
      return { processed: 0, generated: 0, failed: 0 };
    }

    let totalProcessed = 0;
    let totalGenerated = 0;
    let totalFailed = 0;
    const batchSize = 100;

    while (true) {
      const chunks: any[] = await prisma.$queryRaw`
        SELECT id, content
        FROM knowledge_chunks
        WHERE "tenantId" = ${tenantId} AND embedding IS NULL
        ORDER BY "chunkIndex"
        LIMIT ${batchSize}
      `;

      if (chunks.length === 0) break;

      for (const chunk of chunks) {
        totalProcessed++;
        try {
          const embedding = await generateEmbedding(chunk.content, apiKey);
          const vecStr = vectorToSql(embedding);
          await prisma.$executeRawUnsafe(
            `UPDATE knowledge_chunks SET embedding = $1::vector WHERE id = $2`,
            vecStr, chunk.id,
          );
          totalGenerated++;
        } catch (err: any) {
          totalFailed++;
          ragLogger.warn({ chunkId: chunk.id, error: err.message }, 'backfill: falha ao gerar embedding');
        }
      }

      ragLogger.info({ tenantId, batch: totalProcessed }, 'backfill: lote processado');
    }

    ragLogger.info({ tenantId, totalProcessed, totalGenerated, totalFailed }, 'backfillEmbeddings concluído');
    return { processed: totalProcessed, generated: totalGenerated, failed: totalFailed };
  }

  async deleteDocument(tenantId: string, documentId: string): Promise<boolean> {
    const doc = await prisma.knowledgeDocument.findFirst({
      where: { id: documentId, tenantId },
    });

    if (!doc) return false;

    await prisma.knowledgeDocument.delete({
      where: { id: documentId },
    });

    ragLogger.info({ tenantId, documentId, title: doc.title }, 'Document deleted');
    return true;
  }

  async listDocuments(tenantId: string) {
    return prisma.knowledgeDocument.findMany({
      where: { tenantId },
      select: {
        id: true,
        title: true,
        description: true,
        fileType: true,
        totalChunks: true,
        status: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getDocument(tenantId: string, documentId: string) {
    return prisma.knowledgeDocument.findFirst({
      where: { id: documentId, tenantId },
      include: {
        chunks: {
          orderBy: { chunkIndex: 'asc' },
          select: { id: true, content: true, chunkIndex: true },
        },
      },
    });
  }

  async getStats(tenantId: string): Promise<RAGStats> {
    const [docCount, chunkCount, embeddedCount, avgLenResult, statusGroups, topDocs, indexInfo] = await Promise.all([
      prisma.knowledgeDocument.count({ where: { tenantId, status: 'ready' } }),
      prisma.knowledgeChunk.count({ where: { tenantId } }),
      prisma.$queryRaw<[{ count: bigint }]>`
        SELECT COUNT(*) as count FROM knowledge_chunks
        WHERE "tenantId" = ${tenantId} AND embedding IS NOT NULL
      `,
      prisma.$queryRaw<[{ avg_len: number }]>`
        SELECT COALESCE(AVG(LENGTH(content)), 0) as avg_len FROM knowledge_chunks
        WHERE "tenantId" = ${tenantId}
      `,
      prisma.knowledgeDocument.groupBy({
        by: ['status'],
        _count: true,
        where: { tenantId },
      }),
      prisma.$queryRaw<any[]>`
        SELECT
          kd.id,
          kd.title,
          kd."totalChunks" as chunks,
          (SELECT COUNT(*) FROM knowledge_chunks kc WHERE kc."documentId" = kd.id AND kc.embedding IS NOT NULL) > 0 as "hasEmbeddings"
        FROM knowledge_documents kd
        WHERE kd."tenantId" = ${tenantId} AND kd.status = 'ready'
        ORDER BY kd."createdAt" DESC
        LIMIT 10
      `,
      prisma.$queryRaw<any[]>`
        SELECT
          am.amname as index_type,
          array_to_string(ix.indoption::int[], ',') as options
        FROM pg_indexes pi
        JOIN pg_class c ON c.relname = pi.indexname
        JOIN pg_am am ON am.oid = c.relam
        JOIN pg_index ix ON ix.indexrelid = c.oid
        WHERE pi.indexname = 'idx_knowledge_chunks_embedding'
        LIMIT 1
      `,
    ]);

    const embCount = Number(embeddedCount[0]?.count || 0);
    const documentsByStatus: Record<string, number> = {};
    statusGroups.forEach((g: any) => { documentsByStatus[g.status] = g._count; });

    return {
      documents: docCount,
      chunks: chunkCount,
      chunksWithEmbedding: embCount,
      embeddingCoverage: chunkCount > 0 ? Math.round((embCount / chunkCount) * 100) : 0,
      avgChunkLength: Math.round(Number(avgLenResult[0]?.avg_len || 0)),
      indexType: indexInfo[0]?.index_type || 'hnsw',
      indexParams: { m: 16, efConstruction: 64 },
      documentsByStatus,
      topDocuments: topDocs.map((d: any) => ({
        id: d.id,
        title: d.title,
        chunks: Number(d.chunks),
        hasEmbeddings: Boolean(d.hasEmbeddings),
      })),
    };
  }
}

export const ragService = new RAGService();
