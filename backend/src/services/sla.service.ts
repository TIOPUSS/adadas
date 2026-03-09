import { prisma } from '../lib/prisma';

export interface SLAMetrics {
  tmt: number;
  responseRate: number;
  slaLevel: 'GREEN' | 'YELLOW' | 'RED';
  totalMessages: number;
  answeredMessages: number;
  averageFirstResponse: number;
}

export interface SLAViolation {
  id: string;
  contactId: string;
  contactName: string;
  departmentName?: string;
  assignedAgent?: string;
  waitingTime: number;
  slaLevel: 'YELLOW' | 'RED';
  lastMessageAt: Date;
}

export interface InteractionMetrics {
  userId: string;
  period: 'HOURLY' | 'DAILY' | 'WEEKLY';
  metrics: {
    totalInteractions: number;
    averageResponseTime: number;
    peakHour: number;
    interactionFrequency: number;
  };
}

class SLAService {
  private readonly SLA_THRESHOLDS = {
    GREEN: 5,
    YELLOW: 15,
    RED: 30
  };

  async calculateTMT(departmentId?: string, userId?: string, period: string = '24h'): Promise<number> {
    const startDate = this.getStartDate(period);

    try {
      const contactWhere: any = {
        messages: {
          some: {
            timestamp: { gte: startDate },
            senderId: { not: null }
          }
        }
      };

      if (departmentId) {
        contactWhere.departmentId = departmentId;
      }

      const contacts = await prisma.contact.findMany({
        where: contactWhere,
        select: {
          id: true,
          messages: {
            where: { timestamp: { gte: startDate } },
            orderBy: { timestamp: 'asc' },
            select: { senderId: true, timestamp: true }
          }
        }
      });

      const responseTimes: number[] = [];

      for (const contact of contacts) {
        let firstClientMsg: Date | null = null;
        let firstAgentResponse: Date | null = null;

        for (const msg of contact.messages) {
          if (!msg.senderId && !firstClientMsg) {
            firstClientMsg = msg.timestamp;
          } else if (msg.senderId && firstClientMsg && !firstAgentResponse) {
            if (userId && msg.senderId !== userId) continue;
            firstAgentResponse = msg.timestamp;
            break;
          }
        }

        if (firstClientMsg && firstAgentResponse) {
          const diffMinutes = (firstAgentResponse.getTime() - firstClientMsg.getTime()) / (1000 * 60);
          if (diffMinutes >= 0 && diffMinutes <= 1440) {
            responseTimes.push(diffMinutes);
          }
        }
      }

      if (responseTimes.length === 0) return 0;

      const average = responseTimes.reduce((sum: any, time) => sum + time, 0) / responseTimes.length;
      return Math.round(average * 100) / 100;
    } catch (error) {
      console.error('calculateTMT error:', error);
      return 0;
    }
  }

  async getSLAMetrics(departmentId?: string, userId?: string): Promise<SLAMetrics> {
    const period = '24h';
    const tmt = await this.calculateTMT(departmentId, userId, period);

    const startDate = this.getStartDate(period);

    const messageWhere: any = {
      timestamp: { gte: startDate }
    };

    if (departmentId) {
      messageWhere.contact = { departmentId };
    }
    if (userId) {
      messageWhere.senderId = userId;
    }

    const [totalMessages, agentMessages] = await Promise.all([
      prisma.message.count({
        where: {
          timestamp: { gte: startDate },
          ...(departmentId && { contact: { departmentId } })
        }
      }),
      prisma.message.count({
        where: {
          timestamp: { gte: startDate },
          senderId: { not: null },
          ...(departmentId && { contact: { departmentId } }),
          ...(userId && { senderId: userId })
        }
      })
    ]);

    const responseRate = totalMessages > 0 ? (agentMessages / totalMessages) * 100 : 0;

    const averageFirstResponse = await this.calculateAverageFirstResponse(departmentId, userId);

    let slaLevel: 'GREEN' | 'YELLOW' | 'RED' = 'GREEN';
    if (tmt > this.SLA_THRESHOLDS.RED) {
      slaLevel = 'RED';
    } else if (tmt > this.SLA_THRESHOLDS.YELLOW) {
      slaLevel = 'YELLOW';
    }

    return {
      tmt,
      responseRate: Math.round(responseRate * 100) / 100,
      slaLevel,
      totalMessages,
      answeredMessages: agentMessages,
      averageFirstResponse
    };
  }

  async checkSLAViolations(departmentId?: string): Promise<SLAViolation[]> {
    const violations: SLAViolation[] = [];
    const now = new Date();

    const unansweredContacts = await prisma.contact.findMany({
      where: {
        lastMessageAt: { not: null },
        ...(departmentId && { departmentId })
      },
      include: {
        department: { select: { name: true } },
        assignedUser: { select: { name: true } },
        messages: {
          where: {
            timestamp: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) }
          },
          orderBy: { timestamp: 'desc' },
          take: 5
        }
      }
    });

    for (const contact of unansweredContacts) {
      if (!contact.lastMessageAt) continue;

      const waitingMinutes = (now.getTime() - contact.lastMessageAt.getTime()) / (1000 * 60);

      const lastMessage = contact.messages[0];
      if (!lastMessage || lastMessage.senderId) continue;

      let slaLevel: 'YELLOW' | 'RED' = 'YELLOW';
      if (waitingMinutes > this.SLA_THRESHOLDS.RED) {
        slaLevel = 'RED';
      } else if (waitingMinutes <= this.SLA_THRESHOLDS.YELLOW) {
        continue;
      }

      violations.push({
        id: contact.id,
        contactId: contact.id,
        contactName: contact.name || contact.remoteJid,
        departmentName: contact.department?.name,
        assignedAgent: contact.assignedUser?.name,
        waitingTime: Math.round(waitingMinutes),
        slaLevel,
        lastMessageAt: contact.lastMessageAt
      });
    }

    return violations.sort((a, b) => b.waitingTime - a.waitingTime);
  }

  async getInteractionMetrics(userId: string, period: 'HOURLY' | 'DAILY' | 'WEEKLY'): Promise<InteractionMetrics> {
    const startDate = this.getStartDate(period);

    const messages = await prisma.message.findMany({
      where: {
        senderId: userId,
        timestamp: { gte: startDate }
      },
      orderBy: { timestamp: 'asc' }
    });

    const totalInteractions = messages.length;

    if (totalInteractions === 0) {
      return {
        userId,
        period,
        metrics: {
          totalInteractions: 0,
          averageResponseTime: 0,
          peakHour: 0,
          interactionFrequency: 0
        }
      };
    }

    const hourCounts = new Map<number, number>();
    messages.forEach((msg: any) => {
      const hour = new Date(msg.timestamp).getHours();
      hourCounts.set(hour, (hourCounts.get(hour) || 0) + 1);
    });

    const peakHour = Array.from(hourCounts.entries())
      .sort(([, a], [, b]) => b - a)[0]?.[0] || 0;

    const periodHours = this.getPeriodHours(period);
    const interactionFrequency = totalInteractions / periodHours;

    return {
      userId,
      period,
      metrics: {
        totalInteractions,
        averageResponseTime: 0,
        peakHour,
        interactionFrequency: Math.round(interactionFrequency * 100) / 100
      }
    };
  }

  async recordSLAMetrics(departmentId?: string, userId?: string): Promise<void> {
    const metrics = await this.getSLAMetrics(departmentId, userId);

    await (prisma.sLAMetric.create as any)({
      data: {
        departmentId,
        userId,
        tmt: metrics.tmt,
        responseRate: metrics.responseRate,
        slaLevel: metrics.slaLevel,
        period: 'HOURLY'
      }
    });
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

  private getPeriodHours(period: string): number {
    switch (period) {
      case 'HOURLY':
        return 1;
      case 'DAILY':
        return 24;
      case 'WEEKLY':
        return 168;
      default:
        return 24;
    }
  }

  private async calculateAverageFirstResponse(departmentId?: string, userId?: string): Promise<number> {
    const startDate = this.getStartDate('24h');

    try {
      const contactWhere: any = {};
      if (departmentId) contactWhere.departmentId = departmentId;

      const contacts = await prisma.contact.findMany({
        where: {
          ...contactWhere,
          messages: {
            some: { timestamp: { gte: startDate } }
          }
        },
        select: {
          id: true,
          messages: {
            where: { timestamp: { gte: startDate } },
            orderBy: { timestamp: 'asc' },
            take: 20,
            select: { senderId: true, timestamp: true }
          }
        },
        take: 100
      });

      const responseTimes: number[] = [];

      for (const contact of contacts) {
        let firstClientMsg: Date | null = null;

        for (const msg of contact.messages) {
          if (!msg.senderId && !firstClientMsg) {
            firstClientMsg = msg.timestamp;
          } else if (msg.senderId && firstClientMsg) {
            if (userId && msg.senderId !== userId) continue;
            const diffMinutes = (msg.timestamp.getTime() - firstClientMsg.getTime()) / (1000 * 60);
            if (diffMinutes >= 0 && diffMinutes <= 1440) {
              responseTimes.push(diffMinutes);
            }
            break;
          }
        }
      }

      if (responseTimes.length === 0) return 0;
      return Math.round((responseTimes.reduce((s, t) => s + t, 0) / responseTimes.length) * 100) / 100;
    } catch (error) {
      console.error('calculateAverageFirstResponse error:', error);
      return 0;
    }
  }
}

export const slaService = new SLAService();
