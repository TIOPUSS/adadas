import { Router } from 'express';
import { randomUUID } from 'crypto';
import { prisma } from '../lib/prisma';
import { AuthRequest } from '../middleware/auth.middleware';
import { sanitizeErrorMessage } from '../middleware/error.middleware';
import { validate } from '../middleware/validate.middleware';
import { getLLMProvider, LLMProviderType } from '../services/llm';
import { aiGenerateFlowSchema } from '../schemas/routes.schema';
import { TELOS_TENANT_ID } from '../services/telos-triage.service';
import { decryptIfNeeded } from '../lib/crypto';
import logger from '../lib/logger';
import { getDescendantNodeIds, getSubordinateIds, getVisibleUserIdsFromHierarchy, getVisibleDeptIdsFromHierarchy, getVisibleDepartmentIds } from '../lib/hierarchy-cache';
import { addUserToDepartment, setUserDepartments } from '../lib/user-departments';

const router = Router();

router.get('/graph', async (req: AuthRequest, res) => {
    const user = req.user;
    try {
        const config = await prisma.hierarchyConfig.findFirst({
            where: { name: 'flow', tenantId: req.user!.tenantId },
            orderBy: { updatedAt: 'desc' }
        });

        if (!config) {
            return res.json({ nodes: [], edges: [], botConfigs: {}, triageConfigs: {}, userRole: user?.role || 'ADMIN' });
        }

        const flowData = JSON.parse(config.graphData);
        const { nodes, edges, botConfigs, triageConfigs } = flowData;

        if (!user || user.role === 'ADMIN') {
            return res.json({ ...flowData, userRole: user?.role || 'ADMIN' });
        }

        const myHNode = await prisma.hierarchyNode.findFirst({
            where: { userId: user.id, tenantId: user.tenantId }
        });

        if (!myHNode) {
            return res.json({ nodes: [], edges: [], botConfigs: {}, triageConfigs: {}, userRole: user.role });
        }

        const descendantIds = await getDescendantNodeIds(myHNode.id, user.tenantId);
        const visibleHNodeIds = [myHNode.id, ...descendantIds];

        const visibleHNodes = await prisma.hierarchyNode.findMany({
            where: { id: { in: visibleHNodeIds }, tenantId: user.tenantId },
            select: { flowNodeId: true }
        });

        const visibleFlowNodeIds = new Set<string>();
        for (const hn of visibleHNodes) {
            if (hn.flowNodeId) visibleFlowNodeIds.add(hn.flowNodeId);
        }

        if (visibleFlowNodeIds.size === 0) {
            return res.json({ nodes: [], edges: [], botConfigs: {}, triageConfigs: {}, userRole: user.role });
        }

        const myFlowNodeId = myHNode.flowNodeId;
        const ancestorFlowIds = new Set<string>();
        if (myFlowNodeId) {
            const findAncestors = (nodeId: string) => {
                const parentEdges = edges.filter((e: any) => e.target === nodeId);
                for (const pe of parentEdges) {
                    ancestorFlowIds.add(pe.source);
                    findAncestors(pe.source);
                }
            };
            findAncestors(myFlowNodeId);
        }

        const allVisibleIds = new Set([...visibleFlowNodeIds, ...ancestorFlowIds]);

        const filteredNodes = nodes.filter((n: any) => allVisibleIds.has(n.id));
        const filteredEdges = edges.filter((e: any) =>
            allVisibleIds.has(e.source) && allVisibleIds.has(e.target)
        );

        const filteredBotConfigs: Record<string, any> = {};
        for (const [k, v] of Object.entries(botConfigs || {})) {
            if (allVisibleIds.has(k)) filteredBotConfigs[k] = v;
        }
        const filteredTriageConfigs: Record<string, any> = {};
        for (const [k, v] of Object.entries(triageConfigs || {})) {
            if (allVisibleIds.has(k)) filteredTriageConfigs[k] = v;
        }

        res.json({
            nodes: filteredNodes,
            edges: filteredEdges,
            botConfigs: filteredBotConfigs,
            triageConfigs: filteredTriageConfigs,
            userRole: user.role,
            myNodeId: myFlowNodeId,
        });
    } catch (error: any) {
        logger.error({ err: error }, 'Error loading flow graph');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/graph', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });

    const { nodes, edges, botConfigs, triageConfigs } = req.body;
    try {
        const graphData = JSON.stringify({ nodes, edges, botConfigs: botConfigs || {}, triageConfigs: triageConfigs || {} });

        const existingConfig = await prisma.hierarchyConfig.findFirst({ where: { name: 'flow', tenantId: user.tenantId } });
        if (existingConfig) {
            await prisma.hierarchyConfig.update({
                where: { id: existingConfig.id },
                data: { graphData }
            });
        } else {
            await prisma.hierarchyConfig.create({
                data: { name: 'flow', graphData, tenantId: user.tenantId }
            });
        }

        const orgNodes = (nodes || []).filter((n: any) =>
            ['department', 'manager', 'agent'].includes(n.type)
        );

        const parentMap: Record<string, string | null> = {};
        for (const edge of (edges || [])) {
            parentMap[edge.target] = edge.source;
        }

        await prisma.hierarchyNode.deleteMany({ where: { tenantId: user.tenantId } });

        const createdHNodes: Record<string, string> = {};

        for (const n of orgNodes) {
            let departmentId: string | null = null;
            if (n.type === 'department' && n.data?.label) {
                const dept = await prisma.department.findFirst({
                    where: { name: n.data.label, tenantId: user.tenantId }
                });
                if (dept) departmentId = dept.id;
                else {
                    const newDept = await prisma.department.create({
                        data: { name: n.data.label, color: n.data?.color || 'blue', tenantId: user.tenantId }
                    });
                    departmentId = newDept.id;
                }
            }

            let userId: string | null = null;
            if ((n.type === 'manager' || n.type === 'agent') && n.data?.userId) {
                userId = n.data.userId;
            }

            const hNode = await prisma.hierarchyNode.create({
                data: {
                    type: n.type,
                    label: n.data?.label || n.type,
                    color: n.data?.color || 'blue',
                    status: n.data?.status || 'online',
                    flowNodeId: n.id,
                    positionX: n.position?.x || 0,
                    positionY: n.position?.y || 0,
                    userId,
                    departmentId,
                    tenantId: user.tenantId,
                }
            });
            createdHNodes[n.id] = hNode.id;
        }

        for (const n of orgNodes) {
            const parentFlowId = parentMap[n.id];
            if (parentFlowId && createdHNodes[parentFlowId]) {
                await prisma.hierarchyNode.update({
                    where: { id: createdHNodes[n.id] },
                    data: { parentId: createdHNodes[parentFlowId] }
                });
            }
        }

        const userDeptMap: Record<string, string[]> = {};

        for (const n of orgNodes) {
            if ((n.type === 'manager' || n.type === 'agent') && n.data?.userId) {
                let closestDeptId: string | null = null;
                let current = n.id;
                while (current) {
                    const parentFlowId = parentMap[current];
                    if (!parentFlowId) break;
                    const parentNode = (nodes || []).find((pn: any) => pn.id === parentFlowId);
                    if (parentNode?.type === 'department' && parentNode.data?.label) {
                        const dept = await prisma.department.findFirst({
                            where: { name: parentNode.data.label, tenantId: user.tenantId }
                        });
                        if (dept) { closestDeptId = dept.id; break; }
                    }
                    current = parentFlowId;
                }

                if (closestDeptId) {
                    const uid = n.data.userId;
                    if (!userDeptMap[uid]) userDeptMap[uid] = [];
                    if (!userDeptMap[uid].includes(closestDeptId)) {
                        userDeptMap[uid].push(closestDeptId);
                    }
                }
            }
        }

        for (const [uid, deptIds] of Object.entries(userDeptMap)) {
            const primaryDeptId = deptIds[0];
            const userNode = orgNodes.find((n: any) => n.data?.userId === uid);
            const userRole = userNode?.type === 'manager' ? 'SUPERVISOR' : 'ANALYST';

            await (prisma.user as any).update({
                where: { id: uid },
                data: {
                    departmentId: primaryDeptId,
                    role: userRole,
                }
            }).catch((err: any) => { logger.warn({ err, userId: uid }, 'Failed to update user role/dept during flow save'); });

            await setUserDepartments(uid, deptIds, primaryDeptId).catch((err: any) => { logger.warn({ err, userId: uid, deptIds }, 'Failed to sync user departments during flow save'); });
        }

        res.json({ success: true });
    } catch (error: any) {
        logger.error({ err: error }, 'Error saving flow graph');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/subordinates', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        const myHNode = await prisma.hierarchyNode.findFirst({
            where: { userId: user.id, tenantId: user.tenantId }
        });

        if (!myHNode) return res.json({ agents: [], departments: [] });

        const descendantIds = await getDescendantNodeIds(myHNode.id, user.tenantId);
        const allIds = [myHNode.id, ...descendantIds];

        const hNodes = await prisma.hierarchyNode.findMany({
            where: { id: { in: allIds }, tenantId: user.tenantId }
        });

        const userIds = hNodes.filter((n: any) => n.userId && n.userId !== user.id).map((n: any) => n.userId);
        const deptIds = hNodes.filter((n: any) => n.departmentId).map((n: any) => n.departmentId);

        const agents = userIds.length > 0
            ? await (prisma.user as any).findMany({
                where: { id: { in: userIds }, tenantId: user.tenantId },
                include: { department: true, position: true, _count: { select: { assignedContacts: true } } }
            })
            : [];

        const departments = deptIds.length > 0
            ? await prisma.department.findMany({
                where: { id: { in: [...new Set(deptIds)] } }
            })
            : [];

        res.json({ agents, departments });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/my-chats', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });

    try {
        let where: any = { tenantId: user.tenantId };

        if (user.role === 'AGENT') {
            where.assignedUserId = user.id;
        } else if (user.role === 'MANAGER') {
            const subIds = await getSubordinateIds(user.id, user.tenantId);
            const visibleUserIds = [user.id, ...subIds];
            const visibleDeptIds = await getVisibleDepartmentIds(user.id, user.tenantId);
            where.OR = [
                { assignedUserId: { in: visibleUserIds } },
                ...(visibleDeptIds.length > 0 ? [{ departmentId: { in: visibleDeptIds } }] : []),
                { assignedUserId: null, departmentId: null },
            ];
        }

        const contacts = await (prisma.contact as any).findMany({
            where,
            orderBy: { lastMessageAt: 'desc' },
            take: 50,
            include: {
                department: true,
                assignedUser: { select: { id: true, name: true, role: true } }
            }
        });

        res.json(contacts);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.patch('/assign', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user) return res.status(401).json({ error: 'Unauthorized' });
    if (user.role === 'AGENT') return res.status(403).json({ error: 'Agentes não podem redistribuir' });

    const { contactId, assignedUserId, departmentId } = req.body;
    try {
        const visibleUserIds = await getVisibleUserIdsFromHierarchy(user.id, user.tenantId);
        const visibleDeptIds = await getVisibleDeptIdsFromHierarchy(user.id, user.tenantId);

        if (assignedUserId && !visibleUserIds.includes(assignedUserId)) {
            return res.status(403).json({ error: 'Não pode atribuir a usuário fora da sua hierarquia' });
        }
        if (departmentId && !visibleDeptIds.includes(departmentId)) {
            return res.status(403).json({ error: 'Não pode atribuir a departamento fora da sua hierarquia' });
        }

        const contactExists = await prisma.contact.findFirst({ where: { id: contactId, tenantId: user.tenantId } });
        if (!contactExists) return res.status(404).json({ error: 'Contact not found' });

        const updated = await prisma.contact.update({
            where: { id: contactId },
            data: {
                ...(assignedUserId !== undefined && { assignedUserId }),
                ...(departmentId !== undefined && { departmentId }),
            },
            include: { department: true, assignedUser: { select: { id: true, name: true } } }
        });

        res.json(updated);
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.get('/agent-config', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const config = await prisma.hierarchyConfig.findFirst({
            where: { name: 'agent-config', tenantId: req.user!.tenantId },
            orderBy: { updatedAt: 'desc' }
        });
        if (!config) return res.json(null);
        try {
            res.json(JSON.parse(config.graphData));
        } catch {
            res.json(null);
        }
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

router.post('/agent-config', async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') return res.status(403).json({ error: 'Admin only' });
    try {
        const existing = await prisma.hierarchyConfig.findFirst({ where: { name: 'agent-config', tenantId: user.tenantId } });
        const graphData = JSON.stringify(req.body);
        if (existing) {
            await prisma.hierarchyConfig.update({
                where: { id: existing.id },
                data: { graphData }
            });
        } else {
            await prisma.hierarchyConfig.create({
                data: { name: 'agent-config', graphData, tenantId: user.tenantId }
            });
        }
        res.json({ success: true });
    } catch (error: any) {
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

function generateTelosFlow(botConfig: any, intentRules: any[], departments: any[], tenantGoogleKey?: string | null) {
    const nodes: any[] = [];
    const edges: any[] = [];
    const cx = 800;
    let y = 0;

    const n = (id: string, x: number, yPos: number, nodeType: string, label: string, subtitle: string, icon: string, color: string, extra?: Record<string, any>) => {
        nodes.push({ id, type: 'flowNode', position: { x, y: yPos }, data: { nodeType, label, subtitle, icon, color, ...extra } });
    };
    let edgeCounter = 0;
    const e = (source: string, target: string, label?: string, extra?: Record<string, any>) => {
        edgeCounter++;
        edges.push({ id: `e-${edgeCounter}-${source}-${target}`, source, target, type: 'smoothstep', animated: true, ...(label && { label }), ...extra });
    };

    n('entry', cx, y, 'trigger', 'Mensagem WhatsApp (Meta API)', 'Texto, imagem, documento, audio ou botao interativo', 'MessageSquare', 'emerald', {
        config: { description: 'Ponto de entrada: qualquer mensagem recebida pelo WhatsApp Business API (Meta). Suporta texto, imagem, documento, audio (transcricao automatica via Whisper), stickers, contatos e localizacao.' },
    });

    y += 120;
    n('typing', cx, y, 'timer', 'Digitando...', '1,2s - 4s proporcional ao texto', 'Timer', 'slate', { active: true, config: { description: 'Indicador "digitando..." antes de cada resposta. Tempo proporcional ao tamanho da mensagem. Simula comportamento humano.' } });
    e('entry', 'typing');

    const audioX = cx + 500;
    n('audio-transcribe', audioX, y, 'condition', 'Transcricao de Audio', 'Groq Whisper (primary) + OpenAI (fallback)', 'MessageSquare', 'violet', {
        active: true,
        config: { description: 'Audios recebidos sao automaticamente transcritos via Groq Whisper (whisper-large-v3). Se falhar, usa OpenAI Whisper como fallback. O texto transcrito substitui o marcador [audioMessage] e segue o fluxo normal de triagem.' },
    });
    e('entry', 'audio-transcribe', 'Audio', { style: { stroke: '#8b5cf6' } });
    e('audio-transcribe', 'typing', 'Texto transcrito');

    y += 130;
    n('first-contact-check', cx, y, 'condition', 'Primeiro Contato?', 'conversationState === IDLE', 'GitBranch', 'amber', {
        config: { description: 'Verifica se e a primeira interacao do colaborador (estado IDLE ou sem estado). Se sim, envia os botoes Femsa. Se nao, segue no estado atual da conversa.' },
    });
    e('typing', 'first-contact-check');

    y += 150;
    n('femsa-buttons', cx, y, 'buttons', 'Selecao de Empresa', '2 botoes interativos Meta API', 'MousePointerClick', 'blue', {
        active: true,
        config: {
            description: 'Envia mensagem interativa via Meta API com 2 botoes:\n- Femsa / Coca-Cola: Atendimento prioritario On-site\n- Outra empresa: Coleta CPF + empresa\n\nFallback para texto numerado se botoes falharem.',
            buttons: [
                { id: 'telos_femsa', text: 'Femsa / Coca-Cola' },
                { id: 'telos_outra', text: 'Outra empresa' },
            ],
        },
    });
    e('first-contact-check', 'femsa-buttons', 'Sim (IDLE)');

    const femsaY = y + 170;
    const branchSpacing = 500;
    const femsaX = cx - branchSpacing / 2;
    const outraX = cx + branchSpacing / 2;

    n('femsa-tag', femsaX, femsaY, 'response', 'Tag: atendimento_femsa', 'Marca contato como Femsa', 'MessageSquare', 'red', {
        config: { description: 'Adiciona tag "atendimento_femsa" ao contato para tracking e priorizacao. Nao passa por CPF nem triagem LLM — vai direto pro time on-site.' },
    });
    e('femsa-buttons', 'femsa-tag', 'Femsa / Coca-Cola', { style: { stroke: '#dc2626' } });

    n('femsa-onsite', femsaX, femsaY + 130, 'department', 'On-site Femsa', 'Equipe dedicada — prioridade maxima', 'Building2', 'red', {
        config: { description: 'Departamento exclusivo para colaboradores Femsa/Coca-Cola/Heineken. Atendimento presencial prioritario com SLA diferenciado. Auto-assign para analista on-site disponivel.' },
    });
    e('femsa-tag', 'femsa-onsite');

    n('femsa-handoff', femsaX, femsaY + 260, 'handoff', 'Analista On-site', 'Auto-assign: analista menos ocupado', 'UserCheck', 'red', {
        config: { description: 'Transferencia imediata para analista on-site. Usa least-recently-active: escolhe o analista online com menos atendimentos recentes.' },
    });
    e('femsa-onsite', 'femsa-handoff');

    n('cpf-collect', outraX, femsaY, 'response', 'Coletar CPF', 'Validacao: 11 digitos numericos', 'FileText', 'indigo', {
        config: { description: 'Solicita CPF do colaborador. Valida formato (11 digitos). Salva no campo Contact.cpf. Rejeita e repede se formato invalido. Aceita com ou sem pontuacao (123.456.789-00 ou 12345678900).' },
    });
    e('femsa-buttons', 'cpf-collect', 'Outra empresa', { style: { stroke: '#4f46e5' } });

    n('empresa-collect', outraX, femsaY + 130, 'response', 'Coletar Empresa', 'Nome da empresa do colaborador', 'FileText', 'indigo', {
        config: { description: 'Apos CPF validado, solicita o nome da empresa. Salva em Contact.empresa. Minimo 2 caracteres.' },
    });
    e('cpf-collect', 'empresa-collect');

    const botName = botConfig?.botName || 'Assistente Telos';
    const botEnabled = botConfig?.enabled !== false;
    const ragEnabled = botConfig?.ragEnabled !== false;
    const triageY = femsaY + 310;

    n('telos-bot', cx, triageY, 'ai-bot', botName, botEnabled ? 'Conversacional + LLM + RAG' : 'Desativado', 'Bot', 'violet', {
        active: botEnabled,
        config: {
            personality: botConfig?.personality || 'professional',
            greeting: botConfig?.greetingMessage || '',
            fallback: botConfig?.fallbackMessage || '',
            confidence: botConfig?.confidenceThreshold || 0.6,
            maxRetries: botConfig?.maxRetries || 2,
            ragEnabled,
            description: 'Bot conversacional exclusivo para colaboradores. RESOLVE duvidas conversando (ferias, rescisao, ponto, beneficios, folha, admissao). So transfere para humano quando precisa de acao no sistema. Transfer silencioso — NUNCA menciona "transferir", "setor", "departamento" ao cliente. Mensagens fora do escopo (vagas, propostas, parceria) sao redirecionadas educadamente.',
        },
    });
    e('empresa-collect', 'telos-bot');
    e('first-contact-check', 'telos-bot', 'Nao (em andamento)', { style: { stroke: '#8b5cf6' } });

    const ragX = cx - branchSpacing;
    const ragY = triageY - 30;
    if (ragEnabled) {
        n('rag-knowledge', ragX, ragY, 'condition', 'Base de Conhecimento (RAG)', '28+ FAQs — PostgreSQL tsvector', 'Brain', 'emerald', {
            active: true,
            config: {
                description: 'Base de conhecimento injetada no prompt do LLM via PostgreSQL Full-Text Search (tsvector/tsquery). 28+ perguntas frequentes cobrindo:\n\n- Ponto: banco de horas, envio atestado, CID, declaracao comparecimento\n- Ferias: parcelamento 14+5+5, abono pecuniario, periodo aquisitivo\n- Folha: adicional noturno 20%, 13o salario, INSS, IRRF\n- Beneficios: VR, VT, plano saude, Gympass, seguro vida\n- Rescisao: 4 etapas, aviso previo, FGTS, homologacao\n- Admissao: documentos, exame admissional, CTPS\n- Trabalhista: contrato temporario (Lei 6.019/74), direitos, insalubridade, licencas\n\nO bot usa essa base para responder perguntas diretamente, sem transferir.',
            },
        });
        e('rag-knowledge', 'telos-bot', 'Contexto FAQ', { style: { stroke: '#10b981' } });
    }

    const classifierY = triageY + 150;
    n('converse-first', cx, classifierY, 'condition', 'Conversa Primeiro?', 'Informacional? Sem verbo de acao?', 'GitBranch', 'green', {
        active: true,
        config: {
            description: 'GUARDRAIL CONVERSACIONAL: Na primeira mensagem do colaborador, se o assunto e informacional (sem verbos de acao como "ajustar", "cancelar", "consultar meu"), o bot MANTEM a conversa em vez de transferir.\n\nExemplos que ficam conversando:\n- "Como funciona a rescisao?" -> Explica as 4 etapas\n- "Quais documentos pra admissao?" -> Lista documentos\n- "Posso dividir ferias em 3?" -> Responde regras\n\nExemplos que transferem:\n- "Quero ajustar meu ponto" -> Verbo "ajustar" = acao\n- "Preciso ver meu espelho de ponto" -> "ver meu" = consulta especifica\n- "Meu plano foi cancelado" -> Verbo "cancelado" = acao urgente',
        },
    });
    e('telos-bot', 'converse-first');

    const converseBackY = classifierY - 60;
    n('converse-response', cx - branchSpacing + 100, converseBackY, 'response', 'Responde e Continua', 'Orienta, explica, pergunta mais', 'MessageSquare', 'green', {
        config: { description: 'O bot responde a duvida do colaborador diretamente, usando conhecimento proprio + RAG. Pergunta "Mais alguma coisa?" para manter a conversa. Nao transfere — o colaborador fica no estado AWAITING_INTENT.' },
    });
    e('converse-first', 'converse-response', 'Informacional', { style: { stroke: '#22c55e' } });
    e('converse-response', 'telos-bot', 'Proxima msg', { style: { stroke: '#22c55e', strokeDasharray: '5 5' } });

    const intentY = classifierY + 150;
    n('intent-classifier', cx, intentY, 'condition', 'Classificacao de Intencao', `${intentRules.length} regras ativas — LLM + keywords`, 'GitBranch', 'amber', {
        config: {
            description: 'Apos determinar que precisa de acao, classifica a intencao usando LLM (Gemini 2.5 Flash) com fallback de keywords. O LLM retorna JSON com intent, departmentId, shouldTransfer, confidence.\n\nResolucao de ambiguidades:\n- Hora extra VALOR -> Folha | REGISTRO -> Ponto (pergunta se ambiguo)\n- Pagamento HOLERITE -> Folha | NF/boleto -> Financeiro\n- FGTS RESCISAO -> Rescisao | FGTS DOCUMENTO -> Geral DP',
            rules: intentRules.map((r: any) => ({
                id: r.id, name: r.intentName, keywords: r.keywords,
                department: r.department?.name, autoAssign: r.autoAssign, priority: r.priority,
            })),
        },
    });
    e('converse-first', 'intent-classifier', 'Precisa acao', { style: { stroke: '#f59e0b' } });

    const visionAvailable = !!tenantGoogleKey || !!process.env.GOOGLE_API_KEY;
    const imageDetectY = triageY - 70;
    if (visionAvailable) {
        n('doc-detect', cx + branchSpacing, imageDetectY, 'condition', 'Classificacao de Documento', 'Gemini Vision — tipo de documento', 'ScanLine', 'cyan', {
            active: true,
            config: {
                description: 'Quando o colaborador envia foto ou documento, o Gemini Vision classifica automaticamente o tipo:\n\n- Atestado medico (com/sem CID) -> Ponto & Atestado\n- RG / CTPS / doc pessoal -> Admissao\n- Documento assinado / TRCT -> Rescisao\n- Comprovante de pagamento -> Folha de Pagamento\n- Declaracao (comparecimento, vinculo) -> Geral DP\n- Exame admissional -> Admissao\n- Holerite -> Folha de Pagamento\n\nDocumento e anexado ao ticket e classificacao e usada na triagem.',
                classifications: [
                    { type: 'atestado', label: 'Atestado Medico', department: 'Ponto & Atestado' },
                    { type: 'declaracao_comparecimento', label: 'Declaracao Comparecimento', department: 'Ponto & Atestado' },
                    { type: 'rg_ctps', label: 'RG / CTPS', department: 'Admissao' },
                    { type: 'exame_admissional', label: 'Exame Admissional', department: 'Admissao' },
                    { type: 'documento_rescisorio', label: 'Documento Rescisorio', department: 'Rescisao' },
                    { type: 'holerite', label: 'Holerite', department: 'Folha de Pagamento' },
                    { type: 'comprovante_pagamento', label: 'Comprovante Pagamento', department: 'Folha de Pagamento' },
                    { type: 'declaracao', label: 'Declaracao Geral', department: 'Geral DP' },
                ],
            },
        });
        e('typing', 'doc-detect', 'Foto / Documento', { style: { stroke: '#06b6d4' } });
    }

    const guardrailY = intentY + 170;
    const guardrailLeftX = cx - 300;
    const guardrailRightX = cx + 300;

    n('guardrail-rescisao', guardrailLeftX, guardrailY, 'condition', 'Guardrail: Ponto Fechado?', 'Rescisao requer ponto fechado no Nexti', 'GitBranch', 'red', {
        active: true,
        config: { description: 'GUARDRAIL CRITICO: Quando o intent e dp_rescisao, o bot OBRIGATORIAMENTE pergunta se o ponto do colaborador no Nexti ja esta fechado ANTES de transferir.\n\nSe ponto fechado -> Transfere para Rescisao\nSe ponto aberto -> Transfere para Ponto & Atestado (fechar ponto primeiro)\nSe nao sabe -> Orienta a verificar\n\nEssa regra existe porque a rescisao nao pode ser calculada com ponto em aberto.' },
    });
    e('intent-classifier', 'guardrail-rescisao', 'dp_rescisao', { style: { stroke: '#ef4444' } });

    n('guardrail-vinculo', guardrailRightX, guardrailY, 'condition', 'Guardrail: Seguro/FGTS → DP', 'Seguro desemprego/FGTS → encaminhar pro DP', 'GitBranch', 'orange', {
        active: true,
        config: { description: 'GUARDRAIL: Quando o colaborador pede seguro desemprego ou FGTS, encaminha direto pro Geral DP que cuida do processo.' },
    });
    e('intent-classifier', 'guardrail-vinculo', 'seguro / FGTS doc', { style: { stroke: '#f97316' } });

    const deptY = guardrailY + 200;
    const deptGroups: { label: string; icon: string; color: string; intents: string[]; desc: string; canOrient: string; needsHuman: string }[] = [
        { label: 'Ponto & Atestado', icon: 'Clock', color: 'blue', intents: ['ponto_atestado'],
            desc: 'Controle de ponto, banco de horas, atestados, licenças, espelho de ponto',
            canOrient: 'Como enviar atestado (tirar CID), banco de horas, regras de licença maternidade/paternidade, declaração de comparecimento',
            needsHuman: 'Consultar espelho de ponto, fazer ajuste no sistema, verificar registro no Nexti' },
        { label: 'Férias', icon: 'Palmtree', color: 'green', intents: ['ferias'],
            desc: 'Agendamento, saldo, período aquisitivo, abono pecuniário',
            canOrient: 'Regras de parcelamento (3 períodos, 14+5+5), abono pecuniário (venda 1/3), período aquisitivo, férias em dobro',
            needsHuman: 'Consultar saldo específico, agendar no sistema, alterar programação' },
        { label: 'Folha de Pagamento', icon: 'Receipt', color: 'orange', intents: ['folha_pagamento'],
            desc: 'Holerites, hora extra valor, adicional noturno, 13º, descontos',
            canOrient: 'Adicional noturno 20%, prazos pagamento, tipos de desconto, 13º salário (1ª e 2ª parcela), INSS/IRRF',
            needsHuman: 'Consultar holerite específico, verificar desconto indevido, corrigir valor' },
        { label: 'Benefícios', icon: 'Heart', color: 'purple', intents: ['beneficios'],
            desc: 'Plano de saúde, VR, VT, seguro vida, Gympass, convênios',
            canOrient: 'Quais benefícios existem, como funciona VT (6% desconto), Gympass/Wellhub, tipos de plano',
            needsHuman: 'Alterar benefício, resolver cancelamento, consultar carteirinha, ativar/desativar' },
        { label: 'Rescisão', icon: 'AlertTriangle', color: 'red', intents: ['rescisao'],
            desc: 'Término de contrato temporário, rescisão antecipada, FGTS, homologação, kit rescisório',
            canOrient: 'Processo 4 etapas (apuração → cálculo → homologação → pagamento), sem aviso prévio para temporários, prazos',
            needsHuman: 'Processar rescisão, gerar documentos, calcular valores, kit rescisório' },
        { label: 'Admissão', icon: 'UserPlus', color: 'cyan', intents: ['admissao'],
            desc: 'Onboarding, exame admissional, documentos, integração',
            canOrient: 'Lista de documentos (RG, CPF, CTPS, comprovante, PIS, foto, bancários), exame admissional, primeiro dia',
            needsHuman: 'Agendar exame, registrar no sistema, enviar contrato' },
        { label: 'Geral DP', icon: 'HelpCircle', color: 'slate', intents: ['geral_dp'],
            desc: 'Seguro desemprego, FGTS doc, informe rendimentos, declarações',
            canOrient: 'Seguro desemprego, FGTS — encaminha pro DP que cuida do processo',
            needsHuman: 'Emitir declaração de vínculo, gerar informe rendimentos, processar documentos' },
        { label: 'Financeiro', icon: 'FileSpreadsheet', color: 'amber', intents: ['financeiro'],
            desc: 'Pagamentos entre empresas, notas fiscais, boletos e comprovantes',
            canOrient: 'Orientar sobre prazos, explicar tipos de documento fiscal',
            needsHuman: 'Emitir NF, reemitir boleto, verificar pagamento, resolver cobrança' },
    ];

    const foraEscopoLabel = 'Fora de Escopo';
    const totalBranches = deptGroups.length + 2;
    const deptSpacing = 210;
    const deptStartX = cx - ((totalBranches - 1) * deptSpacing) / 2;

    deptGroups.forEach((group, idx) => {
        const dX = deptStartX + idx * deptSpacing;
        const deptId = `dept-${group.label.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;

        const matchingRule = intentRules.find((r: any) => group.intents.includes(r.intentName));
        const dept = departments.find((d: any) => d.name === group.label);

        n(deptId, dX, deptY, 'department', group.label, group.desc.substring(0, 55) + '...', group.icon, group.color, {
            config: {
                description: `${group.desc}\n\nBot pode orientar: ${group.canOrient}\nPrecisa humano: ${group.needsHuman}`,
                intentName: matchingRule?.intentName,
                keywords: matchingRule?.keywords,
                autoAssign: matchingRule?.autoAssign,
                departmentId: dept?.id,
            },
        });

        const edgeLabel = matchingRule?.intentName?.replace(/_/g, ' ') || group.label;
        e('intent-classifier', deptId, edgeLabel);

        if (visionAvailable && ['Ponto & Atestado', 'Admissão', 'Rescisão', 'Folha de Pagamento', 'Geral DP'].includes(group.label)) {
            const docTypeMap: Record<string, string> = {
                'Ponto & Atestado': 'Atestado / Declaração',
                'Admissão': 'RG / CTPS / Exame',
                'Rescisão': 'TRCT / Rescisório',
                'Folha de Pagamento': 'Holerite / Comprovante',
                'Geral DP': 'Declaração Geral',
            };
            if (docTypeMap[group.label]) {
                edges.push({
                    id: `e-doc-${deptId}`, source: 'doc-detect', target: deptId,
                    type: 'smoothstep', label: docTypeMap[group.label], style: { stroke: '#06b6d4' },
                });
            }
        }

        const handoffId = `handoff-${group.label.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
        n(handoffId, dX, deptY + 130, 'handoff', 'Analista', `Auto-assign: ${group.label}`, 'UserCheck', group.color, {
            config: { description: `Transferencia silenciosa para analista de ${group.label}. Usa least-recently-active: escolhe o analista online com menos atendimentos recentes. O cliente NAO e avisado da transferencia.` },
        });
        e(deptId, handoffId);
    });

    const makeDeptId = (label: string) => `dept-${label.toLowerCase().replace(/[^a-z0-9]/g, '-')}`;
    const guardrailRescDeptId = makeDeptId('Rescisão');
    const guardrailPontoDeptId = makeDeptId('Ponto & Atestado');
    e('guardrail-rescisao', guardrailRescDeptId, 'Ponto fechado', { style: { stroke: '#ef4444' } });
    e('guardrail-rescisao', guardrailPontoDeptId, 'Ponto aberto', { style: { stroke: '#3b82f6', strokeDasharray: '5 5' } });

    const geralDpDeptId = makeDeptId('Geral DP');
    e('guardrail-vinculo', geralDpDeptId, 'Encaminha pro DP', { style: { stroke: '#f97316' } });

    const foraEscopoIdx = deptGroups.length;
    const foraEscopoX = deptStartX + foraEscopoIdx * deptSpacing;
    n('dept-fora-escopo', foraEscopoX, deptY, 'department', foraEscopoLabel, 'Canal exclusivo colaboradores', 'HelpCircle', 'slate', {
        config: { description: 'Mensagens fora do escopo deste canal: vagas de emprego, envio de curriculo, propostas comerciais, cotacoes, parcerias, consultas de rede social sobre servicos da Telos.\n\nO bot responde educadamente:\n"Esse canal e exclusivo pra colaboradores das empresas atendidas pela Telos. Pra assuntos comerciais, propostas ou vagas, entre em contato pelo nosso site ou e-mail comercial."' },
    });
    e('intent-classifier', 'dept-fora-escopo', 'fora_de_escopo', { style: { stroke: '#64748b' } });

    n('fora-escopo-response', foraEscopoX, deptY + 130, 'response', 'Resposta Automatica', 'Redireciona educadamente', 'MessageSquare', 'slate', {
        config: { description: 'Responde educadamente que este canal e exclusivo para colaboradores. Orienta a entrar em contato pelo site ou e-mail comercial para assuntos como vagas, propostas e parcerias. NAO transfere — shouldTransfer: false. O contato permanece no estado AWAITING_INTENT.' },
    });
    e('dept-fora-escopo', 'fora-escopo-response');
    e('fora-escopo-response', 'telos-bot', 'Proxima msg', { style: { stroke: '#64748b', strokeDasharray: '5 5' } });

    const humanIdx = deptGroups.length + 1;
    const humanX = deptStartX + humanIdx * deptSpacing;
    n('human-request', humanX, deptY, 'condition', 'Pedido de Humano', 'Cliente pede pessoa real ou esta agressivo', 'UserCheck', 'red', {
        active: true,
        config: { description: 'Acionado quando:\n- Cliente pede explicitamente um humano ("quero falar com uma pessoa")\n- Cliente esta agressivo/irritado (ameaca de processo, Procon, xingamento)\n- Bot nao consegue resolver apos multiplas tentativas\n\nAntes de transferir, o bot tenta perguntar "sobre qual assunto?" para direcionar ao departamento correto. Se o cliente insistir ou estiver irritado, transfere imediatamente para Geral DP.' },
    });
    e('intent-classifier', 'human-request', 'atendente_humano', { style: { stroke: '#ef4444' } });
    e('intent-classifier', 'human-request', 'Fallback', { style: { stroke: '#ef4444', strokeDasharray: '5 5' } });

    n('human-handoff', humanX, deptY + 130, 'handoff', 'Analista Geral DP', 'Fallback humano — Geral DP', 'UserCheck', 'red', {
        config: { description: 'Transferência para analista de Geral DP. Acionado por:\n1. Intent atendente_humano (pedido explícito)\n2. Fallback — intenção não identificada após tentativas\n\nUsa least-recently-active para auto-assign.' },
    });
    e('human-request', 'human-handoff');

    const faqY = intentY - 50;
    const faqX = cx - branchSpacing;
    n('faq-response', faqX, faqY, 'response', 'FAQ Respondida', 'RAG responde direto — sem transferir', 'Brain', 'emerald', {
        config: { description: 'Quando a pergunta e respondida pela base de conhecimento (RAG), o bot responde diretamente com confianca e mantem a conversa. Intent: faq_respondida, shouldTransfer: false.\n\nExemplos:\n- "Qual horario de atendimento?" -> 8h-18h seg-sex\n- "Qual diferenca atestado e declaracao?" -> Explica\n- "Quantos dias licenca maternidade?" -> 120/180 dias\n- "Como funciona banco de horas?" -> Compensacao, prazo 6 meses' },
    });
    e('intent-classifier', 'faq-response', 'faq_respondida', { style: { stroke: '#10b981' } });
    e('faq-response', 'telos-bot', 'Proxima msg', { style: { stroke: '#10b981', strokeDasharray: '5 5' } });

    return {
        nodes,
        edges,
        meta: {
            botEnabled,
            commercialEnabled: false,
            visionAvailable,
            imageDetectionEnabled: visionAvailable,
            intentRulesCount: intentRules.length,
            departmentsCount: departments.length,
            fcEnabled: false,
            fcMode: 'none',
            fcAgentConnected: false,
            telosFlow: true,
        },
    };
}

router.get('/bot-flow', async (req: AuthRequest, res) => {
    const tenantId = req.user!.tenantId;
    if (req.user!.role !== 'ADMIN') {
        return res.status(403).json({ error: 'Acesso restrito a administradores' });
    }
    try {
        const [botConfig, intentRules, departments, commercialConfig] = await Promise.all([
            prisma.botConfig.findUnique({ where: { tenantId } }),
            prisma.intentRule.findMany({
                where: { tenantId, active: true },
                include: { department: true },
                orderBy: { priority: 'asc' },
            }),
            prisma.department.findMany({ where: { tenantId } }),
            prisma.commercialConfig.findUnique({ where: { tenantId } }),
        ]);

        if (tenantId === TELOS_TENANT_ID) {
            const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { googleApiKey: true } });
            return res.json(generateTelosFlow(botConfig, intentRules, departments, tenant?.googleApiKey));
        }

        const fcEnabled = commercialConfig?.fcApiEnabled === true;
        const fcMode = commercialConfig?.fcMode || 'agent';
        const fcAgentUrl = commercialConfig?.fcAgentUrl || '';
        const fcAgentConnected = fcEnabled && fcMode === 'agent' && !!fcAgentUrl;

        const nodes: any[] = [];
        const edges: any[] = [];
        let y = 0;
        const centerX = 600;

        const visionAvailable = !!process.env.GOOGLE_API_KEY;
        const commercialEnabled = commercialConfig?.enabled === true;

        nodes.push({
            id: 'entry',
            type: 'flowNode',
            position: { x: centerX, y },
            data: {
                nodeType: 'trigger',
                label: 'Mensagem WhatsApp',
                subtitle: 'Texto, imagem ou documento',
                icon: 'MessageSquare',
                color: 'emerald',
            },
        });

        y += 140;
        nodes.push({
            id: 'typing-indicator',
            type: 'flowNode',
            position: { x: centerX, y },
            data: {
                nodeType: 'timer',
                label: 'Digitando...',
                subtitle: '1,2 s – 4 s proporcional ao texto',
                icon: 'Timer',
                color: 'slate',
                active: true,
                config: {
                    description: 'Antes de cada resposta o bot ativa o indicador "digitando..." do WhatsApp e aguarda um tempo proporcional ao tamanho da mensagem (mín. 1,2 s, máx. 4 s). Isso torna a conversa mais natural.',
                },
            },
        });
        edges.push({ id: 'e-entry-typing', source: 'entry', target: 'typing-indicator', type: 'smoothstep', animated: true });

        y += 140;
        if (commercialEnabled && visionAvailable) {
            nodes.push({
                id: 'image-detect',
                type: 'flowNode',
                position: { x: centerX, y },
                data: {
                    nodeType: 'condition',
                    label: 'Detecção de Imagem',
                    subtitle: 'Gemini Vision — receita médica?',
                    icon: 'ScanLine',
                    color: 'cyan',
                    active: true,
                    config: {
                        description: 'Classifica imagens automaticamente via Gemini Vision. Se for receita médica ou fórmula (confiança ≥ 60%), entra direto no fluxo comercial, pulando a triagem por texto.',
                    },
                },
            });
            edges.push({ id: 'e-entry-imgdetect', source: 'typing-indicator', target: 'image-detect', type: 'smoothstep', animated: true });

            y += 140;
        }

        const botEnabled = botConfig?.enabled !== false;
        nodes.push({
            id: 'bot',
            type: 'flowNode',
            position: { x: centerX, y },
            data: {
                nodeType: 'ai-bot',
                label: botConfig?.botName || 'Assistente Virtual',
                subtitle: botEnabled ? 'IA ativa — classificando intenção' : 'Desativado',
                icon: 'Bot',
                color: 'violet',
                active: botEnabled,
                config: {
                    personality: botConfig?.personality || 'formal',
                    greeting: botConfig?.greetingMessage || '',
                    fallback: botConfig?.fallbackMessage || '',
                    confidence: botConfig?.confidenceThreshold || 0.7,
                    maxRetries: botConfig?.maxRetries || 3,
                    ragEnabled: botConfig?.ragEnabled || false,
                },
            },
        });

        if (commercialEnabled && visionAvailable) {
            edges.push({ id: 'e-imgdetect-bot', source: 'image-detect', target: 'bot', type: 'smoothstep', animated: true, label: 'Texto / Não-receita' });
        } else {
            edges.push({ id: 'e-entry-bot', source: 'typing-indicator', target: 'bot', type: 'smoothstep', animated: true });
        }

        y += 140;
        nodes.push({
            id: 'intent-classifier',
            type: 'flowNode',
            position: { x: centerX, y },
            data: {
                nodeType: 'condition',
                label: 'Classificação de Intenção',
                subtitle: `${intentRules.length} regras ativas`,
                icon: 'GitBranch',
                color: 'amber',
                config: {
                    rules: intentRules.map((r: any) => ({
                        id: r.id,
                        name: r.intentName,
                        keywords: r.keywords,
                        department: r.department?.name,
                        autoAssign: r.autoAssign,
                    })),
                },
            },
        });
        edges.push({ id: 'e-bot-intent', source: 'bot', target: 'intent-classifier', type: 'smoothstep', animated: true });

        y += 180;
        const deptCount = intentRules.length;
        const totalBranches = deptCount + (commercialEnabled ? 1 : 0) + 1;
        const spacing = 280;
        const startX = centerX - ((totalBranches - 1) * spacing) / 2;
        let branchIdx = 0;

        if (commercialEnabled) {
            const cX = startX + branchIdx * spacing;
            nodes.push({
                id: 'commercial-start',
                type: 'flowNode',
                position: { x: cX, y },
                data: {
                    nodeType: 'commercial',
                    label: 'Fluxo Comercial',
                    subtitle: 'Venda de fórmulas farmacêuticas',
                    icon: 'ShoppingCart',
                    color: 'blue',
                    active: true,
                },
            });
            edges.push({
                id: 'e-intent-commercial',
                source: 'intent-classifier',
                target: 'commercial-start',
                type: 'smoothstep',
                label: 'Compra / Orçamento',
                animated: true,
            });

            if (visionAvailable) {
                edges.push({
                    id: 'e-imgdetect-commercial',
                    source: 'image-detect',
                    target: 'commercial-start',
                    type: 'smoothstep',
                    label: 'Receita detectada',
                    animated: true,
                    style: { stroke: '#06b6d4' },
                });
            }

            const pricingSubtitle = fcAgentConnected
                ? `FC Agent (${fcMode}) + margem ${commercialConfig?.marginPercent || 0}%`
                : 'Catálogo + API de preços';
            const pricingDesc = fcAgentConnected
                ? `Consulta preços reais no banco Firebird do FC via batch-pricing. Aplica margem de ${commercialConfig?.marginPercent || 0}% sobre o custo de produção. Fallback para estimativa se composto não encontrado.`
                : 'Busca preços no catálogo interno. Se conectado ao FC Agent, usa custo real do Firebird + margem configurada.';

            const orderConfirmedSubtitle = fcEnabled
                ? 'Pagamento aprovado → Sync FC automático'
                : 'Pagamento aprovado';
            const orderConfirmedDesc = fcEnabled
                ? `Mercado Pago webhook confirma pagamento → bot envia confirmação ao cliente → pedido sincronizado automaticamente ao Fórmula Certa (modo: ${fcMode}). Fire-and-forget sem bloquear resposta.`
                : 'Pagamento confirmado pelo gateway ou comprovante manual. Bot envia mensagem de confirmação e transfere para atendimento humano.';

            const commercialStates = [
                { id: 'asking-formula', label: 'Detectar Fórmula', subtitle: 'Regex + LLM — fórmula no texto?', icon: 'HelpCircle', color: 'blue', phase: 'Recepção' },
                { id: 'awaiting-recipe', label: 'Aguardando Receita', subtitle: 'Texto ou foto da receita', icon: 'FileText', color: 'blue', phase: 'Recepção' },
                { id: 'suggesting-without-recipe', label: 'Sugestão sem Receita', subtitle: 'Receita inválida — quer OTC?', icon: 'HelpCircle', color: 'amber', phase: 'Recepção', config: { description: 'Quando compostos = 0 ou confidence < 50%, o bot oferece produtos sem receita. Sim → orçamento. Não / Tenho receita → volta para aguardar receita.' } },
                { id: 'recipe-ocr', label: 'Validação OCR', subtitle: 'Gemini Vision — compostos + confidence', icon: 'ScanLine', color: 'cyan', phase: 'Análise', config: { description: 'Gemini Vision analisa a foto da receita. Extrai compostos, concentrações, quantidades e unidades. Aprovado se compounds ≥ 1 E confidence ≥ 50%. Receitas parciais ou sem assinatura são aceitas se os compostos foram extraídos com confiança.' } },
                { id: 'pricing', label: 'Cálculo de Preço', subtitle: pricingSubtitle, icon: 'Calculator', color: fcAgentConnected ? 'green' : 'cyan', phase: 'Análise', active: true, config: { description: pricingDesc, fcEnabled, fcMode: fcMode, fcAgentConnected } },
                { id: 'presenting-quote', label: 'Apresentar Orçamento', subtitle: 'Detalhes do orçamento ao cliente', icon: 'FileSpreadsheet', color: 'green', phase: 'Negociação' },
                { id: 'quote-followup', label: 'Resposta do Cliente', subtitle: 'Aceitar / Negociar / Recusar', icon: 'MessageCircle', color: 'amber', phase: 'Negociação' },
                { id: 'quote-review', label: 'Entender Objeção', subtitle: 'O que te preocupou no valor?', icon: 'MessageCircle', color: 'orange', phase: 'Negociação', config: { description: 'Se o cliente negocia, o bot pergunta o que preocupou no valor antes de oferecer desconto. Desconto só aparece se houver recusa explícita (muito caro / não quero).' } },
                { id: 'discount', label: 'Desconto na Recusa', subtitle: commercialConfig?.defaultDiscountPercent ? `${commercialConfig.defaultDiscountPercent}% — apenas na recusa explícita` : 'Apenas na recusa explícita', icon: 'Percent', color: 'orange', phase: 'Negociação', config: { discount: commercialConfig?.defaultDiscountPercent, rule: 'Somente após recusa explícita de preço' } },
                { id: 'upsell', label: 'Upsell', subtitle: commercialConfig?.upsellEnabled ? 'Ativo' : 'Desativado', icon: 'TrendingUp', color: 'purple', active: commercialConfig?.upsellEnabled, phase: 'Negociação', config: { upsellEnabled: commercialConfig?.upsellEnabled } },
                { id: 'delivery', label: 'Método de Entrega', subtitle: 'Envio ou retirada', icon: 'Truck', color: 'teal', phase: 'Fechamento' },
                { id: 'payment', label: 'Pagamento', subtitle: 'PIX, Boleto, Cartão — gera link MP', icon: 'CreditCard', color: 'green', phase: 'Fechamento', config: { description: 'Cliente escolhe forma de pagamento. Se Mercado Pago configurado: gera PIX copia-e-cola ou link de pagamento automático. Agenda follow-ups T+2h / 24h / 48h via pg-boss.' } },
                { id: 'payment-link-sent', label: 'Aguardando Pagamento', subtitle: 'Link enviado — MP webhook ou comprovante', icon: 'CreditCard', color: 'blue', phase: 'Fechamento', config: { description: 'Bot aguarda confirmação automática via webhook do Mercado Pago OU envio de comprovante manual pelo cliente. Follow-ups T+2h, 24h e 48h já agendados.' } },
                { id: 'payment-followup', label: 'Reengajamento', subtitle: 'Cliente respondeu ao follow-up', icon: 'Reply', color: 'orange', phase: 'Fechamento', config: { description: 'Cliente que recebeu o follow-up e respondeu. Bot classifica intenção: still_interested → reenvia PIX/link; change_order → ajuste; cancel → encerra. A resposta "quero" reativa o link sem precisar de atendente.' } },
                { id: 'order-confirmed', label: 'Pedido Confirmado', subtitle: orderConfirmedSubtitle, icon: 'CheckCircle', color: 'emerald', phase: 'Pós-Venda', config: { description: orderConfirmedDesc } },
                { id: 'post-sale', label: 'Pós-Venda', subtitle: fcEnabled ? `Sync FC (${fcMode}) + follow-up 24h` : 'Mensagem de confirmação', icon: 'Package', color: 'indigo', phase: 'Pós-Venda', config: { description: fcEnabled ? `Pedido enviado ao Fórmula Certa via ${fcMode === 'agent' ? 'FC Agent (Firebird local)' : 'API Fagron Cloud'}. Polling de status a cada ${commercialConfig?.fcSyncInterval || 5} min atualiza fcOrderStatus no banco.` : 'Mensagem de agradecimento e instruções de entrega.' } },
            ];

            const zigzagOffset = 140;
            let cY = y + 160;
            let prevId = 'commercial-start';
            for (let i = 0; i < commercialStates.length; i++) {
                const state = commercialStates[i];
                const xOffset = (i % 2 === 1) ? zigzagOffset : 0;
                nodes.push({
                    id: `cs-${state.id}`,
                    type: 'flowNode',
                    position: { x: cX + xOffset, y: cY },
                    data: {
                        nodeType: 'commercial-state',
                        label: state.label,
                        subtitle: state.subtitle,
                        icon: state.icon,
                        color: state.color,
                        active: (state as any).active !== false,
                        config: (state as any).config || {},
                    },
                });
                edges.push({
                    id: `e-${prevId}-${state.id}`,
                    source: prevId,
                    target: `cs-${state.id}`,
                    type: 'smoothstep',
                });
                prevId = `cs-${state.id}`;
                cY += 110;
            }

            edges.push({ id: 'e-followup-negotiate', source: 'cs-quote-followup', target: 'cs-quote-review', type: 'smoothstep', label: 'Negocia', animated: true });
            edges.push({ id: 'e-review-discount', source: 'cs-quote-review', target: 'cs-discount', type: 'smoothstep', label: 'Recusa / Caro demais' });
            edges.push({ id: 'e-suggest-back', source: 'cs-suggesting-without-recipe', target: 'cs-awaiting-recipe', type: 'smoothstep', label: 'Tem receita', style: { stroke: '#6366f1' } });
            edges.push({ id: 'e-suggest-forward', source: 'cs-suggesting-without-recipe', target: 'cs-pricing', type: 'smoothstep', label: 'Sim, quero ver', style: { stroke: '#10b981' } });
            edges.push({ id: 'e-payment-followup-resend', source: 'cs-payment-followup', target: 'cs-payment-link-sent', type: 'smoothstep', label: 'Quer finalizar → reenvia link', animated: true, style: { stroke: '#f97316' } });
            edges.push({ id: 'e-payment-followup-cancel', source: 'cs-payment-followup', target: 'cs-order-confirmed', type: 'smoothstep', label: 'Cancela', style: { stroke: '#ef4444' } });

            nodes.push({
                id: 'commercial-handoff',
                type: 'flowNode',
                position: { x: cX + 340, y: y + 160 + 110 * 3 },
                data: {
                    nodeType: 'handoff',
                    label: 'Atendente Humano',
                    subtitle: 'Transferência manual',
                    icon: 'UserCheck',
                    color: 'red',
                },
            });
            edges.push({ id: 'e-followup-handoff', source: 'cs-quote-followup', target: 'commercial-handoff', type: 'smoothstep', label: 'Recusa', style: { stroke: '#ef4444' } });

            branchIdx++;
        }

        for (const rule of intentRules) {
            const dX = startX + branchIdx * spacing;
            const dept = departments.find((d: any) => d.id === rule.departmentId);
            const nodeId = `dept-${rule.id}`;
            nodes.push({
                id: nodeId,
                type: 'flowNode',
                position: { x: dX, y },
                data: {
                    nodeType: 'department',
                    label: dept?.name || rule.department?.name || rule.intentName,
                    subtitle: `Intenção: ${rule.intentName}`,
                    icon: 'Building2',
                    color: 'blue',
                    config: {
                        intentName: rule.intentName,
                        keywords: rule.keywords,
                        autoAssign: rule.autoAssign,
                    },
                },
            });
            edges.push({
                id: `e-intent-${rule.id}`,
                source: 'intent-classifier',
                target: nodeId,
                type: 'smoothstep',
                label: rule.intentName,
            });
            branchIdx++;
        }

        const hX = startX + branchIdx * spacing;
        nodes.push({
            id: 'human-handoff',
            type: 'flowNode',
            position: { x: hX, y },
            data: {
                nodeType: 'handoff',
                label: 'Atendimento Humano',
                subtitle: 'Intenção não identificada ou erro',
                icon: 'UserCheck',
                color: 'red',
            },
        });
        edges.push({
            id: 'e-intent-handoff',
            source: 'intent-classifier',
            target: 'human-handoff',
            type: 'smoothstep',
            label: 'Fallback',
            style: { stroke: '#ef4444' },
        });

        res.json({
            nodes,
            edges,
            meta: {
                botEnabled,
                commercialEnabled,
                visionAvailable,
                imageDetectionEnabled: commercialEnabled && visionAvailable,
                intentRulesCount: intentRules.length,
                departmentsCount: departments.length,
                fcEnabled,
                fcMode,
                fcAgentConnected,
            },
        });
    } catch (error: any) {
        logger.error({ error: error.message }, 'Failed to generate bot flow');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

const FLOW_SYSTEM_PROMPT = `Você é um especialista em design de fluxos de atendimento para a plataforma Acelera. Sua tarefa é gerar fluxos de bot em formato JSON para o React Flow.

TIPOS DE NÓ DISPONÍVEIS:

1. trigger — Ponto de entrada. Sempre presente. Sem config.
   Exemplo: { "id":"trigger-1", "type":"flowNode", "position":{"x":0,"y":0}, "data":{"label":"Início","nodeType":"trigger","config":{}} }

2. ai-bot — Agente com IA conversacional.
   Config: { "personality":"formal|friendly|technical|empathetic", "greeting":"string", "maxTokens":800, "confidence":0.7, "useRag":false }

3. condition — Decisão baseada em intenção/regras.
   Config: { "rules":[{"intent":"string","keywords":["palavra1","palavra2"],"label":"string"}] }

4. department — Encaminhamento para setor humano.
   Config: { "color":"#3B82F6", "intentName":"string", "keywords":["kw1","kw2"], "autoAssign":false }

5. handoff — Transferência para atendente humano.
   Config: { "message":"Transferindo para um atendente..." }

6. response — Mensagem automática enviada ao usuário.
   Config: { "message":"Texto da mensagem" }

7. timer — Pausa/delay no fluxo.
   Config: { "delay":5 }  (em minutos)

8. image-detect — Detecta imagens via Gemini Vision.
   Sem config. Conectar saída para "prescrição detectada" e "não detectada".

9. buttons — Botões interativos do WhatsApp.
   Config: { "buttons":[{"id":"btn1","text":"Opção 1","description":"Detalhe opcional"}] }

10. list-menu — Menu de lista expansível do WhatsApp.
    Config: { "sections":[{"title":"Categoria","items":[{"id":"item1","title":"Opção","description":"Detalhe"}]}] }

11. commercial — Nó principal do fluxo comercial/vendas. Sem config.

12. commercial-state — Etapa do processo de venda.
    Config: { "stateKey":"cs-asking-formula|cs-awaiting-recipe|cs-recipe-ocr|cs-pricing|cs-presenting-quote|cs-quote-followup|cs-discount|cs-upsell|cs-delivery|cs-payment|cs-order-confirmed|cs-post-sale" }

REGRAS DE LAYOUT:
- trigger sempre em x:0, y:0
- Espaçamento horizontal entre nós paralelos: 240px
- Espaçamento vertical entre nós sequenciais: 180px
- Fluxos paralelos ficam lado a lado (x diferente, mesmo y)
- IDs únicos: use formato "nodeType-numero" (ex: "department-1", "ai-bot-1", "condition-2")

REGRAS DE CONEXÃO (edges):
- id único para cada edge (ex: "e-trigger-1-ai-bot-1")
- source e target devem ser IDs de nós existentes
- label opcional para indicar condição

RESPOSTA OBRIGATÓRIA EM JSON:
{
  "nodes": [...],
  "edges": [...],
  "botConfigs": {},
  "triageConfigs": {},
  "summary": "Descrição do fluxo em 1-2 frases"
}

IMPORTANTE:
- Sempre inclua um nó trigger como ponto de entrada
- Todo edge.source e edge.target devem ser IDs válidos presentes em nodes
- Gere fluxos completos e funcionais, não apenas esqueletos
- Use labels descritivos em pt-BR
- Para refinamentos, preserve nós existentes do currentGraph e adicione/modifique conforme solicitado`;

router.post('/ai-generate', validate({ body: aiGenerateFlowSchema }), async (req: AuthRequest, res) => {
    const user = req.user;
    if (!user || user.role !== 'ADMIN') {
        return res.status(403).json({ error: 'Acesso restrito a administradores' });
    }

    const { prompt, history = [], currentGraph } = req.body;

    try {
        const tenant = await prisma.tenant.findUnique({ where: { id: user.tenantId } });
        const providerType = (tenant?.llmProvider || 'gemini') as LLMProviderType;
        let apiKey: string | undefined;
        switch (providerType) {
            case 'gemini': apiKey = decryptIfNeeded(tenant?.googleApiKey) || undefined; break;
            case 'openai': apiKey = decryptIfNeeded(tenant?.openaiApiKey) || undefined; break;
            case 'groq': apiKey = decryptIfNeeded(tenant?.groqApiKey) || undefined; break;
            default: apiKey = undefined;
        }
        const llm = getLLMProvider(apiKey, providerType);

        const llmMessages: { role: 'system' | 'user' | 'assistant'; content: string }[] = [
            { role: 'system', content: FLOW_SYSTEM_PROMPT },
            ...history,
        ];

        let userContent = prompt;
        if (currentGraph && (currentGraph.nodes?.length > 0 || currentGraph.edges?.length > 0)) {
            userContent += `\n\nFluxo atual no canvas (para contexto de refinamento):\n${JSON.stringify({ nodes: currentGraph.nodes, edges: currentGraph.edges }, null, 2)}`;
        }
        llmMessages.push({ role: 'user', content: userContent });

        const result = await llm.complete({
            messages: llmMessages,
            jsonMode: true,
            maxTokens: 4096,
            temperature: 0.3,
        });

        let parsed: any;
        try {
            parsed = JSON.parse(result.content);
        } catch {
            logger.error({ content: result.content }, 'LLM returned invalid JSON');
            return res.status(422).json({ error: 'O modelo retornou JSON inválido. Tente reformular o prompt.' });
        }

        const { nodes = [], edges = [], botConfigs = {}, triageConfigs = {}, summary = '' } = parsed;

        if (!Array.isArray(nodes) || !Array.isArray(edges)) {
            return res.status(422).json({ error: 'Estrutura de fluxo inválida retornada pelo modelo.' });
        }

        const nodeIds = new Set(nodes.map((n: any) => n.id));
        const invalidEdges = edges.filter((e: any) => !nodeIds.has(e.source) || !nodeIds.has(e.target));
        if (invalidEdges.length > 0) {
            logger.warn({ invalidEdges }, 'LLM generated edges with invalid node references — attempting auto-fix');
            const validEdges = edges.filter((e: any) => nodeIds.has(e.source) && nodeIds.has(e.target));
            if (nodes.length === 0) {
                return res.status(422).json({ error: 'Fluxo gerado contém conexões inválidas. Tente um prompt mais específico.' });
            }
            parsed.edges = validEdges;
        }

        // Ensure all nodes have proper structure
        const sanitizedNodes = (parsed.edges ? parsed.edges : edges) !== undefined
            ? nodes.map((n: any) => ({
                ...n,
                id: n.id || randomUUID(),
                type: 'flowNode',
                position: n.position || { x: 0, y: 0 },
                data: {
                    label: n.data?.label || n.data?.nodeType || 'Nó',
                    nodeType: n.data?.nodeType || 'response',
                    config: n.data?.config || {},
                    ...n.data,
                },
            }))
            : nodes;

        const sanitizedEdges = (parsed.edges || edges).map((e: any) => ({
            ...e,
            id: e.id || `e-${e.source}-${e.target}`,
        }));

        const updatedHistory = [
            ...history,
            { role: 'user', content: prompt },
            { role: 'assistant', content: summary || `Fluxo gerado com ${sanitizedNodes.length} nós e ${sanitizedEdges.length} conexões.` },
        ];

        logger.info({ tenantId: user.tenantId, nodeCount: sanitizedNodes.length, edgeCount: sanitizedEdges.length }, 'AI flow generated');

        res.json({
            nodes: sanitizedNodes,
            edges: sanitizedEdges,
            botConfigs,
            triageConfigs,
            summary: summary || `Fluxo gerado com ${sanitizedNodes.length} nós e ${sanitizedEdges.length} conexões.`,
            history: updatedHistory,
        });
    } catch (error: any) {
        logger.error({ error: error.message }, 'Failed to generate AI flow');
        res.status(500).json({ error: sanitizeErrorMessage(error) });
    }
});

export default router;
