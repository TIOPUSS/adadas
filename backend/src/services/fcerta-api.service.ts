import axios from 'axios';
import Firebird from 'node-firebird';
import { prisma } from '../lib/prisma';
import logger from '../lib/logger';

const fcLogger = logger.child({ service: 'fcerta-api' });

export interface FCertaTokenResponse {
  access_token: string;
  token_type: string;
  expires_in: number;
  refresh_token?: string;
}

export interface FCertaOrderItem {
  descricao: string;
  tipo: string;
  quantidade: number;
  valorUnitario: number;
  valorTotal: number;
  composicao?: {
    nome: string;
    quantidade: number;
    unidade: string;
  }[];
}

export interface FCertaOrderPayload {
  TenantId: string;
  ClienteNome?: string;
  ClienteTelefone?: string;
  ClienteEmail?: string;
  ClienteCpf?: string;
  Itens: FCertaOrderItem[];
  FormaPagamento?: string;
  ValorTotal: number;
  Observacao?: string;
  EnderecoEntrega?: {
    Cep?: string;
    Logradouro?: string;
    Numero?: string;
    Bairro?: string;
    Cidade?: string;
    Uf?: string;
  };
}

export interface FCertaOrderResponse {
  Succeeded: boolean;
  Errors: string[];
  PedidoId?: string;
  NumeroPedido?: string;
}

export interface FCertaOrderDetails {
  Id: string;
  NumeroPedido: string;
  Status: string;
  StatusDescricao: string;
  DataCriacao: string;
  ValorTotal: number;
  Itens: any[];
}

export interface FCertaConnectionTestResult {
  success: boolean;
  version?: string;
  message: string;
  authenticated: boolean;
  tenantValid: boolean;
  mode?: string;
  agentStatus?: any;
}

type FCMode = 'cloud' | 'agent' | 'firebird';

class FCertaApiService {
  private getMode(config: any): FCMode {
    const m = config?.fcMode;
    if (m === 'firebird') return 'firebird';
    return (m === 'cloud' || m === 'api') ? 'cloud' : 'agent';
  }

  private getAgentClient(agentUrl: string, apiKey: string) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) {
      headers['X-Api-Key'] = apiKey;
    }
    return axios.create({
      baseURL: agentUrl.replace(/\/+$/, ''),
      timeout: 15000,
      headers,
    });
  }

  private getCloudClient(baseUrl: string, token?: string) {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    return axios.create({
      baseURL: baseUrl,
      timeout: 15000,
      headers,
    });
  }

  async authenticate(
    baseUrl: string,
    username: string,
    password: string,
  ): Promise<{ token: string; expiresAt: Date } | null> {
    try {
      const response = await axios.post(
        `${baseUrl}/Token`,
        `grant_type=password&username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}`,
        {
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          timeout: 10000,
        },
      );

      const data = response.data as FCertaTokenResponse;
      const expiresAt = new Date(Date.now() + (data.expires_in || 3600) * 1000);

      fcLogger.info({ expiresAt }, 'FC Cloud API authenticated successfully');

      return {
        token: data.access_token,
        expiresAt,
      };
    } catch (error: any) {
      const status = (error as any)?.response?.status;
      const errorData = (error as any)?.response?.data;
      fcLogger.error(
        { status, errorData, message: error.message },
        'FC Cloud API authentication failed',
      );
      return null;
    }
  }

  async ensureToken(tenantId: string): Promise<string | null> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    if (!config?.fcApiEnabled) {
      fcLogger.debug({ tenantId }, 'FC API not enabled for tenant');
      return null;
    }

    if (this.getMode(config) === 'agent') {
      return null;
    }

    if (config.fcApiToken && config.fcApiTokenExpiry && new Date(config.fcApiTokenExpiry) > new Date()) {
      return config.fcApiToken;
    }

    if (!config.fcApiUsername || !config.fcApiPassword) {
      fcLogger.warn({ tenantId }, 'FC Cloud API credentials not configured');
      return null;
    }

    const auth = await this.authenticate(config.fcApiBaseUrl, config.fcApiUsername, config.fcApiPassword);
    if (!auth) return null;

    await prisma.commercialConfig.update({
      where: { tenantId },
      data: {
        fcApiToken: auth.token,
        fcApiTokenExpiry: auth.expiresAt,
      },
    });

    return auth.token;
  }

  async testConnection(tenantId: string): Promise<FCertaConnectionTestResult> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    if (!config) {
      return {
        success: false,
        message: 'Configuração comercial não encontrada',
        authenticated: false,
        tenantValid: false,
      };
    }

    const mode = this.getMode(config);

    if (mode === 'firebird') {
      return this.testFirebirdConnection(config);
    }

    if (mode === 'agent') {
      return this.testAgentConnection(config);
    }

    return this.testCloudConnection(config, tenantId);
  }

  private async testFirebirdConnection(config: any): Promise<FCertaConnectionTestResult> {
    if (!config.fcFirebirdHost || !config.fcFirebirdDatabase) {
      return {
        success: false,
        message: 'Conexão Firebird não configurada. Configure host e caminho do banco.',
        authenticated: false,
        tenantValid: false,
        mode: 'firebird',
      };
    }

    const fbOpts = this.getFirebirdOptions(config);

    try {
      const rows = await this.firebirdQuery(fbOpts, 'SELECT FIRST 1 1 AS OK FROM RDB$DATABASE');
      if (rows.length > 0) {
        const tables = await this.firebirdQuery(fbOpts,
          `SELECT COUNT(*) AS cnt FROM RDB$RELATIONS WHERE RDB$SYSTEM_FLAG = 0 AND RDB$VIEW_BLR IS NULL`);
        const tableCount = tables[0]?.cnt || tables[0]?.CNT || 0;

        return {
          success: true,
          message: `Firebird conectado! Host: ${config.fcFirebirdHost}:${config.fcFirebirdPort || 3050}, Banco: ${config.fcFirebirdDatabase}, ${tableCount} tabelas encontradas.`,
          authenticated: true,
          tenantValid: true,
          mode: 'firebird',
        };
      }

      return {
        success: false,
        message: 'Conexão Firebird estabelecida mas sem resposta válida.',
        authenticated: false,
        tenantValid: false,
        mode: 'firebird',
      };
    } catch (error: any) {
      const msg = error?.code === 'ECONNREFUSED'
        ? `Firebird recusou conexão em ${config.fcFirebirdHost}:${config.fcFirebirdPort || 3050}. Verifique se o servidor está rodando.`
        : error?.code === 'ECONNRESET'
          ? `Conexão resetada por ${config.fcFirebirdHost}. Possível firewall ou IP não liberado.`
          : `Erro Firebird: ${error.message}`;

      return {
        success: false,
        message: msg,
        authenticated: false,
        tenantValid: false,
        mode: 'firebird',
      };
    }
  }

  private async testAgentConnection(config: any): Promise<FCertaConnectionTestResult> {
    const agentUrl = config.fcAgentUrl;
    const apiKey = config.fcAgentApiKey;

    if (!agentUrl) {
      return {
        success: false,
        message: 'URL do Agent não configurada. Configure o endereço do FC Agent na VM.',
        authenticated: false,
        tenantValid: false,
        mode: 'agent',
      };
    }

    try {
      const healthRes = await axios.get(`${agentUrl.replace(/\/+$/, '')}/api/health`, {
        timeout: 10000,
      });

      const health = healthRes.data as any;

      if (!health.firebird) {
        return {
          success: false,
          message: `Agent acessível mas sem conexão com Firebird: ${health.error || 'Verifique configuração do banco'}`,
          authenticated: false,
          tenantValid: false,
          mode: 'agent',
          agentStatus: health,
        };
      }

      if (apiKey) {
        try {
          const client = this.getAgentClient(agentUrl, apiKey);
          await client.get('/api/schema');
        } catch (authErr: any) {
          if (authErr?.response?.status === 401) {
            return {
              success: false,
              message: 'Agent acessível mas chave API inválida. Verifique a chave configurada.',
              authenticated: false,
              tenantValid: true,
              mode: 'agent',
              agentStatus: health,
            };
          }
        }
      }

      return {
        success: true,
        version: health.version || '1.0.0',
        message: `Agent conectado com sucesso! Firebird OK. ${health.database || ''}`,
        authenticated: true,
        tenantValid: true,
        mode: 'agent',
        agentStatus: health,
      };
    } catch (error: any) {
      const msg = error?.code === 'ECONNREFUSED'
        ? 'Não foi possível conectar ao Agent. Verifique se ele está rodando na VM.'
        : error?.code === 'ENOTFOUND'
          ? 'Endereço do Agent não encontrado. Verifique a URL.'
          : `Erro ao conectar ao Agent: ${error.message}`;

      return {
        success: false,
        message: msg,
        authenticated: false,
        tenantValid: false,
        mode: 'agent',
      };
    }
  }

  private async testCloudConnection(config: any, tenantId: string): Promise<FCertaConnectionTestResult> {
    const baseUrl = config.fcApiBaseUrl || 'https://formulacertaprodv2.fagrontech.com.br';
    const result: FCertaConnectionTestResult = {
      success: false,
      message: '',
      authenticated: false,
      tenantValid: false,
      mode: 'cloud',
    };

    try {
      const versionRes = await axios.get(`${baseUrl}/api/account/getinfo`, { timeout: 8000 });
      result.version = typeof versionRes.data === 'string'
        ? versionRes.data.replace(/"/g, '')
        : JSON.stringify(versionRes.data);
    } catch {
      result.message = 'Não foi possível conectar à API Cloud do Fórmula Certa. Verifique a URL.';
      return result;
    }

    if (config.fcTenantId) {
      try {
        const tenantRes = await axios.get(
          `${baseUrl}/api/v2/tenant/getProvedorPagamento?TenantId=${encodeURIComponent(config.fcTenantId)}`,
          { timeout: 8000 },
        );
        const data = tenantRes.data as any;
        result.tenantValid = data?.Succeeded === true;
      } catch {
        result.tenantValid = false;
      }
    }

    if (config.fcApiUsername && config.fcApiPassword) {
      const auth = await this.authenticate(baseUrl, config.fcApiUsername, config.fcApiPassword);
      if (auth) {
        result.authenticated = true;
        await prisma.commercialConfig.update({
          where: { tenantId },
          data: {
            fcApiToken: auth.token,
            fcApiTokenExpiry: auth.expiresAt,
          },
        });
      }
    }

    if (result.authenticated) {
      result.success = true;
      result.message = `Conectado com sucesso! API Cloud v${result.version || '?'}`;
    } else if (result.version) {
      result.success = true;
      result.message = `API acessível (v${result.version}) mas autenticação pendente. Configure as credenciais da API cloud.`;
    }

    return result;
  }

  async insertPaidOrder(
    tenantId: string,
    payload: FCertaOrderPayload,
  ): Promise<FCertaOrderResponse> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    if (!config?.fcApiEnabled) {
      return { Succeeded: false, Errors: ['Integração FC não habilitada'] };
    }

    const mode = this.getMode(config);

    if (mode === 'agent') {
      return this.insertOrderViaAgent(config, payload, 'paid');
    }

    return this.insertOrderViaCloud(tenantId, config, payload, 'inserirpedidopago');
  }

  async insertPendingOrder(
    tenantId: string,
    payload: FCertaOrderPayload,
  ): Promise<FCertaOrderResponse> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    if (!config?.fcApiEnabled) {
      return { Succeeded: false, Errors: ['Integração FC não habilitada'] };
    }

    const mode = this.getMode(config);

    if (mode === 'agent') {
      return this.insertOrderViaAgent(config, payload, 'pending');
    }

    return this.insertOrderViaCloud(tenantId, config, payload, 'inserirpedidopendente');
  }

  private async insertOrderViaAgent(
    config: any,
    payload: FCertaOrderPayload,
    orderType: 'paid' | 'pending' = 'paid',
  ): Promise<FCertaOrderResponse> {
    if (!config?.fcAgentUrl) {
      return {
        Succeeded: false,
        Errors: ['URL do Agent não configurada'],
      };
    }

    try {
      const client = this.getAgentClient(config.fcAgentUrl, config.fcAgentApiKey);

      const agentPayload = {
        clienteNome: payload.ClienteNome,
        clienteTelefone: payload.ClienteTelefone,
        clienteCpf: payload.ClienteCpf,
        itens: payload.Itens.map(item => ({
          descricao: item.descricao,
          tipo: item.tipo,
          quantidade: item.quantidade,
          valorUnitario: item.valorUnitario,
          valorTotal: item.valorTotal,
        })),
        formaPagamento: payload.FormaPagamento,
        valorTotal: payload.ValorTotal,
        observacao: payload.Observacao,
        enderecoEntrega: payload.EnderecoEntrega,
        aceleraQuoteId: payload.Observacao?.match(/#([A-Z0-9]+)/)?.[1] || '',
        status: orderType === 'paid' ? 'PAGO' : 'PENDENTE',
      };

      const response = await client.post('/api/orders', agentPayload);
      const data = response.data as any;

      if (data.success) {
        fcLogger.info({ orderId: data.orderId }, 'Order inserted via Agent');
        return {
          Succeeded: true,
          Errors: [],
          PedidoId: String(data.orderId),
          NumeroPedido: String(data.orderId),
        };
      }

      return {
        Succeeded: false,
        Errors: [data.error || 'Erro ao inserir pedido via Agent'],
      };
    } catch (error: any) {
      fcLogger.error({ error: error.message }, 'Agent insert order failed');
      return {
        Succeeded: false,
        Errors: [error.message || 'Erro ao conectar ao Agent'],
      };
    }
  }

  private async insertOrderViaCloud(
    tenantId: string,
    config: any,
    payload: FCertaOrderPayload,
    endpoint: string,
  ): Promise<FCertaOrderResponse> {
    const token = await this.ensureToken(tenantId);
    const baseUrl = config?.fcApiBaseUrl || 'https://formulacertaprodv2.fagrontech.com.br';

    if (!token) {
      fcLogger.warn({ tenantId }, 'No FC cloud token available');
      return {
        Succeeded: false,
        Errors: ['Autenticação com Fórmula Certa Cloud não disponível.'],
      };
    }

    try {
      const client = this.getCloudClient(baseUrl, token);
      const response = await client.post(`/api/v2/pedido/${endpoint}`, payload);
      const data = response.data as FCertaOrderResponse;

      fcLogger.info(
        { tenantId, succeeded: data.Succeeded, pedidoId: data.PedidoId },
        'FC cloud order inserted',
      );

      return data;
    } catch (error: any) {
      const errorData = (error as any)?.response?.data;
      fcLogger.error(
        { tenantId, error: error.message, responseData: errorData },
        'FC cloud insert order failed',
      );
      return {
        Succeeded: false,
        Errors: [error.message || 'Erro ao inserir pedido no Fórmula Certa Cloud'],
      };
    }
  }

  async getOrders(tenantId: string): Promise<any> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    const mode = this.getMode(config);

    if (mode === 'agent' && config?.fcAgentUrl) {
      try {
        const client = this.getAgentClient(config.fcAgentUrl, config.fcAgentApiKey);
        const response = await client.get('/api/orders?limit=50');
        return { Succeeded: true, orders: (response.data as any)?.orders || [] };
      } catch (error: any) {
        fcLogger.error({ tenantId, error: error.message }, 'Agent get orders failed');
        return { Succeeded: false, Errors: [error.message] };
      }
    }

    const token = await this.ensureToken(tenantId);
    const baseUrl = config?.fcApiBaseUrl || 'https://formulacertaprodv2.fagrontech.com.br';

    if (!token) return { Succeeded: false, Errors: ['Sem autenticação cloud'] };

    try {
      const client = this.getCloudClient(baseUrl, token);
      const response = await client.get('/api/v2/pedido/getpedidos');
      return response.data;
    } catch (error: any) {
      fcLogger.error({ tenantId, error: error.message }, 'FC cloud get orders failed');
      return { Succeeded: false, Errors: [error.message] };
    }
  }

  async getOrderDetails(tenantId: string, orderId: string): Promise<FCertaOrderDetails | null> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    const mode = this.getMode(config);

    if (mode === 'agent' && config?.fcAgentUrl) {
      try {
        const client = this.getAgentClient(config.fcAgentUrl, config.fcAgentApiKey);
        const response = await client.get(`/api/orders/${orderId}`);
        const data = response.data as any;

        return {
          Id: String(data.order?.CODIGO || orderId),
          NumeroPedido: String(data.order?.CODIGO || orderId),
          Status: String(data.order?.STATUS || '').trim(),
          StatusDescricao: String(data.order?.SITUACAO || '').trim(),
          DataCriacao: data.order?.DATA_EMISSAO || '',
          ValorTotal: data.order?.VALOR_TOTAL || 0,
          Itens: data.items || [],
        };
      } catch (error: any) {
        fcLogger.error({ tenantId, orderId, error: error.message }, 'Agent get order details failed');
        return null;
      }
    }

    const token = await this.ensureToken(tenantId);
    const baseUrl = config?.fcApiBaseUrl || 'https://formulacertaprodv2.fagrontech.com.br';

    if (!token) return null;

    try {
      const client = this.getCloudClient(baseUrl, token);
      const response = await client.get(`/api/v2/pedido/detalhes-pedido?PedidoId=${encodeURIComponent(orderId)}`);
      return response.data as FCertaOrderDetails;
    } catch (error: any) {
      fcLogger.error({ tenantId, orderId, error: error.message }, 'FC cloud get order details failed');
      return null;
    }
  }

  async searchProducts(tenantId: string, searchTerm: string): Promise<any[]> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    if (this.getMode(config) !== 'agent' || !config?.fcAgentUrl) {
      return [];
    }

    try {
      const client = this.getAgentClient(config.fcAgentUrl, config.fcAgentApiKey);
      const response = await client.get(`/api/products/search/${encodeURIComponent(searchTerm)}`);
      return (response.data as any)?.products || [];
    } catch (error: any) {
      fcLogger.error({ tenantId, searchTerm, error: error.message }, 'Agent product search failed');
      return [];
    }
  }

  async listAllProducts(tenantId: string): Promise<any[]> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    if (!config?.fcApiEnabled) {
      return [];
    }

    const mode = this.getMode(config);

    if (mode === 'firebird') {
      if (!config.fcFirebirdHost || !config.fcFirebirdDatabase) return [];
      return this.listAllProductsViaFirebird(tenantId, config);
    }

    if (mode === 'agent') {
      if (!config.fcAgentUrl) return [];
      return this.listAllProductsViaAgent(tenantId, config);
    }

    return this.listAllProductsViaCloud(tenantId, config);
  }

  private async listAllProductsViaCloud(tenantId: string, config: any): Promise<any[]> {
    const token = await this.ensureToken(tenantId);
    if (!token) {
      fcLogger.warn({ tenantId }, 'listAllProducts cloud: no valid token, cannot sync');
      return [];
    }

    const baseUrl = config.fcApiBaseUrl || 'https://formulacertaprodv2.fagrontech.com.br';
    const client = this.getCloudClient(baseUrl, token);
    const allProducts = new Map<string, any>();
    const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('');
    let failedPrefixes = 0;

    const searchEndpoints = [
      (term: string) => `/api/v2/orcamento/getmateriaprima?TenantId=${encodeURIComponent(config.fcTenantId || '')}&Pesquisa=${encodeURIComponent(term)}`,
      (term: string) => `/api/v2/materiaprima/pesquisar?TenantId=${encodeURIComponent(config.fcTenantId || '')}&Pesquisa=${encodeURIComponent(term)}`,
      (term: string) => `/api/v2/insumo/pesquisar?TenantId=${encodeURIComponent(config.fcTenantId || '')}&Pesquisa=${encodeURIComponent(term)}`,
    ];

    let workingEndpoint: ((term: string) => string) | null = null;

    for (const epFn of searchEndpoints) {
      try {
        const resp = await client.get(epFn('a'));
        const data = resp.data as any;
        const items = Array.isArray(data) ? data : (data?.Data || data?.Items || data?.Results || data?.MateriaPrima || []);
        if (Array.isArray(items)) {
          workingEndpoint = epFn;
          fcLogger.info({ tenantId, endpoint: epFn('test'), sampleCount: items.length }, 'Cloud product endpoint found');
          for (const p of items) {
            const key = p.Codigo || p.codigo || p.Id || (p.Descricao || p.descricao || p.Nome || p.nome || '').trim().toLowerCase();
            if (key) allProducts.set(String(key), this.normalizeCloudProduct(p));
          }
          break;
        }
      } catch {
        continue;
      }
    }

    if (!workingEndpoint) {
      fcLogger.warn({ tenantId }, 'No working cloud product search endpoint found');
      return [];
    }

    const fetchPrefix = async (prefix: string): Promise<void> => {
      try {
        const resp = await client.get(workingEndpoint!(prefix));
        const data = resp.data as any;
        const items = Array.isArray(data) ? data : (data?.Data || data?.Items || data?.Results || data?.MateriaPrima || []);
        if (!Array.isArray(items)) return;
        for (const p of items) {
          const key = p.Codigo || p.codigo || p.Id || (p.Descricao || p.descricao || p.Nome || p.nome || '').trim().toLowerCase();
          if (key) allProducts.set(String(key), this.normalizeCloudProduct(p));
        }
      } catch (error: any) {
        failedPrefixes++;
        fcLogger.warn({ tenantId, prefix, error: error.message }, 'listAllProducts cloud fetch failed');
      }
    };

    for (let i = 0; i < CHARS.length; i += 4) {
      const batch = CHARS.slice(i, i + 4);
      await Promise.all(batch.map(ch => fetchPrefix(ch)));
    }

    fcLogger.info({ tenantId, totalFound: allProducts.size, failedPrefixes }, 'listAllProducts cloud completed');
    return Array.from(allProducts.values());
  }

  private normalizeCloudProduct(p: any): any {
    return {
      codigo: p.Codigo || p.codigo || p.Id || null,
      descricao: p.Descricao || p.descricao || p.Nome || p.nome || '',
      preco: parseFloat(p.Preco || p.preco || p.PrecoUnitario || p.precoUnitario || p.Custo || p.custo || 0) || 0,
      unidade: p.Unidade || p.unidade || p.UnidadeMedida || 'g',
      estoque: p.Estoque != null ? p.Estoque : (p.estoque != null ? p.estoque : (p.Saldo != null ? p.Saldo : null)),
      categoria: p.Categoria || p.categoria || p.Grupo || p.grupo || null,
    };
  }

  private firebirdQuery(options: Firebird.Options, sql: string, params: any[] = []): Promise<any[]> {
    return new Promise((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('Firebird connect timeout')), 15000);
      Firebird.attach(options, (err: any, db: any) => {
        clearTimeout(timeout);
        if (err) return reject(err);
        db.query(sql, params, (qErr: any, rows: any[]) => {
          db.detach();
          if (qErr) return reject(qErr);
          resolve(rows || []);
        });
      });
    });
  }

  private getFirebirdOptions(config: any): Firebird.Options {
    return {
      host: config.fcFirebirdHost || 'localhost',
      port: parseInt(config.fcFirebirdPort || '3050', 10),
      database: config.fcFirebirdDatabase || '',
      user: config.fcFirebirdUser || 'SYSDBA',
      password: config.fcFirebirdPassword || 'masterkey',
      charset: 'WIN1252',
      lowercase_keys: true,
      pageSize: 4096,
    } as Firebird.Options;
  }

  private findColumn(columns: string[], ...candidates: string[]): string | null {
    for (const c of candidates) {
      const found = columns.find(col => col.toUpperCase() === c.toUpperCase());
      if (found) return found;
    }
    return null;
  }

  private async listAllProductsViaFirebird(tenantId: string, config: any): Promise<any[]> {
    const fbOpts = this.getFirebirdOptions(config);
    fcLogger.info({ tenantId, host: fbOpts.host, database: fbOpts.database }, 'listAllProducts firebird starting');

    const PRODUCT_TABLES = [
      'INSUMO', 'INSUMOS', 'TB_INSUMO',
      'ATIVO', 'ATIVOS',
      'MATERIA_PRIMA', 'MATERIAS_PRIMAS',
      'PRODUTO', 'PRODUTOS', 'TB_PRODUTO', 'TB_PRODUTOS',
      'FORMULA', 'FORMULAS', 'ITEM', 'ITENS',
    ];

    let table: string | null = null;
    let columns: string[] = [];

    for (const candidate of PRODUCT_TABLES) {
      try {
        const cols = await this.firebirdQuery(fbOpts,
          `SELECT TRIM(rf.RDB$FIELD_NAME) AS col_name
           FROM RDB$RELATION_FIELDS rf
           WHERE rf.RDB$RELATION_NAME = ?
           ORDER BY rf.RDB$FIELD_POSITION`, [candidate]);
        if (cols.length > 0) {
          table = candidate;
          columns = cols.map((c: any) => (c.col_name || c.COL_NAME || '').toString().trim());
          fcLogger.info({ tenantId, table, columnCount: columns.length }, 'Firebird product table discovered');
          break;
        }
      } catch { continue; }
    }

    if (!table) {
      fcLogger.warn({ tenantId }, 'No product table found in Firebird DB');
      return [];
    }

    const nameCol = this.findColumn(columns, 'DESCRICAO', 'NOME', 'NOME_PRODUTO', 'DS_PRODUTO', 'DS_INSUMO', 'PRODUTO', 'INSUMO', 'DESCRIPTION', 'NAME', 'NOME_ATIVO', 'DS_ATIVO');
    const codeCol = this.findColumn(columns, 'CODIGO', 'COD_PRODUTO', 'COD_INSUMO', 'ID', 'CODIGO_PRODUTO', 'COD', 'CODE', 'COD_ATIVO');
    const priceCol = this.findColumn(columns, 'PRECO_CUSTO', 'VL_CUSTO', 'CUSTO', 'PRECO', 'VALOR', 'PRECO_VENDA', 'VL_VENDA', 'PRICE', 'VALOR_VENDA', 'PRECO_UNITARIO', 'VL_UNITARIO');
    const unitCol = this.findColumn(columns, 'UNIDADE', 'UN', 'UND', 'UNID', 'UNIT', 'UNID_MEDIDA', 'UNIDADE_MEDIDA');
    const categoryCol = this.findColumn(columns, 'GRUPO', 'CATEGORIA', 'TIPO', 'CATEGORY', 'DS_GRUPO', 'CLASSE', 'DS_CLASSE');
    const activeCol = this.findColumn(columns, 'ATIVO', 'SITUACAO', 'STATUS', 'ACTIVE', 'FL_ATIVO', 'IN_ATIVO');
    const stockCol = this.findColumn(columns, 'ESTOQUE', 'SALDO', 'QTD_ESTOQUE', 'QUANTIDADE', 'STOCK', 'SALDO_ESTOQUE');

    if (!nameCol) {
      fcLogger.warn({ tenantId, columns }, 'No name column found in product table');
      return [];
    }

    const selectParts: string[] = [];
    if (codeCol) selectParts.push(`"${codeCol}"`);
    else selectParts.push('NULL');
    selectParts.push(`"${nameCol}"`);
    if (priceCol) selectParts.push(`"${priceCol}"`);
    else selectParts.push('NULL');
    if (unitCol) selectParts.push(`"${unitCol}"`);
    else selectParts.push('NULL');
    if (categoryCol) selectParts.push(`"${categoryCol}"`);
    else selectParts.push('NULL');
    if (stockCol) selectParts.push(`"${stockCol}"`);
    else selectParts.push('NULL');

    let whereClause = '1=1';
    if (activeCol) {
      whereClause = `("${activeCol}" = 1 OR "${activeCol}" = 'S' OR "${activeCol}" = 'A' OR "${activeCol}" = 'ATIVO')`;
    }

    const batchSize = 500;
    const allProducts: any[] = [];
    let offset = 0;
    let hasMore = true;

    while (hasMore) {
      try {
        const sql = `SELECT FIRST ${batchSize} SKIP ${offset} ${selectParts.join(', ')} FROM "${table}" WHERE ${whereClause} ORDER BY "${nameCol}"`;
        const rows = await this.firebirdQuery(fbOpts, sql);

        for (const row of rows) {
          const values = Object.values(row);
          const codigo = values[0] ? String(values[0]).trim() : null;
          const descricao = values[1] ? String(values[1]).trim() : '';
          const preco = values[2] ? Number(values[2]) || 0 : 0;
          const unidade = values[3] ? String(values[3]).trim() : 'g';
          const categoria = values[4] ? String(values[4]).trim() : null;
          const estoque = values[5] != null ? Number(values[5]) : null;

          allProducts.push({ codigo, descricao, preco, unidade, categoria, estoque });
        }

        hasMore = rows.length === batchSize;
        offset += batchSize;
        fcLogger.debug({ tenantId, batch: offset, total: allProducts.length }, 'Firebird batch fetched');
      } catch (error: any) {
        fcLogger.error({ tenantId, error: error.message, offset }, 'Firebird batch query failed');
        hasMore = false;
      }
    }

    fcLogger.info({ tenantId, totalFound: allProducts.length, table, columns: { nameCol, codeCol, priceCol, unitCol, stockCol } }, 'listAllProducts firebird completed');
    return allProducts;
  }

  async getFirebirdSchema(tenantId: string): Promise<{ tables: number; schema: Record<string, any[]> } | null> {
    const config = await prisma.commercialConfig.findUnique({ where: { tenantId } });
    if (!config?.fcFirebirdHost || !config?.fcFirebirdDatabase) return null;

    const fbOpts = this.getFirebirdOptions(config);

    try {
      const tables = await this.firebirdQuery(fbOpts,
        `SELECT TRIM(RDB$RELATION_NAME) AS table_name
         FROM RDB$RELATIONS
         WHERE RDB$SYSTEM_FLAG = 0 AND RDB$VIEW_BLR IS NULL
         ORDER BY RDB$RELATION_NAME`);

      const schema: Record<string, any[]> = {};
      for (const t of tables) {
        const tableName = (t.table_name || t.TABLE_NAME || '').toString().trim();
        if (!tableName) continue;

        const cols = await this.firebirdQuery(fbOpts,
          `SELECT
             TRIM(rf.RDB$FIELD_NAME) AS column_name,
             CASE f.RDB$FIELD_TYPE
               WHEN 7 THEN 'SMALLINT' WHEN 8 THEN 'INTEGER' WHEN 10 THEN 'FLOAT'
               WHEN 12 THEN 'DATE' WHEN 13 THEN 'TIME' WHEN 14 THEN 'CHAR'
               WHEN 16 THEN 'BIGINT' WHEN 27 THEN 'DOUBLE PRECISION'
               WHEN 35 THEN 'TIMESTAMP' WHEN 37 THEN 'VARCHAR' WHEN 261 THEN 'BLOB'
               ELSE 'OTHER'
             END AS field_type,
             f.RDB$FIELD_LENGTH AS field_length,
             rf.RDB$NULL_FLAG AS not_null
           FROM RDB$RELATION_FIELDS rf
           JOIN RDB$FIELDS f ON rf.RDB$FIELD_SOURCE = f.RDB$FIELD_NAME
           WHERE rf.RDB$RELATION_NAME = ?
           ORDER BY rf.RDB$FIELD_POSITION`, [tableName]);

        schema[tableName] = cols.map((c: any) => ({
          name: (c.column_name || c.COLUMN_NAME || '').toString().trim(),
          type: (c.field_type || c.FIELD_TYPE || '').toString().trim(),
          length: c.field_length || c.FIELD_LENGTH,
          notNull: (c.not_null || c.NOT_NULL) === 1,
        }));
      }

      return { tables: Object.keys(schema).length, schema };
    } catch (error: any) {
      fcLogger.error({ tenantId, error: error.message }, 'getFirebirdSchema failed');
      return null;
    }
  }

  async getFirebirdTableData(tenantId: string, tableName: string, limit = 100): Promise<{ table: string; columns: string[]; rows: any[]; total: number } | null> {
    const config = await prisma.commercialConfig.findUnique({ where: { tenantId } });
    if (!config?.fcFirebirdHost || !config?.fcFirebirdDatabase) return null;

    const fbOpts = this.getFirebirdOptions(config);
    const safeTable = tableName.replace(/[^A-Z0-9_]/gi, '').toUpperCase();

    try {
      const cols = await this.firebirdQuery(fbOpts,
        `SELECT TRIM(rf.RDB$FIELD_NAME) AS col_name
         FROM RDB$RELATION_FIELDS rf
         WHERE rf.RDB$RELATION_NAME = ?
         ORDER BY rf.RDB$FIELD_POSITION`, [safeTable]);

      if (cols.length === 0) return null;

      const columns = cols.map((c: any) => (c.col_name || c.COL_NAME || '').toString().trim());

      const countResult = await this.firebirdQuery(fbOpts, `SELECT COUNT(*) AS cnt FROM "${safeTable}"`);
      const total = countResult[0]?.cnt || countResult[0]?.CNT || 0;

      const rows = await this.firebirdQuery(fbOpts, `SELECT FIRST ${Math.min(limit, 500)} * FROM "${safeTable}"`);

      return { table: safeTable, columns, rows, total };
    } catch (error: any) {
      fcLogger.error({ tenantId, table: safeTable, error: error.message }, 'getFirebirdTableData failed');
      return null;
    }
  }

  private async listAllProductsViaAgent(tenantId: string, config: any): Promise<any[]> {
    const client = this.getAgentClient(config.fcAgentUrl, config.fcAgentApiKey);

    try {
      let allRows: any[] = [];
      let offset = 0;
      const PAGE_SIZE = 500;
      let totalExpected = 0;

      while (true) {
        const tableResponse = await client.get('/api/tables/FC03000', {
          params: { limit: PAGE_SIZE, offset },
          timeout: 60000,
        });
        const data = tableResponse.data as any;
        const rows: any[] = data?.rows || data?.data || [];
        if (!totalExpected) totalExpected = data?.total || data?.totalRows || 0;

        allRows = allRows.concat(rows);
        if (rows.length < PAGE_SIZE) break;
        offset += PAGE_SIZE;
      }

      if (allRows.length > 0) {
        fcLogger.info({ tenantId, totalFound: allRows.length, totalExpected }, 'listAllProducts agent via FC03000 completed');
        return allRows.map((r: any) => {
          const name = (r.descrprd || r.descr || r.descrdet || '').trim();
          const code = r.cdpro != null ? String(r.cdpro) : '';
          const priceRaw = r.prven ?? r.prcom ?? r.prcomn ?? 0;
          const price = typeof priceRaw === 'number' ? priceRaw : parseFloat(priceRaw) || 0;
          const unit = (r.unida || 'g').trim() || 'g';
          const stockRaw = r.estat ?? r.estmi ?? null;
          const stock = stockRaw != null ? (typeof stockRaw === 'number' ? stockRaw : parseFloat(stockRaw)) : null;
          const group = (r.grupo || '').trim();
          const active = (r.situa || '').trim() === 'A';
          const density = r.densidade ?? r.densi ?? null;
          const fraction = r.fraci ?? null;
          const factor = r.fator ?? null;

          let category = null;
          if (group === 'A') category = 'Ativos';
          else if (group === 'E') category = 'Embalagens';
          else if (group === 'M' || group === 'P') category = 'Matéria-Prima';
          else if (group === 'C') category = 'Cápsulas';
          else if (group === 'R') category = 'Rótulos';
          else if (group === 'V') category = 'Diversos';
          else if (group) category = `Grupo ${group}`;

          return {
            codigo: code,
            descricao: name,
            preco: price,
            unidade: unit,
            estoque: stock,
            categoria: category,
            ativo: active,
            densidade: density,
            fracao: fraction,
            fator: factor,
            grupoFC: group,
          };
        }).filter((p: any) => p.descricao);
      }
    } catch (error: any) {
      fcLogger.warn({ tenantId, error: error.message }, 'listAllProducts agent via FC03000 failed, falling back to search');
    }

    const allProducts = new Map<string, any>();
    const SUB_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'.split('');
    let failedPrefixes = 0;

    const fetchPrefix = async (prefix: string, depth: number): Promise<void> => {
      try {
        const response = await client.get(`/api/products/search/${encodeURIComponent(prefix)}`);
        const products = (response.data as any)?.products || [];
        if (!Array.isArray(products)) return;

        for (const p of products) {
          const key = p.codigo || p.code || (p.descricao || p.name || '').trim().toLowerCase();
          if (key) allProducts.set(String(key), p);
        }

        if (products.length >= 45 && depth < 3) {
          const subBatches: string[][] = [];
          for (let i = 0; i < SUB_CHARS.length; i += 6) {
            subBatches.push(SUB_CHARS.slice(i, i + 6));
          }
          for (const batch of subBatches) {
            await Promise.all(batch.map(sub => fetchPrefix(prefix + sub, depth + 1)));
          }
        }
      } catch (error: any) {
        failedPrefixes++;
      }
    };

    const topBatches: string[][] = [];
    for (let i = 0; i < SUB_CHARS.length; i += 4) {
      topBatches.push(SUB_CHARS.slice(i, i + 4));
    }
    for (const batch of topBatches) {
      await Promise.all(batch.map(term => fetchPrefix(term, 0)));
    }

    fcLogger.info({ tenantId, totalFound: allProducts.size, failedPrefixes }, 'listAllProducts agent via search completed');
    return Array.from(allProducts.values());
  }

  async batchPricing(
    tenantId: string,
    compounds: { name: string; quantity?: string }[],
  ): Promise<{ name: string; found: boolean; preco: number | null; precoPorQtd: number | null; unidade: string | null; descricao?: string }[]> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    if (this.getMode(config) !== 'agent' || !config?.fcAgentUrl) {
      return compounds.map(c => ({ name: c.name, found: false, preco: null, precoPorQtd: null, unidade: null }));
    }

    try {
      const client = this.getAgentClient(config.fcAgentUrl, config.fcAgentApiKey);
      const response = await client.post('/api/products/batch-pricing', { compounds });
      const rawResults: any[] = (response.data as any)?.results || [];
      return compounds.map((c, i) => {
        const r = rawResults[i];
        if (!r) return { name: c.name, found: false, preco: null, precoPorQtd: null, unidade: null };
        return {
          name: r.name || c.name,
          found: !!r.found,
          preco: r.precoVenda ?? r.preco ?? null,
          precoPorQtd: r.precoPorQtd ?? null,
          unidade: r.unidade ?? null,
          descricao: r.descricao || undefined,
        };
      });
    } catch (error: any) {
      fcLogger.error({ tenantId, error: error.message }, 'Agent batch pricing failed');
      return compounds.map(c => ({ name: c.name, found: false, preco: null, precoPorQtd: null, unidade: null }));
    }
  }

  async formulaQuote(
    tenantId: string,
    ingredients: { name: string; quantity: number; unit: string }[],
    numberOfUnits: number,
    formType?: string,
  ): Promise<{
    success: boolean;
    rawMaterialCost: number;
    breakdown: {
      custoIngredientes: number;
      custoCapsulas: number;
      custoExcipiente: number;
      custoEmbalagem: number;
    };
    ingredients: { nome: string; codigo: number | null; encontrado: boolean; custoTotal: number; precoGrama: number }[];
    capsuleSize?: string;
    error?: string;
  }> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    if (this.getMode(config) !== 'agent' || !config?.fcAgentUrl) {
      return {
        success: false,
        rawMaterialCost: 0,
        breakdown: { custoIngredientes: 0, custoCapsulas: 0, custoExcipiente: 0, custoEmbalagem: 0 },
        ingredients: [],
        error: 'FC Agent não configurado',
      };
    }

    try {
      const client = this.getAgentClient(config.fcAgentUrl, config.fcAgentApiKey);
      const response = await client.post('/api/formulas/quote', {
        ingredients,
        numberOfUnits,
        formType: formType || 'capsule',
      });

      const data = response.data as any;
      if (!data.success) {
        return {
          success: false,
          rawMaterialCost: 0,
          breakdown: { custoIngredientes: 0, custoCapsulas: 0, custoExcipiente: 0, custoEmbalagem: 0 },
          ingredients: [],
          error: data.error || 'Erro no cálculo',
        };
      }

      const q = data.quote;
      return {
        success: true,
        rawMaterialCost: q.summary.custoTotalMateriaPrima,
        breakdown: {
          custoIngredientes: q.summary.custoIngredientes,
          custoCapsulas: q.summary.custoCapsulas,
          custoExcipiente: q.summary.custoExcipiente,
          custoEmbalagem: q.summary.custoEmbalagem,
        },
        ingredients: (q.ingredients || []).map((ing: any) => ({
          nome: ing.nome,
          codigo: ing.codigo,
          encontrado: ing.encontrado,
          custoTotal: ing.custoTotal || 0,
          precoGrama: ing.precoGrama || 0,
        })),
        capsuleSize: q.capsuleSize || undefined,
      };
    } catch (error: any) {
      fcLogger.error({ tenantId, error: error.message }, 'Agent formula quote failed');
      return {
        success: false,
        rawMaterialCost: 0,
        breakdown: { custoIngredientes: 0, custoCapsulas: 0, custoExcipiente: 0, custoEmbalagem: 0 },
        ingredients: [],
        error: error.message,
      };
    }
  }

  async ingredientPricing(tenantId: string): Promise<{
    success: boolean;
    model?: { baseFixed: number; perUnitManipulation: number };
    ingredients?: Record<string, { name: string; premiumPerUnit: number; sampleCount: number; avgPrice: number }>;
    error?: string;
  }> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    if (this.getMode(config) !== 'agent' || !config?.fcAgentUrl) {
      return { success: false, error: 'FC Agent não configurado' };
    }

    try {
      const client = this.getAgentClient(config.fcAgentUrl, config.fcAgentApiKey);
      const response = await client.get('/api/formulas/ingredient-pricing', {
        timeout: 30000,
      });
      return response.data as any;
    } catch (error: any) {
      fcLogger.error({ tenantId, error: error.message }, 'Ingredient pricing fetch failed');
      return { success: false, error: error.message };
    }
  }

  async simulateQuote(tenantId: string, compounds: Array<{ name: string; dose: number; unit: string }>, volume: number, formType?: string): Promise<any> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    if (this.getMode(config) !== 'agent' || !config?.fcAgentUrl) {
      return { success: false, error: 'FC Agent não configurado' };
    }

    try {
      const client = this.getAgentClient(config.fcAgentUrl, config.fcAgentApiKey);
      const response = await client.post('/api/formulas/simulate-quote', {
        compounds,
        volume,
        formType: formType || 'capsule',
      }, { timeout: 30000 });
      return response.data as any;
    } catch (error: any) {
      fcLogger.error({ tenantId, error: error.message }, 'Simulate quote failed');
      return { success: false, error: error.message };
    }
  }

  async referencePrices(tenantId: string, limit = 100): Promise<any> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    if (this.getMode(config) !== 'agent' || !config?.fcAgentUrl) {
      return { success: false, error: 'FC Agent não configurado' };
    }

    try {
      const client = this.getAgentClient(config.fcAgentUrl, config.fcAgentApiKey);
      const response = await client.get('/api/formulas/reference-prices', {
        params: { limit },
        timeout: 30000,
      });
      return response.data;
    } catch (error: any) {
      fcLogger.error({ tenantId, error: error.message }, 'Reference prices fetch failed');
      return { success: false, error: error.message };
    }
  }

  async getAgentSchema(tenantId: string): Promise<any> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    if (!config?.fcAgentUrl) return null;

    try {
      const client = this.getAgentClient(config.fcAgentUrl, config.fcAgentApiKey);
      const response = await client.get('/api/schema');
      return response.data;
    } catch (error: any) {
      fcLogger.error({ tenantId, error: error.message }, 'Agent schema fetch failed');
      return null;
    }
  }

  buildOrderPayload(
    fcTenantId: string,
    quote: any,
    contact: any,
  ): FCertaOrderPayload {
    let compounds: any[] = [];
    try {
      compounds = JSON.parse(quote.compounds || '[]');
    } catch {}

    const items: FCertaOrderItem[] = compounds.map((c: any) => ({
      descricao: c.name || c.descricao || '',
      tipo: c.type || c.tipo || 'CAPSULAS',
      quantidade: parseFloat(c.quantity || c.quantidade) || 1,
      valorUnitario: parseFloat(c.unitPrice || c.valorUnitario) || 0,
      valorTotal: parseFloat(c.price || c.totalPrice || c.valorTotal) || 0,
      composicao: c.compounds || c.composicao || [],
    }));

    const payload: FCertaOrderPayload = {
      TenantId: fcTenantId,
      ClienteNome: contact?.pushName || contact?.name || '',
      ClienteTelefone: contact?.remoteJid?.replace('@s.whatsapp.net', '') || '',
      Itens: items,
      FormaPagamento: quote.paymentMethod || 'PIX',
      ValorTotal: quote.orderTotal || quote.finalPrice || 0,
      Observacao: `Pedido via Acelera WhatsApp - #${quote.id?.substring(0, 8)?.toUpperCase()}`,
    };

    if (quote.deliveryMethod === 'shipping' && quote.deliveryAddress) {
      const cep = quote.deliveryCep || '';
      payload.EnderecoEntrega = {
        Cep: cep,
        Logradouro: quote.deliveryAddress,
      };
    }

    return payload;
  }

  async syncOrderToFC(
    tenantId: string,
    quoteId: string,
  ): Promise<{ success: boolean; fcOrderId?: string; error?: string }> {
    const [config, quote] = await Promise.all([
      prisma.commercialConfig.findUnique({ where: { tenantId } }),
      prisma.quote.findUnique({
        where: { id: quoteId },
        include: { contact: { select: { id: true, name: true, pushName: true, remoteJid: true } } },
      }),
    ]);

    if (!config?.fcApiEnabled) {
      return { success: false, error: 'Integração FC não habilitada' };
    }

    if (!quote) {
      return { success: false, error: 'Orçamento não encontrado' };
    }

    if (quote.fcOrderId && quote.fcOrderId !== '') {
      fcLogger.info({ quoteId, fcOrderId: quote.fcOrderId }, 'Order already synced to FC');
      return { success: true, fcOrderId: quote.fcOrderId };
    }

    const payload = this.buildOrderPayload(config.fcTenantId || tenantId, quote, quote.contact);

    await prisma.quote.update({
      where: { id: quoteId },
      data: { fcPayload: JSON.stringify(payload) },
    });

    const isPaid = quote.paymentStatus === 'received' || quote.paymentStatus === 'confirmed';
    const result = isPaid
      ? await this.insertPaidOrder(tenantId, payload)
      : await this.insertPendingOrder(tenantId, payload);

    if (result.Succeeded) {
      const fcOrderId = result.PedidoId || result.NumeroPedido || '';
      await prisma.quote.update({
        where: { id: quoteId },
        data: {
          fcOrderId,
          fcOrderStatus: 'synced',
          fcSyncedAt: new Date(),
          fcSyncError: '',
          orderStatus: 'production',
        },
      });

      await prisma.commercialConfig.update({
        where: { tenantId },
        data: {
          fcLastSyncAt: new Date(),
          fcLastSyncStatus: 'success',
          fcLastSyncError: '',
        },
      });

      fcLogger.info({ quoteId, fcOrderId }, 'Order synced to FC successfully');
      return { success: true, fcOrderId };
    } else {
      const errorMsg = result.Errors?.join(', ') || 'Erro desconhecido';
      await prisma.quote.update({
        where: { id: quoteId },
        data: {
          fcSyncError: errorMsg,
          fcOrderStatus: 'error',
        },
      });

      await prisma.commercialConfig.update({
        where: { tenantId },
        data: {
          fcLastSyncAt: new Date(),
          fcLastSyncStatus: 'error',
          fcLastSyncError: errorMsg,
        },
      });

      fcLogger.error({ quoteId, errors: result.Errors }, 'Order sync to FC failed');
      return { success: false, error: errorMsg };
    }
  }

  async checkOrderStatusUpdates(tenantId: string): Promise<number> {
    const config = await prisma.commercialConfig.findUnique({
      where: { tenantId },
    });

    if (!config?.fcApiEnabled || !config.fcAutoSyncOrders) return 0;

    const pendingQuotes = await prisma.quote.findMany({
      where: {
        tenantId,
        fcOrderId: { not: '' },
        fcOrderStatus: { notIn: ['delivered', 'cancelled', 'error'] },
        orderStatus: { notIn: ['delivered', 'cancelled'] },
      },
      include: {
        contact: { select: { id: true, remoteJid: true, name: true, pushName: true } },
      },
    });

    if (pendingQuotes.length === 0) return 0;

    let updatedCount = 0;

    for (const quote of pendingQuotes) {
      try {
        const details = await this.getOrderDetails(tenantId, quote.fcOrderId);
        if (!details) continue;

        const newFcStatus = details.Status || details.StatusDescricao || '';
        if (newFcStatus && newFcStatus !== quote.fcOrderStatus) {
          const mappedStatus = this.mapFCStatusToLocal(newFcStatus, config.fcStatusMapping);

          await prisma.quote.update({
            where: { id: quote.id },
            data: {
              fcOrderStatus: newFcStatus,
              orderStatus: mappedStatus,
            },
          });

          if (quote.contact?.remoteJid) {
            await this.notifyStatusChange(tenantId, quote, newFcStatus, mappedStatus);
          }

          updatedCount++;
          fcLogger.info(
            { quoteId: quote.id, fcOrderId: quote.fcOrderId, oldStatus: quote.fcOrderStatus, newStatus: newFcStatus },
            'FC order status updated',
          );
        }
      } catch (error: any) {
        fcLogger.error(
          { quoteId: quote.id, fcOrderId: quote.fcOrderId, error: error.message },
          'Failed to check FC order status',
        );
      }
    }

    await prisma.commercialConfig.update({
      where: { tenantId },
      data: {
        fcLastSyncAt: new Date(),
        fcLastSyncStatus: updatedCount > 0 ? 'updated' : 'no_changes',
        fcLastSyncError: '',
      },
    });

    return updatedCount;
  }

  private mapFCStatusToLocal(fcStatus: string, mappingJson: string): string {
    let mapping: Record<string, string> = {};
    try {
      mapping = JSON.parse(mappingJson || '{}');
    } catch {}

    const normalizedStatus = fcStatus.toLowerCase().trim();

    if (mapping[fcStatus]) return mapping[fcStatus];
    if (mapping[normalizedStatus]) return mapping[normalizedStatus];

    const defaultMapping: Record<string, string> = {
      'em produção': 'preparing',
      'em producao': 'preparing',
      'produção': 'preparing',
      'producao': 'preparing',
      'preparando': 'preparing',
      'pronto': 'ready',
      'enviado': 'shipped',
      'entregue': 'delivered',
      'cancelado': 'cancelled',
      'aguardando': 'confirmed',
      'pendente': 'confirmed',
    };

    return defaultMapping[normalizedStatus] || 'confirmed';
  }

  private async notifyStatusChange(
    tenantId: string,
    quote: any,
    fcStatus: string,
    localStatus: string,
  ): Promise<void> {
    try {
      const customerName = quote.contact?.pushName || quote.contact?.name || 'cliente';
      const orderNumber = quote.id.substring(0, 8).toUpperCase();

      const statusMessages: Record<string, string> = {
        preparing: `${customerName}, seu pedido #${orderNumber} está sendo preparado na farmácia! Avisaremos quando estiver pronto.`,
        ready: `${customerName}, seu pedido #${orderNumber} está pronto! Em breve será enviado ou estará disponível para retirada.`,
        shipped: `${customerName}, seu pedido #${orderNumber} foi enviado! Fique de olho no rastreamento.`,
        delivered: `${customerName}, seu pedido #${orderNumber} foi entregue! Esperamos que goste. Qualquer dúvida, estamos aqui!`,
        cancelled: `${customerName}, infelizmente seu pedido #${orderNumber} foi cancelado. Entre em contato conosco para mais informações.`,
      };

      const message = statusMessages[localStatus];
      if (!message || !quote.contact?.remoteJid) return;

      const { getProviderForTenant } = require('./whatsapp');
      const provider = await getProviderForTenant(tenantId);
      await provider.sendTextMessage(quote.contact.remoteJid, message, undefined, tenantId);

      await prisma.message.create({
        data: {
          tenantId,
          contactId: quote.contact.id,
          content: message,
          type: 'text',
          status: 'sent',
          timestamp: new Date(),
          isFromMe: true,
        },
      });

      fcLogger.info({ quoteId: quote.id, localStatus }, 'Status change notification sent');
    } catch (error: any) {
      fcLogger.error({ quoteId: quote.id, error: error.message }, 'Failed to send status notification');
    }
  }

  async retryFailedSyncs(tenantId: string): Promise<{ retried: number; succeeded: number }> {
    const failedQuotes = await prisma.quote.findMany({
      where: {
        tenantId,
        fcOrderStatus: 'error',
        paymentStatus: { in: ['received', 'confirmed'] },
        fcOrderId: '',
      },
    });

    let succeeded = 0;
    for (const quote of failedQuotes) {
      const result = await this.syncOrderToFC(tenantId, quote.id);
      if (result.success) succeeded++;
    }

    return { retried: failedQuotes.length, succeeded };
  }
}

export const fcertaApiService = new FCertaApiService();
