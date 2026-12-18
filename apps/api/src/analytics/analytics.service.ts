import { Injectable } from '@nestjs/common';
import * as crypto from 'node:crypto';
import { StoreService } from '../store/store.service';
import type { AnalyticsEvent } from '../store/records';

@Injectable()
export class AnalyticsService {
  constructor(private readonly store: StoreService) {}

  async track(
    event: string,
    userId: string | null,
    payload: Omit<Partial<AnalyticsEvent>, 'id' | 'event' | 'userId' | 'createdAt'> = {},
  ): Promise<void> {
    const record: AnalyticsEvent = {
      id: crypto.randomUUID(),
      userId,
      event,
      createdAt: new Date().toISOString(),
      ...payload,
    };
    try {
      await this.store.insert('analytics', record);
    } catch {
      /* analytics must never break gameplay */
    }
  }
}
