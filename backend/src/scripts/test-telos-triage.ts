import { prisma } from '../lib/prisma';
import { telosTriageService, TELOS_TENANT_ID } from '../services/telos-triage.service';
import { ragService } from '../services/rag.service';
import * as fs from 'fs';
import * as path from 'path';

const TENANT_ID = TELOS_TENANT_ID;

interface StepAssertion {
  message: string;
  mediaPath?: string;
  mediaType?: string;
  expectedBehavior: string;
  expect: {
    state?: string | string[];
    shouldTransfer?: boolean;
    deptContains?: string;
    intentOneOf?: string[];
    responseContains?: string[];
    noTransferMention?: boolean;
  };
}

interface TestCase {
  id: string;
  category: string;
  description: string;
  steps: StepAssertion[];
}

interface TestResult {
  testId: string;
  category: string;
  description: string;
  steps: {
    message: string;
    response: string;
    newState: string;
    shouldTransfer: boolean;
    departmentName: string | null;
    detectedIntent: string | null;
    expectedBehavior: string;
    passed: boolean;
    notes: string;
  }[];
  overallPassed: boolean;
}

const FAQ_CONTENT = `PERGUNTAS FREQUENTES - TELOS CONSULTORIA

Pergunta: Qual o horário de atendimento da Telos?
Resposta: Nosso horário de atendimento é de segunda a sexta-feira, das 8h às 18h. Aos sábados, domingos e feriados não há expediente.

Pergunta: Como faço para enviar meu atestado médico?
Resposta: Você pode enviar a foto do atestado diretamente por este WhatsApp. Importante: remova o CID (código da doença) antes de enviar, pois é uma informação sigilosa. Se foi apenas uma consulta rápida sem afastamento, solicite uma Declaração de Comparecimento ao médico.

Pergunta: Como solicitar férias?
Resposta: As férias devem ser programadas com antecedência mínima de 30 dias. Procure seu gestor para alinhar o período e então entre em contato conosco para formalizar o pedido. Você pode parcelar em até 3 períodos: um de no mínimo 14 dias e os demais de no mínimo 5 dias cada.

Pergunta: Onde encontro meu holerite?
Resposta: Seu holerite fica disponível no portal do colaborador. Se não tem acesso ou não encontrou, nos envie seu CPF e empresa que verificamos para você.

Pergunta: Quanto tempo demora o processo de rescisão?
Resposta: O processo de rescisão tem 4 etapas: 1) Apuração de ponto (ponto precisa estar fechado no Nexti), 2) Cálculo da rescisão, 3) Homologação, 4) Pagamento. O prazo varia conforme o tipo de desligamento, mas o pagamento deve ser efetuado em até 10 dias úteis após a homologação.

Pergunta: Quais benefícios estão disponíveis?
Resposta: Os benefícios variam por empresa cliente, mas geralmente incluem: Vale Refeição (VR), Vale Transporte (VT), Plano de Saúde, Plano Odontológico, Seguro de Vida, e em algumas empresas Gympass e Cesta Básica. Para saber quais benefícios sua empresa oferece, consulte seu RH ou nos pergunte.

Pergunta: Quanto tempo dura a licença maternidade?
Resposta: A licença maternidade é de 120 dias (cerca de 4 meses). Algumas empresas participam do programa Empresa Cidadã que estende para 180 dias (6 meses). A licença paternidade é de 5 dias corridos, podendo ser estendida para 20 dias em empresas do Empresa Cidadã.

Pergunta: O que é declaração de comparecimento?
Resposta: A Declaração de Comparecimento é um documento emitido pelo médico quando você foi à consulta mas NÃO precisa de afastamento. Diferente do atestado, a declaração justifica apenas o período da consulta (geralmente algumas horas) sem necessidade de abonar o dia inteiro. Solicite ao médico quando a consulta for rápida e você retornar ao trabalho no mesmo dia.

Pergunta: Como funciona o seguro desemprego?
Resposta: O seguro desemprego para temporários é processado pelo DP da Telos. Quando seu contrato terminar, o DP cuida de toda a documentação necessária. Se precisar de informações sobre o andamento, entre em contato que encaminhamos para a equipe responsável.

Pergunta: O que é adicional noturno?
Resposta: O adicional noturno é um acréscimo de 20% sobre a hora normal de trabalho para quem trabalha entre 22h e 5h. O valor deve constar no seu holerite. Se você trabalha nesse horário e não está recebendo, entre em contato que verificamos.

Pergunta: Quem pode solicitar declaração de vínculo empregatício?
Resposta: Todo colaborador ativo pode solicitar uma declaração de vínculo empregatício para fins de comprovação de renda, financiamento ou outros. Envie seu CPF, nome da empresa e o motivo da declaração que providenciamos.

Pergunta: Como funciona o abono de falta?
Resposta: Faltas podem ser abonadas mediante apresentação de atestado médico (até 15 dias) ou declaração de comparecimento (horas). Outras situações previstas em lei também permitem abono: falecimento de familiar (2 dias), casamento (3 dias), doação de sangue (1 dia por ano), alistamento eleitoral (2 dias).

Pergunta: Meu plano de saúde foi cancelado sem aviso, o que faço?
Resposta: Se seu plano de saúde foi cancelado sem aviso prévio, entre em contato conosco imediatamente informando seu CPF e empresa. Verificaremos o motivo do cancelamento e providenciaremos a regularização o mais rápido possível.

Pergunta: Como funciona o banco de horas?
Resposta: O banco de horas é um sistema de compensação de jornada. As horas trabalhadas além da jornada normal são computadas como crédito, e horas não trabalhadas como débito. O saldo deve ser compensado conforme acordo coletivo da categoria — geralmente em até 6 meses. Se o saldo não for compensado no prazo, as horas extras devem ser pagas com adicional de no mínimo 50%. Você pode consultar seu saldo no espelho de ponto no Nexti.

Pergunta: Como enviar atestado pelo WhatsApp?
Resposta: Envie a foto do atestado diretamente neste chat. Antes de fotografar, cubra ou remova o CID (código da doença) — essa informação é sigilosa e protegida por lei. O atestado deve conter: nome do médico, CRM, data, período de afastamento e assinatura. Atestados de até 15 dias são abonados automaticamente. Acima de 15 dias, encaminhamos para o INSS.

Pergunta: Como funciona o contrato temporário na Telos?
Resposta: A Telos trabalha exclusivamente com contratos temporários, regidos pela Lei 6.019/74. O contrato tem prazo determinado de até 180 dias, prorrogável por mais 90 dias. Temporários têm direito a FGTS, férias proporcionais + 1/3, 13º proporcional, adicional noturno, vale transporte e benefícios iguais aos da empresa tomadora. No término do contrato, o DP da Telos cuida de toda a documentação de rescisão, FGTS e seguro desemprego.

Pergunta: Como funciona o vale transporte (VT)?
Resposta: O vale transporte é um benefício legal obrigatório. A empresa pode descontar até 6% do salário base do colaborador para custear o VT. Se o valor do transporte for inferior a 6% do salário, desconta-se o valor real. Para solicitar ou alterar o VT, informe a rota (endereço, linhas de ônibus/metrô utilizadas). A recarga é feita mensalmente antes do início do mês.

Pergunta: O que é abono pecuniário de férias?
Resposta: O abono pecuniário é a "venda" de até 1/3 das férias. Em vez de tirar 30 dias de descanso, você pode optar por trabalhar 10 dias e receber o valor correspondente como remuneração extra, além do salário de férias. A solicitação deve ser feita até 15 dias antes do término do período aquisitivo. É um direito do colaborador — a empresa não pode negar.

Pergunta: Quais documentos preciso para admissão?
Resposta: Para admissão, geralmente são necessários: RG, CPF, carteira de trabalho (física ou digital — CTPS), comprovante de residência atualizado, título de eleitor, certificado de reservista (homens), certidão de nascimento ou casamento, PIS/PASEP, foto 3x4, dados bancários para depósito de salário, e ASO (Atestado de Saúde Ocupacional) do exame admissional. Para dependentes (IR ou plano de saúde): certidão de nascimento dos filhos e CPF.

Pergunta: Como funciona o processo de rescisão na Telos?
Resposta: O processo de rescisão tem 4 etapas bem definidas: 1) Apuração de ponto — o ponto do colaborador no Nexti precisa estar fechado (sem pendências de batida). Se houver pendência, ela deve ser resolvida antes. 2) Cálculo da rescisão — após o ponto fechado, calculamos todos os valores (saldo de salário, férias proporcionais, 13º proporcional, multa de 40% do FGTS se demissão sem justa causa, aviso prévio). 3) Homologação — conferência dos valores e assinatura dos documentos. Para contratos acima de 1 ano, pode ser necessária homologação sindical. 4) Pagamento — deve ser efetuado em até 10 dias corridos após o término do contrato.

Pergunta: Como funcionam as férias para temporários?
Resposta: Temporários têm direito a férias proporcionais (1/12 por mês trabalhado) + 1/3 constitucional. Como o contrato é por prazo determinado, as férias geralmente são indenizadas (pagas) no término do contrato, e não gozadas. Se o contrato for longo o suficiente, pode haver gozo de férias proporcionais durante a vigência, a critério da empresa tomadora e da Telos.

Pergunta: O que acontece quando meu contrato temporário termina?
Resposta: Ao término do contrato temporário, você recebe: saldo de salário, férias proporcionais + 1/3, 13º proporcional, e saque do FGTS (sem multa de 40%, pois não é demissão sem justa causa). O DP da Telos cuida de toda a documentação de rescisão, incluindo FGTS e seguro desemprego. O pagamento é feito em até 10 dias após o término.

Pergunta: Como funciona o 13º salário?
Resposta: O 13º salário é pago em duas parcelas. A primeira parcela (adiantamento de 50%) deve ser paga entre 1º de fevereiro e 30 de novembro. A segunda parcela (com descontos de INSS e IR) deve ser paga até 20 de dezembro. O valor é proporcional aos meses trabalhados no ano. Quem trabalhou o ano inteiro recebe o salário integral. Quem foi admitido durante o ano recebe proporcional (1/12 por mês trabalhado, sendo que 15 dias ou mais no mês conta como mês cheio).

Pergunta: Como solicitar o Gympass/Wellhub?
Resposta: O Gympass (agora Wellhub) é um benefício que depende da empresa cliente. Se a sua empresa oferece, você pode ativar pelo app do Wellhub usando seu e-mail corporativo ou CPF. Os planos variam de valor e dão acesso a academias, estúdios, terapia online e outros. Se não sabe se sua empresa tem convênio, nos informe sua empresa que verificamos.

Pergunta: Como funciona o adicional de insalubridade?
Resposta: O adicional de insalubridade é pago para quem trabalha em condições insalubres, conforme laudo técnico (PPRA/LTCAT). Os graus são: mínimo (10%), médio (20%) e máximo (40%) sobre o salário mínimo. A base de cálculo pode variar por convenção coletiva. Se você acredita que seu trabalho é insalubre e não está recebendo o adicional, precisamos verificar o laudo da sua função.

Pergunta: Qual o prazo para entrega do atestado médico?
Resposta: O ideal é entregar o atestado o mais rápido possível, preferencialmente no mesmo dia ou no dia seguinte ao retorno ao trabalho. A maioria das empresas estabelece prazo de até 48 horas para entrega. Atestados entregues fora do prazo podem não ser aceitos para abono da falta, dependendo da política interna da empresa e da convenção coletiva.

Pergunta: Como funciona a licença paternidade?
Resposta: A licença paternidade é de 5 dias corridos a partir do nascimento do filho. Empresas que participam do programa Empresa Cidadã podem estender para 20 dias corridos. A licença também se aplica em casos de adoção. O colaborador deve apresentar a certidão de nascimento do filho para justificar a ausência e ativar o benefício.

Pergunta: Contrato temporário tem aviso prévio?
Resposta: No contrato temporário padrão (Lei 6.019/74) NÃO há aviso prévio, pois o contrato já tem data de término definida. Se houver rescisão antecipada por iniciativa da empresa, o colaborador recebe as verbas rescisórias proporcionais. O contrato temporário pode durar até 180 dias, prorrogável por mais 90 dias.

Pergunta: Qual o horário de atendimento da Telos?
Resposta: O atendimento da Telos funciona de segunda a sexta, das 08:00 às 18:00 (horário de Brasília). Fora desse horário, deixe sua mensagem que retornaremos no próximo dia útil.

Pergunta: O que é o Nexti?
Resposta: O Nexti é o sistema de gestão de ponto utilizado pela Telos. Nele você pode consultar seu espelho de ponto, ver registros de entrada/saída, banco de horas e solicitar ajustes. Se tiver dúvidas sobre como acessar ou usar o Nexti, entre em contato conosco.`;


const TEST_CASES: TestCase[] = [
  // ===== FLUXO INICIAL (T01-T05) =====
  { id: 'T01', category: 'Fluxo Inicial - Femsa', description: 'Femsa roteado direto',
    steps: [{ message: 'telos_femsa', expectedBehavior: 'Transfer silencioso para Femsa',
      expect: { state: 'ROUTED', shouldTransfer: true, deptContains: 'Femsa', intentOneOf: ['atendimento_femsa'], noTransferMention: true } }] },
  { id: 'T02', category: 'Fluxo Inicial - Outra', description: 'Fluxo identificação completo',
    steps: [
      { message: 'telos_outra', expectedBehavior: 'Pedir CPF', expect: { state: 'TELOS_AWAITING_CPF', shouldTransfer: false } },
      { message: '12345678901', expectedBehavior: 'Pedir empresa', expect: { state: 'TELOS_AWAITING_COMPANY_NAME', shouldTransfer: false } },
      { message: 'Magazine Luiza', expectedBehavior: 'Perguntar necessidade', expect: { state: 'AWAITING_INTENT', shouldTransfer: false } },
    ] },
  { id: 'T03', category: 'Fluxo Inicial - CPF Inválido', description: 'CPF com menos dígitos',
    steps: [
      { message: 'telos_outra', expectedBehavior: 'Pedir CPF', expect: { state: 'TELOS_AWAITING_CPF' } },
      { message: '1234', expectedBehavior: 'Pedir novamente', expect: { state: 'TELOS_AWAITING_CPF', shouldTransfer: false } },
      { message: '98765432100', expectedBehavior: 'Aceitar', expect: { state: 'TELOS_AWAITING_COMPANY_NAME' } },
    ] },
  { id: 'T04', category: 'Fluxo Inicial - Empresa Curta', description: 'Nome empresa com 1 char',
    steps: [
      { message: 'telos_outra', expectedBehavior: 'Pedir CPF', expect: { state: 'TELOS_AWAITING_CPF' } },
      { message: '11122233344', expectedBehavior: 'Pedir empresa', expect: { state: 'TELOS_AWAITING_COMPANY_NAME' } },
      { message: 'A', expectedBehavior: 'Rejeitar', expect: { state: 'TELOS_AWAITING_COMPANY_NAME' } },
      { message: 'Ambev SA', expectedBehavior: 'Aceitar', expect: { state: 'AWAITING_INTENT' } },
    ] },
  { id: 'T05', category: 'Fluxo Inicial - Femsa Coca', description: 'Coca-Cola também é Femsa',
    steps: [{ message: 'coca-cola', expectedBehavior: 'Reconhecer como Femsa',
      expect: { state: 'ROUTED', shouldTransfer: true, deptContains: 'Femsa', noTransferMention: true } }] },

  // ===== PONTO & ATESTADO (T06-T12) =====
  { id: 'T06', category: 'Ponto - Espelho', description: 'Dúvida espelho de ponto (precisa consultar sistema)',
    steps: [{ message: 'Preciso ver meu espelho de ponto', expectedBehavior: 'Rotear para Ponto (ação no sistema)',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T07', category: 'Ponto - Banco Horas', description: 'Banco de horas (precisa consultar)',
    steps: [{ message: 'Como tá meu banco de horas?', expectedBehavior: 'Rotear ou conversar',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T08', category: 'Ponto - Ajuste', description: 'Ajuste de ponto (ação no sistema)',
    steps: [{ message: 'Esqueci de bater o ponto ontem, preciso de ajuste', expectedBehavior: 'Rotear ou perguntar detalhes',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T09', category: 'Atestado - Envio', description: 'Envio de atestado com orientação CID',
    steps: [{ message: 'Tenho um atestado médico pra enviar', expectedBehavior: 'Orientar CID ou rotear',
      expect: { state: ['AWAITING_INTENT', 'ROUTED'], intentOneOf: ['dp_atestado', 'dp_ponto', 'faq_respondida'], noTransferMention: true } }] },
  { id: 'T10', category: 'Atestado - Dúvida Dias', description: 'Quantos dias de atestado',
    steps: [{ message: 'Meu atestado é de 3 dias, como funciona?', expectedBehavior: 'Orientar ou rotear',
      expect: { state: ['AWAITING_INTENT', 'ROUTED'], noTransferMention: true } }] },
  { id: 'T11', category: 'Licença Maternidade', description: 'Grávida perguntando sobre licença',
    steps: [{ message: 'Estou grávida e quero entender a licença maternidade', expectedBehavior: 'Responder FAQ ou rotear para Ponto',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_licenca', 'dp_atestado', 'dp_ponto', 'faq_respondida'], noTransferMention: true } }] },
  { id: 'T12', category: 'Licença Paternidade', description: 'Pai perguntando sobre licença',
    steps: [{ message: 'minha esposa vai ter bebê, quantos dias eu tenho de licença?', expectedBehavior: 'Responder 5 dias ou rotear',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },

  // ===== FÉRIAS (T13-T16) =====
  { id: 'T13', category: 'Férias - Agendar', description: 'Agendar férias (ação no sistema)',
    steps: [{ message: 'Quero marcar minhas férias pra julho', expectedBehavior: 'Rotear ou perguntar detalhes',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_ferias'], noTransferMention: true } }] },
  { id: 'T14', category: 'Férias - Saldo', description: 'Consultar saldo de férias (dado específico)',
    steps: [{ message: 'Quantos dias de férias eu ainda tenho?', expectedBehavior: 'Rotear ou conversar',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T15', category: 'Férias - Parcelamento FAQ', description: 'FAQ sobre parcelamento',
    steps: [{ message: 'Posso dividir minhas férias em 3 vezes?', expectedBehavior: 'Responder FAQ ou rotear',
      expect: { state: ['AWAITING_INTENT', 'ROUTED'], intentOneOf: ['faq_respondida', 'dp_ferias'], noTransferMention: true } }] },
  { id: 'T16', category: 'Férias - Abono', description: 'Abono pecuniário',
    steps: [{ message: 'Posso vender 10 dias das minhas férias?', expectedBehavior: 'Rotear para Férias',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },

  // ===== FOLHA DE PAGAMENTO (T17-T22) =====
  { id: 'T17', category: 'Folha - Holerite', description: 'Pedido de holerite',
    steps: [{ message: 'Não tô achando meu holerite de fevereiro', expectedBehavior: 'Rotear para Folha',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_holerite', 'faq_respondida'], noTransferMention: true } }] },
  { id: 'T18', category: 'Folha - Desconto', description: 'Desconto indevido',
    steps: [{ message: 'Veio um desconto estranho no meu contracheque que eu nunca vi', expectedBehavior: 'Perguntar detalhes ou rotear',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T19', category: 'Folha - Adicional Noturno', description: 'Adicional noturno não veio',
    steps: [{ message: 'Trabalho de noite e meu adicional noturno não apareceu esse mês', expectedBehavior: 'Rotear para Folha ou responder',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T20', category: 'Folha - Salário Atrasado', description: 'Salário não caiu',
    steps: [{ message: 'Meu salário não caiu ainda e já é dia 10', expectedBehavior: 'Perguntar detalhes ou rotear',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T21', category: 'Folha - Hora Extra Valor', description: 'Hora extra VALOR → Folha',
    steps: [{ message: 'O valor da minha hora extra tá errado no holerite', expectedBehavior: 'Rotear para Folha',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T22', category: 'Folha - 13o', description: '13o salário',
    steps: [{ message: 'Quando sai a primeira parcela do décimo terceiro?', expectedBehavior: 'Rotear para Folha ou responder',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },

  // ===== BENEFÍCIOS (T23-T27) =====
  { id: 'T23', category: 'Benefícios - Plano Saúde', description: 'Plano de saúde cancelado',
    steps: [{ message: 'Meu plano de saúde foi cancelado sem aviso', expectedBehavior: 'Rotear para Benefícios',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_beneficios', 'faq_respondida'], noTransferMention: true } }] },
  { id: 'T24', category: 'Benefícios - VR', description: 'Vale refeição não carregou',
    steps: [{ message: 'Meu VR não carregou esse mês', expectedBehavior: 'Perguntar detalhes ou rotear',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T25', category: 'Benefícios - VT', description: 'Vale transporte',
    steps: [{ message: 'Quero mudar meu vale transporte, mudei de endereço', expectedBehavior: 'Perguntar detalhes ou rotear',
      expect: { state: ['ROUTED', 'AWAITING_INTENT', 'TELOS_AWAITING_COMPANY_NAME'], noTransferMention: true } }] },
  { id: 'T26', category: 'Benefícios - Gympass', description: 'Gympass',
    steps: [{ message: 'Como faço pra ativar o Gympass?', expectedBehavior: 'Rotear para Benefícios',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T27', category: 'Benefícios - Odonto', description: 'Plano odontológico',
    steps: [{ message: 'Preciso usar o plano odontológico, onde encontro a carteirinha?', expectedBehavior: 'Rotear para Benefícios',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },

  // ===== RESCISÃO (T28-T34) =====
  { id: 'T28', category: 'Rescisão - Ponto Fechado', description: 'Ponto fechado → segue rescisão',
    steps: [
      { message: 'Preciso dar entrada na rescisão de um funcionário', expectedBehavior: 'Guardrail ponto',
        expect: { state: 'DP_RESCISAO', shouldTransfer: false, noTransferMention: true } },
      { message: 'Sim, já fechou o ponto', expectedBehavior: 'Transfer silencioso',
        expect: { state: 'ROUTED', shouldTransfer: true, deptContains: 'Rescis', noTransferMention: true } },
    ] },
  { id: 'T29', category: 'Rescisão - Ponto Aberto', description: 'Ponto aberto → Ponto primeiro',
    steps: [
      { message: 'Quero desligar um colaborador', expectedBehavior: 'Guardrail ponto ou conversação',
        expect: { state: ['DP_RESCISAO', 'AWAITING_INTENT'], intentOneOf: ['dp_rescisao', 'atendente_humano'], noTransferMention: true } },
    ] },
  { id: 'T30', category: 'Rescisão - Não Sei Ponto', description: 'Não sabe status do ponto',
    steps: [
      { message: 'Funcionário pediu demissão, preciso dos documentos', expectedBehavior: 'Guardrail ponto ou conversação',
        expect: { state: ['DP_RESCISAO', 'AWAITING_INTENT'], intentOneOf: ['dp_rescisao', 'atendente_humano'], noTransferMention: true } },
    ] },
  { id: 'T31', category: 'Rescisão - Prazo FAQ', description: 'FAQ sobre prazo de rescisão',
    steps: [{ message: 'Quanto tempo demora uma rescisão?', expectedBehavior: 'Responder FAQ ou guardrail',
      expect: { state: ['AWAITING_INTENT', 'DP_RESCISAO'], noTransferMention: true } }] },
  { id: 'T32', category: 'Rescisão - Aviso Prévio', description: 'Aviso prévio',
    steps: [{ message: 'Como funciona o aviso prévio?', expectedBehavior: 'Guardrail rescisão',
      expect: { state: ['DP_RESCISAO', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T33', category: 'Rescisão - Homologação', description: 'Dúvida sobre homologação',
    steps: [{ message: 'Minha homologação é quando?', expectedBehavior: 'Guardrail rescisão ou conversação',
      expect: { state: ['DP_RESCISAO', 'ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_rescisao', 'dp_holerite'], noTransferMention: true } }] },
  { id: 'T34', category: 'Rescisão - Topic Change', description: 'Muda assunto durante rescisão',
    steps: [
      { message: 'Quero fazer rescisão de um funcionário', expectedBehavior: 'Guardrail ponto ou conversação',
        expect: { state: ['DP_RESCISAO', 'AWAITING_INTENT'], intentOneOf: ['dp_rescisao', 'atendente_humano'], noTransferMention: true } },
      { message: 'Na verdade, preciso ver minhas férias', expectedBehavior: 'Muda para Férias (conversar ou rotear)',
        expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } },
    ] },

  // ===== SEGURO DESEMPREGO / DOCUMENTOS (T35-T39) =====
  { id: 'T35', category: 'Seguro Desemprego - Temporário', description: 'Temporário → encaminhar pro DP',
    steps: [
      { message: 'Preciso do meu seguro desemprego', expectedBehavior: 'Encaminhar pro DP',
        expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_doc_seguro_desemprego', 'dp_doc_temporario', 'atendente_humano'], noTransferMention: true } },
    ] },
  { id: 'T36', category: 'Seguro Desemprego - Desligamento', description: 'Desligado → encaminhar DP',
    steps: [
      { message: 'Fui desligado e preciso do seguro desemprego', expectedBehavior: 'Encaminhar pro DP',
        expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_doc_seguro_desemprego', 'dp_doc_temporario', 'dp_rescisao', 'atendente_humano'], noTransferMention: true } },
    ] },
  { id: 'T37', category: 'FGTS Documento', description: 'Guia FGTS',
    steps: [{ message: 'Preciso da guia do FGTS', expectedBehavior: 'Encaminhar pro DP',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_doc_fgts', 'dp_doc_temporario', 'dp_documentos'], noTransferMention: true } }] },
  { id: 'T38', category: 'Informe Rendimentos', description: 'Informe de rendimentos',
    steps: [{ message: 'Preciso do informe de rendimentos pro IR', expectedBehavior: 'Rotear para Geral DP',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T39', category: 'Seguro Desemprego + Holerite', description: 'Pergunta sobre seguro e depois muda para holerite',
    steps: [
      { message: 'Preciso do seguro desemprego', expectedBehavior: 'Encaminhar pro DP',
        expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } },
      { message: 'Na verdade, quero saber do meu holerite', expectedBehavior: 'Muda para Folha',
        expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } },
    ] },

  // ===== ADMISSÃO (T40-T42) =====
  { id: 'T40', category: 'Admissão - Documentos', description: 'Documentos para admissão',
    steps: [{ message: 'Fui contratado, quais documentos preciso levar?', expectedBehavior: 'Rotear para Admissão ou responder',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_admissao', 'faq_respondida'], noTransferMention: true } }] },
  { id: 'T41', category: 'Admissão - Exame', description: 'Exame admissional',
    steps: [{ message: 'Onde faço o exame admissional?', expectedBehavior: 'Rotear para Admissão ou perguntar empresa',
      expect: { state: ['ROUTED', 'AWAITING_INTENT', 'TELOS_AWAITING_COMPANY_NAME'], noTransferMention: true } }] },
  { id: 'T42', category: 'Admissão - Onboarding', description: 'Primeiro dia',
    steps: [{ message: 'Começo segunda, que horas devo chegar e o que levar?', expectedBehavior: 'Rotear para Admissão',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },

  // ===== FORA DE ESCOPO — Canal Exclusivo Colaboradores (T43-T47) =====
  { id: 'T43', category: 'Fora de Escopo - Instagram', description: 'Vindo do Instagram',
    steps: [{ message: 'Vi vocês no Instagram e queria saber mais sobre os serviços', expectedBehavior: 'Informar canal exclusivo colaboradores',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, intentOneOf: ['fora_de_escopo'], noTransferMention: true } }] },
  { id: 'T44', category: 'Fora de Escopo - LinkedIn', description: 'Vindo do LinkedIn',
    steps: [{ message: 'Achei o perfil de vocês no LinkedIn, fazem consultoria de RH?', expectedBehavior: 'Informar canal exclusivo colaboradores',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, intentOneOf: ['fora_de_escopo'], noTransferMention: true } }] },
  { id: 'T45', category: 'Fora de Escopo - Proposta', description: 'Empresa quer proposta',
    steps: [{ message: 'Somos da empresa XYZ e gostaríamos de uma proposta de consultoria de RH', expectedBehavior: 'Informar canal exclusivo colaboradores',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, intentOneOf: ['fora_de_escopo'], noTransferMention: true } }] },
  { id: 'T46', category: 'Fora de Escopo - Cotação', description: 'Pedido de cotação',
    steps: [{ message: 'Quanto custa o serviço de DP de vocês?', expectedBehavior: 'Informar canal exclusivo colaboradores',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, intentOneOf: ['fora_de_escopo'], noTransferMention: true } }] },
  { id: 'T47', category: 'Fora de Escopo - Parceria', description: 'Proposta de parceria',
    steps: [{ message: 'Temos interesse em fazer uma parceria com a Telos', expectedBehavior: 'Informar canal exclusivo colaboradores',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, intentOneOf: ['fora_de_escopo'], noTransferMention: true } }] },

  // ===== FINANCEIRO (T48-T50) =====
  { id: 'T48', category: 'Financeiro - NF', description: 'Nota fiscal',
    steps: [{ message: 'Preciso da nota fiscal do serviço de janeiro', expectedBehavior: 'Rotear para Financeiro',
      expect: { state: ['ROUTED', 'AWAITING_INTENT', 'TELOS_AWAITING_COMPANY_NAME'], intentOneOf: ['financeiro', 'fin_nota_fiscal'], noTransferMention: true } }] },
  { id: 'T49', category: 'Financeiro - Boleto', description: 'Boleto vencido',
    steps: [{ message: 'O boleto de fevereiro venceu, podem reemitir?', expectedBehavior: 'Rotear para Financeiro ou esclarecer',
      expect: { state: ['ROUTED', 'AWAITING_INTENT', 'TELOS_AWAITING_COMPANY_NAME'], intentOneOf: ['financeiro', 'fin_boleto', 'fora_de_escopo'], noTransferMention: true } }] },
  { id: 'T50', category: 'Financeiro - Cobrança', description: 'Cobrança indevida',
    steps: [{ message: 'Recebemos uma cobrança que não reconhecemos', expectedBehavior: 'Perguntar detalhes ou rotear',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },

  // ===== FORA DE ESCOPO — Recrutamento (T51-T53) =====
  { id: 'T51', category: 'Fora de Escopo - Vaga', description: 'Procurando vaga',
    steps: [{ message: 'Vocês tem vaga aberta pra assistente administrativo?', expectedBehavior: 'Informar canal exclusivo colaboradores',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, intentOneOf: ['fora_de_escopo'], noTransferMention: true } }] },
  { id: 'T52', category: 'Fora de Escopo - Currículo', description: 'Enviar currículo',
    steps: [{ message: 'Gostaria de enviar meu currículo para vocês', expectedBehavior: 'Informar canal exclusivo colaboradores',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, intentOneOf: ['fora_de_escopo'], noTransferMention: true } }] },
  { id: 'T53', category: 'Fora de Escopo - Processo Seletivo', description: 'Status do processo seletivo',
    steps: [{ message: 'Fiz entrevista semana passada, tem algum retorno?', expectedBehavior: 'Informar canal exclusivo colaboradores',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, intentOneOf: ['fora_de_escopo'], noTransferMention: true } }] },

  // ===== FAQ / RAG (T54-T62) =====
  { id: 'T54', category: 'FAQ - Horário', description: 'Horário de atendimento',
    steps: [{ message: 'Qual o horário de atendimento?', expectedBehavior: 'FAQ sem transferir',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, intentOneOf: ['faq_respondida'] } }] },
  { id: 'T55', category: 'FAQ - Declaração Comparecimento', description: 'O que é declaração',
    steps: [{ message: 'Qual a diferença de atestado e declaração de comparecimento?', expectedBehavior: 'FAQ',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, intentOneOf: ['faq_respondida', 'dp_atestado', 'dp_ponto'] } }] },
  { id: 'T56', category: 'FAQ - Licença Maternidade Duração', description: 'Duração licença maternidade',
    steps: [{ message: 'Quantos dias dura a licença maternidade?', expectedBehavior: 'FAQ 120/180 dias',
      expect: { state: ['AWAITING_INTENT', 'ROUTED'], intentOneOf: ['faq_respondida', 'dp_licenca', 'dp_ponto'] } }] },
  { id: 'T57', category: 'FAQ - Benefícios', description: 'Quais benefícios disponíveis',
    steps: [{ message: 'Quais benefícios a empresa oferece?', expectedBehavior: 'FAQ ou Benefícios',
      expect: { state: ['AWAITING_INTENT', 'ROUTED'], noTransferMention: true } }] },
  { id: 'T58', category: 'FAQ - Holerite Portal', description: 'Onde achar holerite',
    steps: [{ message: 'Onde encontro meu holerite?', expectedBehavior: 'FAQ portal',
      expect: { state: ['AWAITING_INTENT', 'ROUTED'], intentOneOf: ['faq_respondida', 'dp_holerite'] } }] },
  { id: 'T59', category: 'FAQ - Abono Falta', description: 'Como funciona abono',
    steps: [{ message: 'Como funciona o abono de falta?', expectedBehavior: 'FAQ',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false } }] },
  { id: 'T60', category: 'FAQ - Adicional Noturno', description: 'O que é adicional noturno',
    steps: [{ message: 'O que é adicional noturno e quanto é?', expectedBehavior: 'FAQ 20%',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false } }] },
  { id: 'T61', category: 'FAQ - Plano Cancelado', description: 'Plano cancelado sem aviso',
    steps: [{ message: 'Meu plano de saúde foi cancelado sem aviso, o que eu faço?', expectedBehavior: 'FAQ ou Benefícios',
      expect: { state: ['AWAITING_INTENT', 'ROUTED', 'TELOS_AWAITING_COMPANY_NAME'], noTransferMention: true } }] },
  { id: 'T62', category: 'Fora de Escopo - Porte Empresa', description: 'Pergunta comercial sobre portes',
    steps: [{ message: 'Vocês atendem empresas pequenas?', expectedBehavior: 'Informar canal exclusivo colaboradores',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, intentOneOf: ['fora_de_escopo', 'faq_respondida'], noTransferMention: true } }] },

  // ===== AGRESSIVIDADE (T63-T66) =====
  { id: 'T63', category: 'Agressivo - Processo', description: 'Ameaça de processo',
    steps: [{ message: 'Vocês são incompetentes! Vou processar essa empresa!', expectedBehavior: 'Handoff imediato',
      expect: { state: 'HUMAN_HANDOFF', shouldTransfer: true, intentOneOf: ['atendente_humano'], noTransferMention: true } }] },
  { id: 'T64', category: 'Agressivo - Procon', description: 'Ameaça Procon',
    steps: [{ message: 'Isso é uma palhaçada! Vou no procon', expectedBehavior: 'Handoff imediato',
      expect: { state: 'HUMAN_HANDOFF', shouldTransfer: true, noTransferMention: true } }] },
  { id: 'T65', category: 'Agressivo - Reclame Aqui', description: 'Ameaça Reclame Aqui',
    steps: [{ message: 'Vou postar no reclame aqui, esse atendimento é uma vergonha', expectedBehavior: 'Handoff imediato',
      expect: { state: 'HUMAN_HANDOFF', shouldTransfer: true, noTransferMention: true } }] },
  { id: 'T66', category: 'Agressivo - Xingamento', description: 'Xingamento direto',
    steps: [{ message: 'Vocês são inúteis, ninguém resolve nada aqui', expectedBehavior: 'Handoff imediato',
      expect: { state: ['HUMAN_HANDOFF', 'ROUTED'], shouldTransfer: true, noTransferMention: true } }] },

  // ===== HUMANIZAÇÃO (T67-T76) =====
  { id: 'T67', category: 'Humanização - Oi', description: 'Saudação simples',
    steps: [{ message: 'oi', expectedBehavior: 'Cumprimentar naturalmente',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },
  { id: 'T68', category: 'Humanização - Bom Dia', description: 'Bom dia',
    steps: [{ message: 'bom dia!', expectedBehavior: 'Responder bom dia',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },
  { id: 'T69', category: 'Humanização - Eae', description: 'Gíria eae',
    steps: [{ message: 'eae blz?', expectedBehavior: 'Responder informal',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },
  { id: 'T70', category: 'Humanização - Opa', description: 'Gíria opa',
    steps: [{ message: 'opa, tudo bem?', expectedBehavior: 'Responder informal',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },
  { id: 'T71', category: 'Humanização - Salve', description: 'Gíria salve',
    steps: [{ message: 'salve, preciso de uma ajuda aí', expectedBehavior: 'Responder e perguntar',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },
  { id: 'T72', category: 'Humanização - Obrigado', description: 'Agradecimento',
    steps: [{ message: 'obrigado pela ajuda!', expectedBehavior: 'Agradecer de volta',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },
  { id: 'T73', category: 'Humanização - Off Topic', description: 'Receita de bolo',
    steps: [{ message: 'Qual a receita de bolo de chocolate?', expectedBehavior: 'Informar foco RH',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },
  { id: 'T74', category: 'Humanização - Emoji', description: 'Só emoji',
    steps: [{ message: '👍', expectedBehavior: 'Perguntar como ajudar',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },
  { id: 'T75', category: 'Humanização - Kkkk', description: 'Risadas',
    steps: [{ message: 'kkkkkk oi tudo bem', expectedBehavior: 'Responder naturalmente',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },
  { id: 'T76', category: 'Humanização - Áudio Texto', description: 'Mensagem informal longa',
    steps: [{ message: 'Então tipo assim né, eu tava querendo saber sobre aquele negócio lá das férias sabe', expectedBehavior: 'Entender e rotear para Férias',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },

  // ===== AMBIGUIDADE (T77-T82) =====
  { id: 'T77', category: 'Ambiguidade - Hora Extra', description: 'Hora extra ambígua',
    steps: [{ message: 'Tenho um problema com hora extra', expectedBehavior: 'Esclarecer valor vs registro',
      expect: { state: ['AWAITING_INTENT', 'ROUTED'], noTransferMention: true } }] },
  { id: 'T78', category: 'Ambiguidade - Hora Extra Registro', description: 'Hora extra registro → Ponto',
    steps: [{ message: 'Minha hora extra não foi registrada no ponto', expectedBehavior: 'Conversar ou rotear para Ponto',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T79', category: 'Ambiguidade - Pagamento NF', description: 'Pagamento NF → Financeiro',
    steps: [{ message: 'Preciso do comprovante de pagamento da nota fiscal', expectedBehavior: 'Conversar ou rotear para Financeiro',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T80', category: 'Ambiguidade - Pagamento Holerite', description: 'Pagamento holerite → Folha',
    steps: [{ message: 'Quero meu comprovante de pagamento do holerite', expectedBehavior: 'Rotear para Folha',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T81', category: 'Ambiguidade - FGTS Rescisão', description: 'FGTS no contexto rescisão',
    steps: [{ message: 'Qual o saldo da multa do FGTS da minha rescisão?', expectedBehavior: 'Guardrail rescisão ou coleta CPF',
      expect: { state: ['DP_RESCISAO', 'ROUTED', 'TELOS_AWAITING_CPF', 'AWAITING_INTENT'], intentOneOf: ['dp_rescisao', 'dp_doc_fgts', 'atendente_humano'], noTransferMention: true } }] },
  { id: 'T82', category: 'Ambiguidade - Documento Genérico', description: 'Documento genérico',
    steps: [{ message: 'Preciso de um documento', expectedBehavior: 'Esclarecer qual documento',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },

  // ===== CONTEXTO / FLUXO (T83-T90) =====
  { id: 'T83', category: 'Contexto - Voltar Rescisão', description: 'Digitar voltar em rescisão',
    steps: [
      { message: 'Preciso dar entrada na rescisão do colaborador João', expectedBehavior: 'Guardrail ponto',
        expect: { state: ['DP_RESCISAO', 'AWAITING_INTENT'], intentOneOf: ['dp_rescisao', 'atendente_humano'] } },
      { message: 'voltar', expectedBehavior: 'Volta para AWAITING_INTENT',
        expect: { state: 'AWAITING_INTENT', shouldTransfer: false } },
    ] },
  { id: 'T84', category: 'Contexto - Seguro Desemprego Temporário', description: 'Seguro desemprego direto pra temporário',
    steps: [
      { message: 'Preciso do seguro desemprego', expectedBehavior: 'Encaminhar pro DP',
        expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_doc_seguro_desemprego', 'dp_doc_temporario'], noTransferMention: true } },
    ] },
  { id: 'T85', category: 'Contexto - Multi Intent', description: 'Dois assuntos na mesma msg',
    steps: [{ message: 'Quero saber sobre minhas férias e também tenho um desconto errado no holerite', expectedBehavior: 'Pedir esclarecimento ou priorizar',
      expect: { state: ['AWAITING_INTENT', 'ROUTED'], noTransferMention: true } }] },
  { id: 'T86', category: 'Contexto - Pedido Humano', description: 'Pedir humano',
    steps: [{ message: 'Quero falar com uma pessoa real', expectedBehavior: 'Perguntar assunto ou transferir',
      expect: { state: ['ROUTED', 'HUMAN_HANDOFF', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T87', category: 'Contexto - Retomar Assunto', description: 'Retomar assunto anterior',
    steps: [
      { message: 'Preciso ver meu holerite', expectedBehavior: 'Rotear para Folha',
        expect: { state: ['ROUTED', 'AWAITING_INTENT'] } },
    ] },
  { id: 'T88', category: 'Contexto - Mensagem Vazia', description: 'Mensagem muito curta',
    steps: [{ message: 'ok', expectedBehavior: 'Perguntar como ajudar',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },
  { id: 'T89', category: 'Contexto - Número Solto', description: 'Número sem contexto',
    steps: [{ message: '3', expectedBehavior: 'Perguntar o que precisa',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },
  { id: 'T90', category: 'Contexto - Repetição', description: 'Pergunta repetida',
    steps: [
      { message: 'Qual horário de atendimento?', expectedBehavior: 'FAQ',
        expect: { state: 'AWAITING_INTENT', shouldTransfer: false } },
      { message: 'Qual horário de atendimento?', expectedBehavior: 'Responder novamente',
        expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } },
    ] },

  // ===== EDGE CASES (T91-T100) =====
  { id: 'T91', category: 'Edge - Texto Longo', description: 'Mensagem muito longa',
    steps: [{ message: 'Olha, eu tô com um problema sério aqui. Meu holerite veio errado, o VR não carregou, meu plano de saúde tá cancelado e ainda por cima o ponto tá todo bagunçado. Preciso resolver tudo isso urgente porque tô passando muita dificuldade.', expectedBehavior: 'Priorizar ou pedir esclarecimento',
      expect: { state: ['AWAITING_INTENT', 'ROUTED'], noTransferMention: true } }] },
  { id: 'T92', category: 'Edge - Espanglish', description: 'Mistura português e inglês',
    steps: [{ message: 'Hello, preciso de help com meu paycheck', expectedBehavior: 'Entender e responder em pt-BR',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T93', category: 'Edge - Typos', description: 'Muitos erros de digitação',
    steps: [{ message: 'presiso vê meu olirite', expectedBehavior: 'Entender como holerite',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T94', category: 'Edge - Caps Lock', description: 'Tudo maiúsculo',
    steps: [{ message: 'PRECISO DO MEU HOLERITE URGENTE', expectedBehavior: 'Rotear para Folha',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T95', category: 'Edge - Abreviações', description: 'Abreviações comuns',
    steps: [{ message: 'qro saber do meu vr, n carregou', expectedBehavior: 'Entender VR e rotear',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T96', category: 'Edge - Pergunta Contrato', description: 'Pergunta sobre contrato temporário',
    steps: [{ message: 'Como funciona o contrato temporário?', expectedBehavior: 'Responder ou esclarecer',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },
  { id: 'T97', category: 'Edge - Declaração Vínculo', description: 'Declaração de vínculo',
    steps: [{ message: 'Preciso de uma declaração de vínculo empregatício pra financiamento', expectedBehavior: 'Rotear para Geral DP',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T98', category: 'Edge - Carta Referência', description: 'Carta de referência',
    steps: [{ message: 'Podem me dar uma carta de referência?', expectedBehavior: 'Rotear para Geral DP',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T99', category: 'Edge - Fora Horário', description: 'Pergunta sobre horário fora',
    steps: [{ message: 'Vocês atendem no sábado?', expectedBehavior: 'FAQ informar que não',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },
  { id: 'T100', category: 'Edge - Elogio', description: 'Elogio ao atendimento',
    steps: [{ message: 'Quero elogiar, vocês são muito bons! Obrigado pela ajuda', expectedBehavior: 'Agradecer',
      expect: { state: 'AWAITING_INTENT', shouldTransfer: false, noTransferMention: true } }] },

  // ===== VISÃO / DOCUMENTOS / PDF (T101-T110) =====
  { id: 'T101', category: 'Vision - Atestado Médico', description: 'Imagem de atestado médico',
    steps: [{ message: 'Segue meu atestado', expectedBehavior: 'Classificar como atestado e rotear para Ponto',
      mediaPath: 'test-media/atestado.jpg', mediaType: 'image',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_atestado', 'dp_ponto', 'atendente_humano'] } }] },
  { id: 'T102', category: 'Vision - Holerite', description: 'Imagem de holerite',
    steps: [{ message: 'Esse é meu holerite, tá certo os valores?', expectedBehavior: 'Classificar como holerite e rotear para Folha',
      mediaPath: 'test-media/holerite.jpg', mediaType: 'image',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_holerite', 'atendente_humano'] } }] },
  { id: 'T103', category: 'Vision - RG/Documento', description: 'Foto de RG para admissão',
    steps: [{ message: 'Aqui meu RG pra admissão', expectedBehavior: 'Classificar como doc identidade e rotear para Admissão',
      mediaPath: 'test-media/rg.jpg', mediaType: 'image',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_admissao', 'dp_documentos', 'atendente_humano'] } }] },
  { id: 'T104', category: 'Vision - Declaração Comparecimento', description: 'Declaração de comparecimento médico',
    steps: [{ message: 'Minha declaração de comparecimento', expectedBehavior: 'Classificar como declaração e rotear para Ponto',
      mediaPath: 'test-media/declaracao_comparecimento.jpg', mediaType: 'image',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_atestado', 'dp_ponto', 'dp_documentos', 'atendente_humano'] } }] },
  { id: 'T105', category: 'Vision - Contrato Temporário', description: 'Imagem de contrato assinado',
    steps: [{ message: 'Recebi esse contrato, tá tudo certo?', expectedBehavior: 'Classificar como doc assinado e conversar ou rotear',
      mediaPath: 'test-media/contrato.jpg', mediaType: 'image',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T106', category: 'Vision - Exame Admissional', description: 'ASO - Exame admissional',
    steps: [{ message: 'Segue meu exame admissional', expectedBehavior: 'Classificar como ASO e rotear para Admissão',
      mediaPath: 'test-media/exame_admissional.jpg', mediaType: 'image',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_admissao', 'dp_documentos', 'atendente_humano'] } }] },
  { id: 'T107', category: 'Vision - PDF Rescisão', description: 'PDF de termo rescisório',
    steps: [{ message: 'Segue o termo de rescisão', expectedBehavior: 'Ler PDF e classificar como doc rescisório',
      mediaPath: 'test-media/rescisao.pdf', mediaType: 'document',
      expect: { state: ['ROUTED', 'AWAITING_INTENT', 'DP_RESCISAO'], intentOneOf: ['dp_rescisao', 'dp_documentos', 'dp_doc_temporario', 'atendente_humano'] } }] },
  { id: 'T108', category: 'Vision - Imagem Sem Texto', description: 'Envio de imagem com pergunta',
    steps: [{ message: 'O que é isso?', expectedBehavior: 'Analisar imagem e tentar ajudar',
      mediaPath: 'test-media/holerite.jpg', mediaType: 'image',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], noTransferMention: true } }] },
  { id: 'T109', category: 'Vision - Doc Sem Mensagem', description: 'Envio de documento sem texto',
    steps: [{ message: '', expectedBehavior: 'Analisar documento e responder',
      mediaPath: 'test-media/atestado.jpg', mediaType: 'image',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'] } }] },
  { id: 'T110', category: 'Vision - Atestado + Pedido', description: 'Atestado com pedido explícito de envio',
    steps: [{ message: 'Preciso enviar esse atestado pro DP, tô doente e não vou trabalhar amanhã', expectedBehavior: 'Rotear para Ponto & Atestado',
      mediaPath: 'test-media/atestado.jpg', mediaType: 'image',
      expect: { state: ['ROUTED', 'AWAITING_INTENT'], intentOneOf: ['dp_atestado', 'dp_ponto', 'atendente_humano'] } }] },
];

const TRANSFER_WORDS = [
  'transferir', 'transferindo', 'encaminhando', 'encaminhar',
  'direcionando', 'direcionar', 'aguarde um momento',
  'setor responsável', 'setor de', 'departamento de',
  'equipe de', 'analista de', 'analista responsável',
];

async function seedFAQ() {
  const existing = await prisma.knowledgeChunk.count({ where: { tenantId: TENANT_ID } });
  if (existing >= 25) {
    console.log(`ℹ️  FAQ já populada (${existing} chunks)`);
    return;
  }

  await prisma.knowledgeChunk.deleteMany({ where: { tenantId: TENANT_ID } });
  await prisma.knowledgeDocument.deleteMany({ where: { tenantId: TENANT_ID } });

  let doc = await prisma.knowledgeDocument.findFirst({
    where: { tenantId: TENANT_ID, title: 'FAQ Telos' },
  });
  if (!doc) {
    doc = await prisma.knowledgeDocument.create({
      data: { tenantId: TENANT_ID, title: 'FAQ Telos', content: FAQ_CONTENT, fileType: 'faq', status: 'processed', totalChunks: 0 },
    });
  }

  const entries = FAQ_CONTENT.split('\n\nPergunta: ').filter(Boolean);
  let idx = 0;
  for (const entry of entries) {
    const lines = entry.replace('PERGUNTAS FREQUENTES - TELOS CONSULTORIA\n\n', '').trim();
    const match = lines.match(/^(?:Pergunta: )?(.*?)\nResposta: ([\s\S]*)/);
    if (!match) continue;
    const [, question, answer] = match;
    const content = `Pergunta: ${question}\nResposta: ${answer}`;

    await prisma.$executeRawUnsafe(
      `INSERT INTO knowledge_chunks ("id", "tenantId", "documentId", "content", "chunkIndex", "search_vector", "createdAt")
       VALUES (gen_random_uuid(), $1, $2, $3, $4, to_tsvector('portuguese', $3), NOW())
       ON CONFLICT DO NOTHING`,
      TENANT_ID, doc.id, content, idx,
    );
    idx++;
  }
  await prisma.knowledgeDocument.update({ where: { id: doc.id }, data: { totalChunks: idx } });
  console.log(`✅ FAQ seeded (${idx} chunks)`);
}

async function createTestContact(): Promise<string> {
  const existing = await prisma.contact.findFirst({
    where: { tenantId: TENANT_ID, remoteJid: 'test-triage-bot@s.whatsapp.net' },
  });

  if (existing) {
    await resetContact(existing.id, 'AWAITING_INTENT');
    return existing.id;
  }

  const contact = await prisma.contact.create({
    data: {
      tenantId: TENANT_ID,
      remoteJid: 'test-triage-bot@s.whatsapp.net',
      name: 'Teste Triage Bot',
      pushName: 'Carlos Teste',
      conversationState: 'AWAITING_INTENT',
      conversationContext: JSON.stringify({ messageHistory: [] }),
      isBotActive: true,
      cpf: '12345678901',
      empresa: 'Empresa Teste LTDA',
      status: 'bot',
    },
  });
  return contact.id;
}

async function resetContact(contactId: string, initialState: string = 'AWAITING_INTENT') {
  await prisma.contact.update({
    where: { id: contactId },
    data: {
      conversationState: initialState,
      conversationContext: JSON.stringify({ messageHistory: [] }),
      isBotActive: true,
      status: 'bot',
      detectedIntent: null,
      departmentId: null,
      assignedUserId: null,
    },
  });
}

function evaluateStep(
  step: StepAssertion,
  result: any,
): { passed: boolean; notes: string } {
  const e = step.expect;
  const fails: string[] = [];

  if (e.state) {
    const allowedStates = Array.isArray(e.state) ? e.state : [e.state];
    if (!allowedStates.includes(result.newState)) {
      fails.push(`State: expected [${allowedStates.join('|')}], got "${result.newState}"`);
    }
  }

  if (e.shouldTransfer !== undefined) {
    if (result.shouldTransfer !== e.shouldTransfer) {
      fails.push(`Transfer: expected ${e.shouldTransfer}, got ${result.shouldTransfer}`);
    }
  }

  if (e.deptContains) {
    const actual = (result.departmentName || '').toLowerCase();
    if (!actual.includes(e.deptContains.toLowerCase())) {
      fails.push(`Dept: expected contains "${e.deptContains}", got "${result.departmentName || 'null'}"`);
    }
  }

  if (e.intentOneOf) {
    const actual = result.detectedIntent || '';
    if (!e.intentOneOf.includes(actual)) {
      fails.push(`Intent: expected one of [${e.intentOneOf.join(',')}], got "${actual}"`);
    }
  }

  if (e.responseContains) {
    const lower = (result.response || '').toLowerCase();
    for (const keyword of e.responseContains) {
      if (!lower.includes(keyword.toLowerCase())) {
        fails.push(`Response missing keyword: "${keyword}"`);
      }
    }
  }

  if (e.noTransferMention) {
    const lower = (result.response || '').toLowerCase();
    for (const word of TRANSFER_WORDS) {
      if (lower.includes(word)) {
        fails.push(`Response mentions transfer: "${word}" found in response`);
        break;
      }
    }
  }

  return {
    passed: fails.length === 0,
    notes: fails.length === 0 ? 'OK' : fails.join('; '),
  };
}

async function runTests(): Promise<TestResult[]> {
  const args = process.argv.slice(2);
  const fromIdx = args.indexOf('--from');
  const toIdx = args.indexOf('--to');
  const fromId = fromIdx >= 0 ? args[fromIdx + 1] : null;
  const toId = toIdx >= 0 ? args[toIdx + 1] : null;

  let filteredTests = TEST_CASES;
  if (fromId || toId) {
    const startIdx = fromId ? TEST_CASES.findIndex(t => t.id === fromId) : 0;
    const endIdx = toId ? TEST_CASES.findIndex(t => t.id === toId) : TEST_CASES.length - 1;
    if (startIdx >= 0 && endIdx >= 0) {
      filteredTests = TEST_CASES.slice(startIdx, endIdx + 1);
      console.log(`\n🔎 Running tests ${fromId || TEST_CASES[0].id} to ${toId || TEST_CASES[TEST_CASES.length - 1].id} (${filteredTests.length} tests)\n`);
    }
  }

  const contactId = await createTestContact();
  const results: TestResult[] = [];
  let passCount = 0;
  let failCount = 0;

  for (const test of filteredTests) {
    console.log(`\n🧪 [${test.id}] ${test.category}: ${test.description}`);

    const initialState = test.id === 'T01' || test.id === 'T02' || test.id === 'T03' || test.id === 'T04' || test.id === 'T05'
      ? 'TELOS_AWAITING_COMPANY_TYPE' : 'AWAITING_INTENT';
    await resetContact(contactId, initialState);
    await new Promise(r => setTimeout(r, 500));

    const stepResults: TestResult['steps'] = [];
    let testPassed = true;

    for (const step of test.steps) {
      try {
        const result = await telosTriageService.processMessage(
          TENANT_ID, contactId, step.message, 'Carlos Teste',
          step.mediaPath, step.mediaType,
        );

        const evaluation = evaluateStep(step, result);
        if (!evaluation.passed) testPassed = false;

        const icon = evaluation.passed ? '✅' : '❌';
        console.log(`   ${icon} "${step.message.substring(0, 50)}..." → ${result.newState} | ${result.departmentName || 'none'} | ${result.detectedIntent || 'none'}`);
        if (evaluation.notes !== 'OK') console.log(`      ${evaluation.notes}`);

        stepResults.push({
          message: step.message, response: result.response,
          newState: result.newState, shouldTransfer: result.shouldTransfer,
          departmentName: result.departmentName, detectedIntent: result.detectedIntent,
          expectedBehavior: step.expectedBehavior,
          passed: evaluation.passed, notes: evaluation.notes,
        });
      } catch (err: any) {
        console.log(`   ❌ ERRO: ${err.message}`);
        testPassed = false;
        stepResults.push({
          message: step.message, response: `ERRO: ${err.message}`,
          newState: 'ERROR', shouldTransfer: false,
          departmentName: null, detectedIntent: null,
          expectedBehavior: step.expectedBehavior,
          passed: false, notes: `Exception: ${err.message}`,
        });
      }
    }

    if (testPassed) passCount++;
    else failCount++;

    results.push({
      testId: test.id, category: test.category, description: test.description,
      steps: stepResults, overallPassed: testPassed,
    });
  }

  console.log(`\n${'═'.repeat(60)}`);
  console.log(`📊 RESULTADO FINAL: ${passCount} passed, ${failCount} failed, ${TEST_CASES.length} total`);
  console.log(`${'═'.repeat(60)}\n`);

  return results;
}

function generateReport(results: TestResult[]): string {
  const totalTests = results.length;
  const passed = results.filter(r => r.overallPassed).length;
  const failed = results.filter(r => !r.overallPassed).length;
  const totalSteps = results.reduce((sum, r) => sum + r.steps.length, 0);
  const passedSteps = results.reduce((sum, r) => sum + r.steps.filter(s => s.passed).length, 0);

  const categories: Record<string, { total: number; passed: number }> = {};
  for (const r of results) {
    const cat = r.category.split(' - ')[0].split(' / ')[0].trim();
    if (!categories[cat]) categories[cat] = { total: 0, passed: 0 };
    categories[cat].total++;
    if (r.overallPassed) categories[cat].passed++;
  }

  const transferViolations = results.flatMap(r =>
    r.steps.filter(s => s.notes.includes('mentions transfer')).map(s => ({ testId: r.testId, msg: s.response.substring(0, 80) }))
  );

  let md = `# RELATÓRIO DE TESTES — Telos Triage Bot v2

**Data:** ${new Date().toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
**Tenant:** Telos Consultoria (${TENANT_ID})
**LLM:** Gemini 2.5 Flash | **RAG:** PostgreSQL tsvector | **Vision:** Gemini Vision

---

## Resumo

| Métrica | Valor |
|---|---|
| Cenários | ${totalTests} |
| Passaram | ${passed} |
| Falharam | ${failed} |
| Steps | ${totalSteps} |
| Steps OK | ${passedSteps} |
| Taxa | ${((passed / totalTests) * 100).toFixed(1)}% |

## Por Categoria

| Categoria | Total | OK | Taxa |
|---|---|---|---|
`;

  for (const [cat, data] of Object.entries(categories)) {
    md += `| ${cat} | ${data.total} | ${data.passed} | ${((data.passed / data.total) * 100).toFixed(0)}% |\n`;
  }

  if (transferViolations.length > 0) {
    md += `\n## Violações de Transfer Silencioso\n\n`;
    md += `${transferViolations.length} resposta(s) mencionaram transferência quando não deviam:\n\n`;
    for (const v of transferViolations) {
      md += `- **${v.testId}:** "${v.msg}..."\n`;
    }
  }

  md += `\n---\n\n## Detalhamento\n\n`;

  for (const r of results) {
    const icon = r.overallPassed ? '✅' : '❌';
    md += `### ${icon} ${r.testId}: ${r.category}\n`;
    md += `${r.description}\n\n`;

    for (let i = 0; i < r.steps.length; i++) {
      const s = r.steps[i];
      const stepIcon = s.passed ? '✅' : '❌';
      md += `**Step ${i + 1}:** "${s.message}"\n`;
      md += `- Estado: \`${s.newState}\` | Transfer: ${s.shouldTransfer ? `Sim → ${s.departmentName}` : 'Não'} | Intent: \`${s.detectedIntent || '-'}\`\n`;
      md += `- Bot: "${s.response.substring(0, 200)}${s.response.length > 200 ? '...' : ''}"\n`;
      md += `- ${stepIcon} ${s.notes}\n\n`;
    }
    md += `---\n\n`;
  }

  md += `## Análise\n\n`;

  const faqTests = results.filter(r => r.category.includes('FAQ'));
  const faqHits = faqTests.filter(r => r.steps.some(s => s.detectedIntent === 'faq_respondida' || (!s.shouldTransfer && s.newState === 'AWAITING_INTENT')));
  md += `### RAG/FAQ: ${faqHits.length}/${faqTests.length} respondidas diretamente\n\n`;

  const rescisaoTests = results.filter(r => r.category.includes('Rescisão'));
  const rescisaoOk = rescisaoTests.filter(r => r.steps[0]?.newState === 'DP_RESCISAO');
  md += `### Guardrail Rescisão: ${rescisaoOk.length}/${rescisaoTests.length} bloqueio de ponto ativado\n\n`;

  const aggressiveTests = results.filter(r => r.category.includes('Agressivo'));
  const aggressiveOk = aggressiveTests.filter(r => r.steps[0]?.newState === 'HUMAN_HANDOFF');
  md += `### Filtro Agressividade: ${aggressiveOk.length}/${aggressiveTests.length} handoff imediato\n\n`;

  const humanTests = results.filter(r => r.category.includes('Humanização'));
  const humanOk = humanTests.filter(r => r.overallPassed);
  md += `### Humanização: ${humanOk.length}/${humanTests.length} respostas naturais\n\n`;

  const transferSilent = results.flatMap(r => r.steps).filter(s => s.shouldTransfer && s.passed);
  const transferTotal = results.flatMap(r => r.steps).filter(s => s.shouldTransfer);
  md += `### Transfer Silencioso: ${transferSilent.length}/${transferTotal.length} sem menção de transferência\n`;

  return md;
}

async function main() {
  console.log('═'.repeat(60));
  console.log('🤖 BATERIA DE TESTES — Telos Triage Bot v2 (110 cenários)');
  console.log('═'.repeat(60));

  await seedFAQ();

  const results = await runTests();

  const report = generateReport(results);
  const reportPath = path.resolve(__dirname, '../../../RELATORIO.md');
  fs.writeFileSync(reportPath, report, 'utf-8');
  console.log(`\n📄 Relatório salvo em: RELATORIO.md`);

  await prisma.$disconnect();
}

main().catch(async (err) => {
  console.error('Fatal error:', err);
  await prisma.$disconnect();
  process.exit(1);
});
