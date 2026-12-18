import { Controller, Get, Param, Post } from '@nestjs/common';
import { GamificationService } from './gamification.service';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { StoreService } from '../store/store.service';
import type { PlayerProfile } from '@cmul/shared';

@Controller('gamification')
export class GamificationController {
  constructor(
    private readonly gamification: GamificationService,
    private readonly store: StoreService,
  ) {}

  @Get()
  async summary(@CurrentUser() user: AuthUser) {
    const profileRecord = await this.store.findOne('profiles', { userId: user.id });
    const profile = (profileRecord as unknown as PlayerProfile) ?? null;
    return {
      quests: profile?.quests ?? { date: '', weekKey: '', items: [] },
      badges: this.gamification.badgeCatalog(profile),
      streak: profile?.streakCount ?? 0,
      weeklyXp: profile?.weeklyXp ?? 0,
      xp: profile?.xp ?? 0,
      level: profile?.level ?? 1,
    };
  }

  @Post('quests/:id/claim')
  async claim(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.gamification.claimQuest(user.id, id);
  }
}
