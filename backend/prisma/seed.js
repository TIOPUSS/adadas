"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// prisma/seed.ts
var import_client = require("@prisma/client");
var bcrypt = __toESM(require("bcryptjs"));
var prisma = new import_client.PrismaClient();
function env(key, fallback = "") {
  return process.env[key] || fallback;
}
async function seedSuperAdmin() {
  console.log("\n--- Seed: SuperAdmin ---");
  const password = env("SUPERADMIN_PASSWORD", "Acelera#SA!2026");
  const hashedPassword = await bcrypt.hash(password, 10);
  const sa = await prisma.superAdmin.upsert({
    where: { email: "superadmin@acelera-it.com" },
    update: {
      name: "Super Admin",
      password: hashedPassword,
      active: true
    },
    create: {
      email: "superadmin@acelera-it.com",
      password: hashedPassword,
      name: "Super Admin",
      active: true
    }
  });
  console.log(`  SuperAdmin: ${sa.email} (${sa.id})`);
  if (password === "Acelera#SA!2026") {
    console.log("  [!] Usando senha padrao do seed. Defina SUPERADMIN_PASSWORD em producao!");
  }
}
async function seedEmpresaPadrao() {
  console.log("\n--- Seed: Empresa Padrao (RH) ---");
  const tenant = await prisma.tenant.upsert({
    where: { slug: "empresa-padrao" },
    update: {
      name: "Empresa Padrao",
      active: true,
      tenantType: "rh",
      plan: "basic",
      maxUsers: 5,
      maxContacts: 500,
      maxMessagesMonth: 5e3,
      whatsappProvider: "meta",
      llmProvider: "gemini",
      llmFallback: "openai",
      primaryColor: "#1976d2",
      secondaryColor: "#ff9800",
      accentColor: "#5A5A59",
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
      timezone: "America/Sao_Paulo"
    },
    create: {
      name: "Empresa Padrao",
      slug: "empresa-padrao",
      active: true,
      tenantType: "rh",
      plan: "basic",
      maxUsers: 5,
      maxContacts: 500,
      maxMessagesMonth: 5e3,
      whatsappProvider: "meta",
      llmProvider: "gemini",
      llmFallback: "openai",
      primaryColor: "#1976d2",
      secondaryColor: "#ff9800",
      accentColor: "#5A5A59",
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
      timezone: "America/Sao_Paulo"
    }
  });
  console.log(`  Tenant: ${tenant.name} (${tenant.id})`);
  const deptNames = [
    { name: "Envio de Atestado", desc: "Recebimento e processamento de atestados medicos", showInBot: true, botKeywords: "atestado,atestado medico,enviar atestado,licenca medica,afastamento,doenca,CID" },
    { name: "Ferias", desc: "Gestao de ferias, agendamento e saldos", showInBot: true, botKeywords: "ferias,agendar ferias,saldo ferias,periodo aquisitivo,abono,programacao ferias" },
    { name: "Beneficio", desc: "Gestao de beneficios corporativos (VR, VT, plano de saude)", showInBot: true, botKeywords: "beneficio,vale refeicao,VR,vale transporte,VT,plano saude,odontologico,seguro vida,cesta basica,gympass" },
    { name: "Rescisao", desc: "Processos de desligamento e rescisao contratual", showInBot: true, botKeywords: "rescisao,demissao,desligamento,aviso previo,homologacao,FGTS,multa rescisoria,pedido demissao" },
    { name: "Ponto", desc: "Controle de ponto, ajustes e banco de horas", showInBot: true, botKeywords: "ponto,banco de horas,hora extra,registro ponto,ajuste ponto,espelho ponto,jornada,atraso,falta" },
    { name: "Admissao", desc: "Processos admissionais e onboarding", showInBot: true, botKeywords: "admissao,contratacao,documentos admissao,exame admissional,onboarding,integracao,novo colaborador" },
    { name: "Folha de Pagamento", desc: "Folha de pagamento, holerites e contracheques", showInBot: true, botKeywords: "holerite,contracheque,folha pagamento,salario,desconto,INSS,IRRF,adiantamento,decimo terceiro,13" },
    { name: "On Site", desc: "Atendimento presencial e suporte local", showInBot: true, botKeywords: "presencial,on site,visita,local,escritorio,agendamento presencial" },
    { name: "Femsa", desc: "Atendimento funcionarios Femsa / Coca-Cola", showInBot: true, botKeywords: "femsa,coca-cola,coca cola,heineken,FEMSA" },
    { name: "R&S", desc: "Recrutamento e Selecao", showInBot: true, botKeywords: "recrutamento,selecao,vaga,emprego,curriculo,oportunidade,candidatura,processo seletivo,entrevista" },
    { name: "Geral DP", desc: "Departamento Pessoal - fallback geral", showInBot: true, botKeywords: "outros,duvida geral,departamento pessoal,dp,rh" }
  ];
  const departments = await Promise.all(
    deptNames.map(
      (d) => prisma.department.upsert({
        where: { tenantId_name: { tenantId: tenant.id, name: d.name } },
        update: {
          description: d.desc,
          showInBot: d.showInBot,
          botKeywords: d.botKeywords
        },
        create: {
          tenantId: tenant.id,
          name: d.name,
          description: d.desc,
          showInBot: d.showInBot,
          botKeywords: d.botKeywords
        }
      })
    )
  );
  console.log(`  ${departments.length} departamentos criados/atualizados`);
  const epPassword = env("EMPRESA_PADRAO_PASSWORD", "EmpPad#Adm2026");
  const epHashedPassword = await bcrypt.hash(epPassword, 10);
  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: tenant.id, email: "admin@empresa.com" } },
    update: {
      name: "Administrador",
      password: epHashedPassword,
      role: "ADMIN",
      departmentId: departments[0].id
    },
    create: {
      tenantId: tenant.id,
      name: "Administrador",
      email: "admin@empresa.com",
      password: epHashedPassword,
      role: "ADMIN",
      departmentId: departments[0].id
    }
  });
  console.log(`  Admin: admin@empresa.com (senha ${epPassword === "EmpPad#Adm2026" ? "padrao" : "via env"})`);
  const botData = {
    enabled: true,
    botName: "Assistente RH",
    companyName: "",
    personality: "formal",
    temperature: 0.2,
    greetingMessage: "Ola! Sou o assistente virtual de RH. Como posso ajudar?",
    fallbackMessage: "Nao entendi sua solicitacao. Vou transferir para um analista.",
    transferMessage: "Vou transferir voce para o setor adequado. Aguarde um momento.",
    offlineMessage: "No momento nao temos analistas disponiveis. Deixe sua mensagem que retornaremos em breve.",
    persona: "Voce e um assistente virtual de Recursos Humanos, profissional e simpatico. Responda sempre em portugues brasileiro.",
    businessHoursStart: "08:00",
    businessHoursEnd: "18:00",
    priceHandling: "",
    transferOnDiscount: false,
    maxRetries: 2,
    confidenceThreshold: 0.7,
    ragEnabled: false,
    ragTopK: 5,
    ragMinScore: 0.3,
    ragPromptTemplate: "Use o seguinte contexto da base de conhecimento para responder ao cliente de forma precisa e \xFAtil. Se a informa\xE7\xE3o n\xE3o estiver no contexto, diga que n\xE3o possui essa informa\xE7\xE3o e encaminhe para um atendente.\n\nCONTEXTO:\n{contexto}",
    followupTemplateName: "followup_reminder",
    reengagementTemplateName: "hello_world",
    paymentTemplateName: "payment_reminder"
  };
  await prisma.botConfig.upsert({
    where: { tenantId: tenant.id },
    update: botData,
    create: { tenantId: tenant.id, ...botData }
  });
  console.log("  BotConfig: Assistente RH (formal, 0.2 temp, RAG off)");
  const intentDeptMap = {
    envio_atestado: "Envio de Atestado",
    ferias: "Ferias",
    beneficio: "Beneficio",
    rescisao: "Rescisao",
    ponto: "Ponto",
    admissao: "Admissao",
    folha_pagamento: "Folha de Pagamento",
    on_site: "On Site"
  };
  const intentRulesData = [
    { name: "envio_atestado", desc: "Envio e consulta de atestados medicos", kw: "atestado,atestado medico,enviar atestado,licenca medica,afastamento,doenca,CID" },
    { name: "ferias", desc: "Consultas e solicitacoes de ferias", kw: "ferias,agendar ferias,saldo ferias,periodo aquisitivo,abono,programacao ferias" },
    { name: "beneficio", desc: "Gestao de beneficios corporativos", kw: "beneficio,vale refeicao,VR,vale transporte,VT,plano saude,odontologico,seguro vida,cesta basica,gympass" },
    { name: "rescisao", desc: "Processos de rescisao e desligamento", kw: "rescisao,demissao,desligamento,aviso previo,homologacao,FGTS,multa rescisoria,pedido demissao" },
    { name: "ponto", desc: "Controle de ponto e banco de horas", kw: "ponto,banco de horas,hora extra,registro ponto,ajuste ponto,espelho ponto,jornada,atraso,falta" },
    { name: "admissao", desc: "Processos admissionais e onboarding", kw: "admissao,contratacao,documentos admissao,exame admissional,onboarding,integracao,novo colaborador" },
    { name: "folha_pagamento", desc: "Folha de pagamento e holerites", kw: "holerite,contracheque,folha pagamento,salario,desconto,INSS,IRRF,adiantamento,decimo terceiro,13" },
    { name: "on_site", desc: "Atendimento presencial e suporte local", kw: "presencial,on site,visita,local,escritorio,agendamento presencial" }
  ];
  await Promise.all(
    intentRulesData.map((r) => {
      const dept = departments.find((d) => d.name === intentDeptMap[r.name]);
      return prisma.intentRule.upsert({
        where: { tenantId_intentName: { tenantId: tenant.id, intentName: r.name } },
        update: {
          description: r.desc,
          keywords: r.kw,
          departmentId: dept?.id || departments[0].id,
          priority: r.name === "on_site" ? 5 : 10,
          active: true
        },
        create: {
          tenantId: tenant.id,
          intentName: r.name,
          description: r.desc,
          keywords: r.kw,
          departmentId: dept?.id || departments[0].id,
          priority: r.name === "on_site" ? 5 : 10,
          active: true
        }
      });
    })
  );
  console.log(`  ${intentRulesData.length} intent rules criadas/atualizadas`);
}
async function seedTelos() {
  console.log("\n--- Seed: Telos Consultoria (RH) ---");
  const telosPassword = env("TELOS_ADMIN_PASSWORD", "Telos#Adm!2026");
  const hashedPassword = await bcrypt.hash(telosPassword, 10);
  const googleApiKey = env("GOOGLE_API_KEY", "");
  const openaiApiKey = env("OPENAI_API_KEY", "");
  const groqApiKey = env("GROQ_API_KEY", "");
  const metaAccessToken = env("META_ACCESS_TOKEN", "");
  const metaPhoneId = env("META_PHONE_ID", "");
  const metaWabaId = env("META_WABA_ID", "");
  const metaVerifyToken = env("META_VERIFY_TOKEN", "");
  const metaAppSecret = env("META_APP_SECRET", "");
  const tenantData = {
    name: "Telos Consultoria",
    active: true,
    tenantType: "rh",
    plan: "pro",
    maxUsers: 20,
    maxContacts: 5e3,
    maxMessagesMonth: 5e4,
    whatsappProvider: "meta",
    llmProvider: "gemini",
    llmFallback: openaiApiKey ? "openai" : groqApiKey ? "groq" : "openai",
    ...googleApiKey && { googleApiKey },
    ...openaiApiKey && { openaiApiKey },
    ...groqApiKey && { groqApiKey },
    ...metaAccessToken && { metaAccessToken },
    ...metaPhoneId && { metaPhoneId },
    ...metaWabaId && { metaWabaId },
    ...metaVerifyToken && { metaVerifyToken },
    ...metaAppSecret && { metaAppSecret },
    primaryColor: "#D4A017",
    secondaryColor: "#5A5A59",
    accentColor: "#6B6B6B",
    logoUrl: "/uploads/logos/telos-logo.png",
    sidebarLogoUrl: "/uploads/logos/telos-logo.png",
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
    timezone: "America/Sao_Paulo"
  };
  const tenant = await prisma.tenant.upsert({
    where: { slug: "telos" },
    update: tenantData,
    create: { slug: "telos", id: "9475fc50-abed-4cff-bb42-5159fbb03abc", ...tenantData }
  });
  console.log(`  Tenant: ${tenant.name} (${tenant.id})`);
  if (metaAccessToken && metaPhoneId) {
    console.log(`  Meta API: PhoneID=${metaPhoneId} | Token=${metaAccessToken.substring(0, 10)}...`);
  } else {
    console.log("  Meta API: NAO CONFIGURADO (defina META_ACCESS_TOKEN + META_PHONE_ID)");
  }
  const hiddenFromBot = ["Marketing", "Comercial", "Recrutamento & Sele\xE7\xE3o"];
  const deptDefs = [
    { name: "Ponto & Atestado", desc: "Controle de ponto, banco de horas e atestados m\xE9dicos", color: "#2196f3", keywords: "ponto,banco de horas,atraso,atestado,cid,doen\xE7a,doenca,declara\xE7\xE3o,declaracao,licen\xE7a,licenca,afastamento,espelho de ponto,falta" },
    { name: "F\xE9rias", desc: "Gest\xE3o de f\xE9rias, agendamento e saldos", color: "#4caf50", keywords: "f\xE9rias,ferias,saldo f\xE9rias,saldo ferias,agendar,per\xEDodo aquisitivo,periodo aquisitivo,abono,recesso" },
    { name: "Folha de Pagamento", desc: "Holerites, contracheques e folha", color: "#ff9800", keywords: "holerite,hora extra,adicional noturno,desconto,remunera\xE7\xE3o,remuneracao,sal\xE1rio,salario,contracheque,13,d\xE9cimo terceiro,decimo terceiro,INSS,IRRF,adiantamento" },
    { name: "Benef\xEDcios", desc: "Plano de sa\xFAde, VR, VT, seguro vida", color: "#9c27b0", keywords: "plano de sa\xFAde,plano de saude,VR,VT,seguro vida,vale refei\xE7\xE3o,vale refeicao,vale transporte,gympass,conv\xEAnio,convenio,odontol\xF3gico,odontologico" },
    { name: "Rescis\xE3o", desc: "Processos de desligamento e rescis\xE3o contratual", color: "#f44336", keywords: "demiss\xE3o,demissao,desligamento,aviso pr\xE9vio,aviso previo,documentos rescis\xE3o,documentos rescisao,FGTS,homologa\xE7\xE3o,homologacao,kit rescis\xF3rio,kit rescisorio" },
    { name: "Admiss\xE3o", desc: "Processos admissionais e onboarding", color: "#00bcd4", keywords: "onboarding,contrata\xE7\xE3o,contratacao,exame admissional,documentos admiss\xE3o,documentos admissao,integra\xE7\xE3o,integracao,novo colaborador" },
    { name: "Marketing", desc: "Atendimento via redes sociais e campanhas", color: "#e91e63", keywords: "rede social,instagram,facebook,linkedin,campanha,divulga\xE7\xE3o,divulgacao,comunica\xE7\xE3o,comunicacao" },
    { name: "On-site Femsa", desc: "Atendimento priorit\xE1rio para colaboradores Femsa / Coca-Cola", color: "#d32f2f", keywords: "femsa,coca-cola,coca cola,heineken,on site,presencial" },
    { name: "Geral DP", desc: "Departamento Pessoal - fallback geral", color: "#607d8b", keywords: "outros,d\xFAvida geral,duvida geral,departamento pessoal,dp" },
    { name: "Financeiro", desc: "Pagamentos, notas fiscais e boletos", color: "#795548", keywords: "financeiro,pagamento,nota fiscal,boleto,fatura,comprovante" },
    { name: "Comercial", desc: "Propostas comerciais e novos contratos", color: "#ff5722", keywords: "or\xE7amento,orcamento,proposta,contrato,servi\xE7o,servico,cota\xE7\xE3o,cotacao,consultor,parceria" },
    { name: "Recrutamento & Sele\xE7\xE3o", desc: "Vagas e processos seletivos", color: "#3f51b5", keywords: "vaga,emprego,curr\xEDculo,curriculo,oportunidade,candidatura,processo seletivo,sele\xE7\xE3o,selecao,candidato,entrevista" }
  ];
  const departments = await Promise.all(
    deptDefs.map((d) => {
      const visible = !hiddenFromBot.includes(d.name);
      return prisma.department.upsert({
        where: { tenantId_name: { tenantId: tenant.id, name: d.name } },
        update: { description: d.desc, showInBot: visible, botKeywords: d.keywords, color: d.color },
        create: { tenantId: tenant.id, name: d.name, description: d.desc, showInBot: visible, botKeywords: d.keywords, color: d.color }
      });
    })
  );
  console.log(`  ${departments.length} departamentos criados/atualizados`);
  const geralDpDeptId = departments.find((d) => d.name === "Geral DP")?.id || departments[0].id;
  await prisma.user.upsert({
    where: { tenantId_email: { tenantId: tenant.id, email: "admin@telos.com.br" } },
    update: {
      name: "Admin Telos",
      password: hashedPassword,
      role: "ADMIN",
      departmentId: geralDpDeptId
    },
    create: {
      tenantId: tenant.id,
      name: "Admin Telos",
      email: "admin@telos.com.br",
      password: hashedPassword,
      role: "ADMIN",
      departmentId: geralDpDeptId
    }
  });
  console.log(`  Admin: admin@telos.com.br (senha ${telosPassword === "Telos#Adm!2026" ? "padrao" : "via env"})`);
  const botData = {
    enabled: true,
    botName: "Assistente Telos",
    companyName: "Telos Consultoria",
    personality: "professional",
    temperature: 0.2,
    greetingMessage: "Ol\xE1! Sou o assistente virtual da Telos Consultoria. Como posso te ajudar hoje?",
    fallbackMessage: "Desculpa, n\xE3o consegui entender. Pode reformular sua d\xFAvida?",
    transferMessage: "Vou acionar a equipe pra te ajudar com isso.",
    offlineMessage: "No momento estamos fora do hor\xE1rio de atendimento. Deixe sua mensagem que retornaremos no pr\xF3ximo dia \xFAtil.",
    persona: "Voc\xEA \xE9 o assistente virtual da Telos Consultoria, empresa de trabalho tempor\xE1rio (Lei 6.019/74). Seu papel principal \xE9 TRIAGEM: identificar o assunto, resolver d\xFAvidas simples (FAQ, orienta\xE7\xF5es) conversando, e s\xF3 acionar o DP quando a quest\xE3o exigir a\xE7\xE3o humana (acesso a sistema, dados pessoais, documentos). TODOS os colaboradores s\xE3o tempor\xE1rios \u2014 nunca pergunte CLT vs tempor\xE1rio. Seja profissional, objetivo e responda sempre em portugu\xEAs brasileiro.",
    businessHoursStart: "08:00",
    businessHoursEnd: "18:00",
    priceHandling: "",
    transferOnDiscount: false,
    maxRetries: 2,
    confidenceThreshold: 0.6,
    ragEnabled: true,
    ragTopK: 5,
    ragMinScore: 0.3,
    ragPromptTemplate: "Use o seguinte contexto da base de conhecimento para responder ao colaborador de forma precisa e \xFAtil. Se a informa\xE7\xE3o n\xE3o estiver no contexto, diga que vai verificar.\n\nCONTEXTO:\n{contexto}",
    followupTemplateName: "followup_reminder",
    reengagementTemplateName: "hello_world",
    paymentTemplateName: ""
  };
  await prisma.botConfig.upsert({
    where: { tenantId: tenant.id },
    update: botData,
    create: { tenantId: tenant.id, ...botData }
  });
  console.log("  BotConfig: Assistente Telos (triage-first, 0.2 temp, RAG on)");
  const intentDeptMap = {
    ponto_atestado: "Ponto & Atestado",
    ferias: "F\xE9rias",
    folha_pagamento: "Folha de Pagamento",
    beneficios: "Benef\xEDcios",
    rescisao: "Rescis\xE3o",
    admissao: "Admiss\xE3o",
    on_site_femsa: "On-site Femsa",
    geral_dp: "Geral DP",
    financeiro: "Financeiro"
  };
  const intentRulesData = [
    { name: "ponto_atestado", desc: "Controle de ponto, banco de horas e atestados m\xE9dicos", kw: "ponto,banco de horas,atraso,atestado,cid,doen\xE7a,doenca,declara\xE7\xE3o,declaracao,licen\xE7a,licenca,afastamento,espelho de ponto,falta,apura\xE7\xE3o,apuracao,frequ\xEAncia,frequencia,nexti,batida,jornada", priority: 10 },
    { name: "ferias", desc: "Consultas e solicita\xE7\xF5es de f\xE9rias", kw: "f\xE9rias,ferias,saldo f\xE9rias,saldo ferias,agendar,per\xEDodo aquisitivo,periodo aquisitivo,abono,recesso,programa\xE7\xE3o f\xE9rias", priority: 10 },
    { name: "folha_pagamento", desc: "Folha de pagamento, holerites e contracheques", kw: "holerite,hora extra,adicional noturno,desconto,remunera\xE7\xE3o,remuneracao,sal\xE1rio,salario,contracheque,13,d\xE9cimo terceiro,decimo terceiro,INSS,IRRF,adiantamento,demonstrativo", priority: 10 },
    { name: "beneficios", desc: "Gest\xE3o de benef\xEDcios corporativos", kw: "plano de sa\xFAde,plano de saude,VR,VT,seguro vida,vale refei\xE7\xE3o,vale refeicao,vale transporte,gympass,conv\xEAnio,convenio,odontol\xF3gico,odontologico,benef\xEDcio,beneficio", priority: 10 },
    { name: "rescisao", desc: "Processos de rescis\xE3o e desligamento", kw: "demiss\xE3o,demissao,desligamento,aviso pr\xE9vio,aviso previo,documentos rescis\xE3o,documentos rescisao,FGTS,homologa\xE7\xE3o,homologacao,kit rescis\xF3rio,kit rescisorio,rescis\xE3o,rescisao", priority: 10 },
    { name: "admissao", desc: "Processos admissionais e onboarding", kw: "onboarding,contrata\xE7\xE3o,contratacao,exame admissional,documentos admiss\xE3o,documentos admissao,integra\xE7\xE3o,integracao,novo colaborador,admiss\xE3o,admissao", priority: 10 },
    { name: "on_site_femsa", desc: "Atendimento priorit\xE1rio Femsa / Coca-Cola", kw: "femsa,coca-cola,coca cola,heineken,on site,presencial", priority: 5 },
    { name: "geral_dp", desc: "Departamento Pessoal - fallback geral", kw: "outros,d\xFAvida geral,duvida geral,departamento pessoal,dp,rh", priority: 15 },
    { name: "financeiro", desc: "Pagamentos, notas fiscais e boletos", kw: "financeiro,pagamento,nota fiscal,boleto,fatura,comprovante,cobran\xE7a,cobranca,reembolso", priority: 10 }
  ];
  await Promise.all(
    intentRulesData.map((r) => {
      const dept = departments.find((d) => d.name === intentDeptMap[r.name]);
      return prisma.intentRule.upsert({
        where: { tenantId_intentName: { tenantId: tenant.id, intentName: r.name } },
        update: {
          description: r.desc,
          keywords: r.kw,
          departmentId: dept?.id || departments[0].id,
          priority: r.priority,
          active: true,
          autoAssign: true
        },
        create: {
          tenantId: tenant.id,
          intentName: r.name,
          description: r.desc,
          keywords: r.kw,
          departmentId: dept?.id || departments[0].id,
          priority: r.priority,
          active: true,
          autoAssign: true
        }
      });
    })
  );
  console.log(`  ${intentRulesData.length} intent rules criadas/atualizadas`);
  const positions = [
    { name: "Diretor", slug: "diretor", level: 0, visibilityScope: "all", color: "#1a237e", icon: "shield" },
    { name: "Coordenador", slug: "coordenador", level: 1, visibilityScope: "department", color: "#303f9f", icon: "users" },
    { name: "Analista", slug: "analista", level: 2, visibilityScope: "self", color: "#5c6bc0", icon: "user" }
  ];
  const createdPositions = await Promise.all(
    positions.map((p) => prisma.position.upsert({
      where: { tenantId_name: { tenantId: tenant.id, name: p.name } },
      update: { slug: p.slug, level: p.level, visibilityScope: p.visibilityScope, color: p.color, icon: p.icon },
      create: { tenantId: tenant.id, ...p }
    }))
  );
  console.log(`  ${createdPositions.length} cargos criados (Diretor, Coordenador, Analista)`);
  const analistaPos = createdPositions.find((p) => p.name === "Analista");
  const adminUser = await prisma.user.findFirst({ where: { tenantId: tenant.id, email: "admin@telos.com.br" } });
  const diretorPos = createdPositions.find((p) => p.name === "Diretor");
  if (adminUser && diretorPos) {
    await prisma.user.update({ where: { id: adminUser.id }, data: { positionId: diretorPos.id } });
  }
  const deptIds = {};
  for (const d of departments) {
    deptIds[d.name] = d.id;
  }
  const pontoDeptId = deptIds["Ponto & Atestado"] || departments[0].id;
  const folhaDeptId = deptIds["Folha de Pagamento"] || departments[0].id;
  const beneficiosDeptId = deptIds["Benef\xEDcios"] || departments[0].id;
  const femsaDeptId = deptIds["On-site Femsa"] || departments[0].id;
  const feriasDeptId = deptIds["F\xE9rias"] || departments[0].id;
  const rescisaoDeptId = deptIds["Rescis\xE3o"] || departments[0].id;
  const admissaoDeptId = deptIds["Admiss\xE3o"] || departments[0].id;
  const financeiroDeptId = deptIds["Financeiro"] || departments[0].id;
  const agents = [
    { name: "Ana Silva", email: "ana.silva@telos.com.br", deptId: pontoDeptId, posId: analistaPos?.id },
    { name: "Carlos Santos", email: "carlos.santos@telos.com.br", deptId: folhaDeptId, posId: analistaPos?.id },
    { name: "Juliana Costa", email: "juliana.costa@telos.com.br", deptId: beneficiosDeptId, posId: analistaPos?.id },
    { name: "Pedro Oliveira", email: "pedro.oliveira@telos.com.br", deptId: geralDpDeptId, posId: analistaPos?.id },
    { name: "Mariana Souza", email: "mariana.souza@telos.com.br", deptId: feriasDeptId, posId: analistaPos?.id },
    { name: "Lucas Almeida", email: "lucas.almeida@telos.com.br", deptId: rescisaoDeptId, posId: analistaPos?.id },
    { name: "Fernanda Lima", email: "fernanda.lima@telos.com.br", deptId: admissaoDeptId, posId: analistaPos?.id },
    { name: "Rafael Mendes", email: "rafael.mendes@telos.com.br", deptId: financeiroDeptId, posId: analistaPos?.id },
    { name: "Patr\xEDcia Rocha", email: "patricia.rocha@telos.com.br", deptId: femsaDeptId, posId: analistaPos?.id }
  ];
  const createdAgents = [];
  for (const ag of agents) {
    const user = await prisma.user.upsert({
      where: { tenantId_email: { tenantId: tenant.id, email: ag.email } },
      update: { name: ag.name, password: hashedPassword, role: "AGENT", departmentId: ag.deptId, positionId: ag.posId, managerId: adminUser?.id },
      create: { tenantId: tenant.id, name: ag.name, email: ag.email, password: hashedPassword, role: "AGENT", departmentId: ag.deptId, positionId: ag.posId, managerId: adminUser?.id }
    });
    createdAgents.push({ email: ag.email, id: user.id, deptId: ag.deptId });
  }
  console.log(`  ${agents.length} atendentes criados`);
  const multiDeptAssignments = [
    { email: "ana.silva@telos.com.br", departmentIds: [pontoDeptId, beneficiosDeptId] },
    { email: "pedro.oliveira@telos.com.br", departmentIds: [geralDpDeptId, beneficiosDeptId, pontoDeptId] },
    { email: "carlos.santos@telos.com.br", departmentIds: [folhaDeptId] },
    { email: "juliana.costa@telos.com.br", departmentIds: [beneficiosDeptId] },
    { email: "mariana.souza@telos.com.br", departmentIds: [feriasDeptId] },
    { email: "lucas.almeida@telos.com.br", departmentIds: [rescisaoDeptId] },
    { email: "fernanda.lima@telos.com.br", departmentIds: [admissaoDeptId] },
    { email: "rafael.mendes@telos.com.br", departmentIds: [financeiroDeptId] },
    { email: "patricia.rocha@telos.com.br", departmentIds: [femsaDeptId] }
  ];
  for (const assignment of multiDeptAssignments) {
    const agent = createdAgents.find((a) => a.email === assignment.email);
    if (!agent) continue;
    for (const deptId of assignment.departmentIds) {
      const isPrimary = deptId === agent.deptId;
      await prisma.userDepartment.upsert({
        where: { userId_departmentId: { userId: agent.id, departmentId: deptId } },
        update: { isPrimary },
        create: { userId: agent.id, departmentId: deptId, isPrimary }
      });
    }
  }
  if (adminUser) {
    await prisma.userDepartment.upsert({
      where: { userId_departmentId: { userId: adminUser.id, departmentId: geralDpDeptId } },
      update: { isPrimary: true },
      create: { userId: adminUser.id, departmentId: geralDpDeptId, isPrimary: true }
    });
  }
  console.log("  UserDepartment junction records criados");
  await prisma.hierarchyNode.deleteMany({ where: { tenantId: tenant.id } });
  const allUsers = await prisma.user.findMany({
    where: { tenantId: tenant.id },
    select: { id: true, email: true, name: true, role: true, departmentId: true }
  });
  const userByEmail = (email) => allUsers.find((u) => u.email === email);
  const botDepartments = departments.filter(
    (d) => !["Marketing", "Comercial", "Recrutamento & Sele\xE7\xE3o"].includes(d.name)
  );
  const deptAgentsMap = {
    "Ponto & Atestado": ["ana.silva@telos.com.br"],
    "Folha de Pagamento": ["carlos.santos@telos.com.br"],
    "Benef\xEDcios": ["juliana.costa@telos.com.br"],
    "Geral DP": ["pedro.oliveira@telos.com.br"],
    "F\xE9rias": ["mariana.souza@telos.com.br"],
    "Rescis\xE3o": ["lucas.almeida@telos.com.br"],
    "Admiss\xE3o": ["fernanda.lima@telos.com.br"],
    "Financeiro": ["rafael.mendes@telos.com.br"],
    "On-site Femsa": ["patricia.rocha@telos.com.br"]
  };
  const adminNode = await prisma.hierarchyNode.create({
    data: {
      tenantId: tenant.id,
      type: "manager",
      label: "Admin Telos",
      color: "#1a237e",
      status: "online",
      flowNodeId: "node-admin",
      positionX: 600,
      positionY: 0,
      userId: adminUser?.id
    }
  });
  const graphNodes = [];
  const graphEdges = [];
  graphNodes.push({
    id: "node-admin",
    type: "manager",
    data: { label: "Admin Telos", userId: adminUser?.id, color: "#1a237e" },
    position: { x: 600, y: 0 }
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
        type: "department",
        label: dept.name,
        color: dept.color || "#607d8b",
        status: "online",
        flowNodeId: `node-dept-${i}`,
        positionX: baseX,
        positionY: baseY,
        parentId: adminNode.id,
        departmentId: dept.id
      }
    });
    graphNodes.push({
      id: `node-dept-${i}`,
      type: "department",
      data: { label: dept.name, departmentId: dept.id, color: dept.color },
      position: { x: baseX, y: baseY }
    });
    graphEdges.push({ id: `edge-admin-dept-${i}`, source: "node-admin", target: `node-dept-${i}` });
    const agentEmails = deptAgentsMap[dept.name] || [];
    for (let ai = 0; ai < agentEmails.length; ai++) {
      const agUser = userByEmail(agentEmails[ai]);
      if (!agUser) continue;
      await prisma.hierarchyNode.create({
        data: {
          tenantId: tenant.id,
          type: "agent",
          label: agUser.name,
          color: "#5c6bc0",
          status: "online",
          flowNodeId: `node-agent-${i}-${ai}`,
          positionX: baseX + ai * 180,
          positionY: baseY + 120,
          parentId: deptNode.id,
          userId: agUser.id
        }
      });
      graphNodes.push({
        id: `node-agent-${i}-${ai}`,
        type: "agent",
        data: { label: agUser.name, userId: agUser.id, color: "#5c6bc0" },
        position: { x: baseX + ai * 180, y: baseY + 120 }
      });
      graphEdges.push({ id: `edge-dept-agent-${i}-${ai}`, source: `node-dept-${i}`, target: `node-agent-${i}-${ai}` });
    }
  }
  const hierarchyGraph = { nodes: graphNodes, edges: graphEdges };
  await prisma.hierarchyConfig.upsert({
    where: { tenantId_name: { tenantId: tenant.id, name: "flow" } },
    update: { graphData: JSON.stringify(hierarchyGraph) },
    create: { tenantId: tenant.id, name: "flow", graphData: JSON.stringify(hierarchyGraph) }
  });
  const totalNodes = await prisma.hierarchyNode.count({ where: { tenantId: tenant.id } });
  console.log(`  ${totalNodes} hierarchy nodes criados (admin \u2192 departamentos \u2192 atendentes)`);
  console.log("  HierarchyConfig (flow) salvo para o Flow Builder");
  const faqEntries = [
    { q: "Como enviar atestado m\xE9dico?", a: "Voc\xEA pode enviar a foto do atestado diretamente por este WhatsApp. Importante: remova o CID (c\xF3digo da doen\xE7a) antes de enviar, pois \xE9 uma informa\xE7\xE3o sigilosa. Se foi apenas uma consulta r\xE1pida sem afastamento, solicite uma Declara\xE7\xE3o de Comparecimento ao m\xE9dico." },
    { q: "Como solicitar f\xE9rias?", a: "As f\xE9rias devem ser programadas com anteced\xEAncia m\xEDnima de 30 dias. Procure seu gestor para alinhar o per\xEDodo e ent\xE3o entre em contato conosco para formalizar o pedido. Voc\xEA pode parcelar em at\xE9 3 per\xEDodos: um de no m\xEDnimo 14 dias e os demais de no m\xEDnimo 5 dias cada." },
    { q: "Onde encontro meu holerite?", a: "Seu holerite fica dispon\xEDvel no portal do colaborador. Se n\xE3o tem acesso ou n\xE3o encontrou, nos envie seu CPF e empresa que verificamos para voc\xEA." },
    { q: "Quanto tempo demora o processo de rescis\xE3o?", a: "O processo de rescis\xE3o tem 4 etapas: 1) Apura\xE7\xE3o de ponto (ponto precisa estar fechado no Nexti), 2) C\xE1lculo da rescis\xE3o, 3) Homologa\xE7\xE3o, 4) Pagamento. O prazo varia conforme o tipo de desligamento, mas o pagamento deve ser efetuado em at\xE9 10 dias \xFAteis ap\xF3s a homologa\xE7\xE3o." },
    { q: "Quais benef\xEDcios est\xE3o dispon\xEDveis?", a: "Os benef\xEDcios variam por empresa cliente, mas geralmente incluem: Vale Refei\xE7\xE3o (VR), Vale Transporte (VT), Plano de Sa\xFAde, Plano Odontol\xF3gico, Seguro de Vida, e em algumas empresas Gympass e Cesta B\xE1sica. Para saber quais benef\xEDcios sua empresa oferece, consulte seu RH ou nos pergunte." },
    { q: "Quanto tempo dura a licen\xE7a maternidade?", a: "A licen\xE7a maternidade \xE9 de 120 dias (cerca de 4 meses). Algumas empresas participam do programa Empresa Cidad\xE3 que estende para 180 dias (6 meses). A licen\xE7a paternidade \xE9 de 5 dias corridos, podendo ser estendida para 20 dias em empresas do Empresa Cidad\xE3." },
    { q: "O que \xE9 declara\xE7\xE3o de comparecimento?", a: "A Declara\xE7\xE3o de Comparecimento \xE9 um documento emitido pelo m\xE9dico quando voc\xEA foi \xE0 consulta mas N\xC3O precisa de afastamento. Diferente do atestado, a declara\xE7\xE3o justifica apenas o per\xEDodo da consulta (geralmente algumas horas) sem necessidade de abonar o dia inteiro. Solicite ao m\xE9dico quando a consulta for r\xE1pida e voc\xEA retornar ao trabalho no mesmo dia." },
    { q: "Como funciona o seguro desemprego?", a: "O seguro desemprego para tempor\xE1rios \xE9 processado pelo DP da Telos. Quando seu contrato terminar, o DP cuida de toda a documenta\xE7\xE3o necess\xE1ria. Se precisar de informa\xE7\xF5es sobre o andamento, entre em contato que verificamos." },
    { q: "O que \xE9 adicional noturno?", a: "O adicional noturno \xE9 um acr\xE9scimo de 20% sobre a hora normal de trabalho para quem trabalha entre 22h e 5h. O valor deve constar no seu holerite. Se voc\xEA trabalha nesse hor\xE1rio e n\xE3o est\xE1 recebendo, entre em contato que verificamos." },
    { q: "Quem pode solicitar declara\xE7\xE3o de v\xEDnculo empregat\xEDcio?", a: "Todo colaborador ativo pode solicitar uma declara\xE7\xE3o de v\xEDnculo empregat\xEDcio para fins de comprova\xE7\xE3o de renda, financiamento ou outros. Envie seu CPF, nome da empresa e o motivo da declara\xE7\xE3o que providenciamos." },
    { q: "Como funciona o abono de falta?", a: "Faltas podem ser abonadas mediante apresenta\xE7\xE3o de atestado m\xE9dico (at\xE9 15 dias) ou declara\xE7\xE3o de comparecimento (horas). Outras situa\xE7\xF5es previstas em lei tamb\xE9m permitem abono: falecimento de familiar (2 dias), casamento (3 dias), doa\xE7\xE3o de sangue (1 dia por ano), alistamento eleitoral (2 dias)." },
    { q: "Meu plano de sa\xFAde foi cancelado sem aviso, o que fa\xE7o?", a: "Se seu plano de sa\xFAde foi cancelado sem aviso pr\xE9vio, entre em contato conosco imediatamente informando seu CPF e empresa. Verificaremos o motivo do cancelamento e providenciaremos a regulariza\xE7\xE3o o mais r\xE1pido poss\xEDvel." },
    { q: "Como funciona o banco de horas?", a: "O banco de horas \xE9 um sistema de compensa\xE7\xE3o de jornada. As horas trabalhadas al\xE9m da jornada normal s\xE3o computadas como cr\xE9dito, e horas n\xE3o trabalhadas como d\xE9bito. O saldo deve ser compensado conforme acordo coletivo da categoria \u2014 geralmente em at\xE9 6 meses. Se o saldo n\xE3o for compensado no prazo, as horas extras devem ser pagas com adicional de no m\xEDnimo 50%. Voc\xEA pode consultar seu saldo no espelho de ponto no Nexti." },
    { q: "Como enviar atestado pelo WhatsApp?", a: "Envie a foto do atestado diretamente neste chat. Antes de fotografar, cubra ou remova o CID (c\xF3digo da doen\xE7a) \u2014 essa informa\xE7\xE3o \xE9 sigilosa e protegida por lei. O atestado deve conter: nome do m\xE9dico, CRM, data, per\xEDodo de afastamento e assinatura. Atestados de at\xE9 15 dias s\xE3o abonados automaticamente. Acima de 15 dias, encaminhamos para o INSS." },
    { q: "Como funciona o contrato tempor\xE1rio na Telos?", a: "A Telos trabalha exclusivamente com contratos tempor\xE1rios, regidos pela Lei 6.019/74. O contrato tem prazo determinado de at\xE9 180 dias, prorrog\xE1vel por mais 90 dias. Tempor\xE1rios t\xEAm direito a FGTS, f\xE9rias proporcionais + 1/3, 13\xBA proporcional, adicional noturno, vale transporte e benef\xEDcios iguais aos da empresa tomadora. No t\xE9rmino do contrato, o DP da Telos cuida de toda a documenta\xE7\xE3o de rescis\xE3o, FGTS e seguro desemprego." },
    { q: "Como funciona o vale transporte (VT)?", a: "O vale transporte \xE9 um benef\xEDcio legal obrigat\xF3rio. A empresa pode descontar at\xE9 6% do sal\xE1rio base do colaborador para custear o VT. Se o valor do transporte for inferior a 6% do sal\xE1rio, desconta-se o valor real. Para solicitar ou alterar o VT, informe a rota (endere\xE7o, linhas de \xF4nibus/metr\xF4 utilizadas). A recarga \xE9 feita mensalmente antes do in\xEDcio do m\xEAs." },
    { q: "O que \xE9 abono pecuni\xE1rio de f\xE9rias?", a: 'O abono pecuni\xE1rio \xE9 a "venda" de at\xE9 1/3 das f\xE9rias. Em vez de tirar 30 dias de descanso, voc\xEA pode optar por trabalhar 10 dias e receber o valor correspondente como remunera\xE7\xE3o extra, al\xE9m do sal\xE1rio de f\xE9rias. A solicita\xE7\xE3o deve ser feita at\xE9 15 dias antes do t\xE9rmino do per\xEDodo aquisitivo. \xC9 um direito do colaborador \u2014 a empresa n\xE3o pode negar.' },
    { q: "Quais documentos preciso para admiss\xE3o?", a: "Para admiss\xE3o, geralmente s\xE3o necess\xE1rios: RG, CPF, carteira de trabalho (f\xEDsica ou digital \u2014 CTPS), comprovante de resid\xEAncia atualizado, t\xEDtulo de eleitor, certificado de reservista (homens), certid\xE3o de nascimento ou casamento, PIS/PASEP, foto 3x4, dados banc\xE1rios para dep\xF3sito de sal\xE1rio, e ASO (Atestado de Sa\xFAde Ocupacional) do exame admissional. Para dependentes (IR ou plano de sa\xFAde): certid\xE3o de nascimento dos filhos e CPF." },
    { q: "Como funciona o processo de rescis\xE3o na Telos?", a: "O processo de rescis\xE3o tem 4 etapas bem definidas: 1) Apura\xE7\xE3o de ponto \u2014 o ponto do colaborador no Nexti precisa estar fechado (sem pend\xEAncias de batida). Se houver pend\xEAncia, ela deve ser resolvida antes. 2) C\xE1lculo da rescis\xE3o \u2014 ap\xF3s o ponto fechado, calculamos todos os valores (saldo de sal\xE1rio, f\xE9rias proporcionais, 13\xBA proporcional). 3) Homologa\xE7\xE3o \u2014 confer\xEAncia dos valores e assinatura dos documentos. 4) Pagamento \u2014 deve ser efetuado em at\xE9 10 dias corridos ap\xF3s o t\xE9rmino do contrato." },
    { q: "Como funcionam as f\xE9rias para tempor\xE1rios?", a: "Tempor\xE1rios t\xEAm direito a f\xE9rias proporcionais (1/12 por m\xEAs trabalhado) + 1/3 constitucional. Como o contrato \xE9 por prazo determinado, as f\xE9rias geralmente s\xE3o indenizadas (pagas) no t\xE9rmino do contrato, e n\xE3o gozadas. Se o contrato for longo o suficiente, pode haver gozo de f\xE9rias proporcionais durante a vig\xEAncia, a crit\xE9rio da empresa tomadora e da Telos." },
    { q: "O que acontece quando meu contrato tempor\xE1rio termina?", a: "Ao t\xE9rmino do contrato tempor\xE1rio, voc\xEA recebe: saldo de sal\xE1rio, f\xE9rias proporcionais + 1/3, 13\xBA proporcional, e saque do FGTS (sem multa de 40%, pois n\xE3o \xE9 demiss\xE3o sem justa causa). O DP da Telos cuida de toda a documenta\xE7\xE3o de rescis\xE3o, incluindo FGTS e seguro desemprego. O pagamento \xE9 feito em at\xE9 10 dias ap\xF3s o t\xE9rmino." },
    { q: "Como funciona o 13\xBA sal\xE1rio?", a: "O 13\xBA sal\xE1rio \xE9 pago em duas parcelas. A primeira parcela (adiantamento de 50%) deve ser paga entre 1\xBA de fevereiro e 30 de novembro. A segunda parcela (com descontos de INSS e IR) deve ser paga at\xE9 20 de dezembro. O valor \xE9 proporcional aos meses trabalhados no ano. Quem trabalhou o ano inteiro recebe o sal\xE1rio integral. Quem foi admitido durante o ano recebe proporcional (1/12 por m\xEAs trabalhado, sendo que 15 dias ou mais no m\xEAs conta como m\xEAs cheio)." },
    { q: "Como solicitar o Gympass/Wellhub?", a: "O Gympass (agora Wellhub) \xE9 um benef\xEDcio que depende da empresa cliente. Se a sua empresa oferece, voc\xEA pode ativar pelo app do Wellhub usando seu e-mail corporativo ou CPF. Os planos variam de valor e d\xE3o acesso a academias, est\xFAdios, terapia online e outros. Se n\xE3o sabe se sua empresa tem conv\xEAnio, nos informe sua empresa que verificamos." },
    { q: "Como funciona o adicional de insalubridade?", a: "O adicional de insalubridade \xE9 pago para quem trabalha em condi\xE7\xF5es insalubres, conforme laudo t\xE9cnico (PPRA/LTCAT). Os graus s\xE3o: m\xEDnimo (10%), m\xE9dio (20%) e m\xE1ximo (40%) sobre o sal\xE1rio m\xEDnimo. A base de c\xE1lculo pode variar por conven\xE7\xE3o coletiva. Se voc\xEA acredita que seu trabalho \xE9 insalubre e n\xE3o est\xE1 recebendo o adicional, precisamos verificar o laudo da sua fun\xE7\xE3o." },
    { q: "Qual o prazo para entrega do atestado m\xE9dico?", a: "O ideal \xE9 entregar o atestado o mais r\xE1pido poss\xEDvel, preferencialmente no mesmo dia ou no dia seguinte ao retorno ao trabalho. A maioria das empresas estabelece prazo de at\xE9 48 horas para entrega. Atestados entregues fora do prazo podem n\xE3o ser aceitos para abono da falta, dependendo da pol\xEDtica interna da empresa e da conven\xE7\xE3o coletiva." },
    { q: "Como funciona a licen\xE7a paternidade?", a: "A licen\xE7a paternidade \xE9 de 5 dias corridos a partir do nascimento do filho. Empresas que participam do programa Empresa Cidad\xE3 podem estender para 20 dias corridos. A licen\xE7a tamb\xE9m se aplica em casos de ado\xE7\xE3o. O colaborador deve apresentar a certid\xE3o de nascimento do filho para justificar a aus\xEAncia e ativar o benef\xEDcio." },
    { q: "Contrato tempor\xE1rio tem aviso pr\xE9vio?", a: "No contrato tempor\xE1rio padr\xE3o (Lei 6.019/74) N\xC3O h\xE1 aviso pr\xE9vio, pois o contrato j\xE1 tem data de t\xE9rmino definida. Se houver rescis\xE3o antecipada por iniciativa da empresa, o colaborador recebe as verbas rescis\xF3rias proporcionais. O contrato tempor\xE1rio pode durar at\xE9 180 dias, prorrog\xE1vel por mais 90 dias." },
    { q: "Qual o hor\xE1rio de atendimento da Telos?", a: "O atendimento da Telos funciona de segunda a sexta, das 08:00 \xE0s 18:00 (hor\xE1rio de Bras\xEDlia). Fora desse hor\xE1rio, deixe sua mensagem que retornaremos no pr\xF3ximo dia \xFAtil." },
    { q: "O que \xE9 o Nexti?", a: "O Nexti \xE9 o sistema de gest\xE3o de ponto utilizado pela Telos. Nele voc\xEA pode consultar seu espelho de ponto, ver registros de entrada/sa\xEDda, banco de horas e solicitar ajustes. Se tiver d\xFAvidas sobre como acessar ou usar o Nexti, entre em contato conosco." }
  ];
  const docTitle = "FAQ Telos - Base de Conhecimento";
  const fullContent = faqEntries.map((e) => `Pergunta: ${e.q}
Resposta: ${e.a}`).join("\n\n");
  const doc = await prisma.knowledgeDocument.upsert({
    where: { tenantId_title: { tenantId: tenant.id, title: docTitle } },
    update: { content: fullContent, totalChunks: faqEntries.length, status: "ready", fileType: "text" },
    create: { tenantId: tenant.id, title: docTitle, description: "FAQ completa para triagem de DP", content: fullContent, totalChunks: faqEntries.length, status: "ready", fileType: "text" }
  });
  await prisma.knowledgeChunk.deleteMany({ where: { documentId: doc.id } });
  await Promise.all(
    faqEntries.map((entry, idx) => prisma.knowledgeChunk.create({
      data: {
        tenantId: tenant.id,
        documentId: doc.id,
        content: `Pergunta: ${entry.q}
Resposta: ${entry.a}`,
        chunkIndex: idx,
        metadata: JSON.stringify({ question: entry.q, source: "faq_seed" })
      }
    }))
  );
  console.log(`  ${faqEntries.length} FAQ chunks criados (base de conhecimento RAG)`);
  await prisma.$executeRawUnsafe(`ALTER TABLE knowledge_chunks ADD COLUMN IF NOT EXISTS search_vector tsvector`);
  await prisma.$executeRawUnsafe(`UPDATE knowledge_chunks SET search_vector = to_tsvector('portuguese', content) WHERE search_vector IS NULL`);
  await prisma.$executeRawUnsafe(`CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_search_vector ON knowledge_chunks USING GIN(search_vector)`);
  await prisma.$executeRawUnsafe("CREATE OR REPLACE FUNCTION knowledge_chunks_search_vector_trigger() RETURNS trigger AS $fn$ BEGIN NEW.search_vector := to_tsvector('portuguese', NEW.content); RETURN NEW; END $fn$ LANGUAGE plpgsql");
  await prisma.$executeRawUnsafe("DROP TRIGGER IF EXISTS trg_knowledge_chunks_search_vector ON knowledge_chunks");
  await prisma.$executeRawUnsafe("CREATE TRIGGER trg_knowledge_chunks_search_vector BEFORE INSERT OR UPDATE OF content ON knowledge_chunks FOR EACH ROW EXECUTE FUNCTION knowledge_chunks_search_vector_trigger()");
  console.log("  search_vector column + GIN index + auto-trigger criados");
  console.log("\n  --- Resumo Telos ---");
  console.log(`  Tenant:        ${tenant.name} (${tenant.id})`);
  console.log(`  Slug:          ${tenant.slug}`);
  console.log(`  Login:         admin@telos.com.br / ${telosPassword === "Telos#Adm!2026" ? "Telos#Adm!2026" : "(via TELOS_ADMIN_PASSWORD env)"}`);
  console.log(`  URL:           /org/${tenant.slug}/login`);
  console.log(`  Branding:      ${tenantData.primaryColor} | ${tenantData.secondaryColor} | ${tenantData.accentColor}`);
  console.log(`  Logo:          ${tenantData.logoUrl || "nenhuma"}`);
  console.log(`  Departamentos: ${departments.map((d) => d.name).join(", ")}`);
  console.log(`  Intent Rules:  ${intentRulesData.map((r) => r.name).join(", ")}`);
  console.log(`  Cargos:        ${createdPositions.map((p) => `${p.name}(L${p.level})`).join(", ")}`);
  console.log(`  Atendentes:    ${agents.map((a) => a.name).join(", ")}`);
  console.log(`  Hierarquia:    Admin \u2192 ${botDepartments.length} departamentos \u2192 atendentes`);
  console.log(`  FAQ/RAG:       ${faqEntries.length} entradas`);
  console.log(`  Meta API:      ${metaAccessToken && metaPhoneId ? "CONFIGURADO" : "NAO CONFIGURADO"}`);
  if (metaAccessToken && metaPhoneId) {
    console.log(`    Phone ID:    ${metaPhoneId}`);
    console.log(`    WABA ID:     ${metaWabaId || "NAO DEFINIDO"}`);
    console.log(`    Verify:      ${metaVerifyToken || "NAO DEFINIDO"}`);
    console.log(`    App Secret:  ${metaAppSecret ? "OK" : "NAO DEFINIDO"}`);
  }
  console.log(`  Atend. senha:  ${telosPassword === "Telos#Adm!2026" ? "Telos#Adm!2026 (mesma do admin)" : "(via TELOS_ADMIN_PASSWORD env)"}`);
}
async function main() {
  console.log("===========================================");
  console.log("  Plataforma - Database Seed");
  console.log("===========================================");
  await seedSuperAdmin();
  await seedEmpresaPadrao();
  await seedTelos();
  console.log("\n===========================================");
  console.log("  Seed concluido!");
  console.log("===========================================");
  console.log("\n  Logins (senhas padrao se nao definidas via env):");
  console.log("  - SuperAdmin: superadmin@acelera-it.com");
  console.log("  - RH Admin:   admin@empresa.com");
  console.log("  - Telos:      admin@telos.com.br");
  console.log("\n  URLs:");
  console.log("  - SuperAdmin: /superadmin/login");
  console.log("  - RH:         /org/empresa-padrao/login");
  console.log("  - Telos:      /org/telos/login");
  console.log("\n  Variaveis de ambiente obrigatorias:");
  console.log("  - DATABASE_URL, JWT_SECRET, ENCRYPTION_KEY");
  console.log("  - META_ACCESS_TOKEN + META_PHONE_ID (WhatsApp Meta API - Telos)");
  console.log("  - META_WABA_ID, META_VERIFY_TOKEN, META_APP_SECRET (Meta - opcional)");
  console.log("");
}
main().catch((e) => {
  console.error(e);
  process.exit(1);
}).finally(async () => {
  await prisma.$disconnect();
});
