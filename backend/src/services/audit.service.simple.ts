import { prisma } from '../lib/prisma';

export type AuditAction = 
  | 'LOGIN' 
  | 'LOGOUT' 
  | 'TRANSFER_CHAT' 
  | 'ASSIGN_CONTACT' 
  | 'UNASSIGN_CONTACT'
  | 'VIEW_CHAT' 
  | 'ACCESS_DENIED' 
  | 'EXPORT_DATA'
  | 'DELETE_MESSAGE'
  | 'EDIT_CONTACT'
  | 'CHANGE_DEPARTMENT'
  | 'BULK_ACTION';

export type AuditResource = 
  | 'CHAT' 
  | 'CONTACT' 
  | 'USER' 
  | 'DEPARTMENT' 
  | 'MESSAGE' 
  | 'REPORT'
  | 'SYSTEM';

export interface AuditLogData {
  tenantId?: string;
  userId: string;
  action: AuditAction;
  resource: AuditResource;
  resourceId: string;
  metadata?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  departmentId?: string;
}

export interface AuditFilters {
  userId?: string;
  action?: AuditAction;
  resource?: AuditResource;
  resourceId?: string;
  departmentId?: string;
  startDate?: Date;
  endDate?: Date;
  limit?: number;
  offset?: number;
}

export interface AuditLogEntry {
  id: string;
  userId: string;
  action: AuditAction;
  resource: AuditResource;
  resourceId: string;
  metadata?: Record<string, any>;
  ipAddress?: string;
  userAgent?: string;
  departmentId?: string;
  createdAt: Date;
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
}

class SimpleAuditService {
  /**
   * Registra uma ação de auditoria
   */
  async log(data: AuditLogData): Promise<void> {
    try {
      const enrichedMetadata = {
        ...data.metadata,
        timestamp: new Date().toISOString(),
        sessionId: Math.random().toString(36).substring(2) + Date.now().toString(36),
        environment: process.env.NODE_ENV || 'development'
      };

      let tenantId = data.tenantId;
      if (!tenantId) {
        const user = await prisma.user.findUnique({ where: { id: data.userId }, select: { tenantId: true } });
        tenantId = user?.tenantId || 'unknown';
      }

      await prisma.auditLog.create({
        data: {
          tenantId,
          userId: data.userId,
          action: data.action,
          resource: data.resource,
          resourceId: data.resourceId,
          metadata: JSON.stringify(enrichedMetadata),
          ipAddress: data.ipAddress,
          userAgent: data.userAgent,
          departmentId: data.departmentId
        }
      });
    } catch (error) {
      console.error('Failed to log audit entry:', error);
    }
  }

  /**
   * Consulta logs de auditoria com filtros
   */
  async getAuditLogs(filters: AuditFilters): Promise<{ logs: AuditLogEntry[], total: number }> {
    const whereClause: any = {};

    if (filters.userId) whereClause.userId = filters.userId;
    if (filters.action) whereClause.action = filters.action;
    if (filters.resource) whereClause.resource = filters.resource;
    if (filters.resourceId) whereClause.resourceId = filters.resourceId;
    if (filters.departmentId) whereClause.departmentId = filters.departmentId;

    if (filters.startDate || filters.endDate) {
      whereClause.createdAt = {};
      if (filters.startDate) whereClause.createdAt.gte = filters.startDate;
      if (filters.endDate) whereClause.createdAt.lte = filters.endDate;
    }

    const [logs, total] = await Promise.all([
      prisma.auditLog.findMany({
        where: whereClause,
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              role: true
            }
          }
        },
        orderBy: { createdAt: 'desc' },
        take: filters.limit || 100,
        skip: filters.offset || 0
      }),
      prisma.auditLog.count({ where: whereClause })
    ]);

    return {
      logs: logs.map((log: any) => ({
        ...log,
        metadata: log.metadata ? JSON.parse(log.metadata) : null
      })),
      total
    };
  }

  /**
   * Obtém estatísticas de auditoria para dashboard
   */
  async getAuditStats(departmentId?: string, userId?: string, period: string = '24h'): Promise<any> {
    const startDate = this.getStartDate(period);
    
    const whereClause: any = {
      createdAt: { gte: startDate }
    };

    if (departmentId) whereClause.departmentId = departmentId;
    if (userId) whereClause.userId = userId;

    const [
      totalActions,
      accessDenied,
      chatTransfers,
      uniqueUsers
    ] = await Promise.all([
      prisma.auditLog.count({ where: whereClause }),
      prisma.auditLog.count({ 
        where: { ...whereClause, action: 'ACCESS_DENIED' } 
      }),
      prisma.auditLog.count({ 
        where: { ...whereClause, action: 'TRANSFER_CHAT' } 
      }),
      prisma.auditLog.groupBy({
        by: ['userId'],
        where: whereClause,
        _count: true
      })
    ]);

    return {
      totalActions,
      accessDenied,
      chatTransfers,
      uniqueUsers: uniqueUsers.length,
      securityScore: this.calculateSecurityScore(totalActions, accessDenied),
      period
    };
  }

  private getStartDate(period: string): Date {
    const now = new Date();
    switch (period) {
      case '1h':
        return new Date(now.getTime() - 60 * 60 * 1000);
      case '24h':
        return new Date(now.getTime() - 24 * 60 * 60 * 1000);
      case '7d':
        return new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      case '30d':
        return new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      default:
        return new Date(now.getTime() - 24 * 60 * 60 * 1000);
    }
  }

  private calculateSecurityScore(totalActions: number, accessDenied: number): number {
    if (totalActions === 0) return 100;
    const denialRate = (accessDenied / totalActions) * 100;
    return Math.max(0, 100 - denialRate * 2);
  }
}

export const auditService = new SimpleAuditService();
