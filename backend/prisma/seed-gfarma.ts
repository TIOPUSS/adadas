import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

function env(key: string, fallback = ''): string {
    return process.env[key] || fallback;
}

async function seedSuperAdmin() {
    console.log('\n--- Seed: SuperAdmin ---');

    const password = env('SUPERADMIN_PASSWORD', 'admin123');
    const hashedPassword = await bcrypt.hash(password, 10);

    const sa = await prisma.superAdmin.upsert({
        where: { email: 'superadmin@empresa.com' },
        update: {
            name: 'Super Admin',
            active: true,
        },
        create: {
            email: 'superadmin@empresa.com',
            password: hashedPassword,
            name: 'Super Admin',
            active: true,
        },
    });
    console.log(`  SuperAdmin: ${sa.email} (${sa.id})`);
    if (password === 'admin123') {
        console.log('  [!] Usando senha padrao. Defina SUPERADMIN_PASSWORD em producao!');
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
        { name: 'Envio de Atestado', desc: 'Recebimento e processamento de atestados medicos' },
        { name: 'Ferias', desc: 'Gestao de ferias, agendamento e saldos' },
        { name: 'Beneficio', desc: 'Gestao de beneficios corporativos (VR, VT, plano de saude)' },
        { name: 'Rescisao', desc: 'Processos de desligamento e rescisao contratual' },
        { name: 'Ponto', desc: 'Controle de ponto, ajustes e banco de horas' },
        { name: 'Admissao', desc: 'Processos admissionais e onboarding' },
        { name: 'Folha de Pagamento', desc: 'Folha de pagamento, holerites e contracheques' },
        { name: 'On Site', desc: 'Atendimento presencial e suporte local' },
        { name: 'Femsa', desc: 'Atendimento funcionarios Femsa / Coca-Cola', showInBot: true, botKeywords: 'femsa,coca-cola,coca cola,heineken,FEMSA' },
        { name: 'R&S', desc: 'Recrutamento e Selecao' },
        { name: 'Geral DP', desc: 'Departamento Pessoal - fallback geral' },
    ];

    const departments = await Promise.all(
        deptNames.map(d =>
            prisma.department.upsert({
                where: { tenantId_name: { tenantId: tenant.id, name: d.name } },
                update: {
                    description: d.desc,
                    showInBot: (d as any).showInBot || false,
                    botKeywords: (d as any).botKeywords || '',
                },
                create: {
                    tenantId: tenant.id,
                    name: d.name,
                    description: d.desc,
                    showInBot: (d as any).showInBot || false,
                    botKeywords: (d as any).botKeywords || '',
                },
            })
        )
    );
    console.log(`  ${departments.length} departamentos criados/atualizados`);

    const existingAdmin = await prisma.user.findFirst({
        where: { tenantId: tenant.id, role: 'ADMIN' },
    });

    if (!existingAdmin) {
        const hashedPassword = await bcrypt.hash('admin123', 10);
        await prisma.user.create({
            data: {
                tenantId: tenant.id,
                name: 'Administrador',
                email: 'admin@empresa.com',
                password: hashedPassword,
                role: 'ADMIN',
                departmentId: departments[0].id,
            },
        });
        console.log('  Admin: admin@empresa.com / admin123');
    } else {
        console.log('  Admin ja existe');
    }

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

async function seedGFarma() {
    console.log('\n--- Seed: GFarma (Farmacia) ---');

    const gfarmaPassword = env('GFARMA_ADMIN_PASSWORD', 'GFarma@2026');
    const hashedPassword = await bcrypt.hash(gfarmaPassword, 10);

    const googleApiKey = env('GOOGLE_API_KEY', '');
    const groqApiKey = env('GROQ_API_KEY', '');
    const openaiApiKey = env('OPENAI_API_KEY', '');

    const fcAgentUrl = env('FC_AGENT_URL', '');
    const fcAgentApiKey = env('FC_AGENT_API_KEY', '');
    const fcApiUsername = env('FC_API_USERNAME', 'Fellipe');
    const fcApiPassword = env('FC_API_PASSWORD', 'gfarma');
    const fcTenantId = env('FC_API_CODIGO', '75');

    const mpAccessToken = env('MERCADOPAGO_ACCESS_TOKEN', '');
    const mpWebhookSecret = env('MERCADOPAGO_WEBHOOK_SECRET', '');

    const llmProvider = googleApiKey ? 'gemini' : groqApiKey ? 'groq' : openaiApiKey ? 'openai' : 'gemini';
    const llmFallback = googleApiKey && openaiApiKey ? 'openai' : googleApiKey && groqApiKey ? 'groq' : openaiApiKey ? 'openai' : 'none';

    const tenantData = {
        name: 'GFarma',
        active: true,
        tenantType: 'farmacia',
        plan: 'pro',
        maxUsers: 10,
        maxContacts: 1000,
        maxMessagesMonth: 10000,
        whatsappProvider: 'baileys',
        llmProvider,
        llmFallback,
        ...(googleApiKey && { googleApiKey }),
        ...(groqApiKey && { groqApiKey }),
        ...(openaiApiKey && { openaiApiKey }),
        primaryColor: '#3743e6',
        secondaryColor: '#f5f4e5',
        accentColor: '#5A5A59',
        darkMode: false,
        featureBot: true,
        featureCommercial: true,
        featureFinancial: true,
        featureRag: true,
        featureFlowBuilder: true,
        featureReports: true,
        featureSla: true,
        featureTeams: true,
        featureBilling: true,
        billingPercentExisting: 5,
        billingPercentNew: 20,
        billingSetupDone: true,
        billingValuePerConversation: 1.5,
        timezone: 'America/Sao_Paulo',
    };

    const tenant = await prisma.tenant.upsert({
        where: { slug: 'gfarma' },
        update: tenantData,
        create: { slug: 'gfarma', ...tenantData },
    });
    console.log(`  Tenant: ${tenant.name} (${tenant.id})`);

    const keys = [
        googleApiKey && 'Gemini',
        groqApiKey && 'Groq',
        openaiApiKey && 'OpenAI',
    ].filter(Boolean);
    console.log(`  LLM: ${llmProvider} (fallback: ${llmFallback}) | Keys: ${keys.join(', ') || 'NENHUMA (configure via env)'}`);

    const geralDept = await prisma.department.upsert({
        where: { tenantId_name: { tenantId: tenant.id, name: 'Geral' } },
        update: { description: 'Atendimento geral' },
        create: { tenantId: tenant.id, name: 'Geral', description: 'Atendimento geral' },
    });
    const suporteDept = await prisma.department.upsert({
        where: { tenantId_name: { tenantId: tenant.id, name: 'Suporte' } },
        update: { description: 'Atendimento de suporte e reclamacoes' },
        create: { tenantId: tenant.id, name: 'Suporte', description: 'Atendimento de suporte e reclamacoes' },
    });
    const comercialDept = await prisma.department.upsert({
        where: { tenantId_name: { tenantId: tenant.id, name: 'Comercial' } },
        update: { description: 'Equipe comercial e vendas' },
        create: { tenantId: tenant.id, name: 'Comercial', description: 'Equipe comercial e vendas' },
    });
    console.log('  Departamentos: Geral, Suporte, Comercial');

    const existingAdmin = await prisma.user.findFirst({
        where: { tenantId: tenant.id, email: 'admin@gfarma.com' },
    });

    if (!existingAdmin) {
        await prisma.user.create({
            data: {
                tenantId: tenant.id,
                name: 'Admin GFarma',
                email: 'admin@gfarma.com',
                password: hashedPassword,
                role: 'ADMIN',
                departmentId: geralDept.id,
            },
        });
        console.log(`  Admin: admin@gfarma.com / ${gfarmaPassword}`);
    } else {
        await prisma.user.update({
            where: { id: existingAdmin.id },
            data: { role: 'ADMIN', departmentId: existingAdmin.departmentId || geralDept.id },
        });
        console.log('  Admin admin@gfarma.com ja existe');
    }

    const botData = {
        enabled: true,
        botName: 'Gabi',
        companyName: 'GFarma',
        personality: 'friendly',
        temperature: 0.3,
        greetingMessage: 'Ola! Sou a Gabi, assistente virtual da GFarma! \n\nComo posso te ajudar hoje?\n\n1 - Orcamento de formula\n2 - Duvidas sobre produtos\n3 - Status do pedido\n4 - Falar com atendente',
        fallbackMessage: 'Nao entendi sua solicitacao. Posso te conectar com nossa equipe! Vou te transferir para um atendente.',
        transferMessage: 'Vou transferir voce para nossa equipe agora. Um momento!',
        offlineMessage: 'No momento estamos fora do horario de atendimento. Funcionamos de segunda a sexta, das 8h as 18h. Deixe sua mensagem que retornaremos em breve!',
        persona: 'Voce e a Gabi, assistente virtual da GFarma, uma farmacia de manipulacao. Seja sempre simpatica, prestativa e use linguagem acolhedora. Responda sempre em portugues brasileiro. Quando o cliente pedir orcamento de formula, colete: nome do paciente, medicamento/formula, dosagem e se tem receita.',
        businessHoursStart: '08:00',
        businessHoursEnd: '18:00',
        priceHandling: '',
        transferOnDiscount: false,
        maxRetries: 2,
        confidenceThreshold: 0.65,
        ragEnabled: true,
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
    console.log('  BotConfig: Gabi (friendly, 0.3 temp, RAG on, topK=5, minScore=0.3)');

    const intentRules = [
        {
            name: 'suporte_agressivo',
            desc: 'Cliente insatisfeito ou agressivo',
            kw: 'absurdo,ridiculo,incompetencia,pessimo,horrivel,reclamacao,enganado,processo,procon,reclame aqui,furioso,revoltado',
            dept: suporteDept.id,
            priority: 20,
        },
        {
            name: 'duvida_geral',
            desc: 'Duvidas gerais sobre produtos e farmacia',
            kw: 'duvida,informacao,pergunta,como funciona,prazo,entrega,horario,endereco,funcionamento,manipulacao',
            dept: geralDept.id,
            priority: 5,
        },
        {
            name: 'compra_formula',
            desc: 'Interesse em orcamento ou compra de formula',
            kw: 'orcamento,formula,manipulacao,receita,comprar,preco,valor,quanto custa,encomenda,pedido,capsula,creme,pomada',
            dept: comercialDept.id,
            priority: 10,
        },
    ];

    await Promise.all(
        intentRules.map(r =>
            prisma.intentRule.upsert({
                where: { tenantId_intentName: { tenantId: tenant.id, intentName: r.name } },
                update: {
                    description: r.desc,
                    keywords: r.kw,
                    departmentId: r.dept,
                    priority: r.priority,
                    active: true,
                },
                create: {
                    tenantId: tenant.id,
                    intentName: r.name,
                    description: r.desc,
                    keywords: r.kw,
                    departmentId: r.dept,
                    priority: r.priority,
                    active: true,
                },
            })
        )
    );
    console.log('  Intent Rules: suporte_agressivo, duvida_geral, compra_formula');

    const commercialData = {
        enabled: true,
        marginPercent: 30,
        baseManipulationFee: 29,
        minimumFormulaPrice: 80,
        commercialLlmProvider: 'gemini',
        visionModel: 'gemini-2.5-flash',
        maxRetries: 2,
        discountRules: '',
        pricingApiUrl: '',
        pricingApiKey: '',
        pricingApiMethod: 'http',

        formulaGreeting: 'Entendi que voce precisa de uma formula! Vamos te ajudar.',
        askFormulaMessage: 'Voce ja tem a receita ou formula em maos? Pode ser uma foto ou o texto da formula.',
        askRecipeMessage: 'Por favor, envie a foto da receita ou digite a formula que precisa.',
        invalidRecipeMessage: 'Nao conseguimos identificar uma receita valida na imagem. Poderia enviar outra foto mais clara ou digitar a formula?',
        quoteIntroMessage: 'Aqui esta o orcamento para sua formula:',
        quoteFooterMessage: 'Este orcamento e valido por 24 horas. Deseja prosseguir com o pedido?',
        noFormulaMessage: 'Sem problemas! Voce pode nos enviar a foto da receita ou descrever a formula por texto.',

        defaultDiscountPercent: 10,
        loyaltyDiscountPercent: 10,
        loyaltyOrderThreshold: 1,
        competitorPhrases: 'outra farmacia,farmacia x,mais barato em,concorrente,achei menor preco,preco menor',
        discountOfferMessage: '{{nome_cliente}}, entendo sua preocupação! 😊 Consigo te oferecer um desconto especial de {{percentual_desconto}}%, ficando por *R$ {{valor_com_desconto}}*. Você economiza *R$ {{valor_economizado}}*! O que acha?',
        loyaltyDiscountMessage: '{{nome_cliente}}, que bom te ver de volta! 🤩 Como cliente especial, preparei um desconto de {{percentual_desconto}}% exclusivo pra você. Seu orçamento fica por apenas *R$ {{valor_com_desconto}}*!',
        competitorHandoffMessage: 'Entendo, {{nome_cliente}}! Vou te transferir para nosso time comercial que pode te ajudar com uma condição especial. Um momento! 🤝',
        quoteRefusalMessage: 'Sem problemas, {{nome_cliente}}! Posso saber o motivo? Talvez consiga te ajudar com uma condição melhor. 😊',

        upsellEnabled: true,
        upsellTemplates: '[]',
        upsellMessage: '{{nome_cliente}}, clientes que compraram {{formula_nome}} também gostaram de:\n\n{{sugestoes}}\n\nDeseja adicionar algo ao pedido? 😊',
        upsellRefusalMessage: 'Sem problemas! Vamos seguir com o seu pedido principal. 👍',

        deliveryEnabled: true,
        deliveryAskMessage: 'Como deseja receber seu pedido?\n\n*1 - Envio* (Correio ou Motoboy)\n*2 - Retirada* na loja',
        deliveryAddressMessage: 'Por favor, envie o endereço completo para entrega (rua, numero, bairro, cidade, CEP).',
        deliveryFeeCuritiba: 15,
        deliveryFeeMetro: 20,
        freeShippingThreshold: 400,
        freeShippingMessage: '🎉 Boa notícia, {{nome_cliente}}! Seu pedido de *R$ {{valor_pedido}}* tem *FRETE GRÁTIS*! Você economizou R$ {{valor_frete}} na entrega!',
        deliveryFeeMessage: 'A taxa de entrega para {{regiao}} é de *R$ {{valor_frete}}*.\n\n📋 Resumo:\nProdutos: R$ {{valor_produtos}}\nEntrega: R$ {{valor_frete}}\n*Total: R$ {{valor_total}}*\n\nDeseja confirmar?',
        pickupAddress: 'GFarma Manipulacao - [Endereco a configurar]\nCuritiba-PR',
        pickupHours: 'Seg-Sex: 8h as 18h | Sab: 8h as 13h',
        pickupMessage: 'Perfeito! Você pode retirar seu pedido em:\n\n📍 *{{endereco_retirada}}*\n🕐 *Horário:* {{horario_funcionamento}}\n\nVamos finalizar o pagamento?',
        curitibaCepRanges: '80000-83999',
        metroCepRanges: '84000-84999',

        paymentMethods: 'pix,cartao,boleto',
        pixKey: '',
        pixKeyType: 'cpf',
        paymentMessage: 'Vamos ao pagamento! 💳\n\nValor total: *R$ {{valor_total}}*\n\nFormas de pagamento disponíveis:\n{{opcoes_pagamento}}\n\nQual prefere?',
        pixConfirmMessage: 'Aqui está a chave PIX para pagamento:\n\n🔑 *Chave ({{tipo_chave}}):* {{chave_pix}}\n💰 *Valor:* R$ {{valor_total}}\n\nApós o pagamento, envie o comprovante aqui! ✅',
        orderConfirmMessage: '✅ Pedido confirmado, {{nome_cliente}}! 🎉\n\nResumo:\n{{resumo_pedido}}\n\nTotal: *R$ {{valor_total}}*\nPagamento: {{forma_pagamento}}\nEntrega: {{forma_entrega}}\n\nSeu pedido está sendo preparado! Qualquer dúvida, estamos aqui. 💊',

        ...(mpAccessToken && {
            paymentGatewayProvider: 'mercadopago',
            paymentGatewayApiKey: mpAccessToken,
            paymentGatewaySandbox: mpAccessToken.startsWith('TEST-'),
        }),
        ...(mpWebhookSecret && { paymentWebhookSecret: mpWebhookSecret }),
        paymentGatewaySecret: '',
        paymentLinkExpiry: 24,
        paymentFallbackTimeout: 30,
        paymentFallbackMessage: '{{nome_cliente}}, notei que o pagamento ainda não foi confirmado. Poderia enviar o comprovante aqui para agilizar? 😊',

        followupEnabled: true,
        followup2hMessage: 'Oi {{nome_cliente}}! Lembrete: seu orcamento de *R$ {{valor_total}}* esta aguardando. Posso te ajudar com alguma duvida?',
        followup24hMessage: '{{nome_cliente}}, seu orcamento de *R$ {{valor_total}}* ainda esta disponivel, mas a validade expira em breve! Deseja continuar com o pedido?',
        followup48hMessage: '{{nome_cliente}}, preparei um cupom exclusivo de {{percentual_cupom}}% para voce! O valor fica *R$ {{valor_com_cupom}}*. Aproveite, oferta por tempo limitado!',
        followup2hDelay: 120,
        followup24hDelay: 1440,
        followup48hDelay: 2880,
        followupCouponPercent: 10,

        postSaleEnabled: true,
        thankYouMessage: 'Muito obrigado pela compra, {{nome_cliente}}!\n\nSeu pedido #{{numero_pedido}} foi confirmado.\n\n{{info_entrega}}\n\nQualquer duvida, estamos aqui!',
        shippingEstimateDays: 3,
        shippingInfoMessage: '📦 Prazo estimado de entrega: {{prazo_dias}} dias úteis.\n🔗 Acompanhe seu pedido: {{link_rastreio}}',
        pickupReadyMessage: '{{nome_cliente}}, seu pedido está pronto para retirada! 🎉\n\n📍 {{endereco_retirada}}\n🕐 {{horario_funcionamento}}\n\nTe esperamos!',

        externalSyncEnabled: false,
        externalSyncApiUrl: '',
        externalSyncApiKey: '',
        trackingUrlTemplate: '',

        fcApiBaseUrl: 'https://formulacertaprodv2.fagrontech.com.br',
        fcApiUsername,
        fcApiPassword,
        fcTenantId,
        ...(fcAgentUrl && {
            fcApiEnabled: true,
            fcMode: 'agent',
            fcAgentUrl,
            fcAgentApiKey,
        }),
        ...(!fcAgentUrl && fcApiUsername && {
            fcApiEnabled: true,
            fcMode: 'api',
        }),
        fcSyncInterval: 5,
        fcAutoSyncOrders: true,
        fcStatusMapping: '{}',

        suggestWithoutRecipeMessage: 'Não identifiquei uma receita válida. 📋 Gostaria de ver opções de produtos que não precisam de receita médica? (Responda *Sim* ou *Não*)',
    };

    const commercialCreateData = {
        ...commercialData,
        paymentGatewayProvider: mpAccessToken ? 'mercadopago' : 'manual',
        paymentGatewayApiKey: mpAccessToken || '',
        paymentGatewaySandbox: mpAccessToken ? mpAccessToken.startsWith('TEST-') : true,
        paymentWebhookSecret: mpWebhookSecret || '',
        fcApiEnabled: !!(fcAgentUrl || fcApiUsername),
        fcMode: fcAgentUrl ? 'agent' : (fcApiUsername ? 'api' : 'agent'),
        fcAgentUrl: fcAgentUrl || '',
        fcAgentApiKey: fcAgentApiKey || '',
        fcApiToken: '',
        fcLastSyncStatus: '',
        fcLastSyncError: '',
    };

    await prisma.commercialConfig.upsert({
        where: { tenantId: tenant.id },
        update: commercialData,
        create: { tenantId: tenant.id, ...commercialCreateData },
    });

    const configStatus = [];
    if (fcAgentUrl) configStatus.push(`FC Agent: ${fcAgentUrl}`);
    else if (fcApiUsername) configStatus.push(`FC API: user=${fcApiUsername} cod=${fcTenantId}`);
    else configStatus.push('FC: NAO CONFIGURADO (defina FC_AGENT_URL ou FC_API_USERNAME)');
    if (mpAccessToken) configStatus.push(`Mercado Pago: ${mpAccessToken.startsWith('TEST-') ? 'SANDBOX' : 'PRODUCAO'}`);
    else configStatus.push('Mercado Pago: NAO CONFIGURADO (defina MERCADOPAGO_ACCESS_TOKEN)');
    console.log(`  CommercialConfig: margem 30%, manipulacao R$29, minimo R$80`);
    console.log(`  Frete: CWB R$15 | Metro R$20 | Gratis >R$400`);
    console.log(`  CEP: Curitiba 80000-83999 | Metro 84000-84999`);
    console.log(`  Follow-ups: T+2h / T+24h / T+48h (cupom 10%)`);
    console.log(`  Integracoes: ${configStatus.join(' | ')}`);
}

async function main() {
    console.log('===========================================');
    console.log('  GFARMA - Database Seed (Completo)');
    console.log('===========================================');

    await seedSuperAdmin();
    await seedEmpresaPadrao();
    await seedGFarma();

    // ===== PRICING MODULE =====
    console.log('\n  Seeding pricing data for GFarma...');

    const existingRule = await prisma.pricingRule.findFirst({ where: { tenantId: gfarma.id } });
    if (!existingRule) {
        const pricingRule = await prisma.pricingRule.create({
            data: {
                tenantId: gfarma.id, name: 'Padrão GFarma', type: 'blend', fixedFactor: 2.5,
                laborCost: 29, minimumPrice: 80, cmvPercent: 30,
                capsuleSizes: JSON.stringify([
                    { size: '5', capacityMg: 100, pricePerUnit: 0.05 },
                    { size: '4', capacityMg: 145, pricePerUnit: 0.06 },
                    { size: '3', capacityMg: 200, pricePerUnit: 0.06 },
                    { size: '2', capacityMg: 260, pricePerUnit: 0.07 },
                    { size: '1', capacityMg: 365, pricePerUnit: 0.07 },
                    { size: '0', capacityMg: 500, pricePerUnit: 0.08 },
                    { size: '00', capacityMg: 680, pricePerUnit: 0.10 },
                    { size: '000', capacityMg: 1000, pricePerUnit: 0.15 },
                ]),
                excipientCostPerGram: 0.02, packagingCost: 5, adjustmentPercent: 0, adjustmentFixed: 0, isActive: true,
            },
        });
        const blendTiers = [
            { costFrom: 0, costTo: 5, factor: 4.0, sortOrder: 0 },
            { costFrom: 5.01, costTo: 15, factor: 3.5, sortOrder: 1 },
            { costFrom: 15.01, costTo: 40, factor: 3.0, sortOrder: 2 },
            { costFrom: 40.01, costTo: 80, factor: 2.5, sortOrder: 3 },
            { costFrom: 80.01, costTo: 150, factor: 2.2, sortOrder: 4 },
            { costFrom: 150.01, costTo: 300, factor: 1.8, sortOrder: 5 },
            { costFrom: 300.01, costTo: 600, factor: 1.5, sortOrder: 6 },
            { costFrom: 600.01, costTo: 0, factor: 1.3, sortOrder: 7 },
        ];
        for (const t of blendTiers) {
            await prisma.pricingTier.create({ data: { pricingRuleId: pricingRule.id, ...t } });
        }
        console.log('  Pricing rule: Padrão GFarma (8 blend tiers)');
    }

    const existingProducts = await prisma.pricingProduct.count({ where: { tenantId: gfarma.id } });
    if (existingProducts === 0) {
        const insumos = [
            { name: 'Vitamina C', costPerGram: 0.08, category: 'Vitaminas' },
            { name: 'Vitamina D3', costPerGram: 15.00, category: 'Vitaminas' },
            { name: 'Vitamina B12', costPerGram: 45.00, category: 'Vitaminas' },
            { name: 'Zinco Quelato', costPerGram: 0.18, category: 'Minerais' },
            { name: 'Magnésio Bisglicinato', costPerGram: 0.22, category: 'Minerais' },
            { name: 'Selênio Quelato', costPerGram: 2.50, category: 'Minerais' },
            { name: 'L-Triptofano', costPerGram: 0.45, category: 'Aminoácidos' },
            { name: 'Melatonina', costPerGram: 25.00, category: 'Hormônios' },
            { name: 'CoQ10', costPerGram: 4.50, category: 'Antioxidantes' },
            { name: 'Ashwagandha', costPerGram: 0.35, category: 'Fitoterápicos' },
        ];
        for (const ins of insumos) {
            await prisma.pricingProduct.create({
                data: { tenantId: gfarma.id, name: ins.name, costPerGram: ins.costPerGram, unit: 'g', category: ins.category, isActive: true, lastSyncedAt: new Date() },
            });
        }
        console.log('  ' + insumos.length + ' pricing products seeded');
    }

    console.log('\n===========================================');
    console.log('  Seed concluido!');
    console.log('===========================================');
    console.log('\n  Logins:');
    console.log('  - SuperAdmin: superadmin@empresa.com / admin123');
    console.log('  - RH Admin:   admin@empresa.com / admin123');
    console.log('  - GFarma:     admin@gfarma.com / GFarma@2026');
    console.log('\n  URLs:');
    console.log('  - SuperAdmin: /superadmin/login');
    console.log('  - RH:         /org/empresa-padrao/login');
    console.log('  - GFarma:     /org/gfarma/login');
    console.log('\n  Variaveis de ambiente obrigatorias:');
    console.log('  - DATABASE_URL, JWT_SECRET, ENCRYPTION_KEY');
    console.log('  - GOOGLE_API_KEY (Gemini + Vision OCR)');
    console.log('  - FC_AGENT_URL + FC_AGENT_API_KEY (Formula Certa)');
    console.log('  - MERCADOPAGO_ACCESS_TOKEN (pagamentos)');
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