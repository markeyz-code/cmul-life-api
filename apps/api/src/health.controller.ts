import { Controller, Get } from '@nestjs/common';
import { Public } from './common/decorators/public.decorator';
import { StoreService } from './store/store.service';
import { CacheService } from './cache/cache.service';

@Controller()
export class HealthController {
  constructor(
    private readonly store: StoreService,
    private readonly cache: CacheService,
  ) {}

  @Public()
  @Get('health')
  async health() {
    const [questions, scenarios, locations] = await Promise.all([
      this.store.count('quiz'),
      this.store.count('scenarios'),
      this.store.count('maps'),
    ]);
    return {
      status: 'ok',
      service: 'cmul-life-api',
      version: '1.0.0',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      storage: this.store.driver,
      content: { questions, scenarios, maps: locations },
      redis: Boolean(process.env.REDIS_URL),
      disclaimer:
        'Unofficial educational game. Not medical advice. In an emergency go to the nearest emergency unit.',
    };
  }

  @Public()
  @Get('meta')
  meta() {
    return {
      name: 'CMUL Life',
      apiVersion: '1',
      sampleData: true,
      unofficial: true,
      features: ['map', 'multiplayer', 'student', 'patient', 'visitor', 'practitioner', 'admin'],
    };
  }
}
