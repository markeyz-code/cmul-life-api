import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import * as jwt from 'jsonwebtoken';
import * as crypto from 'node:crypto';
import { createAdapter } from '@socket.io/redis-adapter';
import Redis from 'ioredis';
import { sanitizeChat, type ChatMessage, type PlayerProfile, type PresencePlayer } from '@cmul/shared';
import { config } from '../config';
import { StoreService } from '../store/store.service';
import { CacheService } from '../cache/cache.service';
import { GamificationService } from '../gamification/gamification.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { PresenceService } from './presence.service';

interface SocketUser {
  userId: string;
  displayName: string;
  mode: PlayerProfile['mode'];
  avatar: PlayerProfile['avatar'];
}

@WebSocketGateway({
  cors: { origin: [config.webOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173'], credentials: true },
  transports: ['websocket', 'polling'],
})
export class RealtimeGateway implements OnGatewayInit, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(RealtimeGateway.name);
  private mapWidth = 2400;
  private mapHeight = 1600;
  private redisPub: Redis | null = null;
  private redisSub: Redis | null = null;

  constructor(
    private readonly store: StoreService,
    private readonly cache: CacheService,
    private readonly presence: PresenceService,
    private readonly gamification: GamificationService,
    private readonly analytics: AnalyticsService,
  ) {}

  async afterInit(server: Server): Promise<void> {
    if (config.redisUrl) {
      try {
        this.redisPub = new Redis(config.redisUrl);
        this.redisSub = this.redisPub.duplicate();
        server.adapter(createAdapter(this.redisPub, this.redisSub));
        this.logger.log('Socket.IO Redis adapter enabled for multi-instance presence');
      } catch (error) {
        this.logger.warn(`Redis socket adapter unavailable: ${(error as Error).message}`);
      }
    }
    const map = await this.store.get('maps', 'main');
    if (map) {
      const mapData = map as unknown as { width: number; height: number };
      this.mapWidth = mapData.width;
      this.mapHeight = mapData.height;
    }
    server.use(async (socket, next) => {
      try {
        const token = String(socket.handshake.auth?.token ?? '');
        if (!token) return next(new Error('Sign in to join campus multiplayer.'));
        const payload = jwt.verify(token, config.jwtAccessSecret) as jwt.JwtPayload;
        if (payload.type !== 'access' || !payload.sub) return next(new Error('Invalid session.'));
        const user = await this.store.get('users', String(payload.sub));
        if (!user || user.banned) return next(new Error('Account unavailable.'));
        const profile = await this.store.findOne('profiles', { userId: user.id });
        if (!profile) return next(new Error('Create your character before joining campus.'));
        socket.data.user = {
          userId: user.id,
          displayName: user.displayName,
          mode: (profile as unknown as PlayerProfile).mode,
          avatar: (profile as unknown as PlayerProfile).avatar,
        } satisfies SocketUser;
        next();
      } catch {
        next(new Error('Session expired. Sign in again.'));
      }
    });
  }

  async handleConnection(socket: Socket): Promise<void> {
    const user = socket.data.user as SocketUser | undefined;
    if (!user) {
      socket.disconnect(true);
      return;
    }
    const profile = await this.store.findOne('profiles', { userId: user.userId });
    const spawn = { x: 1180, y: 1310 };
    if (profile) {
      const p = profile as unknown as PlayerProfile;
      spawn.x = 1180;
      spawn.y = 1310;
      void p;
    }
    const player: PresencePlayer = {
      socketId: socket.id,
      userId: user.userId,
      displayName: user.displayName,
      x: spawn.x,
      y: spawn.y,
      mode: user.mode,
      avatar: user.avatar,
      updatedAt: Date.now(),
    };
    this.presence.add(player);
    socket.join('campus');
    socket.emit('presence:init', this.presence.list().filter((entry) => entry.socketId !== socket.id));
    socket.to('campus').emit('presence:join', player);
    const history = (await this.store.list('chat_messages')) as unknown as ChatMessage[];
    socket.emit(
      'chat:history',
      history.sort((a, b) => a.createdAt.localeCompare(b.createdAt)).slice(-40),
    );
    socket.emit('session:ready', { online: this.presence.count() });
    await this.analytics.track('socket_connected', user.userId, {});
  }

  handleDisconnect(socket: Socket): void {
    const removed = this.presence.remove(socket.id);
    if (removed) {
      socket.to('campus').emit('presence:leave', { socketId: socket.id, userId: removed.userId });
    }
  }

  @SubscribeMessage('position')
  onPosition(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: { x: number; y: number; emote?: string },
  ): { ok: boolean } {
    if (typeof body?.x !== 'number' || typeof body?.y !== 'number') return { ok: false };
    const x = Math.max(20, Math.min(this.mapWidth - 20, Math.round(body.x)));
    const y = Math.max(20, Math.min(this.mapHeight - 20, Math.round(body.y)));
    const updated = this.presence.update(socket.id, {
      x,
      y,
      ...(body.emote ? { emote: String(body.emote).slice(0, 12) } : {}),
    });
    if (updated) {
      socket.to('campus').emit('presence:update', updated);
    }
    return { ok: true };
  }

  @SubscribeMessage('emote')
  onEmote(@ConnectedSocket() socket: Socket, @MessageBody() body: { emote: string }): { ok: boolean } {
    const allowed = ['wave', 'clap', 'heart', 'laugh', 'book', 'run'];
    if (!allowed.includes(body?.emote)) return { ok: false };
    const updated = this.presence.update(socket.id, { emote: body.emote });
    if (!updated) return { ok: false };
    this.server.to('campus').emit('presence:emote', { socketId: socket.id, userId: updated.userId, emote: body.emote });
    return { ok: true };
  }

  @SubscribeMessage('chat:typing')
  onTyping(@ConnectedSocket() socket: Socket): void {
    const user = socket.data.user as SocketUser;
    socket.to('campus').emit('chat:typing', { userId: user.userId, displayName: user.displayName });
  }

  @SubscribeMessage('chat:send')
  async onChat(
    @ConnectedSocket() socket: Socket,
    @MessageBody() body: { text: string },
  ): Promise<{ ok: boolean; filtered?: boolean; error?: string }> {
    const user = socket.data.user as SocketUser;
    const rate = await this.cache.rateLimit(`chat:${user.userId}`, 1, 2);
    if (!rate.allowed) throw new WsException('Slow down — one message every 2 seconds.');
    const { text, filtered } = sanitizeChat(String(body?.text ?? ''));
    if (text.length < 1) return { ok: false, error: 'Message is empty.' };
    if (text.length > 280) return { ok: false, error: 'Message too long.' };
    const message: ChatMessage = {
      id: crypto.randomUUID(),
      userId: user.userId,
      displayName: user.displayName,
      text,
      createdAt: new Date().toISOString(),
      channel: 'campus',
      filtered,
    };
    await this.store.insert('chat_messages', message);
    this.server.to('campus').emit('chat:message', message);
    const profileRecord = await this.store.findOne('profiles', { userId: user.userId });
    if (profileRecord) {
      const profile = profileRecord as unknown as PlayerProfile;
      profile.counters.chatsSent += 1;
      this.gamification.progress(profile, 'chats', 1);
      this.gamification.addXp(profile, 2);
      profile.updatedAt = new Date().toISOString();
      await this.store.update('profiles', profile.id, profile);
    }
    await this.analytics.track('chat_sent', user.userId, { meta: { filtered } });
    return { ok: true, filtered };
  }
}
