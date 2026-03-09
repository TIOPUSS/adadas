-- CreateTable
CREATE TABLE "tenants" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "phone" TEXT,
    "logoUrl" TEXT,
    "sidebarLogoUrl" TEXT,
    "billingPercentExisting" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "billingPercentNew" DOUBLE PRECISION NOT NULL DEFAULT 20,
    "billingSetupDone" BOOLEAN NOT NULL DEFAULT false,
    "billingValuePerConversation" DOUBLE PRECISION NOT NULL DEFAULT 1.50,
    "legacyContactsLocked" BOOLEAN NOT NULL DEFAULT false,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "metaAccessToken" TEXT,
    "metaPhoneId" TEXT,
    "metaWabaId" TEXT,
    "metaVerifyToken" TEXT,
    "metaAppSecret" TEXT,
    "whatsappProvider" TEXT NOT NULL DEFAULT 'meta',
    "groqApiKey" TEXT,
    "googleApiKey" TEXT,
    "openaiApiKey" TEXT,
    "llmProvider" TEXT DEFAULT 'gemini',
    "llmFallback" TEXT DEFAULT 'openai',
    "primaryColor" TEXT NOT NULL DEFAULT '#2563EB',
    "secondaryColor" TEXT NOT NULL DEFAULT '#3B82F6',
    "accentColor" TEXT NOT NULL DEFAULT '#5A5A59',
    "darkMode" BOOLEAN NOT NULL DEFAULT false,
    "customCss" TEXT NOT NULL DEFAULT '',
    "favicon" TEXT NOT NULL DEFAULT '',
    "loginBgUrl" TEXT NOT NULL DEFAULT '',
    "featureBot" BOOLEAN NOT NULL DEFAULT true,
    "featureCommercial" BOOLEAN NOT NULL DEFAULT true,
    "featureFinancial" BOOLEAN NOT NULL DEFAULT false,
    "featureRag" BOOLEAN NOT NULL DEFAULT false,
    "featureFlowBuilder" BOOLEAN NOT NULL DEFAULT false,
    "featureReports" BOOLEAN NOT NULL DEFAULT true,
    "featureSla" BOOLEAN NOT NULL DEFAULT true,
    "featureTeams" BOOLEAN NOT NULL DEFAULT true,
    "featureBilling" BOOLEAN NOT NULL DEFAULT false,
    "tenantType" TEXT NOT NULL DEFAULT 'geral',
    "plan" TEXT NOT NULL DEFAULT 'basic',
    "maxUsers" INTEGER NOT NULL DEFAULT 5,
    "maxContacts" INTEGER NOT NULL DEFAULT 500,
    "maxMessagesMonth" INTEGER NOT NULL DEFAULT 5000,
    "planExpiresAt" TIMESTAMP(3),
    "blockedReason" TEXT,
    "blockedAt" TIMESTAMP(3),
    "lastActivityAt" TIMESTAMP(3),
    "internalNotes" TEXT NOT NULL DEFAULT '',
    "timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "tenants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "super_admins" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "super_admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "superadmin_audit_logs" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "tenantId" TEXT,
    "details" TEXT NOT NULL DEFAULT '',
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "superadmin_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "products" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL DEFAULT '',
    "concentration" TEXT NOT NULL DEFAULT '',
    "unit" TEXT NOT NULL DEFAULT 'cápsulas',
    "defaultQuantity" TEXT NOT NULL DEFAULT '60',
    "unitPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "available" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "bot_configs" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "botName" TEXT NOT NULL DEFAULT 'Assistente',
    "companyName" TEXT NOT NULL DEFAULT '',
    "avatarUrl" TEXT NOT NULL DEFAULT '',
    "personality" TEXT NOT NULL DEFAULT 'formal',
    "temperature" DOUBLE PRECISION NOT NULL DEFAULT 0.2,
    "greetingMessage" TEXT NOT NULL DEFAULT 'Olá! Sou o assistente virtual. Como posso ajudar?',
    "fallbackMessage" TEXT NOT NULL DEFAULT 'Não entendi sua solicitação. Vou transferir para um atendente.',
    "transferMessage" TEXT NOT NULL DEFAULT 'Vou transferir você para o setor adequado. Aguarde um momento.',
    "offlineMessage" TEXT NOT NULL DEFAULT 'No momento não temos atendentes disponíveis. Deixe sua mensagem que retornaremos em breve.',
    "persona" TEXT NOT NULL DEFAULT 'Você é um assistente virtual profissional e simpático. Responda sempre em português brasileiro.',
    "businessHoursStart" TEXT NOT NULL DEFAULT '08:00',
    "businessHoursEnd" TEXT NOT NULL DEFAULT '18:00',
    "priceHandling" TEXT NOT NULL DEFAULT '',
    "transferOnDiscount" BOOLEAN NOT NULL DEFAULT false,
    "maxRetries" INTEGER NOT NULL DEFAULT 2,
    "confidenceThreshold" DOUBLE PRECISION NOT NULL DEFAULT 0.7,
    "ragEnabled" BOOLEAN NOT NULL DEFAULT false,
    "ragTopK" INTEGER NOT NULL DEFAULT 5,
    "ragMinScore" DOUBLE PRECISION NOT NULL DEFAULT 0.3,
    "ragPromptTemplate" TEXT NOT NULL DEFAULT 'Use o seguinte contexto da base de conhecimento para responder ao cliente de forma precisa e útil. Se a informação não estiver no contexto, diga que não possui essa informação e encaminhe para um atendente.

CONTEXTO:
{contexto}',
    "followupTemplateName" TEXT NOT NULL DEFAULT 'followup_reminder',
    "reengagementTemplateName" TEXT NOT NULL DEFAULT 'hello_world',
    "paymentTemplateName" TEXT NOT NULL DEFAULT 'payment_reminder',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "bot_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_documents" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "content" TEXT NOT NULL,
    "fileType" TEXT NOT NULL DEFAULT 'text',
    "totalChunks" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'processing',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "knowledge_chunks" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "chunkIndex" INTEGER NOT NULL,
    "metadata" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "knowledge_chunks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "intent_rules" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "intentName" TEXT NOT NULL,
    "description" TEXT,
    "keywords" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "autoAssign" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "intent_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "role" TEXT NOT NULL DEFAULT 'AGENT',
    "avatar" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Offline',
    "departmentId" TEXT,
    "positionId" TEXT,
    "managerId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_departments" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "departmentId" TEXT NOT NULL,
    "isPrimary" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "positions" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "level" INTEGER NOT NULL DEFAULT 0,
    "visibilityScope" TEXT NOT NULL DEFAULT 'self',
    "color" TEXT NOT NULL DEFAULT 'gray',
    "icon" TEXT NOT NULL DEFAULT 'user',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "color" TEXT,
    "description" TEXT,
    "showInBot" BOOLEAN NOT NULL DEFAULT false,
    "botKeywords" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contacts" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "remoteJid" TEXT NOT NULL,
    "name" TEXT,
    "pushName" TEXT,
    "avatar" TEXT,
    "profilePictureUrl" TEXT,
    "isBotActive" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'bot',
    "lifecycleStatus" TEXT NOT NULL DEFAULT 'New',
    "tags" TEXT,
    "departmentId" TEXT,
    "assignedUserId" TEXT,
    "unreadCount" INTEGER NOT NULL DEFAULT 0,
    "lastMessageAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "blocked" BOOLEAN NOT NULL DEFAULT false,
    "optIn" BOOLEAN NOT NULL DEFAULT false,
    "lgpdConsent" BOOLEAN NOT NULL DEFAULT false,
    "lgpdConsentAt" TIMESTAMP(3),
    "lgpdConsentIp" TEXT,
    "conversationContext" TEXT,
    "conversationState" TEXT NOT NULL DEFAULT 'IDLE',
    "detectedIntent" TEXT,
    "commercialData" TEXT,
    "cpf" TEXT,
    "empresa" TEXT,
    "contactType" TEXT NOT NULL DEFAULT 'lead',
    "linkedinUrl" TEXT,
    "expectedSalary" DOUBLE PRECISION,
    "skills" TEXT,
    "resumeUrl" TEXT,
    "employmentStatus" TEXT,
    "isPreExisting" BOOLEAN NOT NULL DEFAULT false,
    "lastBilledWindowAt" TIMESTAMP(3),

    CONSTRAINT "contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "messages" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'text',
    "senderId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'sent',
    "mediaType" TEXT,
    "mediaUrl" TEXT,
    "contactId" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hierarchy_configs" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "graphData" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hierarchy_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hierarchy_nodes" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "color" TEXT,
    "status" TEXT NOT NULL DEFAULT 'online',
    "flowNodeId" TEXT,
    "positionX" DOUBLE PRECISION,
    "positionY" DOUBLE PRECISION,
    "parentId" TEXT,
    "userId" TEXT,
    "departmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hierarchy_nodes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sla_metrics" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "departmentId" TEXT,
    "userId" TEXT,
    "tmt" DOUBLE PRECISION NOT NULL,
    "responseRate" DOUBLE PRECISION NOT NULL,
    "slaLevel" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sla_metrics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "resource" TEXT NOT NULL,
    "resourceId" TEXT NOT NULL,
    "metadata" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "departmentId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commercial_configs" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "pricingApiUrl" TEXT NOT NULL DEFAULT '',
    "pricingApiKey" TEXT NOT NULL DEFAULT '',
    "pricingApiMethod" TEXT NOT NULL DEFAULT 'http',
    "marginPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "baseManipulationFee" DOUBLE PRECISION NOT NULL DEFAULT 45,
    "minimumFormulaPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discountRules" TEXT NOT NULL DEFAULT '',
    "formulaGreeting" TEXT NOT NULL DEFAULT 'Entendi que você precisa de uma fórmula! Vamos te ajudar. 😊',
    "askFormulaMessage" TEXT NOT NULL DEFAULT 'Você já tem a receita ou fórmula em mãos? Pode ser uma foto ou o texto da fórmula.',
    "askRecipeMessage" TEXT NOT NULL DEFAULT 'Por favor, envie a foto da receita ou digite a fórmula que precisa.',
    "invalidRecipeMessage" TEXT NOT NULL DEFAULT 'Não conseguimos identificar uma receita válida na imagem. Poderia enviar outra foto mais clara ou digitar a fórmula?',
    "quoteIntroMessage" TEXT NOT NULL DEFAULT 'Aqui está o orçamento para sua fórmula:',
    "quoteFooterMessage" TEXT NOT NULL DEFAULT 'Este orçamento é válido por 24 horas. Deseja prosseguir com o pedido?',
    "noFormulaMessage" TEXT NOT NULL DEFAULT 'Sem problemas! Você pode nos enviar a foto da receita ou descrever a fórmula por texto.',
    "visionModel" TEXT NOT NULL DEFAULT 'gemini-2.5-flash',
    "commercialLlmProvider" TEXT NOT NULL DEFAULT 'gemini',
    "maxRetries" INTEGER NOT NULL DEFAULT 2,
    "defaultDiscountPercent" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "loyaltyDiscountPercent" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "loyaltyOrderThreshold" INTEGER NOT NULL DEFAULT 1,
    "competitorPhrases" TEXT NOT NULL DEFAULT 'outra farmácia,farmácia x,mais barato em,concorrente,achei menor preço,preço menor',
    "discountOfferMessage" TEXT NOT NULL DEFAULT '{{nome_cliente}}, entendo sua preocupação! 😊 Consigo te oferecer um desconto especial de {{percentual_desconto}}%, ficando por *R$ {{valor_com_desconto}}*. Você economiza *R$ {{valor_economizado}}*! O que acha?',
    "loyaltyDiscountMessage" TEXT NOT NULL DEFAULT '{{nome_cliente}}, que bom te ver de volta! 🤩 Como cliente especial, preparei um desconto de {{percentual_desconto}}% exclusivo pra você. Seu orçamento fica por apenas *R$ {{valor_com_desconto}}*!',
    "competitorHandoffMessage" TEXT NOT NULL DEFAULT 'Entendo, {{nome_cliente}}! Vou te transferir para nosso time comercial que pode te ajudar com uma condição especial. Um momento! 🤝',
    "quoteRefusalMessage" TEXT NOT NULL DEFAULT 'Sem problemas, {{nome_cliente}}! Posso saber o motivo? Talvez consiga te ajudar com uma condição melhor. 😊',
    "upsellEnabled" BOOLEAN NOT NULL DEFAULT true,
    "upsellTemplates" TEXT NOT NULL DEFAULT '[]',
    "upsellMessage" TEXT NOT NULL DEFAULT '{{nome_cliente}}, clientes que compraram {{formula_nome}} também gostaram de:

{{sugestoes}}

Deseja adicionar algo ao pedido? 😊',
    "upsellRefusalMessage" TEXT NOT NULL DEFAULT 'Sem problemas! Vamos seguir com o seu pedido principal. 👍',
    "deliveryEnabled" BOOLEAN NOT NULL DEFAULT true,
    "deliveryAskMessage" TEXT NOT NULL DEFAULT 'Como deseja receber seu pedido?

📦 *1 - Envio* (Correio ou Motoboy)
🏪 *2 - Retirada* na loja',
    "deliveryAddressMessage" TEXT NOT NULL DEFAULT 'Ótimo! Por favor, envie o endereço completo para entrega (rua, número, bairro, cidade, CEP).',
    "deliveryFeeCuritiba" DOUBLE PRECISION NOT NULL DEFAULT 15,
    "deliveryFeeMetro" DOUBLE PRECISION NOT NULL DEFAULT 20,
    "freeShippingThreshold" DOUBLE PRECISION NOT NULL DEFAULT 400,
    "freeShippingMessage" TEXT NOT NULL DEFAULT '🎉 Boa notícia, {{nome_cliente}}! Seu pedido de *R$ {{valor_pedido}}* tem *FRETE GRÁTIS*! Você economizou R$ {{valor_frete}} na entrega!',
    "deliveryFeeMessage" TEXT NOT NULL DEFAULT 'A taxa de entrega para {{regiao}} é de *R$ {{valor_frete}}*.

📋 Resumo:
Produtos: R$ {{valor_produtos}}
Entrega: R$ {{valor_frete}}
*Total: R$ {{valor_total}}*

Deseja confirmar?',
    "pickupAddress" TEXT NOT NULL DEFAULT '',
    "pickupHours" TEXT NOT NULL DEFAULT '',
    "pickupMessage" TEXT NOT NULL DEFAULT 'Perfeito! Você pode retirar seu pedido em:

📍 *{{endereco_retirada}}*
🕐 *Horário:* {{horario_funcionamento}}

Vamos finalizar o pagamento?',
    "curitibaCepRanges" TEXT NOT NULL DEFAULT '80000-83999',
    "metroCepRanges" TEXT NOT NULL DEFAULT '84000-84999',
    "paymentMethods" TEXT NOT NULL DEFAULT 'pix,cartao,boleto',
    "pixKey" TEXT NOT NULL DEFAULT '',
    "pixKeyType" TEXT NOT NULL DEFAULT 'cpf',
    "paymentMessage" TEXT NOT NULL DEFAULT 'Vamos ao pagamento! 💳

Valor total: *R$ {{valor_total}}*

Formas de pagamento disponíveis:
{{opcoes_pagamento}}

Qual prefere?',
    "pixConfirmMessage" TEXT NOT NULL DEFAULT 'Aqui está a chave PIX para pagamento:

🔑 *Chave ({{tipo_chave}}):* {{chave_pix}}
💰 *Valor:* R$ {{valor_total}}

Após o pagamento, envie o comprovante aqui! ✅',
    "orderConfirmMessage" TEXT NOT NULL DEFAULT '✅ Pedido confirmado, {{nome_cliente}}! 🎉

Resumo:
{{resumo_pedido}}

Total: *R$ {{valor_total}}*
Pagamento: {{forma_pagamento}}
Entrega: {{forma_entrega}}

Seu pedido está sendo preparado! Qualquer dúvida, estamos aqui. 💊',
    "paymentGatewayProvider" TEXT NOT NULL DEFAULT 'manual',
    "paymentGatewayApiKey" TEXT NOT NULL DEFAULT '',
    "paymentGatewaySecret" TEXT NOT NULL DEFAULT '',
    "paymentGatewaySandbox" BOOLEAN NOT NULL DEFAULT true,
    "paymentWebhookSecret" TEXT NOT NULL DEFAULT '',
    "paymentLinkExpiry" INTEGER NOT NULL DEFAULT 24,
    "paymentFallbackTimeout" INTEGER NOT NULL DEFAULT 30,
    "paymentFallbackMessage" TEXT NOT NULL DEFAULT '{{nome_cliente}}, notei que o pagamento ainda não foi confirmado. Poderia enviar o comprovante aqui para agilizar? 😊',
    "followupEnabled" BOOLEAN NOT NULL DEFAULT true,
    "followup2hMessage" TEXT NOT NULL DEFAULT 'Oi {{nome_cliente}}! 😊 Lembrete: seu orçamento de *R$ {{valor_total}}* está aguardando pagamento. Precisa de ajuda? Estou por aqui!',
    "followup24hMessage" TEXT NOT NULL DEFAULT '{{nome_cliente}}, seu orçamento de *R$ {{valor_total}}* ainda está disponível, mas a validade expira em breve! ⏰ Deseja continuar com o pedido?',
    "followup48hMessage" TEXT NOT NULL DEFAULT '{{nome_cliente}}, preparei um cupom exclusivo de {{percentual_cupom}}% para você fechar o pedido! 🎁 O valor fica *R$ {{valor_com_cupom}}*. Aproveite, essa oferta é por tempo limitado!',
    "followup2hDelay" INTEGER NOT NULL DEFAULT 120,
    "followup24hDelay" INTEGER NOT NULL DEFAULT 1440,
    "followup48hDelay" INTEGER NOT NULL DEFAULT 2880,
    "followupCouponPercent" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "postSaleEnabled" BOOLEAN NOT NULL DEFAULT true,
    "thankYouMessage" TEXT NOT NULL DEFAULT 'Muito obrigado pela compra, {{nome_cliente}}! 🎉💊

Seu pedido #{{numero_pedido}} foi confirmado com sucesso.

{{info_entrega}}

Qualquer dúvida, estamos aqui! 😊',
    "shippingEstimateDays" INTEGER NOT NULL DEFAULT 3,
    "shippingInfoMessage" TEXT NOT NULL DEFAULT '📦 Prazo estimado de entrega: {{prazo_dias}} dias úteis.
🔗 Acompanhe seu pedido: {{link_rastreio}}',
    "pickupReadyMessage" TEXT NOT NULL DEFAULT '{{nome_cliente}}, seu pedido está pronto para retirada! 🎉

📍 {{endereco_retirada}}
🕐 {{horario_funcionamento}}

Te esperamos!',
    "externalSyncEnabled" BOOLEAN NOT NULL DEFAULT false,
    "externalSyncApiUrl" TEXT NOT NULL DEFAULT '',
    "externalSyncApiKey" TEXT NOT NULL DEFAULT '',
    "trackingUrlTemplate" TEXT NOT NULL DEFAULT '',
    "fcApiEnabled" BOOLEAN NOT NULL DEFAULT false,
    "fcMode" TEXT NOT NULL DEFAULT 'agent',
    "fcApiBaseUrl" TEXT NOT NULL DEFAULT 'https://formulacertaprodv2.fagrontech.com.br',
    "fcApiUsername" TEXT NOT NULL DEFAULT '',
    "fcApiPassword" TEXT NOT NULL DEFAULT '',
    "fcTenantId" TEXT NOT NULL DEFAULT '',
    "fcApiToken" TEXT NOT NULL DEFAULT '',
    "fcApiTokenExpiry" TIMESTAMP(3),
    "fcAgentUrl" TEXT NOT NULL DEFAULT '',
    "fcAgentApiKey" TEXT NOT NULL DEFAULT '',
    "fcSyncInterval" INTEGER NOT NULL DEFAULT 5,
    "fcAutoSyncOrders" BOOLEAN NOT NULL DEFAULT true,
    "fcStatusMapping" TEXT NOT NULL DEFAULT '{}',
    "fcLastSyncAt" TIMESTAMP(3),
    "fcLastSyncStatus" TEXT NOT NULL DEFAULT '',
    "fcLastSyncError" TEXT NOT NULL DEFAULT '',
    "suggestWithoutRecipeMessage" TEXT NOT NULL DEFAULT 'Não identifiquei uma receita válida. 📋 Gostaria de ver opções de produtos que não precisam de receita médica? (Responda *Sim* ou *Não*)',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commercial_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "quotes" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "contactId" TEXT,
    "compounds" TEXT NOT NULL,
    "totalPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "marginApplied" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "finalPrice" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "priceBreakdown" TEXT NOT NULL DEFAULT '',
    "recipeRawText" TEXT NOT NULL DEFAULT '',
    "recipeImagePath" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "validUntil" TIMESTAMP(3),
    "discountPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discountAmount" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discountReason" TEXT NOT NULL DEFAULT '',
    "isLoyaltyDiscount" BOOLEAN NOT NULL DEFAULT false,
    "upsellItems" TEXT NOT NULL DEFAULT '[]',
    "upsellTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "deliveryMethod" TEXT NOT NULL DEFAULT '',
    "deliveryAddress" TEXT NOT NULL DEFAULT '',
    "deliveryCep" TEXT NOT NULL DEFAULT '',
    "deliveryRegion" TEXT NOT NULL DEFAULT '',
    "deliveryFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "isFreeShipping" BOOLEAN NOT NULL DEFAULT false,
    "orderTotal" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "paymentMethod" TEXT NOT NULL DEFAULT '',
    "paymentStatus" TEXT NOT NULL DEFAULT '',
    "pixPayload" TEXT NOT NULL DEFAULT '',
    "orderStatus" TEXT NOT NULL DEFAULT '',
    "externalPaymentId" TEXT NOT NULL DEFAULT '',
    "paymentLink" TEXT NOT NULL DEFAULT '',
    "paymentLinkSentAt" TIMESTAMP(3),
    "paymentConfirmedAt" TIMESTAMP(3),
    "gatewayProvider" TEXT NOT NULL DEFAULT '',
    "gatewayRawResponse" TEXT NOT NULL DEFAULT '',
    "trackingCode" TEXT NOT NULL DEFAULT '',
    "trackingUrl" TEXT NOT NULL DEFAULT '',
    "shippingEstimate" TEXT NOT NULL DEFAULT '',
    "externalOrderId" TEXT NOT NULL DEFAULT '',
    "externalSyncedAt" TIMESTAMP(3),
    "fcOrderId" TEXT NOT NULL DEFAULT '',
    "fcOrderStatus" TEXT NOT NULL DEFAULT '',
    "fcSyncedAt" TIMESTAMP(3),
    "fcSyncError" TEXT NOT NULL DEFAULT '',
    "fcPayload" TEXT NOT NULL DEFAULT '',
    "followupCouponApplied" BOOLEAN NOT NULL DEFAULT false,
    "followupCouponPercent" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_dedup" (
    "id" TEXT NOT NULL,
    "processedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "message_dedup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vacancies" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "departmentId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "salary" DOUBLE PRECISION,
    "location" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "vacancies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job_applications" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "vacancyId" TEXT NOT NULL,
    "contactId" TEXT NOT NULL,
    "stage" TEXT NOT NULL DEFAULT 'novo',
    "notes" TEXT,
    "score" DOUBLE PRECISION,
    "resumeUrl" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "deviceInfo" TEXT NOT NULL DEFAULT '',
    "ipAddress" TEXT NOT NULL DEFAULT '',
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastUsedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_records" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "month" INTEGER NOT NULL,
    "year" INTEGER NOT NULL,
    "conversationsExisting" INTEGER NOT NULL DEFAULT 0,
    "conversationsNew" INTEGER NOT NULL DEFAULT 0,
    "valuePerConversation" DOUBLE PRECISION NOT NULL DEFAULT 1.50,
    "percentExisting" DOUBLE PRECISION NOT NULL DEFAULT 5,
    "percentNew" DOUBLE PRECISION NOT NULL DEFAULT 20,
    "totalExisting" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalNew" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "totalDue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "calculatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "billingType" TEXT NOT NULL DEFAULT 'conversation',
    "saleValue" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "aceleraFee" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "contactType" TEXT NOT NULL DEFAULT 'existing',
    "quoteId" TEXT,
    "contactId" TEXT,

    CONSTRAINT "billing_records_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "tenants_slug_key" ON "tenants"("slug");

-- CreateIndex
CREATE INDEX "tenants_metaPhoneId_idx" ON "tenants"("metaPhoneId");

-- CreateIndex
CREATE INDEX "tenants_active_idx" ON "tenants"("active");

-- CreateIndex
CREATE UNIQUE INDEX "super_admins_email_key" ON "super_admins"("email");

-- CreateIndex
CREATE INDEX "superadmin_audit_logs_adminId_createdAt_idx" ON "superadmin_audit_logs"("adminId", "createdAt");

-- CreateIndex
CREATE INDEX "superadmin_audit_logs_tenantId_createdAt_idx" ON "superadmin_audit_logs"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "products_tenantId_idx" ON "products"("tenantId");

-- CreateIndex
CREATE INDEX "products_tenantId_name_idx" ON "products"("tenantId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "bot_configs_tenantId_key" ON "bot_configs"("tenantId");

-- CreateIndex
CREATE INDEX "knowledge_documents_tenantId_idx" ON "knowledge_documents"("tenantId");

-- CreateIndex
CREATE INDEX "knowledge_documents_tenantId_status_idx" ON "knowledge_documents"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "knowledge_documents_tenantId_title_key" ON "knowledge_documents"("tenantId", "title");

-- CreateIndex
CREATE INDEX "knowledge_chunks_tenantId_idx" ON "knowledge_chunks"("tenantId");

-- CreateIndex
CREATE INDEX "knowledge_chunks_documentId_idx" ON "knowledge_chunks"("documentId");

-- CreateIndex
CREATE INDEX "intent_rules_tenantId_active_idx" ON "intent_rules"("tenantId", "active");

-- CreateIndex
CREATE INDEX "intent_rules_departmentId_idx" ON "intent_rules"("departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "intent_rules_tenantId_intentName_key" ON "intent_rules"("tenantId", "intentName");

-- CreateIndex
CREATE INDEX "users_tenantId_idx" ON "users"("tenantId");

-- CreateIndex
CREATE INDEX "users_departmentId_idx" ON "users"("departmentId");

-- CreateIndex
CREATE INDEX "users_managerId_idx" ON "users"("managerId");

-- CreateIndex
CREATE INDEX "users_positionId_idx" ON "users"("positionId");

-- CreateIndex
CREATE INDEX "users_role_idx" ON "users"("role");

-- CreateIndex
CREATE UNIQUE INDEX "users_tenantId_email_key" ON "users"("tenantId", "email");

-- CreateIndex
CREATE INDEX "user_departments_userId_idx" ON "user_departments"("userId");

-- CreateIndex
CREATE INDEX "user_departments_departmentId_idx" ON "user_departments"("departmentId");

-- CreateIndex
CREATE UNIQUE INDEX "user_departments_userId_departmentId_key" ON "user_departments"("userId", "departmentId");

-- CreateIndex
CREATE INDEX "positions_tenantId_idx" ON "positions"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "positions_tenantId_name_key" ON "positions"("tenantId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "positions_tenantId_slug_key" ON "positions"("tenantId", "slug");

-- CreateIndex
CREATE INDEX "departments_tenantId_idx" ON "departments"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "departments_tenantId_name_key" ON "departments"("tenantId", "name");

-- CreateIndex
CREATE INDEX "contacts_tenantId_idx" ON "contacts"("tenantId");

-- CreateIndex
CREATE INDEX "contacts_departmentId_idx" ON "contacts"("departmentId");

-- CreateIndex
CREATE INDEX "contacts_assignedUserId_idx" ON "contacts"("assignedUserId");

-- CreateIndex
CREATE INDEX "contacts_lastMessageAt_idx" ON "contacts"("lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "contacts_tenantId_remoteJid_key" ON "contacts"("tenantId", "remoteJid");

-- CreateIndex
CREATE INDEX "messages_tenantId_idx" ON "messages"("tenantId");

-- CreateIndex
CREATE INDEX "messages_contactId_timestamp_idx" ON "messages"("contactId", "timestamp");

-- CreateIndex
CREATE INDEX "messages_contactId_senderId_timestamp_idx" ON "messages"("contactId", "senderId", "timestamp");

-- CreateIndex
CREATE INDEX "hierarchy_configs_tenantId_idx" ON "hierarchy_configs"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "hierarchy_configs_tenantId_name_key" ON "hierarchy_configs"("tenantId", "name");

-- CreateIndex
CREATE INDEX "hierarchy_nodes_tenantId_idx" ON "hierarchy_nodes"("tenantId");

-- CreateIndex
CREATE INDEX "hierarchy_nodes_parentId_idx" ON "hierarchy_nodes"("parentId");

-- CreateIndex
CREATE INDEX "hierarchy_nodes_userId_idx" ON "hierarchy_nodes"("userId");

-- CreateIndex
CREATE INDEX "hierarchy_nodes_departmentId_idx" ON "hierarchy_nodes"("departmentId");

-- CreateIndex
CREATE INDEX "sla_metrics_tenantId_idx" ON "sla_metrics"("tenantId");

-- CreateIndex
CREATE INDEX "sla_metrics_departmentId_createdAt_idx" ON "sla_metrics"("departmentId", "createdAt");

-- CreateIndex
CREATE INDEX "sla_metrics_userId_createdAt_idx" ON "sla_metrics"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "sla_metrics_period_createdAt_idx" ON "sla_metrics"("period", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_tenantId_idx" ON "audit_logs"("tenantId");

-- CreateIndex
CREATE INDEX "audit_logs_userId_createdAt_idx" ON "audit_logs"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_action_createdAt_idx" ON "audit_logs"("action", "createdAt");

-- CreateIndex
CREATE INDEX "audit_logs_resource_resourceId_idx" ON "audit_logs"("resource", "resourceId");

-- CreateIndex
CREATE INDEX "audit_logs_departmentId_createdAt_idx" ON "audit_logs"("departmentId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "commercial_configs_tenantId_key" ON "commercial_configs"("tenantId");

-- CreateIndex
CREATE INDEX "quotes_tenantId_idx" ON "quotes"("tenantId");

-- CreateIndex
CREATE INDEX "quotes_contactId_idx" ON "quotes"("contactId");

-- CreateIndex
CREATE INDEX "quotes_status_idx" ON "quotes"("status");

-- CreateIndex
CREATE INDEX "quotes_orderStatus_idx" ON "quotes"("orderStatus");

-- CreateIndex
CREATE INDEX "quotes_externalPaymentId_idx" ON "quotes"("externalPaymentId");

-- CreateIndex
CREATE INDEX "quotes_paymentStatus_idx" ON "quotes"("paymentStatus");

-- CreateIndex
CREATE INDEX "message_dedup_expiresAt_idx" ON "message_dedup"("expiresAt");

-- CreateIndex
CREATE INDEX "vacancies_tenantId_idx" ON "vacancies"("tenantId");

-- CreateIndex
CREATE INDEX "vacancies_tenantId_status_idx" ON "vacancies"("tenantId", "status");

-- CreateIndex
CREATE INDEX "vacancies_departmentId_idx" ON "vacancies"("departmentId");

-- CreateIndex
CREATE INDEX "job_applications_tenantId_idx" ON "job_applications"("tenantId");

-- CreateIndex
CREATE INDEX "job_applications_vacancyId_idx" ON "job_applications"("vacancyId");

-- CreateIndex
CREATE INDEX "job_applications_contactId_idx" ON "job_applications"("contactId");

-- CreateIndex
CREATE UNIQUE INDEX "job_applications_vacancyId_contactId_key" ON "job_applications"("vacancyId", "contactId");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_tokenHash_key" ON "refresh_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "refresh_tokens_userId_idx" ON "refresh_tokens"("userId");

-- CreateIndex
CREATE INDEX "refresh_tokens_tokenHash_idx" ON "refresh_tokens"("tokenHash");

-- CreateIndex
CREATE INDEX "refresh_tokens_expiresAt_idx" ON "refresh_tokens"("expiresAt");

-- CreateIndex
CREATE INDEX "billing_records_tenantId_idx" ON "billing_records"("tenantId");

-- CreateIndex
CREATE INDEX "billing_records_month_year_idx" ON "billing_records"("month", "year");

-- CreateIndex
CREATE INDEX "billing_records_quoteId_idx" ON "billing_records"("quoteId");

-- CreateIndex
CREATE UNIQUE INDEX "billing_records_tenantId_quoteId_billingType_key" ON "billing_records"("tenantId", "quoteId", "billingType");

-- AddForeignKey
ALTER TABLE "superadmin_audit_logs" ADD CONSTRAINT "superadmin_audit_logs_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "super_admins"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "products" ADD CONSTRAINT "products_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bot_configs" ADD CONSTRAINT "bot_configs_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_documents" ADD CONSTRAINT "knowledge_documents_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "knowledge_chunks" ADD CONSTRAINT "knowledge_chunks_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "knowledge_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intent_rules" ADD CONSTRAINT "intent_rules_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intent_rules" ADD CONSTRAINT "intent_rules_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_managerId_fkey" FOREIGN KEY ("managerId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_positionId_fkey" FOREIGN KEY ("positionId") REFERENCES "positions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_departments" ADD CONSTRAINT "user_departments_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_departments" ADD CONSTRAINT "user_departments_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "positions" ADD CONSTRAINT "positions_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_assignedUserId_fkey" FOREIGN KEY ("assignedUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contacts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "messages" ADD CONSTRAINT "messages_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hierarchy_configs" ADD CONSTRAINT "hierarchy_configs_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hierarchy_nodes" ADD CONSTRAINT "hierarchy_nodes_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hierarchy_nodes" ADD CONSTRAINT "hierarchy_nodes_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hierarchy_nodes" ADD CONSTRAINT "hierarchy_nodes_parentId_fkey" FOREIGN KEY ("parentId") REFERENCES "hierarchy_nodes"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hierarchy_nodes" ADD CONSTRAINT "hierarchy_nodes_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_metrics" ADD CONSTRAINT "sla_metrics_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_metrics" ADD CONSTRAINT "sla_metrics_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sla_metrics" ADD CONSTRAINT "sla_metrics_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commercial_configs" ADD CONSTRAINT "commercial_configs_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "quotes" ADD CONSTRAINT "quotes_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vacancies" ADD CONSTRAINT "vacancies_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_vacancyId_fkey" FOREIGN KEY ("vacancyId") REFERENCES "vacancies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "job_applications" ADD CONSTRAINT "job_applications_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "contacts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_records" ADD CONSTRAINT "billing_records_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

