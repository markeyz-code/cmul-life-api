import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';
import { config } from '../config';

interface MemoryEntry {
  value: string;
  expiresAt: number;
}

@Injectable()
export class CacheService implements OnModuleDestroy {
  private readonly logger = new Logger(CacheService.name);
  private redis: Redis | null = null;
  private memory = new Map<string, MemoryEntry>();

  constructor() {
    if (config.redisUrl) {
      try {
        this.redis = new Redis(config.redisUrl, { maxRetriesPerRequest: 1, lazyConnect: false });
        this.redis.on('error', (error) => this.logger.warn(`Redis error: ${error.message}`));
        this.logger.log('Redis cache connected');
      } catch (error) {
        this.logger.warn(`Redis unavailable, using in-process cache: ${(error as Error).message}`);
      }
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis?.quit();
  }

  async get(key: string): Promise<string | null> {
    if (this.redis) {
      try {
        return await this.redis.get(key);
      } catch {
        /* fall through to memory */
      }
    }
    const entry = this.memory.get(key);
    if (!entry) return null;
    if (entry.expiresAt < Date.now()) {
      this.memory.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key: string, value: string, ttlSeconds: number): Promise<void> {
    if (this.redis) {
      try {
        await this.redis.set(key, value, 'EX', ttlSeconds);
        return;
      } catch {
        /* fall through */
      }
    }
    this.memory.set(key, { value, expiresAt: Date.now() + ttlSeconds * 1000 });
  }

  async increment(key: string, ttlSeconds: number): Promise<number> {
    if (this.redis) {
      try {
        const value = await this.redis.incr(key);
        if (value === 1) await this.redis.expire(key, ttlSeconds);
        return value;
      } catch {
        /* fall through */
      }
    }
    const entry = this.memory.get(key);
    if (!entry || entry.expiresAt < Date.now()) {
      this.memory.set(key, { value: '1', expiresAt: Date.now() + ttlSeconds * 1000 });
      return 1;
    }
    const next = Number(entry.value) + 1;
    entry.value = String(next);
    return next;
  }

  async del(key: string): Promise<void> {
    if (this.redis) {
      try {
        await this.redis.del(key);
      } catch {
        /* ignore */
      }
    }
    this.memory.delete(key);
  }

  async rateLimit(key: string, limit: number, windowSeconds: number): Promise<{ allowed: boolean; remaining: number }> {
    const count = await this.increment(key, windowSeconds);
    return { allowed: count <= limit, remaining: Math.max(0, limit - count) };
  }
}
