const heartbeats = new Map<string, number>();

const OFFLINE_THRESHOLD = 60_000;

export const presenceService = {
  heartbeat(userId: string): void {
    heartbeats.set(userId, Date.now());
  },

  disconnect(userId: string): void {
    heartbeats.delete(userId);
  },

  isOnline(userId: string): boolean {
    const last = heartbeats.get(userId);
    if (!last) return false;
    return Date.now() - last < OFFLINE_THRESHOLD;
  },

  getOnlineUserIds(): string[] {
    const now = Date.now();
    const online: string[] = [];
    for (const [userId, timestamp] of heartbeats) {
      if (now - timestamp < OFFLINE_THRESHOLD) {
        online.push(userId);
      } else {
        heartbeats.delete(userId);
      }
    }
    return online;
  },

  getOnlineCount(): number {
    return this.getOnlineUserIds().length;
  },

  getOnlineFromList(userIds: string[]): string[] {
    return userIds.filter(id => this.isOnline(id));
  },

  cleanup(): void {
    const now = Date.now();
    for (const [userId, timestamp] of heartbeats) {
      if (now - timestamp >= OFFLINE_THRESHOLD) {
        heartbeats.delete(userId);
      }
    }
  },
};

setInterval(() => presenceService.cleanup(), 30_000);
