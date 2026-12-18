import { Injectable } from '@nestjs/common';
import type { PresencePlayer } from '@cmul/shared';

@Injectable()
export class PresenceService {
  private readonly players = new Map<string, PresencePlayer>();

  add(player: PresencePlayer): void {
    this.players.set(player.socketId, player);
  }

  update(socketId: string, patch: Partial<PresencePlayer>): PresencePlayer | null {
    const existing = this.players.get(socketId);
    if (!existing) return null;
    const next = { ...existing, ...patch, updatedAt: Date.now() };
    this.players.set(socketId, next);
    return next;
  }

  remove(socketId: string): PresencePlayer | null {
    const existing = this.players.get(socketId) ?? null;
    this.players.delete(socketId);
    return existing;
  }

  list(): PresencePlayer[] {
    return [...this.players.values()];
  }

  count(): number {
    return this.players.size;
  }

  onlineUserIds(): Set<string> {
    return new Set([...this.players.values()].map((player) => player.userId));
  }
}
