# Acelera CRM — Plataforma Multi-Tenant de Atendimento

## Visão Geral

SaaS multi-tenant de CRM inteligente com atendimento automatizado via WhatsApp. Atende diversos segmentos: automotivo (ACX Motors), RH/recrutamento (Telos) e farmácia (GFarma). Frontend Next.js 15, backend Express.js, PostgreSQL (Prisma ORM), Socket.IO.

## Arquitetura

- **Backend**: Express.js + TypeScript na porta 3002 (`backend/`)
- **Frontend**: Next.js 15.3 na porta 5001 (`frontend/`)
- **Proxy**: Node.js na porta 5000 — ponto de acesso principal (`proxy.cjs`)
- **Banco de Dados**: PostgreSQL com extensão pgvector
- **Tempo Real**: Socket.IO
- **IA**: Gemini (Google), Groq, OpenAI — transcrição de áudio via Gemini 2.0 Flash

## Como Iniciar

O workflow "Start application" executa `bash setup-and-start.sh`, que:
1. Instala as dependências do backend e frontend se necessário
2. Faz o build do frontend Next.js (produção)
3. Inicia o backend na porta 3002
4. Inicia o frontend Next.js na porta 5001
5. Inicia o proxy na porta 5000 (roteia o tráfego entre frontend e backend)

Para forçar rebuild do frontend: apagar `frontend/.next/` e reiniciar.

## Deploy VPS

Usar PM2 com `ecosystem.config.cjs`:
```bash
npm run install:all
npm run build:frontend
pm2 start ecosystem.config.cjs
```

Env vars obrigatórias na VPS:
- `DATABASE_URL` — PostgreSQL com pgvector
- `JWT_SECRET` — mínimo 32 caracteres
- `JWT_REFRESH_SECRET` — mínimo 16 caracteres
- `SUPERADMIN_JWT_SECRET` — mínimo 16 caracteres
- `SETUP_TOKEN` — mínimo 8 caracteres
- `ENCRYPTION_KEY` — exatamente 64 caracteres hex (32 bytes)
- `ALLOWED_ORIGINS` — ex: `https://seudominio.com`
- `FRONTEND_URL` — ex: `https://seudominio.com`

Meta WhatsApp (opcional — fallback global, cada tenant configura suas próprias chaves no painel):
- `META_VERIFY_TOKEN` — fallback global se nenhum tenant tiver verify token
- `META_APP_SECRET` — fallback global para assinatura de webhooks
- `META_ACCESS_TOKEN` — fallback global para API
- `META_PHONE_NUMBER_ID` — fallback global
- `META_APP_ID` — usado para debug/exchange de tokens (fallback global)
- **IMPORTANTE**: Em produção multi-tenant, essas env vars são opcionais. Cada tenant tem seus próprios campos criptografados no banco (metaAccessToken, metaPhoneId, metaWabaId, metaVerifyToken, metaAppSecret, metaAppId)

**Arquitetura de rede (idêntica no Replit e VPS):**
```
NGINX (443) → proxy.cjs (8080) → Frontend (5001) ou Backend (3002)
```

O `proxy.cjs` é o ponto central de roteamento:
- `/api/superadmin/*` → Next.js (que proxeia pro backend via route.ts)
- `/api/*` (demais) → Backend direto (remove prefixo `/api`)
- `/socket.io`, `/webhook/`, `/health`, `/uploads/` → Backend direto
- Tudo mais → Frontend (Next.js)

**Portas são configuráveis via env vars:** `BACKEND_PORT`, `FRONTEND_PORT`, `PROXY_PORT`

**IMPORTANTE**: Na VPS, sempre usar `pm2 delete all && pm2 start ecosystem.config.cjs` (nunca `pm2 restart all` que não atualiza env vars).

O NGINX deve apontar `proxy_pass http://127.0.0.1:8080;` para o proxy.

## Arquivos de Configuração

- **Backend**: `backend/.env` — DATABASE_URL, segredos JWT, ENCRYPTION_KEY, etc.
- **Frontend**: `frontend/.env.local` — NEXT_PUBLIC_BACKEND_URL
- **VPS**: `ecosystem.config.cjs` — PM2 config com todas as env vars

## Credenciais de Acesso

### Super Admin
- URL de login: `/superadmin/login`
- E-mail: `superadmin@acelera-it.com`
- Senha: `Acelera#SA!2026`

### Admin — Telos Consultoria (RH)
- URL de login: `/org/telos/login`
- E-mail: `admin@telos.com.br`
- Senha: `Telos#Adm!2026`

### Admin — GFarma (Farmácia)
- URL de login: `/org/gfarma/login`
- E-mail: `admin@gfarma.com`
- Senha: `GFarma@2026`

## Empresas Cadastradas no Banco

1. **Empresa Padrão** (slug: `empresa-padrao`) — Tenant geral
2. **Telos Consultoria** (slug: `telos`) — Tenant de RH, tipo `rh`, 12 departamentos
3. **GFarma** (slug: `gfarma`) — Tenant farmácia, tipo `farmacia`
4. **ACX Motors** (slug: `acx-motors`) — Loja de carros, tipo `geral`, trial 3 dias (expira 12/03/2026)
   - Login: `/org/acx-motors/login` | Email: `admin@acxmotors.com` | Senha: `AcxMotors@2026`

## Trial (Teste Grátis)

- Campo `isTrial` (boolean) e `trialDays` (int, padrão 3) no tenant
- Ativar trial no SuperAdmin: ao criar ou editar um tenant, toggle "Modo Trial" na aba Plano
- Quando isTrial=true, o sistema calcula automaticamente `planExpiresAt` = data atual + trialDays
- Quando o trial expira, o bot para de responder e envia mensagem de expiração ao cliente
- Para desativar trial: desligar o toggle e salvar — limpa a data de expiração
- Para converter em plano pago: desativar trial e selecionar o plano desejado
- Contas trial usam chaves de IA globais da plataforma (env vars GOOGLE_API_KEY, GROQ_API_KEY) — não precisam configurar chaves próprias
- Os providers LLM fazem fallback automático para env vars quando o tenant não tem chave própria

## Catálogo de Veículos

- Modelo `Vehicle` no Prisma: `id, tenantId, title, description, price, status, createdAt, updatedAt`
- Status: `disponivel`, `reservado`, `vendido`, `indisponivel`
- Rota backend: `/vehicles` (CRUD completo, autenticado, filtro por status)
- Página frontend: `/vehicles` (sidebar com ícone Car)
- Descrição semântica: o campo `description` é texto livre onde se descreve o veículo naturalmente
- Integração com bot: o `triage-bot.service` carrega veículos disponíveis e injeta no prompt do sistema
- ACX Motors: 5 veículos iniciais cadastrados (BMW 320i, C300, Q5, Mobi, Onix)
- Persona do bot ACX: baseada nas conversas reais dos vendedores Saleh e Matheus — estilo informal, direto, mensagens curtas

## Base de Conhecimento RAG — ACX Motors

- 12 conversas reais de vendas (WhatsApp) carregadas como documentos RAG
- 246 chunks gerados (tamanho médio ~736 chars)
- Conversas incluem: Mustang, BYD Song Plus, BMW 320i (2), Evoque, E-Pace, C180, Corolla Cross, Range Rover Sport, Onix, A5, Q5
- RAG ativado no bot config com template customizado para estilo de vendas
- Embeddings gerados: 246/246 chunks com embedding via `gemini-embedding-001` (3072 dimensões). Busca semântica (RRF + MMR) ativa
- Feature flags: `featureBot=true`, `featureRag=true` no tenant ACX Motors
- Página de gestão: `/knowledge-base` (acessível pelo admin ACX Motors)

## Funcionalidades Principais

- CRM multi-tenant via WhatsApp (Meta Cloud API e Baileys)
- Bot de triagem com inteligência artificial (Gemini / OpenAI / Groq)
- Fluxo comercial com OCR de receitas
- ATS — Sistema de Acompanhamento de Candidatos
- Base de conhecimento RAG (busca semântica com RRF + MMR + Contexto Pai)
- Presença de agentes em tempo real
- Gestão hierárquica de equipes
- Métricas de SLA e relatórios
- **Módulo de Precificação** (`/admin/pricing`):
  - Regras de precificação com fator fixo ou blend (faixas de custo → fator)
  - Configuração de mão de obra, CMV%, preço mínimo, ajustes
  - Cálculo completo baseado no modelo Fórmula Certa: ingredientes × fator + mão de obra + cápsulas + excipiente + embalagem + CMV%
  - Fator blend com 8 faixas de custo (R$0-5 → 4x até R$600+ → 1.3x)
  - Custos FC: capsuleCost (R$/un), excipientPercent (% QSP), packagingCost (R$ fixo)
  - 77 insumos pré-cadastrados (vitaminas, minerais, aminoácidos, fitoterápicos, hormônios, antioxidantes, probióticos, nootrópicos, dermatológicos, excipientes)
  - Cache local de insumos sincronizados do Fórmula Certa (A-Z completo)
  - Sync automático cria regra padrão com 8 faixas se nenhuma existir
  - Simulador de orçamento com breakdown completo (ingredientes, fator, MO, cápsulas, excipiente, embalagem, CMV)
  - Integrado ao fluxo comercial como fallback quando FC Agent offline
  - Modelos: PricingRule (+ capsuleCost, excipientPercent, packagingCost), PricingTier, PricingProduct (+ stockGrams)
  - **3 modos de conexão FC**: `agent` (FC Agent local), `cloud` (API Fagron Tech), `firebird` (Firebird direto)
  - Modo Firebird: conexão direta ao banco Interbase/Firebird do Formula Certa (auto-discovery de tabelas/colunas)
  - Exploração de schema Firebird: `GET /api/pricing/firebird/schema` e `GET /api/pricing/firebird/table/:name`
  - Coluna de estoque (stockGrams) com indicador visual (vermelho/amarelo/verde)
- **FC Agent** (`backend/public/dl/install-fc.ps1`):
  - Agent Node.js instalável via PowerShell na VPS do cliente (v1.1.0)
  - Auto-discovery de tabelas Firebird (INSUMO, PRODUTO, MATERIA_PRIMA, etc.)
  - Endpoints: health, schema, products (search + list-all + batch-pricing), orders, tables (explorar qualquer tabela)
  - Conexão via variáveis de ambiente (FIREBIRD_HOST, PORT, DATABASE, USER, PASSWORD)
- Dashboard SuperAdmin com métricas de conversas integradas
- **SuperAdmin UI redesenhada** (glass sidebar com ícones + tooltips portal, shell flex com sidebar à esquerda + conteúdo à direita, mobile bottom nav + drawer, tema dark/light via CSS variables)
- SuperAdmin: Gerenciamento de chaves de IA por empresa (`/superadmin/api-keys`)
  - Criptografia AES-256-GCM via ENCRYPTION_KEY
  - Campos criptografados: googleApiKey, openaiApiKey, groqApiKey, metaAccessToken, metaVerifyToken, metaAppSecret, metaAppId
  - Sistema 100% multi-tenant: TODAS as chaves Meta (Access Token, Phone ID, WABA ID, Verify Token, App Secret, App ID) ficam no banco, criptografadas por tenant
  - Testes de conexão direto na página (Google, OpenAI, Groq)
- SuperAdmin: Saúde do Sistema (`/superadmin/system`)
  - Monitoramento em tempo real: banco de dados, fila de mensagens, memória, armazenamento
  - Status das integrações WhatsApp e IA por empresa
  - Atualização automática a cada 30 segundos

## Páginas do SuperAdmin

| Página | Rota | Descrição |
|--------|------|-----------|
| Dashboard | `/superadmin` | Visão geral + métricas de conversas |
| Empresas | `/superadmin/tenants` | Gerenciar empresas |
| Financeiro | `/superadmin/financeiro` | Faturamento e cobrança |
| Planos | `/superadmin/planos` | Gerenciar planos |
| Sistema | `/superadmin/system` | Saúde e monitoramento do sistema |
| Admins | `/superadmin/admins` | Gerenciar administradores |
| Chaves IA | `/superadmin/api-keys` | Chaves de API por empresa |
| Auditoria | `/superadmin/audit` | Log de ações |
| Conversas | `/superadmin/conversas` | Dashboard de conversas |

**Layout**: Glass sidebar (w-20, icon-only com tooltips) gerenciada por `SuperAdminShell.tsx` — páginas individuais não incluem sidebar/shell. Login page é standalone.

## Rotas do Backend

- `/health` → Verificação de saúde do backend
- `/api/auth/*` → Autenticação
- `/api/admin/*` → Operações administrativas
- `/superadmin/*` → Rotas do SuperAdmin
- `/socket.io` → WebSocket (tempo real)
- `/uploads/*` → Uploads de arquivos
- `/webhook/*` → Webhooks do WhatsApp
- Demais rotas → Frontend (Next.js)

## Estrutura de Arquivos

```
/
├── backend/                # API Express.js (TypeScript + Prisma)
│   ├── src/routes/         # Rotas da API
│   ├── src/services/       # Lógica de negócio (bot, RAG, WhatsApp, áudio, etc.)
│   ├── src/lib/            # Utilitários (crypto, prisma, logger)
│   ├── src/workers/        # Workers (limpeza de mídia, filas)
│   ├── src/middleware/     # Auth, validação, rate limiting
│   ├── prisma/schema.prisma # Schema do banco de dados
│   └── .env                # Variáveis de ambiente do backend
├── frontend/               # Aplicação Next.js 15 (App Router)
│   ├── src/app/            # Páginas e rotas
│   ├── src/components/     # Componentes reutilizáveis
│   └── src/lib/            # Utilitários frontend
├── proxy.cjs               # Roteador proxy HTTP (porta 5000)
├── setup-and-start.sh      # Script principal de inicialização
├── PROPOSTA_ACX_MOTORS.md  # Proposta comercial ACX Motors
└── DUMP_COMPLETO_*.sql     # Backup do banco de dados
```

**Não existem** pastas `client/`, `server/` ou `shared/` — o projeto usa apenas `backend/` e `frontend/`.

## Preferências do Usuário

- **TODA** a interface, comunicação e documentação deve ser em português (pt-BR)
- **TODAS** as respostas do agente ao usuário devem ser em PORTUGUÊS BRASILEIRO — NUNCA responder em inglês
- Sem dados fictícios ou placeholders em rotas de produção
- Dados em tempo real têm prioridade sobre exibições simuladas
- Labels e textos devem ser claros e compreensíveis para usuários não técnicos
- Linguagem simples e direta, sem jargão técnico desnecessário
