import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function env(key: string, fallback = ''): string {
    return process.env[key] || fallback;
}

async function seedSuperAdmin() {
    console.log('\n--- Seed: SuperAdmin ---');

    const password = env('SUPERADMIN_PASSWORD', 'Acelera#SA!2026');
    const hashedPassword = await bcrypt.hash(password, 10);

    const sa = await prisma.superAdmin.upsert({
        where: { email: 'superadmin@acelera-it.com' },
        update: {
            name: 'Super Admin',
            password: hashedPassword,
            active: true,
        },
        create: {
            email: 'superadmin@acelera-it.com',
            password: hashedPassword,
            name: 'Super Admin',
            active: true,
        },
    });
    console.log(`  SuperAdmin: ${sa.email} (${sa.id})`);
    if (password === 'Acelera#SA!2026') {
        console.log('  [!] Usando senha padrao do seed. Defina SUPERADMIN_PASSWORD em producao!');
    }
}

async function seedEmpresaPadrao() {
    console.log('\n--- Seed: Empresa Padrao (RH) ---');

    const tenant = await prisma.tenant.upsert({
        where: { slug: 'empresa-padrao' },
        update: {
            name: 'Empresa Padrao',
            active: true,
            tenantType: 'rh',
            plan: 'basic',
            maxUsers: 5,
            maxContacts: 500,
            maxMessagesMonth: 5000,
            whatsappProvider: 'meta',
            llmProvider: 'gemini',
            llmFallback: 'openai',
            primaryColor: '#1976d2',
            secondaryColor: '#ff9800',
            accentColor: '#5A5A59',
            darkMode: false,
            featureBot: true,
            featureCommercial: false,
            featureFinancial: false,
            featureRag: false,
            featureFlowBuilder: false,
            featureReports: true,
            featureSla: true,
            featureTeams: true,
            featureBilling: false,
            billingPercentExisting: 5,
            billingPercentNew: 20,
            billingSetupDone: false,
            billingValuePerConversation: 1.5,
            timezone: 'America/Sao_Paulo',
        },
        create: {
            name: 'Empresa Padrao',
            slug: 'empresa-padrao',
            active: true,
            tenantType: 'rh',
            plan: 'basic',
            maxUsers: 5,
            maxContacts: 500,
            maxMessagesMonth: 5000,
            whatsappProvider: 'meta',
            llmProvider: 'gemini',
            llmFallback: 'openai',
            primaryColor: '#1976d2',
            secondaryColor: '#ff9800',
            accentColor: '#5A5A59',
            darkMode: false,
            featureBot: true,
            featureCommercial: false,
            featureFinancial: false,
            featureRag: false,
            featureFlowBuilder: false,
            featureReports: true,
            featureSla: true,
            featureTeams: true,
            featureBilling: false,
            billingPercentExisting: 5,
            billingPercentNew: 20,
            billingSetupDone: false,
            billingValuePerConversation: 1.5,
            timezone: 'America/Sao_Paulo',
        },
    });
    console.log(`  Tenant: ${tenant.name} (${tenant.id})`);

    const deptNames = [
        { name: 'Envio de Atestado', desc: 'Recebimento e processamento de atestados medicos', showInBot: true, botKeywords: 'atestado,atestado medico,enviar atestado,licenca medica,afastamento,doenca,CID' },
        { name: 'Ferias', desc: 'Gestao de ferias, agendamento e saldos', showInBot: true, botKeywords: 'ferias,agendar ferias,saldo ferias,periodo aquisitivo,abono,programacao ferias' },
        { name: 'Beneficio', desc: 'Gestao de beneficios corporativos (VR, VT, plano de saude)', showInBot: true, botKeywords: 'beneficio,vale refeicao,VR,vale transporte,VT,plano saude,odontologico,seguro vida,cesta basica,gympass' },
        { name: 'Rescisao', desc: 'Processos de desligamento e rescisao contratual', showInBot: true, botKeywords: 'rescisao,demissao,desligamento,aviso previo,homologacao,FGTS,multa rescisoria,pedido demissao' },
        { name: 'Ponto', desc: 'Controle de ponto, ajustes e banco de horas', showInBot: true, botKeywords: 'ponto,banco de horas,hora extra,registro ponto,ajuste ponto,espelho ponto,jornada,atraso,falta' },
        { name: 'Admissao', desc: 'Processos admissionais e onboarding', showInBot: true, botKeywords: 'admissao,contratacao,documentos admissao,exame admissional,onboarding,integracao,novo colaborador' },
        { name: 'Folha de Pagamento', desc: 'Folha de pagamento, holerites e contracheques', showInBot: true, botKeywords: 'holerite,contracheque,folha pagamento,salario,desconto,INSS,IRRF,adiantamento,decimo terceiro,13' },
        { name: 'On Site', desc: 'Atendimento presencial e suporte local', showInBot: true, botKeywords: 'presencial,on site,visita,local,escritorio,agendamento presencial' },
        { name: 'Femsa', desc: 'Atendimento funcionarios Femsa / Coca-Cola', showInBot: true, botKeywords: 'femsa,coca-cola,coca cola,heineken,FEMSA' },
        { name: 'R&S', desc: 'Recrutamento e Selecao', showInBot: true, botKeywords: 'recrutamento,selecao,vaga,emprego,curriculo,oportunidade,candidatura,processo seletivo,entrevista' },
        { name: 'Geral DP', desc: 'Departamento Pessoal - fallback geral', showInBot: true, botKeywords: 'outros,duvida geral,departamento pessoal,dp,rh' },
    ];

    const departments = await Promise.all(
        deptNames.map(d =>
            prisma.department.upsert({
                where: { tenantId_name: { tenantId: tenant.id, name: d.name } },
                update: {
                    description: d.desc,
                    showInBot: d.showInBot,
                    botKeywords: d.botKeywords,
                },
                create: {
                    tenantId: tenant.id,
                    name: d.name,
                    description: d.desc,
                    showInBot: d.showInBot,
                    botKeywords: d.botKeywords,
                },
            })
        )
    );
    console.log(`  ${departments.length} departamentos criados/atualizados`);

    const epPassword = env('EMPRESA_PADRAO_PASSWORD', 'EmpPad#Adm2026');
    const epHashedPassword = await bcrypt.hash(epPassword, 10);
    await prisma.user.upsert({
        where: { tenantId_email: { tenantId: tenant.id, email: 'admin@empresa.com' } },
        update: {
            name: 'Administrador',
            password: epHashedPassword,
            role: 'ADMIN',
            departmentId: departments[0].id,
        },
        create: {
            tenantId: tenant.id,
            name: 'Administrador',
            email: 'admin@empresa.com',
            password: epHashedPassword,
            role: 'ADMIN',
            departmentId: departments[0].id,
        },
    });
    console.log(`  Admin: admin@empresa.com (senha ${epPassword === 'EmpPad#Adm2026' ? 'padrao' : 'via env'})`);

    const botData = {
        enabled: true,
        botName: 'Assistente RH',
        companyName: '',
        personality: 'formal',
        temperature: 0.2,
        greetingMessage: 'Ola! Sou o assistente virtual de RH. Como posso ajudar?',
        fallbackMessage: 'Nao entendi sua solicitacao. Vou transferir para um analista.',
        transferMessage: 'Vou transferir voce para o setor adequado. Aguarde um momento.',
        offlineMessage: 'No momento nao temos analistas disponiveis. Deixe sua mensagem que retornaremos em breve.',
        persona: 'Voce e um assistente virtual de Recursos Humanos, profissional e simpatico. Responda sempre em portugues brasileiro.',
        businessHoursStart: '08:00',
        businessHoursEnd: '18:00',
        priceHandling: '',
        transferOnDiscount: false,
        maxRetries: 2,
        confidenceThreshold: 0.7,
        ragEnabled: false,
        ragTopK: 5,
        ragMinScore: 0.3,
        ragPromptTemplate: 'Use o seguinte contexto da base de conhecimento para responder ao cliente de forma precisa e útil. Se a informação não estiver no contexto, diga que não possui essa informação e encaminhe para um atendente.\n\nCONTEXTO:\n{contexto}',
        followupTemplateName: 'followup_reminder',
        reengagementTemplateName: 'hello_world',
        paymentTemplateName: 'payment_reminder',
    };

    await prisma.botConfig.upsert({
        where: { tenantId: tenant.id },
        update: botData,
        create: { tenantId: tenant.id, ...botData },
    });
    console.log('  BotConfig: Assistente RH (formal, 0.2 temp, RAG off)');

    const intentDeptMap: Record<string, string> = {
        envio_atestado: 'Envio de Atestado',
        ferias: 'Ferias',
        beneficio: 'Beneficio',
        rescisao: 'Rescisao',
        ponto: 'Ponto',
        admissao: 'Admissao',
        folha_pagamento: 'Folha de Pagamento',
        on_site: 'On Site',
    };

    const intentRulesData = [
        { name: 'envio_atestado', desc: 'Envio e consulta de atestados medicos', kw: 'atestado,atestado medico,enviar atestado,licenca medica,afastamento,doenca,CID' },
        { name: 'ferias', desc: 'Consultas e solicitacoes de ferias', kw: 'ferias,agendar ferias,saldo ferias,periodo aquisitivo,abono,programacao ferias' },
        { name: 'beneficio', desc: 'Gestao de beneficios corporativos', kw: 'beneficio,vale refeicao,VR,vale transporte,VT,plano saude,odontologico,seguro vida,cesta basica,gympass' },
        { name: 'rescisao', desc: 'Processos de rescisao e desligamento', kw: 'rescisao,demissao,desligamento,aviso previo,homologacao,FGTS,multa rescisoria,pedido demissao' },
        { name: 'ponto', desc: 'Controle de ponto e banco de horas', kw: 'ponto,banco de horas,hora extra,registro ponto,ajuste ponto,espelho ponto,jornada,atraso,falta' },
        { name: 'admissao', desc: 'Processos admissionais e onboarding', kw: 'admissao,contratacao,documentos admissao,exame admissional,onboarding,integracao,novo colaborador' },
        { name: 'folha_pagamento', desc: 'Folha de pagamento e holerites', kw: 'holerite,contracheque,folha pagamento,salario,desconto,INSS,IRRF,adiantamento,decimo terceiro,13' },
        { name: 'on_site', desc: 'Atendimento presencial e suporte local', kw: 'presencial,on site,visita,local,escritorio,agendamento presencial' },
    ];

    await Promise.all(
        intentRulesData.map(r => {
            const dept = departments.find(d => d.name === intentDeptMap[r.name]);
            return prisma.intentRule.upsert({
                where: { tenantId_intentName: { tenantId: tenant.id, intentName: r.name } },
                update: {
                    description: r.desc,
                    keywords: r.kw,
                    departmentId: dept?.id || departments[0].id,
                    priority: r.name === 'on_site' ? 5 : 10,
                    active: true,
                },
                create: {
                    tenantId: tenant.id,
                    intentName: r.name,
                    description: r.desc,
                    keywords: r.kw,
                    departmentId: dept?.id || departments[0].id,
                    priority: r.name === 'on_site' ? 5 : 10,
                    active: true,
                },
            });
        })
    );
    console.log(`  ${intentRulesData.length} intent rules criadas/atualizadas`);
}


async function seedTelos() {
    console.log('\n--- Seed: Telos Consultoria (RH) ---');

    const telosPassword = env('TELOS_ADMIN_PASSWORD', 'Telos#Adm!2026');
    const hashedPassword = await bcrypt.hash(telosPassword, 10);

    const googleApiKey = env('GOOGLE_API_KEY', '');
    const openaiApiKey = env('OPENAI_API_KEY', '');
    const groqApiKey = env('GROQ_API_KEY', '');

    const metaAccessToken = env('META_ACCESS_TOKEN', '');
    const metaPhoneId = env('META_PHONE_ID', '');
    const metaWabaId = env('META_WABA_ID', '');
    const metaVerifyToken = env('META_VERIFY_TOKEN', '');
    const metaAppSecret = env('META_APP_SECRET', '');

    const tenantData = {
        name: 'Telos Consultoria',
        active: true,
        tenantType: 'rh',
        plan: 'pro',
        maxUsers: 20,
        maxContacts: 5000,
        maxMessagesMonth: 50000,
        whatsappProvider: 'meta',
        llmProvider: 'gemini',
        llmFallback: openaiApiKey ? 'openai' : groqApiKey ? 'groq' : 'openai',
        ...(googleApiKey && { googleApiKey }),
        ...(openaiApiKey && { openaiApiKey }),
        ...(groqApiKey && { groqApiKey }),
        ...(metaAccessToken && { metaAccessToken }),
        ...(metaPhoneId && { metaPhoneId }),
        ...(metaWabaId && { metaWabaId }),
        ...(metaVerifyToken && { metaVerifyToken }),
        ...(metaAppSecret && { metaAppSecret }),
        primaryColor: '#D4A017',
        secondaryColor: '#5A5A59',
        accentColor: '#6B6B6B',
        logoUrl: '/uploads/logos/telos-logo.png',
        sidebarLogoUrl: '/uploads/logos/telos-logo.png',
        darkMode: false,
        featureBot: true,
        featureCommercial: false,
        featureFinancial: false,
        featureRag: true,
        featureFlowBuilder: true,
        featureReports: true,
        featureSla: true,
        featureTeams: true,
        featureBilling: false,
        billingPercentExisting: 0,
        billingPercentNew: 0,
        billingSetupDone: false,
        billingValuePerConversation: 0,
        timezone: 'America/Sao_Paulo',
    };

    const tenant = await prisma.tenant.upsert({
        where: { slug: 'telos' },
        update: tenantData,
        create: { slug: 'telos', id: '9475fc50-abed-4cff-bb42-5159fbb03abc', ...tenantData },
    });
    console.log(`  Tenant: ${tenant.name} (${tenant.id})`);
    if (metaAccessToken && metaPhoneId) {
        console.log(`  Meta API: PhoneID=${metaPhoneId} | Token=${metaAccessToken.substring(0, 10)}...`);
    } else {
        console.log('  Meta API: NAO CONFIGURADO (defina META_ACCESS_TOKEN + META_PHONE_ID)');
    }

    const hiddenFromBot = ['Marketing', 'Comercial', 'Recrutamento & Seleção'];
    const deptDefs = [
        { name: 'Ponto & Atestado', desc: 'Controle de ponto, banco de horas e atestados médicos', color: '#2196f3', keywords: 'ponto,banco de horas,atraso,atestado,cid,doença,doenca,declaração,declaracao,licença,licenca,afastamento,espelho de ponto,falta' },
        { name: 'Férias', desc: 'Gestão de férias, agendamento e saldos', color: '#4caf50', keywords: 'férias,ferias,saldo férias,saldo ferias,agendar,período aquisitivo,periodo aquisitivo,abono,recesso' },
        { name: 'Folha de Pagamento', desc: 'Holerites, contracheques e folha', color: '#ff9800', keywords: 'holerite,hora extra,adicional noturno,desconto,remuneração,remuneracao,salário,salario,contracheque,13,décimo terceiro,decimo terceiro,INSS,IRRF,adiantamento' },
        { name: 'Benefícios', desc: 'Plano de saúde, VR, VT, seguro vida', color: '#9c27b0', keywords: 'plano de saúde,plano de saude,VR,VT,seguro vida,vale refeição,vale refeicao,vale transporte,gympass,convênio,convenio,odontológico,odontologico' },
        { name: 'Rescisão', desc: 'Processos de desligamento e rescisão contratual', color: '#f44336', keywords: 'demissão,demissao,desligamento,aviso prévio,aviso previo,documentos rescisão,documentos rescisao,FGTS,homologação,homologacao,kit rescisório,kit rescisorio' },
        { name: 'Admissão', desc: 'Processos admissionais e onboarding', color: '#00bcd4', keywords: 'onboarding,contratação,contratacao,exame admissional,documentos admissão,documentos admissao,integração,integracao,novo colaborador' },
        { name: 'Marketing', desc: 'Atendimento via redes sociais e campanhas', color: '#e91e63', keywords: 'rede social,instagram,facebook,linkedin,campanha,divulgação,divulgacao,comunicação,comunicacao' },
        { name: 'On-site Femsa', desc: 'Atendimento prioritário para colaboradores Femsa / Coca-Cola', color: '#d32f2f', keywords: 'femsa,coca-cola,coca cola,heineken,on site,presencial' },
        { name: 'Geral DP', desc: 'Departamento Pessoal - fallback geral', color: '#607d8b', keywords: 'outros,dúvida geral,duvida geral,departamento pessoal,dp' },
        { name: 'Financeiro', desc: 'Pagamentos, notas fiscais e boletos', color: '#795548', keywords: 'financeiro,pagamento,nota fiscal,boleto,fatura,comprovante' },
        { name: 'Comercial', desc: 'Propostas comerciais e novos contratos', color: '#ff5722', keywords: 'orçamento,orcamento,proposta,contrato,serviço,servico,cotação,cotacao,consultor,parceria' },
        { name: 'Recrutamento & Seleção', desc: 'Vagas e processos seletivos', color: '#3f51b5', keywords: 'vaga,emprego,currículo,curriculo,oportunidade,candidatura,processo seletivo,seleção,selecao,candidato,entrevista' },
    ];

    const departments = await Promise.all(
        deptDefs.map(d => {
            const visible = !hiddenFromBot.includes(d.name);
            return prisma.department.upsert({
                where: { tenantId_name: { tenantId: tenant.id, name: d.name } },
                update: { description: d.desc, showInBot: visible, botKeywords: d.keywords, color: d.color },
                create: { tenantId: tenant.id, name: d.name, description: d.desc, showInBot: visible, botKeywords: d.keywords, color: d.color },
            });
        })
    );
    console.log(`  ${departments.length} departamentos criados/atualizados`);

    const geralDpDeptId = departments.find(d => d.name === 'Geral DP')?.id || departments[0].id;
    await prisma.user.upsert({
        where: { tenantId_email: { tenantId: tenant.id, email: 'admin@telos.com.br' } },
        update: {
            name: 'Admin Telos',
            password: hashedPassword,
            role: 'ADMIN',
            departmentId: geralDpDeptId,
        },
        create: {
            tenantId: tenant.id,
            name: 'Admin Telos',
            email: 'admin@telos.com.br',
            password: hashedPassword,
            role: 'ADMIN',
            departmentId: geralDpDeptId,
        },
    });
    console.log(`  Admin: admin@telos.com.br (senha ${telosPassword === 'Telos#Adm!2026' ? 'padrao' : 'via env'})`);

    const botData = {
        enabled: true,
        botName: 'Assistente Telos',
        companyName: 'Telos Consultoria',
        personality: 'professional',
        temperature: 0.2,
        greetingMessage: 'Olá! Sou o assistente virtual da Telos Consultoria. Como posso te ajudar hoje?',
        fallbackMessage: 'Desculpa, não consegui entender. Pode reformular sua dúvida?',
        transferMessage: 'Vou acionar a equipe pra te ajudar com isso.',
        offlineMessage: 'No momento estamos fora do horário de atendimento. Deixe sua mensagem que retornaremos no próximo dia útil.',
        persona: 'Você é o assistente virtual da Telos Consultoria, empresa de trabalho temporário (Lei 6.019/74). Seu papel principal é TRIAGEM: identificar o assunto, resolver dúvidas simples (FAQ, orientações) conversando, e só acionar o DP quando a questão exigir ação humana (acesso a sistema, dados pessoais, documentos). TODOS os colaboradores são temporários — nunca pergunte CLT vs temporário. Seja profissional, objetivo e responda sempre em português brasileiro.',
        businessHoursStart: '08:00',
        businessHoursEnd: '18:00',
        priceHandling: '',
        transferOnDiscount: false,
        maxRetries: 2,
        confidenceThreshold: 0.6,
        ragEnabled: true,
        ragTopK: 5,
        ragMinScore: 0.3,
        ragPromptTemplate: 'Use o seguinte contexto da base de conhecimento para responder ao colaborador de forma precisa e útil. Se a informação não estiver no contexto, diga que vai verificar.\n\nCONTEXTO:\n{contexto}',
        followupTemplateName: 'followup_reminder',
        reengagementTemplateName: 'hello_world',
        paymentTemplateName: '',
    };

    await prisma.botConfig.upsert({
        where: { tenantId: tenant.id },
        update: botData,
        create: { tenantId: tenant.id, ...botData },
    });
    console.log('  BotConfig: Assistente Telos (triage-first, 0.2 temp, RAG on)');

    const intentDeptMap: Record<string, string> = {
        ponto_atestado: 'Ponto & Atestado',
        ferias: 'Férias',
        folha_pagamento: 'Folha de Pagamento',
        beneficios: 'Benefícios',
        rescisao: 'Rescisão',
        admissao: 'Admissão',
        on_site_femsa: 'On-site Femsa',
        geral_dp: 'Geral DP',
        financeiro: 'Financeiro',
    };

    const intentRulesData = [
        { name: 'ponto_atestado', desc: 'Controle de ponto, banco de horas e atestados médicos', kw: 'ponto,banco de horas,atraso,atestado,cid,doença,doenca,declaração,declaracao,licença,licenca,afastamento,espelho de ponto,falta,apuração,apuracao,frequência,frequencia,nexti,batida,jornada', priority: 10 },
        { name: 'ferias', desc: 'Consultas e solicitações de férias', kw: 'férias,ferias,saldo férias,saldo ferias,agendar,período aquisitivo,periodo aquisitivo,abono,recesso,programação férias', priority: 10 },
        { name: 'folha_pagamento', desc: 'Folha de pagamento, holerites e contracheques', kw: 'holerite,hora extra,adicional noturno,desconto,remuneração,remuneracao,salário,salario,contracheque,13,décimo terceiro,decimo terceiro,INSS,IRRF,adiantamento,demonstrativo', priority: 10 },
        { name: 'beneficios', desc: 'Gestão de benefícios corporativos', kw: 'plano de saúde,plano de saude,VR,VT,seguro vida,vale refeição,vale refeicao,vale transporte,gympass,convênio,convenio,odontológico,odontologico,benefício,beneficio', priority: 10 },
        { name: 'rescisao', desc: 'Processos de rescisão e desligamento', kw: 'demissão,demissao,desligamento,aviso prévio,aviso previo,documentos rescisão,documentos rescisao,FGTS,homologação,homologacao,kit rescisório,kit rescisorio,rescisão,rescisao', priority: 10 },
        { name: 'admissao', desc: 'Processos admissionais e onboarding', kw: 'onboarding,contratação,contratacao,exame admissional,documentos admissão,documentos admissao,integração,integracao,novo colaborador,admissão,admissao', priority: 10 },
        { name: 'on_site_femsa', desc: 'Atendimento prioritário Femsa / Coca-Cola', kw: 'femsa,coca-cola,coca cola,heineken,on site,presencial', priority: 5 },
        { name: 'geral_dp', desc: 'Departamento Pessoal - fallback geral', kw: 'outros,dúvida geral,duvida geral,departamento pessoal,dp,rh', priority: 15 },
        { name: 'financeiro', desc: 'Pagamentos, notas fiscais e boletos', kw: 'financeiro,pagamento,nota fiscal,boleto,fatura,comprovante,cobrança,cobranca,reembolso', priority: 10 },
    ];

    await Promise.all(
        intentRulesData.map(r => {
            const dept = departments.find(d => d.name === intentDeptMap[r.name]);
            return prisma.intentRule.upsert({
                where: { tenantId_intentName: { tenantId: tenant.id, intentName: r.name } },
                update: {
                    description: r.desc,
                    keywords: r.kw,
                    departmentId: dept?.id || departments[0].id,
                    priority: r.priority,
                    active: true,
                    autoAssign: true,
                },
                create: {
                    tenantId: tenant.id,
                    intentName: r.name,
                    description: r.desc,
                    keywords: r.kw,
                    departmentId: dept?.id || departments[0].id,
                    priority: r.priority,
                    active: true,
                    autoAssign: true,
                },
            });
        })
    );
    console.log(`  ${intentRulesData.length} intent rules criadas/atualizadas`);

    const positions = [
        { name: 'Diretor', slug: 'diretor', level: 0, visibilityScope: 'all', color: '#1a237e', icon: 'shield' },
        { name: 'Coordenador', slug: 'coordenador', level: 1, visibilityScope: 'department', color: '#303f9f', icon: 'users' },
        { name: 'Analista', slug: 'analista', level: 2, visibilityScope: 'self', color: '#5c6bc0', icon: 'user' },
    ];

    const createdPositions = await Promise.all(
        positions.map(p => prisma.position.upsert({
            where: { tenantId_name: { tenantId: tenant.id, name: p.name } },
            update: { slug: p.slug, level: p.level, visibilityScope: p.visibilityScope, color: p.color, icon: p.icon },
            create: { tenantId: tenant.id, ...p },
        }))
    );
    console.log(`  ${createdPositions.length} cargos criados (Diretor, Coordenador, Analista)`);

    const analistaPos = createdPositions.find(p => p.name === 'Analista');

    const adminUser = await prisma.user.findFirst({ where: { tenantId: tenant.id, email: 'admin@telos.com.br' } });
    const diretorPos = createdPositions.find(p => p.name === 'Diretor');
    if (adminUser && diretorPos) {
        await prisma.user.update({ where: { id: adminUser.id }, data: { positionId: diretorPos.id } });
    }

    const deptIds: Record<string, string> = {};
    for (const d of departments) {
        deptIds[d.name] = d.id;
    }
    const pontoDeptId = deptIds['Ponto & Atestado'] || departments[0].id;
    const folhaDeptId = deptIds['Folha de Pagamento'] || departments[0].id;
    const beneficiosDeptId = deptIds['Benefícios'] || departments[0].id;
    const femsaDeptId = deptIds['On-site Femsa'] || departments[0].id;
    const feriasDeptId = deptIds['Férias'] || departments[0].id;
    const rescisaoDeptId = deptIds['Rescisão'] || departments[0].id;
    const admissaoDeptId = deptIds['Admissão'] || departments[0].id;
    const financeiroDeptId = deptIds['Financeiro'] || departments[0].id;

    const agents = [
        { name: 'Ana Silva', email: 'ana.silva@telos.com.br', deptId: pontoDeptId, posId: analistaPos?.id },
        { name: 'Carlos Santos', email: 'carlos.santos@telos.com.br', deptId: folhaDeptId, posId: analistaPos?.id },
        { name: 'Juliana Costa', email: 'juliana.costa@telos.com.br', deptId: beneficiosDeptId, posId: analistaPos?.id },
        { name: 'Pedro Oliveira', email: 'pedro.oliveira@telos.com.br', deptId: geralDpDeptId, posId: analistaPos?.id },
        { name: 'Mariana Souza', email: 'mariana.souza@telos.com.br', deptId: feriasDeptId, posId: analistaPos?.id },
        { name: 'Lucas Almeida', email: 'lucas.almeida@telos.com.br', deptId: rescisaoDeptId, posId: analistaPos?.id },
        { name: 'Fernanda Lima', email: 'fernanda.lima@telos.com.br', deptId: admissaoDeptId, posId: analistaPos?.id },
        { name: 'Rafael Mendes', email: 'rafael.mendes@telos.com.br', deptId: financeiroDeptId, posId: analistaPos?.id },
        { name: 'Patrícia Rocha', email: 'patricia.rocha@telos.com.br', deptId: femsaDeptId, posId: analistaPos?.id },
    ];

    const createdAgents: Array<{ email: string; id: string; deptId: string }> = [];
    for (const ag of agents) {
        const user = await prisma.user.upsert({
            where: { tenantId_email: { tenantId: tenant.id, email: ag.email } },
            update: { name: ag.name, password: hashedPassword, role: 'AGENT', departmentId: ag.deptId, positionId: ag.posId, managerId: adminUser?.id },
            create: { tenantId: tenant.id, name: ag.name, email: ag.email, password: hashedPassword, role: 'AGENT', departmentId: ag.deptId, positionId: ag.posId, managerId: adminUser?.id },
        });
        createdAgents.push({ email: ag.email, id: user.id, deptId: ag.deptId });
    }
    console.log(`  ${agents.length} atendentes criados`);

    const multiDeptAssignments: Array<{ email: string; departmentIds: string[] }> = [
        { email: 'ana.silva@telos.com.br', departmentIds: [pontoDeptId, beneficiosDeptId] },
        { email: 'pedro.oliveira@telos.com.br', departmentIds: [geralDpDeptId, beneficiosDeptId, pontoDeptId] },
        { email: 'carlos.santos@telos.com.br', departmentIds: [folhaDeptId] },
        { email: 'juliana.costa@telos.com.br', departmentIds: [beneficiosDeptId] },
        { email: 'mariana.souza@telos.com.br', departmentIds: [feriasDeptId] },
        { email: 'lucas.almeida@telos.com.br', departmentIds: [rescisaoDeptId] },
        { email: 'fernanda.lima@telos.com.br', departmentIds: [admissaoDeptId] },
        { email: 'rafael.mendes@telos.com.br', departmentIds: [financeiroDeptId] },
        { email: 'patricia.rocha@telos.com.br', departmentIds: [femsaDeptId] },
    ];

    for (const assignment of multiDeptAssignments) {
        const agent = createdAgents.find(a => a.email === assignment.email);
        if (!agent) continue;
        for (const deptId of assignment.departmentIds) {
            const isPrimary = deptId === agent.deptId;
            await prisma.userDepartment.upsert({
                where: { userId_departmentId: { userId: agent.id, departmentId: deptId } },
                update: { isPrimary },
                create: { userId: agent.id, departmentId: deptId, isPrimary },
            });
        }
    }

    if (adminUser) {
        await prisma.userDepartment.upsert({
            where: { userId_departmentId: { userId: adminUser.id, departmentId: geralDpDeptId } },
            update: { isPrimary: true },
            create: { userId: adminUser.id, departmentId: geralDpDeptId, isPrimary: true },
        });
    }
    console.log('  UserDepartment junction records criados');

    await prisma.hierarchyNode.deleteMany({ where: { tenantId: tenant.id } });

    const allUsers = await prisma.user.findMany({
        where: { tenantId: tenant.id },
        select: { id: true, email: true, name: true, role: true, departmentId: true },
    });
    const userByEmail = (email: string) => allUsers.find(u => u.email === email);

    const botDepartments = departments.filter(d =>
        !['Marketing', 'Comercial', 'Recrutamento & Seleção'].includes(d.name)
    );

    const deptAgentsMap: Record<string, string[]> = {
        'Ponto & Atestado': ['ana.silva@telos.com.br'],
        'Folha de Pagamento': ['carlos.santos@telos.com.br'],
        'Benefícios': ['juliana.costa@telos.com.br'],
        'Geral DP': ['pedro.oliveira@telos.com.br'],
        'Férias': ['mariana.souza@telos.com.br'],
        'Rescisão': ['lucas.almeida@telos.com.br'],
        'Admissão': ['fernanda.lima@telos.com.br'],
        'Financeiro': ['rafael.mendes@telos.com.br'],
        'On-site Femsa': ['patricia.rocha@telos.com.br'],
    };

    const adminNode = await prisma.hierarchyNode.create({
        data: {
            tenantId: tenant.id,
            type: 'manager',
            label: 'Admin Telos',
            color: '#1a237e',
            status: 'online',
            flowNodeId: 'node-admin',
            positionX: 600,
            positionY: 0,
            userId: adminUser?.id,
        },
    });

    const graphNodes: Array<{ id: string; type: string; data: any; position: { x: number; y: number } }> = [];
    const graphEdges: Array<{ id: string; source: string; target: string }> = [];

    graphNodes.push({
        id: 'node-admin',
        type: 'manager',
        data: { label: 'Admin Telos', userId: adminUser?.id, color: '#1a237e' },
        position: { x: 600, y: 0 },
    });

    for (let i = 0; i < botDepartments.length; i++) {
        const dept = botDepartments[i];
        const col = i % 3;
        const row = Math.floor(i / 3);
        const baseX = 100 + col * 400;
        const baseY = 150 + row * 300;

        const deptNode = await prisma.hierarchyNode.create({
            data: {
                tenantId: tenant.id,
                type: 'department',
                label: dept.name,
                color: dept.color || '#607d8b',
                status: 'online',
                flowNodeId: `node-dept-${i}`,
                positionX: baseX,
                positionY: baseY,
                parentId: adminNode.id,
                departmentId: dept.id,
            },
        });

        graphNodes.push({
            id: `node-dept-${i}`,
            type: 'department',
            data: { label: dept.name, departmentId: dept.id, color: dept.color },
            position: { x: baseX, y: baseY },
        });
        graphEdges.push({ id: `edge-admin-dept-${i}`, source: 'node-admin', target: `node-dept-${i}` });

        const agentEmails = deptAgentsMap[dept.name] || [];
        for (let ai = 0; ai < agentEmails.length; ai++) {
            const agUser = userByEmail(agentEmails[ai]);
            if (!agUser) continue;
            await prisma.hierarchyNode.create({
                data: {
                    tenantId: tenant.id,
                    type: 'agent',
                    label: agUser.name,
                    color: '#5c6bc0',
                    status: 'online',
                    flowNodeId: `node-agent-${i}-${ai}`,
                    positionX: baseX + (ai * 180),
                    positionY: baseY + 120,
                    parentId: deptNode.id,
                    userId: agUser.id,
                },
            });
            graphNodes.push({
                id: `node-agent-${i}-${ai}`,
                type: 'agent',
                data: { label: agUser.name, userId: agUser.id, color: '#5c6bc0' },
                position: { x: baseX + (ai * 180), y: baseY + 120 },
            });
            graphEdges.push({ id: `edge-dept-agent-${i}-${ai}`, source: `node-dept-${i}`, target: `node-agent-${i}-${ai}` });
        }
    }

    const hierarchyGraph = { nodes: graphNodes, edges: graphEdges };

    await prisma.hierarchyConfig.upsert({
        where: { tenantId_name: { tenantId: tenant.id, name: 'flow' } },
        update: { graphData: JSON.stringify(hierarchyGraph) },
        create: { tenantId: tenant.id, name: 'flow', graphData: JSON.stringify(hierarchyGraph) },
    });

    const totalNodes = await prisma.hierarchyNode.count({ where: { tenantId: tenant.id } });
    console.log(`  ${totalNodes} hierarchy nodes criados (admin → departamentos → atendentes)`);
    console.log('  HierarchyConfig (flow) salvo para o Flow Builder');

    const faqEntries = [
        { q: 'Como enviar atestado médico?', a: 'Você pode enviar a foto do atestado diretamente por este WhatsApp. Importante: remova o CID (código da doença) antes de enviar, pois é uma informação sigilosa. Se foi apenas uma consulta rápida sem afastamento, solicite uma Declaração de Comparecimento ao médico.' },
        { q: 'Como solicitar férias?', a: 'As férias devem ser programadas com antecedência mínima de 30 dias. Procure seu gestor para alinhar o período e então entre em contato conosco para formalizar o pedido. Você pode parcelar em até 3 períodos: um de no mínimo 14 dias e os demais de no mínimo 5 dias cada.' },
        { q: 'Onde encontro meu holerite?', a: 'Seu holerite fica disponível no portal do colaborador. Se não tem acesso ou não encontrou, nos envie seu CPF e empresa que verificamos para você.' },
        { q: 'Quanto tempo demora o processo de rescisão?', a: 'O processo de rescisão tem 4 etapas: 1) Apuração de ponto (ponto precisa estar fechado no Nexti), 2) Cálculo da rescisão, 3) Homologação, 4) Pagamento. O prazo varia conforme o tipo de desligamento, mas o pagamento deve ser efetuado em até 10 dias úteis após a homologação.' },
        { q: 'Quais benefícios estão disponíveis?', a: 'Os benefícios variam por empresa cliente, mas geralmente incluem: Vale Refeição (VR), Vale Transporte (VT), Plano de Saúde, Plano Odontológico, Seguro de Vida, e em algumas empresas Gympass e Cesta Básica. Para saber quais benefícios sua empresa oferece, consulte seu RH ou nos pergunte.' },
        { q: 'Quanto tempo dura a licença maternidade?', a: 'A licença maternidade é de 120 dias (cerca de 4 meses). Algumas empresas participam do programa Empresa Cidadã que estende para 180 dias (6 meses). A licença paternidade é de 5 dias corridos, podendo ser estendida para 20 dias em empresas do Empresa Cidadã.' },
        { q: 'O que é declaração de comparecimento?', a: 'A Declaração de Comparecimento é um documento emitido pelo médico quando você foi à consulta mas NÃO precisa de afastamento. Diferente do atestado, a declaração justifica apenas o período da consulta (geralmente algumas horas) sem necessidade de abonar o dia inteiro. Solicite ao médico quando a consulta for rápida e você retornar ao trabalho no mesmo dia.' },
        { q: 'Como funciona o seguro desemprego?', a: 'O seguro desemprego para temporários é processado pelo DP da Telos. Quando seu contrato terminar, o DP cuida de toda a documentação necessária. Se precisar de informações sobre o andamento, entre em contato que verificamos.' },
        { q: 'O que é adicional noturno?', a: 'O adicional noturno é um acréscimo de 20% sobre a hora normal de trabalho para quem trabalha entre 22h e 5h. O valor deve constar no seu holerite. Se você trabalha nesse horário e não está recebendo, entre em contato que verificamos.' },
        { q: 'Quem pode solicitar declaração de vínculo empregatício?', a: 'Todo colaborador ativo pode solicitar uma declaração de vínculo empregatício para fins de comprovação de renda, financiamento ou outros. Envie seu CPF, nome da empresa e o motivo da declaração que providenciamos.' },
        { q: 'Como funciona o abono de falta?', a: 'Faltas podem ser abonadas mediante apresentação de atestado médico (até 15 dias) ou declaração de comparecimento (horas). Outras situações previstas em lei também permitem abono: falecimento de familiar (2 dias), casamento (3 dias), doação de sangue (1 dia por ano), alistamento eleitoral (2 dias).' },
        { q: 'Meu plano de saúde foi cancelado sem aviso, o que faço?', a: 'Se seu plano de saúde foi cancelado sem aviso prévio, entre em contato conosco imediatamente informando seu CPF e empresa. Verificaremos o motivo do cancelamento e providenciaremos a regularização o mais rápido possível.' },
        { q: 'Como funciona o banco de horas?', a: 'O banco de horas é um sistema de compensação de jornada. As horas trabalhadas além da jornada normal são computadas como crédito, e horas não trabalhadas como débito. O saldo deve ser compensado conforme acordo coletivo da categoria — geralmente em até 6 meses. Se o saldo não for compensado no prazo, as horas extras devem ser pagas com adicional de no mínimo 50%. Você pode consultar seu saldo no espelho de ponto no Nexti.' },
        { q: 'Como enviar atestado pelo WhatsApp?', a: 'Envie a foto do atestado diretamente neste chat. Antes de fotografar, cubra ou remova o CID (código da doença) — essa informação é sigilosa e protegida por lei. O atestado deve conter: nome do médico, CRM, data, período de afastamento e assinatura. Atestados de até 15 dias são abonados automaticamente. Acima de 15 dias, encaminhamos para o INSS.' },
        { q: 'Como funciona o contrato temporário na Telos?', a: 'A Telos trabalha exclusivamente com contratos temporários, regidos pela Lei 6.019/74. O contrato tem prazo determinado de até 180 dias, prorrogável por mais 90 dias. Temporários têm direito a FGTS, férias proporcionais + 1/3, 13º proporcional, adicional noturno, vale transporte e benefícios iguais aos da empresa tomadora. No término do contrato, o DP da Telos cuida de toda a documentação de rescisão, FGTS e seguro desemprego.' },
        { q: 'Como funciona o vale transporte (VT)?', a: 'O vale transporte é um benefício legal obrigatório. A empresa pode descontar até 6% do salário base do colaborador para custear o VT. Se o valor do transporte for inferior a 6% do salário, desconta-se o valor real. Para solicitar ou alterar o VT, informe a rota (endereço, linhas de ônibus/metrô utilizadas). A recarga é feita mensalmente antes do início do mês.' },
        { q: 'O que é abono pecuniário de férias?', a: 'O abono pecuniário é a "venda" de até 1/3 das férias. Em vez de tirar 30 dias de descanso, você pode optar por trabalhar 10 dias e receber o valor correspondente como remuneração extra, além do salário de férias. A solicitação deve ser feita até 15 dias antes do término do período aquisitivo. É um direito do colaborador — a empresa não pode negar.' },
        { q: 'Quais documentos preciso para admissão?', a: 'Para admissão, geralmente são necessários: RG, CPF, carteira de trabalho (física ou digital — CTPS), comprovante de residência atualizado, título de eleitor, certificado de reservista (homens), certidão de nascimento ou casamento, PIS/PASEP, foto 3x4, dados bancários para depósito de salário, e ASO (Atestado de Saúde Ocupacional) do exame admissional. Para dependentes (IR ou plano de saúde): certidão de nascimento dos filhos e CPF.' },
        { q: 'Como funciona o processo de rescisão na Telos?', a: 'O processo de rescisão tem 4 etapas bem definidas: 1) Apuração de ponto — o ponto do colaborador no Nexti precisa estar fechado (sem pendências de batida). Se houver pendência, ela deve ser resolvida antes. 2) Cálculo da rescisão — após o ponto fechado, calculamos todos os valores (saldo de salário, férias proporcionais, 13º proporcional). 3) Homologação — conferência dos valores e assinatura dos documentos. 4) Pagamento — deve ser efetuado em até 10 dias corridos após o término do contrato.' },
        { q: 'Como funcionam as férias para temporários?', a: 'Temporários têm direito a férias proporcionais (1/12 por mês trabalhado) + 1/3 constitucional. Como o contrato é por prazo determinado, as férias geralmente são indenizadas (pagas) no término do contrato, e não gozadas. Se o contrato for longo o suficiente, pode haver gozo de férias proporcionais durante a vigência, a critério da empresa tomadora e da Telos.' },
        { q: 'O que acontece quando meu contrato temporário termina?', a: 'Ao término do contrato temporário, você recebe: saldo de salário, férias proporcionais + 1/3, 13º proporcional, e saque do FGTS (sem multa de 40%, pois não é demissão sem justa causa). O DP da Telos cuida de toda a documentação de rescisão, incluindo FGTS e seguro desemprego. O pagamento é feito em até 10 dias após o término.' },
        { q: 'Como funciona o 13º salário?', a: 'O 13º salário é pago em duas parcelas. A primeira parcela (adiantamento de 50%) deve ser paga entre 1º de fevereiro e 30 de novembro. A segunda parcela (com descontos de INSS e IR) deve ser paga até 20 de dezembro. O valor é proporcional aos meses trabalhados no ano. Quem trabalhou o ano inteiro recebe o salário integral. Quem foi admitido durante o ano recebe proporcional (1/12 por mês trabalhado, sendo que 15 dias ou mais no mês conta como mês cheio).' },
        { q: 'Como solicitar o Gympass/Wellhub?', a: 'O Gympass (agora Wellhub) é um benefício que depende da empresa cliente. Se a sua empresa oferece, você pode ativar pelo app do Wellhub usando seu e-mail corporativo ou CPF. Os planos variam de valor e dão acesso a academias, estúdios, terapia online e outros. Se não sabe se sua empresa tem convênio, nos informe sua empresa que verificamos.' },
        { q: 'Como funciona o adicional de insalubridade?', a: 'O adicional de insalubridade é pago para quem trabalha em condições insalubres, conforme laudo técnico (PPRA/LTCAT). Os graus são: mínimo (10%), médio (20%) e máximo (40%) sobre o salário mínimo. A base de cálculo pode variar por convenção coletiva. Se você acredita que seu trabalho é insalubre e não está recebendo o adicional, precisamos verificar o laudo da sua função.' },
        { q: 'Qual o prazo para entrega do atestado médico?', a: 'O ideal é entregar o atestado o mais rápido possível, preferencialmente no mesmo dia ou no dia seguinte ao retorno ao trabalho. A maioria das empresas estabelece prazo de até 48 horas para entrega. Atestados entregues fora do prazo podem não ser aceitos para abono da falta, dependendo da política interna da empresa e da convenção coletiva.' },
        { q: 'Como funciona a licença paternidade?', a: 'A licença paternidade é de 5 dias corridos a partir do nascimento do filho. Empresas que participam do programa Empresa Cidadã podem estender para 20 dias corridos. A licença também se aplica em casos de adoção. O colaborador deve apresentar a certidão de nascimento do filho para justificar a ausência e ativar o benefício.' },
        { q: 'Contrato temporário tem aviso prévio?', a: 'No contrato temporário padrão (Lei 6.019/74) NÃO há aviso prévio, pois o contrato já tem data de término definida. Se houver rescisão antecipada por iniciativa da empresa, o colaborador recebe as verbas rescisórias proporcionais. O contrato temporário pode durar até 180 dias, prorrogável por mais 90 dias.' },
        { q: 'Qual o horário de atendimento da Telos?', a: 'O atendimento da Telos funciona de segunda a sexta, das 08:00 às 18:00 (horário de Brasília). Fora desse horário, deixe sua mensagem que retornaremos no próximo dia útil.' },
        { q: 'O que é o Nexti?', a: 'O Nexti é o sistema de gestão de ponto utilizado pela Telos. Nele você pode consultar seu espelho de ponto, ver registros de entrada/saída, banco de horas e solicitar ajustes. Se tiver dúvidas sobre como acessar ou usar o Nexti, entre em contato conosco.' },
    ];

    const docTitle = 'FAQ Telos - Base de Conhecimento';
    const fullContent = faqEntries.map(e => `Pergunta: ${e.q}\nResposta: ${e.a}`).join('\n\n');

    const doc = await prisma.knowledgeDocument.upsert({
        where: { tenantId_title: { tenantId: tenant.id, title: docTitle } },
        update: { content: fullContent, totalChunks: faqEntries.length, status: 'ready', fileType: 'text' },
        create: { tenantId: tenant.id, title: docTitle, description: 'FAQ completa para triagem de DP', content: fullContent, totalChunks: faqEntries.length, status: 'ready', fileType: 'text' },
    });

    await prisma.knowledgeChunk.deleteMany({ where: { documentId: doc.id } });
    await Promise.all(
        faqEntries.map((entry, idx) => prisma.knowledgeChunk.create({
            data: {
                tenantId: tenant.id,
                documentId: doc.id,
                content: `Pergunta: ${entry.q}\nResposta: ${entry.a}`,
                chunkIndex: idx,
                metadata: JSON.stringify({ question: entry.q, source: 'faq_seed' }),
            },
        }))
    );
    console.log(`  ${faqEntries.length} FAQ chunks criados (base de conhecimento RAG)`);

    await prisma.$executeRawUnsafe(`ALTER TABLE knowledge_chunks ADD COLUMN IF NOT EXISTS search_vector tsvector`);
    await prisma.$executeRawUnsafe(`UPDATE knowledge_chunks SET search_vector = to_tsvector('portuguese', content) WHERE search_vector IS NULL`);
    await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_search_vector ON knowledge_chunks USING GIN(search_vector)`);
    await prisma.$executeRawUnsafe("CREATE OR REPLACE FUNCTION knowledge_chunks_search_vector_trigger() RETURNS trigger AS $fn$ BEGIN NEW.search_vector := to_tsvector('portuguese', NEW.content); RETURN NEW; END $fn$ LANGUAGE plpgsql");
    await prisma.$executeRawUnsafe("DROP TRIGGER IF EXISTS trg_knowledge_chunks_search_vector ON knowledge_chunks");
    await prisma.$executeRawUnsafe("CREATE TRIGGER trg_knowledge_chunks_search_vector BEFORE INSERT OR UPDATE OF content ON knowledge_chunks FOR EACH ROW EXECUTE FUNCTION knowledge_chunks_search_vector_trigger()");
    console.log('  search_vector column + GIN index + auto-trigger criados');

    console.log('\n  --- Resumo Telos ---');
    console.log(`  Tenant:        ${tenant.name} (${tenant.id})`);
    console.log(`  Slug:          ${tenant.slug}`);
    console.log(`  Login:         admin@telos.com.br / ${telosPassword === 'Telos#Adm!2026' ? 'Telos#Adm!2026' : '(via TELOS_ADMIN_PASSWORD env)'}`);
    console.log(`  URL:           /org/${tenant.slug}/login`);
    console.log(`  Branding:      ${tenantData.primaryColor} | ${tenantData.secondaryColor} | ${tenantData.accentColor}`);
    console.log(`  Logo:          ${tenantData.logoUrl || 'nenhuma'}`);
    console.log(`  Departamentos: ${departments.map(d => d.name).join(', ')}`);
    console.log(`  Intent Rules:  ${intentRulesData.map(r => r.name).join(', ')}`);
    console.log(`  Cargos:        ${createdPositions.map(p => `${p.name}(L${p.level})`).join(', ')}`);
    console.log(`  Atendentes:    ${agents.map(a => a.name).join(', ')}`);
    console.log(`  Hierarquia:    Admin → ${botDepartments.length} departamentos → atendentes`);
    console.log(`  FAQ/RAG:       ${faqEntries.length} entradas`);
    console.log(`  Meta API:      ${metaAccessToken && metaPhoneId ? 'CONFIGURADO' : 'NAO CONFIGURADO'}`);
    if (metaAccessToken && metaPhoneId) {
        console.log(`    Phone ID:    ${metaPhoneId}`);
        console.log(`    WABA ID:     ${metaWabaId || 'NAO DEFINIDO'}`);
        console.log(`    Verify:      ${metaVerifyToken || 'NAO DEFINIDO'}`);
        console.log(`    App Secret:  ${metaAppSecret ? 'OK' : 'NAO DEFINIDO'}`);
    }
    console.log(`  Atend. senha:  ${telosPassword === 'Telos#Adm!2026' ? 'Telos#Adm!2026 (mesma do admin)' : '(via TELOS_ADMIN_PASSWORD env)'}`);
}

async function main() {
    console.log('===========================================');
    console.log('  Plataforma - Database Seed');
    console.log('===========================================');

    await seedSuperAdmin();
    await seedEmpresaPadrao();
    await seedTelos();

    console.log('\n===========================================');
    console.log('  Seed concluido!');
    console.log('===========================================');
    console.log('\n  Logins (senhas padrao se nao definidas via env):');
    console.log('  - SuperAdmin: superadmin@acelera-it.com');
    console.log('  - RH Admin:   admin@empresa.com');
    console.log('  - Telos:      admin@telos.com.br');
    console.log('\n  URLs:');
    console.log('  - SuperAdmin: /superadmin/login');
    console.log('  - RH:         /org/empresa-padrao/login');
    console.log('  - Telos:      /org/telos/login');
    console.log('\n  Variaveis de ambiente obrigatorias:');
    console.log('  - DATABASE_URL, JWT_SECRET, ENCRYPTION_KEY');
    console.log('  - META_ACCESS_TOKEN + META_PHONE_ID (WhatsApp Meta API - Telos)');
    console.log('  - META_WABA_ID, META_VERIFY_TOKEN, META_APP_SECRET (Meta - opcional)');
    console.log('');
}

main()
    .catch((e) => {
        console.error(e);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
