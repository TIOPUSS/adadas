import { Router } from 'express';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validate } from '../middleware/validate.middleware';
import { knowledgeDocCreateSchema, knowledgeSearchSchema } from '../schemas/routes.schema';
import { ragService } from '../services/rag.service';
import { getTenantApiKeys } from '../lib/tenant-keys';
import logger from '../lib/logger';

const router = Router();

router.get('/', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const documents = await ragService.listDocuments(user.tenantId);
        res.json(documents);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/stats', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const stats = await ragService.getStats(user.tenantId);
        res.json(stats);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/', validate({ body: knowledgeDocCreateSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    const { title, content, description, fileType } = req.body;
    if (!title || !content) {
        return res.status(400).json({ error: 'Título e conteúdo são obrigatórios' });
    }
    if (content.length > 500000) {
        return res.status(400).json({ error: 'Conteúdo muito grande. Máximo 500.000 caracteres.' });
    }
    try {
        const document = await ragService.ingestDocument(user.tenantId, title, content, description, fileType || 'text');
        res.json(document);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/:id', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const document = await ragService.getDocument(user.tenantId, req.params.id);
        if (!document) return res.status(404).json({ error: 'Documento não encontrado' });
        res.json(document);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.delete('/:id', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const deleted = await ragService.deleteDocument(user.tenantId, req.params.id);
        if (!deleted) return res.status(404).json({ error: 'Documento não encontrado' });
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/backfill-embeddings', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const keys = await getTenantApiKeys(user.tenantId);
        const apiKey = keys.googleApiKey || process.env.GOOGLE_API_KEY;
        if (!apiKey) {
            return res.status(400).json({ error: 'Google API Key não está configurada. Configure no painel do tenant ou defina a variável de ambiente GOOGLE_API_KEY.' });
        }

        ragService.backfillEmbeddings(user.tenantId).then((result) => {
            logger.info({ tenantId: user!.tenantId, ...result }, 'backfill-embeddings concluído');
        }).catch((err) => {
            logger.error({ tenantId: user!.tenantId, error: err.message }, 'backfill-embeddings falhou');
        });

        res.json({ message: 'Processo de geração de embeddings iniciado em background. Os chunks serão atualizados progressivamente.' });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/search', validate({ body: knowledgeSearchSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    const { query, topK, minScore } = req.body;
    if (!query) return res.status(400).json({ error: 'Query é obrigatório' });
    try {
        const results = await ragService.searchChunks(user.tenantId, query, topK || 5, minScore || 0.1);
        res.json(results);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
