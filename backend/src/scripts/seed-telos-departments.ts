import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();
const TELOS_TENANT_ID = '9475fc50-abed-4cff-bb42-5159fbb03abc';

const DEPARTMENTS = [
  { name: 'Departamento Pessoal', description: 'Ponto, rescisão, documentos, férias, benefícios, holerite' },
  { name: 'Financeiro', description: 'Pagamentos, comprovantes, notas fiscais, boletos' },
  { name: 'Comercial', description: 'Propostas, contratos, orçamentos, consultoria' },
  { name: 'Recrutamento', description: 'Vagas, processos seletivos, candidaturas' },
];

const INTENT_RULES = [
  { intentName: 'dp_ponto', keywords: 'ponto,apuração,frequência,nexti,batida,jornada,hora extra,falta,atraso,espelho', departmentRef: 'Departamento Pessoal', priority: 10 },
  { intentName: 'dp_rescisao', keywords: 'rescisão,demissão,desligamento,aviso prévio,homologação,kit rescisório', departmentRef: 'Departamento Pessoal', priority: 10 },
  { intentName: 'dp_documentos', keywords: 'documento,seguro desemprego,fgts,guia,informe de rendimento,ctps,carteira', departmentRef: 'Departamento Pessoal', priority: 8 },
  { intentName: 'dp_ferias', keywords: 'férias,recesso,programação de férias', departmentRef: 'Departamento Pessoal', priority: 8 },
  { intentName: 'dp_beneficios', keywords: 'benefício,vale transporte,vt,vale refeição,vr,plano de saúde,convênio', departmentRef: 'Departamento Pessoal', priority: 7 },
  { intentName: 'dp_holerite', keywords: 'holerite,contracheque,demonstrativo,folha de pagamento', departmentRef: 'Departamento Pessoal', priority: 7 },
  { intentName: 'financeiro', keywords: 'financeiro,pagamento,comprovante,nota fiscal,boleto,itaú,transferência,pix', departmentRef: 'Financeiro', priority: 9 },
  { intentName: 'comercial', keywords: 'orçamento,proposta,contrato,serviço,preço,cotação,contratar,consultoria', departmentRef: 'Comercial', priority: 9 },
  { intentName: 'recrutamento', keywords: 'vaga,emprego,currículo,oportunidade,candidatura,processo seletivo,seleção', departmentRef: 'Recrutamento', priority: 9 },
];

async function main() {
  console.log('Seeding Telos departments and intent rules...\n');

  const deptMap: Record<string, string> = {};

  for (const dept of DEPARTMENTS) {
    const existing = await prisma.department.findFirst({
      where: { tenantId: TELOS_TENANT_ID, name: dept.name },
    });

    if (existing) {
      console.log(`  ✓ Department "${dept.name}" already exists (${existing.id})`);
      deptMap[dept.name] = existing.id;
    } else {
      const created = await prisma.department.create({
        data: {
          tenantId: TELOS_TENANT_ID,
          name: dept.name,
          description: dept.description,
        },
      });
      console.log(`  + Created department "${dept.name}" (${created.id})`);
      deptMap[dept.name] = created.id;
    }
  }

  console.log('\nSeeding intent rules...');

  for (const rule of INTENT_RULES) {
    const departmentId = deptMap[rule.departmentRef];
    if (!departmentId) {
      console.log(`  ✗ Skipping "${rule.intentName}" — department "${rule.departmentRef}" not found`);
      continue;
    }

    const existing = await prisma.intentRule.findFirst({
      where: { tenantId: TELOS_TENANT_ID, intentName: rule.intentName },
    });

    if (existing) {
      await prisma.intentRule.update({
        where: { id: existing.id },
        data: { keywords: rule.keywords, departmentId, priority: rule.priority, active: true },
      });
      console.log(`  ✓ Updated intent rule "${rule.intentName}"`);
    } else {
      await prisma.intentRule.create({
        data: {
          tenantId: TELOS_TENANT_ID,
          intentName: rule.intentName,
          keywords: rule.keywords,
          departmentId,
          priority: rule.priority,
          active: true,
          autoAssign: false,
        },
      });
      console.log(`  + Created intent rule "${rule.intentName}"`);
    }
  }

  console.log('\nUpdating Telos bot config...');
  await prisma.botConfig.upsert({
    where: { tenantId: TELOS_TENANT_ID },
    update: {
      greetingMessage: 'Olá {nome}! 👋 Sou o assistente virtual da *Telos Consultoria*. Como posso ajudar?\n\n1️⃣ Departamento Pessoal\n2️⃣ Financeiro / Pagamentos\n3️⃣ Comercial\n4️⃣ Recrutamento & Seleção\n5️⃣ Falar com atendente\n\nDigite o número ou descreva sua necessidade:',
      persona: 'Você é o assistente virtual da Telos Consultoria, especializada em DP, RH e consultoria empresarial. Seja profissional, objetivo e empático. Sempre responda em português brasileiro.',
      transferMessage: 'Vou transferir você para o setor de {departamento}. Aguarde um momento!',
    },
    create: {
      tenantId: TELOS_TENANT_ID,
      enabled: true,
      botName: 'Assistente Telos',
      companyName: 'Telos Consultoria',
      greetingMessage: 'Olá {nome}! 👋 Sou o assistente virtual da *Telos Consultoria*. Como posso ajudar?\n\n1️⃣ Departamento Pessoal\n2️⃣ Financeiro / Pagamentos\n3️⃣ Comercial\n4️⃣ Recrutamento & Seleção\n5️⃣ Falar com atendente\n\nDigite o número ou descreva sua necessidade:',
      persona: 'Você é o assistente virtual da Telos Consultoria, especializada em DP, RH e consultoria empresarial. Seja profissional, objetivo e empático. Sempre responda em português brasileiro.',
      transferMessage: 'Vou transferir você para o setor de {departamento}. Aguarde um momento!',
      fallbackMessage: 'Não entendi sua solicitação. Vou transferir para um atendente.',
      offlineMessage: 'No momento não temos atendentes disponíveis. Deixe sua mensagem.',
      personality: 'formal',
      temperature: 0.2,
      maxRetries: 2,
      confidenceThreshold: 0.7,
    },
  });

  console.log('\n✅ Telos seed complete!');
  await prisma.$disconnect();
}

main().catch((e) => {
  console.error(e);
  prisma.$disconnect();
  process.exit(1);
});
