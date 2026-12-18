import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'node:crypto';
import {
  BADGES,
  DAILY_QUEST_TEMPLATES,
  WEEKLY_QUEST_TEMPLATES,
  awardXp,
  streakAfterActivity,
  type PlayerProfile,
  type QuestItem,
} from '@cmul/shared';
import { StoreService } from '../store/store.service';
import { AnalyticsService } from '../analytics/analytics.service';

const METRIC_TO_COUNTER: Record<string, keyof PlayerProfile['counters']> = {
  lectures: 'lecturesAttended',
  quizzes: 'quizzesTaken',
  questions: 'questionsAnswered',
  correct: 'correctAnswers',
  journeys: 'journeysCompleted',
  shifts: 'shiftsCompleted',
  study: 'studySessions',
  chats: 'chatsSent',
};

function dayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

function weekKey(date = new Date()): string {
  const copy = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = copy.getUTCDay() || 7;
  copy.setUTCDate(copy.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(copy.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((copy.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${copy.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

function seededIndexes(seed: string, count: number, total: number): number[] {
  const selected = new Set<number>();
  let salt = 0;
  while (selected.size < Math.min(count, total)) {
    const digest = crypto.createHash('sha256').update(`${seed}:${salt++}`).digest();
    selected.add(digest.readUInt32BE(0) % total);
  }
  return [...selected];
}

@Injectable()
export class GamificationService {
  constructor(
    private readonly store: StoreService,
    private readonly analytics: AnalyticsService,
  ) {}

  ensureQuests(profile: PlayerProfile): PlayerProfile {
    const today = dayKey();
    const thisWeek = weekKey();
    if (!profile.quests) profile.quests = { date: '', weekKey: '', items: [] };
    if (profile.quests.weekKey !== thisWeek) {
      profile.weeklyXp = 0;
      profile.quests.weekKey = thisWeek;
      profile.quests.items = profile.quests.items.filter((item) => item.kind === 'daily');
      const picks = seededIndexes(`${profile.userId}:${thisWeek}:weekly`, 2, WEEKLY_QUEST_TEMPLATES.length);
      for (const index of picks) {
        const template = WEEKLY_QUEST_TEMPLATES[index];
        profile.quests.items.push({
          id: `weekly-${template.metric}-${thisWeek}`,
          title: template.title,
          description: template.description,
          target: template.target,
          progress: 0,
          xp: template.xp,
          claimed: false,
          kind: 'weekly',
        });
      }
    }
    if (profile.quests.date !== today) {
      profile.quests.date = today;
      profile.quests.items = profile.quests.items.filter((item) => item.kind === 'weekly');
      const picks = seededIndexes(`${profile.userId}:${today}:daily`, 3, DAILY_QUEST_TEMPLATES.length);
      for (const index of picks) {
        const template = DAILY_QUEST_TEMPLATES[index];
        profile.quests.items.push({
          id: `daily-${template.metric}-${today}`,
          title: template.title,
          description: template.description,
          target: template.target,
          progress: 0,
          xp: template.xp,
          claimed: false,
          kind: 'daily',
        });
      }
    }
    return profile;
  }

  progress(profile: PlayerProfile, metric: string, amount = 1): void {
    this.ensureQuests(profile);
    for (const quest of profile.quests.items) {
      if (quest.claimed) continue;
      const mapped =
        (quest.kind === 'daily' && DAILY_QUEST_TEMPLATES.find((t) => t.title === quest.title)?.metric) ||
        (quest.kind === 'weekly' && WEEKLY_QUEST_TEMPLATES.find((t) => t.title === quest.title)?.metric);
      if (mapped === metric) quest.progress = Math.min(quest.target, quest.progress + amount);
    }
    const counter = METRIC_TO_COUNTER[metric];
    if (counter) profile.counters[counter] = (profile.counters[counter] ?? 0) + amount;
  }

  addXp(profile: PlayerProfile, amount: number): { xp: number; levelledUp: boolean } {
    const result = awardXp(profile.xp, amount);
    profile.xp = result.xp;
    profile.level = result.level;
    profile.weeklyXp += Math.max(0, Math.round(amount));
    this.progress(profile, 'xp', Math.max(0, Math.round(amount)));
    if (result.levelledUp) {
      profile.cosmetics.owned = Array.from(
        new Set([
          ...profile.cosmetics.owned,
          ...(profile.level >= 10 ? ['level-10-frame'] : []),
          ...(profile.level >= 5 ? ['fit-indigo'] : []),
          ...(profile.level >= 2 ? ['fit-terracotta'] : []),
        ]),
      );
    }
    return { xp: profile.xp, levelledUp: result.levelledUp };
  }

  touchStreak(profile: PlayerProfile): boolean {
    const { count, isNew } = streakAfterActivity(profile.lastActiveDate, profile.streakCount);
    profile.streakCount = count;
    profile.lastActiveDate = dayKey();
    if (isNew) {
      this.addXp(profile, 10);
      return true;
    }
    return false;
  }

  evaluateBadges(
    profile: PlayerProfile,
    extra?: { perfectQuiz?: boolean; completedShift?: boolean; bestJourneyScore?: number },
  ): string[] {
    const owned = new Set(profile.badges.map((badge) => badge.id));
    const awarded: string[] = [];
    const give = (id: string) => {
      if (!owned.has(id)) {
        owned.add(id);
        profile.badges.push({ id, awardedAt: new Date().toISOString() });
        awarded.push(id);
      }
    };
    if (profile.counters.journeysCompleted >= 1) give('first-step');
    if (profile.counters.correctAnswers >= 1) give('road-scholar');
    if (extra?.perfectQuiz || profile.counters.perfectQuizzes >= 1) give('sharp-shooter');
    if (profile.counters.lecturesAttended >= 10) give('steady-attender');
    if (profile.streakCount >= 3) give('campus-regular');
    if ((extra?.bestJourneyScore ?? profile.counters.bestJourneyScore) >= 900) give('navigator');
    if (extra?.completedShift || profile.counters.shiftsCompleted >= 1) give('handover-hero');
    if (profile.counters.chatsSent >= 10) give('social-butterfly');
    if (profile.counters.studySessions >= 15) give('study-machine');
    if (profile.level >= 10) give('level-10');
    if (profile.student?.graduated) give('graduation');
    if (awarded.length) this.addXp(profile, awarded.length * 15);
    return awarded;
  }

  async claimQuest(
    userId: string,
    questId: string,
  ): Promise<{ profile: PlayerProfile; claimed: QuestItem; badges: string[] }> {
    const profileRecord = await this.store.findOne('profiles', { userId });
    if (!profileRecord) throw new NotFoundException('Create your character first.');
    const profile = profileRecord as unknown as PlayerProfile;
    this.ensureQuests(profile);
    const quest = profile.quests.items.find((item) => item.id === questId);
    if (!quest) throw new NotFoundException('Quest not found.');
    if (quest.claimed) throw new BadRequestException('Quest reward already claimed.');
    if (quest.progress < quest.target) throw new BadRequestException('Quest is not complete yet.');
    quest.claimed = true;
    this.addXp(profile, quest.xp);
    const badges = this.evaluateBadges(profile);
    profile.updatedAt = new Date().toISOString();
    await this.store.update('profiles', profile.id, profile);
    await this.analytics.track('quest_claimed', userId, { meta: { questId, xp: quest.xp } });
    return { profile, claimed: quest, badges };
  }

  badgeCatalog(profile: PlayerProfile | null) {
    const owned = new Map(profile?.badges.map((badge) => [badge.id, badge.awardedAt]) ?? []);
    return BADGES.map((badge) => ({
      ...badge,
      earned: owned.has(badge.id),
      awardedAt: owned.get(badge.id) ?? null,
    }));
  }
}
