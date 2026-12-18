import { Injectable } from '@nestjs/common';
import type { WorldEvent, WorldState } from '@cmul/shared';
import { StoreService } from '../store/store.service';

const ROTATION_MS = 20 * 60_000;

@Injectable()
export class WorldService {
  constructor(private readonly store: StoreService) {}

  async current(): Promise<WorldState> {
    const events = (await this.store.list('world_events')) as unknown as WorldEvent[];
    if (!events.length) {
      const fallback: WorldEvent = {
        id: 'world-clear',
        kind: 'rain',
        title: 'Clear campus',
        description: 'No special campus event is active.',
        effectNote: 'Normal conditions.',
        icon: 'sun',
        accent: '#D7FF3F',
        sampleData: true,
      };
      events.push(fallback);
    }
    const bucket = Math.floor(Date.now() / ROTATION_MS);
    const event = events[bucket % events.length];
    const startedAt = new Date(bucket * ROTATION_MS);
    const endsAt = new Date(startedAt.getTime() + ROTATION_MS);
    return {
      event,
      startedAt: startedAt.toISOString(),
      endsAt: endsAt.toISOString(),
      nextRotationAt: endsAt.toISOString(),
      effects: {
        navigationMinutes: event.kind === 'transport-delay' ? 10 : event.kind === 'rain' ? 4 : 0,
        queueMinutes: event.kind === 'long-queues' ? 12 : 0,
        movementMultiplier: event.kind === 'rain' ? 0.86 : 1,
        workBlocked: event.kind === 'strike-notice',
        quizBonusXp: event.kind === 'surprise-quiz' ? 10 : 0,
        shiftBonusXp: event.kind === 'ward-emergency' ? 20 : 0,
        darkOverlay: event.kind === 'power-outage',
      },
    };
  }
}
