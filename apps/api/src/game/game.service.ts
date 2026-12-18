import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'node:crypto';
import {
  DEFAULT_AVATAR,
  GAME_MINUTES_PER_REAL_SECOND,
  advanceClock,
  clamp,
  levelForXp,
  type AvatarConfig,
  type AmbientNpc,
  type MapData,
  type PlayerProfile,
  type PublicProfileSummary,
} from '@cmul/shared';
import { StoreService } from '../store/store.service';
import { CacheService } from '../cache/cache.service';
import { GamificationService } from '../gamification/gamification.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { WorldService } from '../content/world.service';
import { CreateCharacterDto, GameActionDto, phaseForLevel } from './game.dto';

interface ActionRule {
  cost: number;
  minutes: number;
  xp: number;
  metric?: string;
  effects: Partial<PlayerProfile['needs']> & Partial<PlayerProfile['vitals']>;
  message: string;
  money?: number;
}

const ACTION_RULES: Record<GameActionDto['type'], ActionRule> = {
  eat: {
    cost: 350,
    minutes: 25,
    xp: 6,
    metric: 'meals',
    effects: { hunger: 36, energy: 8, fun: 4 },
    message: 'Hot jollof, plantain and a cold drink. Hunger sorted.',
  },
  rest: {
    cost: 0,
    minutes: 100,
    xp: 8,
    metric: 'rests',
    effects: { energy: 44, stress: -16, health: 2 },
    message: 'You rest properly. Your body sends a small thank-you note.',
  },
  shower: {
    cost: 100,
    minutes: 20,
    xp: 4,
    effects: { hygiene: 46, stress: -5, energy: -2 },
    message: 'Clean body, clearer head. Hygiene is part of the job.',
  },
  toilet: {
    cost: 0,
    minutes: 10,
    xp: 2,
    effects: { bladder: 64, stress: -3 },
    message: 'Bladder emptied. Do not make a habit of holding it.',
  },
  fun: {
    cost: 250,
    minutes: 45,
    xp: 6,
    effects: { fun: 35, social: 16, stress: -12 },
    message: 'You link up, laugh and remember that life exists outside the timetable.',
  },
  study: {
    cost: 0,
    minutes: 60,
    xp: 12,
    metric: 'study',
    effects: { knowledge: 5, stress: 4, energy: -10, fun: -3 },
    message: 'Focused study session logged. Active recall beats highlighting.',
  },
  transport: {
    cost: 300,
    minutes: 20,
    xp: 2,
    effects: { energy: 3, stress: -2 },
    message: 'You buy a fictional keke fare. This is a budgeting choice, not real transport — no real ticket is issued.',
  },
  work: {
    cost: 0,
    minutes: 90,
    xp: 8,
    effects: { energy: -18, stress: 6 },
    money: 900,
    message: 'Side hustle complete. The Game Naira is fictional, but the budgeting lesson is real.',
  },
};

const INITIAL_NEEDS = { hunger: 82, energy: 84, hygiene: 78, bladder: 74, fun: 72, social: 68 };

@Injectable()
export class GameService {
  constructor(
    private readonly store: StoreService,
    private readonly cache: CacheService,
    private readonly gamification: GamificationService,
    private readonly analytics: AnalyticsService,
    private readonly world: WorldService,
  ) {}

  async createCharacter(userId: string, dto: CreateCharacterDto): Promise<PlayerProfile> {
    const existing = await this.store.findOne('profiles', { userId });
    if (existing) throw new ConflictException('This account already has a character.');
    const user = await this.store.get('users', userId);
    if (!user) throw new NotFoundException('Account not found');
    if (!dto.displayName.trim()) throw new BadRequestException('Character name is required.');
    if (dto.mode === 'student' && !dto.studentLevel) {
      throw new BadRequestException('Choose your current MBBS level.');
    }
    if (dto.mode === 'practitioner' && (!dto.practitionerRole || !dto.department)) {
      throw new BadRequestException('Choose your practitioner role and department.');
    }
    if (dto.mode === 'patient' && !dto.complaint?.trim()) {
      throw new BadRequestException('Tell us what brings you to LUTH in this fictional scenario.');
    }
    if (dto.mode === 'visitor' && (!dto.visitingWard || !dto.relationship)) {
      throw new BadRequestException('Choose who you are visiting and your relationship.');
    }
    const now = new Date().toISOString();
    const modeStartMoney = { student: 4500, patient: 8000, visitor: 6000, practitioner: 10000 }[dto.mode];
    const avatar: AvatarConfig = {
      skin: dto.avatar?.skin || DEFAULT_AVATAR.skin,
      outfit: dto.avatar?.outfit || DEFAULT_AVATAR.outfit,
      accessory: dto.avatar?.accessory || DEFAULT_AVATAR.accessory,
      hair: dto.avatar?.hair || DEFAULT_AVATAR.hair,
      hairColor: dto.avatar?.hairColor?.slice(0, 20) || DEFAULT_AVATAR.hairColor,
      facialHair: (dto.avatar?.facialHair?.slice(0, 20) as AvatarConfig['facialHair']) || DEFAULT_AVATAR.facialHair,
      pattern: (dto.avatar?.pattern?.slice(0, 20) as AvatarConfig['pattern']) || DEFAULT_AVATAR.pattern,
    };
    const profile: PlayerProfile = {
      id: crypto.randomUUID(),
      userId,
      mode: dto.mode,
      displayName: dto.displayName.trim(),
      avatar,
      needs: { ...INITIAL_NEEDS },
      vitals: {
        stress: dto.mode === 'patient' ? 38 : dto.mode === 'practitioner' ? 24 : 20,
        health: dto.mode === 'patient' ? 72 : 94,
        patience: dto.mode === 'patient' ? 65 : dto.mode === 'visitor' ? 76 : 86,
        knowledge: dto.mode === 'student' ? Math.max(2, Math.floor((dto.studentLevel ?? 100) / 200)) : 5,
      },
      clock: { day: 1, weekday: 0, hour: 8, minute: 0, semesterWeek: 1, season: 'Orientation Week' },
      money: modeStartMoney,
      xp: 0,
      level: 1,
      weeklyXp: 0,
      streakCount: 0,
      lastActiveDate: '',
      badges: [],
      quests: { date: '', weekKey: '', items: [] },
      courseMastery: [],
      reviewQueue: [],
      counters: {
        lecturesAttended: 0,
        quizzesTaken: 0,
        questionsAnswered: 0,
        correctAnswers: 0,
        journeysCompleted: 0,
        shiftsCompleted: 0,
        studySessions: 0,
        chatsSent: 0,
        perfectQuizzes: 0,
        bestJourneyScore: 0,
      },
      journeyHistory: [],
      examResults: [],
      activeJourneyRunId: null,
      settings: { lowBandwidth: false, sound: true, reduceMotion: false },
      cosmetics: {
        owned: ['fit-forest', 'fit-lime', 'accessory-lanyard', 'accessory-glasses'],
      },
      blockedUserIds: [],
      lastTickAt: now,
      createdAt: now,
      updatedAt: now,
    };
    if (dto.mode === 'student') {
      profile.student = {
        program: 'MBBS',
        level: dto.studentLevel!,
        phase: phaseForLevel(dto.studentLevel!),
        postings: clinicalPostingsFor(dto.studentLevel!),
        attendance: [],
        semester: 1,
        graduated: false,
        promotionHistory: [],
        lastPromotionAt: now,
      };
    }
    if (dto.mode === 'practitioner') {
      profile.practitioner = {
        role: dto.practitionerRole!,
        department: dto.department!,
        callShift: 'Sample rota — verify official department rota',
      };
    }
    if (dto.mode === 'patient') {
      profile.patient = { complaint: dto.complaint!.trim(), isEmergency: Boolean(dto.isEmergency) };
    }
    if (dto.mode === 'visitor') {
      profile.visitor = { visitingWard: dto.visitingWard!, relationship: dto.relationship! };
    }
    this.gamification.ensureQuests(profile);
    this.gamification.touchStreak(profile);
    await this.store.insert('profiles', profile);
    await this.analytics.track('character_created', userId, { mode: dto.mode });
    return this.getProfile(userId);
  }

  async getProfile(userId: string): Promise<PlayerProfile> {
    const record = await this.store.findOne('profiles', { userId });
    if (!record) throw new NotFoundException('Create your character to start playing.');
    const profile = record as unknown as PlayerProfile;
    return this.hydrate(profile);
  }

  async getProfileOrNull(userId: string): Promise<PlayerProfile | null> {
    const record = await this.store.findOne('profiles', { userId });
    return record ? this.hydrate(record as unknown as PlayerProfile, true) : null;
  }

  /**
   * Advances compressed time and needs based on elapsed real time. Capped so a long
   * absence does not instantly zero every need. Runs once per profile request.
   */
  private async hydrate(profile: PlayerProfile, light = false): Promise<PlayerProfile> {
    const now = Date.now();
    const last = profile.lastTickAt ? new Date(profile.lastTickAt).getTime() : now;
    const elapsedSeconds = Math.max(0, Math.min(1800, (now - last) / 1000));
    let changed = false;
    if (elapsedSeconds >= 2) {
      const gameMinutes = elapsedSeconds * GAME_MINUTES_PER_REAL_SECOND;
      profile.clock = advanceClock(profile.clock, gameMinutes);
      profile.needs.hunger = clamp(profile.needs.hunger - elapsedSeconds * 0.018);
      profile.needs.energy = clamp(profile.needs.energy - elapsedSeconds * 0.011);
      profile.needs.hygiene = clamp(profile.needs.hygiene - elapsedSeconds * 0.007);
      profile.needs.bladder = clamp(profile.needs.bladder - elapsedSeconds * 0.02);
      profile.needs.fun = clamp(profile.needs.fun - elapsedSeconds * 0.006);
      profile.needs.social = clamp(profile.needs.social - elapsedSeconds * 0.004);
      profile.vitals.stress = clamp(profile.vitals.stress + elapsedSeconds * 0.003);
      if (profile.mode === 'patient' || profile.mode === 'visitor') {
        profile.vitals.patience = clamp(profile.vitals.patience - elapsedSeconds * 0.005);
      }
      if (profile.needs.hunger <= 0 || profile.vitals.stress >= 100) {
        profile.vitals.health = clamp(profile.vitals.health - elapsedSeconds * 0.012);
      }
      if (profile.vitals.stress >= 80) {
        profile.vitals.knowledge = clamp(profile.vitals.knowledge - elapsedSeconds * 0.002);
      }
      profile.lastTickAt = new Date(now).toISOString();
      changed = true;
    }
    profile.quests = this.gamification.ensureQuests(profile).quests;
    if (profile.lastActiveDate !== new Date().toISOString().slice(0, 10)) {
      this.gamification.touchStreak(profile);
      changed = true;
    }
    if (changed && !light) {
      profile.updatedAt = new Date().toISOString();
      await this.store.update('profiles', profile.id, profile);
    }
    return profile;
  }

  async action(userId: string, dto: GameActionDto) {
    const profile = await this.getProfile(userId);
    if (!profile.mode) throw new BadRequestException('Invalid profile');
    if (profile.lastActionAt && Date.now() - new Date(profile.lastActionAt).getTime() < 900) {
      throw new BadRequestException('Slow down — one action at a time.');
    }
    const map = await this.getMap();
    const zone = map.locations.find((location) => location.id === dto.zoneId);
    if (!zone) throw new BadRequestException('Unknown map location.');
    if (zone.unlockLevel > profile.level) {
      throw new BadRequestException(`${zone.name} unlocks at level ${zone.unlockLevel}. Keep playing to open it.`);
    }
    const world = await this.world.current();
    if (world.effects.workBlocked && dto.type === 'work') {
      throw new BadRequestException(`${world.event.title}: side-hustle work is paused until the event rotates.`);
    }
    const allowed = zone.actions ?? [];
    if (!allowed.includes(dto.type)) {
      throw new BadRequestException(`You cannot "${dto.type}" at ${zone.name}. Follow the map to the right place.`);
    }
    const rule = ACTION_RULES[dto.type];
    if (profile.money < rule.cost) {
      throw new BadRequestException('Not enough Game Naira. Try a side hustle at the market or main gate.');
    }
    if (dto.type === 'work') {
      const rate = await this.cache.rateLimit(`work:${userId}`, 1, 100);
      if (!rate.allowed) throw new BadRequestException('You already worked a hustle recently. Pace yourself.');
    }
    const now = new Date().toISOString();
    profile.money = Math.round(profile.money - rule.cost + (rule.money ?? 0));
    for (const [key, value] of Object.entries(rule.effects)) {
      if (key === 'money') continue;
      if (key in profile.needs) {
        const needKey = key as keyof PlayerProfile['needs'];
        profile.needs[needKey] = clamp(profile.needs[needKey] + Number(value));
      } else if (key in profile.vitals) {
        const vitalKey = key as keyof PlayerProfile['vitals'];
        profile.vitals[vitalKey] = clamp(profile.vitals[vitalKey] + Number(value));
      }
    }
    profile.clock = advanceClock(profile.clock, rule.minutes);
    profile.lastActionAt = now;
    const { levelledUp } = this.gamification.addXp(profile, rule.xp);
    if (rule.metric) this.gamification.progress(profile, rule.metric, 1);
      const badges = this.gamification.evaluateBadges(profile, {});
    profile.updatedAt = now;
    await this.store.update('profiles', profile.id, profile);
    await this.analytics.track('game_action', userId, { meta: { action: dto.type, zoneId: dto.zoneId } });
    return {
      profile,
      message: rule.message,
      xp: rule.xp,
      levelledUp,
      badges,
      world: { title: world.event.title, effectNote: world.event.effectNote },
      safety:
        dto.type === 'rest'
          ? 'Rest and recovery are part of safe practice. Persistent exhaustion should be discussed with a health professional.'
          : undefined,
    };
  }

  async updateSettings(userId: string, patch: Partial<PlayerProfile['settings']>) {
    const profile = await this.getProfile(userId);
    profile.settings = { ...profile.settings, ...patch };
    profile.updatedAt = new Date().toISOString();
    await this.store.update('profiles', profile.id, profile);
    return profile;
  }

  async updateAvatar(userId: string, avatar: AvatarConfig) {
    const profile = await this.getProfile(userId);
    const safe: AvatarConfig = {
      skin: avatar.skin.slice(0, 20),
      outfit: avatar.outfit.slice(0, 20),
      accessory: avatar.accessory.slice(0, 30),
      hair: avatar.hair.slice(0, 30),
      hairColor: avatar.hairColor?.slice(0, 20),
      facialHair: avatar.facialHair,
      pattern: avatar.pattern,
    };
    profile.avatar = safe;
    profile.updatedAt = new Date().toISOString();
    await this.store.update('profiles', profile.id, profile);
    return profile;
  }

  async getMap(): Promise<MapData> {
    const map = await this.store.get('maps', 'main');
    if (!map) throw new NotFoundException('Map content is not available.');
    return map as unknown as MapData;
  }

  async leaderboard(period: 'all' | 'weekly', limit = 25, currentUserId?: string) {
    const profiles = (await this.store.list('profiles')) as unknown as PlayerProfile[];
    const sorted = [...profiles].sort((a, b) =>
      period === 'weekly' ? b.weeklyXp - a.weeklyXp : b.xp - a.xp,
    );
    return sorted.slice(0, 50).map((profile, index) => ({
      rank: index + 1,
      userId: profile.userId,
      displayName: profile.displayName,
      level: levelForXp(profile.xp),
      xp: profile.xp,
      weeklyXp: profile.weeklyXp,
      mode: profile.mode,
      avatar: profile.avatar,
      isCurrentUser: profile.userId === currentUserId,
      isSeed: profile.isSeed,
    }));
  }

  async publicProfile(userId: string): Promise<PublicProfileSummary | null> {
    const profileRecord = await this.store.findOne('profiles', { userId });
    const profile = profileRecord as unknown as PlayerProfile | null;
    if (!profile) return null;
    return {
      userId: profile.userId,
      displayName: profile.displayName,
      mode: profile.mode,
      level: levelForXp(profile.xp),
      xp: profile.xp,
      weeklyXp: profile.weeklyXp,
      avatar: profile.avatar,
      isSeed: profile.isSeed,
    };
  }

  async talkToNpc(userId: string, npcId: string, topicId: string) {
    const npc = (await this.store.get('npcs', npcId)) as unknown as AmbientNpc | null;
    if (!npc) throw new NotFoundException('That character is not in the scene.');
    const topic = npc.topics.find((item) => item.id === topicId);
    if (!topic) throw new NotFoundException('That conversation topic is not available.');
    const rate = await this.cache.rateLimit(`npc-talk:${userId}`, 1, 1);
    if (!rate.allowed) throw new BadRequestException('Give the conversation a moment.');
    const profile = await this.getProfile(userId);
    const key = `npc-topic:${userId}:${npcId}:${topicId}`;
    const seen = await this.cache.get(key);
    let xpAwarded = 0;
    if (!seen) {
      await this.cache.set(key, '1', 86_400);
      xpAwarded = Math.min(8, Math.max(0, topic.xp || 0));
      this.gamification.addXp(profile, xpAwarded);
      this.gamification.progress(profile, 'conversations', 1);
      this.gamification.evaluateBadges(profile, {});
      profile.updatedAt = new Date().toISOString();
      await this.store.update('profiles', profile.id, profile);
    }
    await this.analytics.track('npc_talk', userId, {
      meta: { npcId, topicId, firstTime: !seen, xpAwarded, scene: npc.scene },
    });
    return {
      npcId,
      npcName: npc.name,
      role: npc.role,
      topicId,
      response: topic.response,
      xpAwarded,
      firstTime: !seen,
      profile,
    };
  }

  async weeklyAllowance(userId: string) {
    const profile = await this.getProfile(userId);
    if (profile.mode !== 'student') throw new BadRequestException('Allowance is a student-mode budget action.');
    const week = profile.clock.semesterWeek;
    if (profile.allowanceWeek === week) {
      throw new BadRequestException('This week’s allowance has already been claimed. Budget it well.');
    }
    profile.allowanceWeek = week;
    profile.money += 2200;
    profile.clock = advanceClock(profile.clock, 20);
    this.gamification.addXp(profile, 8);
    profile.updatedAt = new Date().toISOString();
    await this.store.update('profiles', profile.id, profile);
    await this.analytics.track('allowance_claimed', userId, { meta: { week } });
    return {
      profile,
      amount: 2200,
      note: 'Fictional weekly allowance added. This is Game Naira only; never send real money for in-game items.',
    };
  }

  async payRent(userId: string) {
    const profile = await this.getProfile(userId);
    if (profile.mode !== 'student') throw new BadRequestException('Rent is a student-mode budget action.');
    const semester = Math.ceil(profile.clock.semesterWeek / 12);
    if (profile.rentPaidSemester === semester) throw new BadRequestException('Rent already paid for this semester.');
    const rent = 3200;
    if (profile.money < rent) throw new BadRequestException('Not enough Game Naira for rent. Try a side hustle or allowance.');
    profile.money -= rent;
    profile.rentPaidSemester = semester;
    profile.vitals.stress = clamp(profile.vitals.stress - 8);
    this.gamification.addXp(profile, 10);
    profile.updatedAt = new Date().toISOString();
    await this.store.update('profiles', profile.id, profile);
    return { profile, rent, note: 'Rent paid in Game Naira. Fictional amount, not a real hostel fee.' };
  }
}

export function clinicalPostingsFor(level: number): string[] {
  if (level < 400) return [];
  if (level === 400) return ['Internal Medicine', 'Surgery'];
  if (level === 500) return ['Paediatrics', 'Obstetrics & Gynaecology', 'Community Health'];
  return ['Medicine', 'Surgery', 'Paediatrics', 'O&G', 'Psychiatry', 'Community Health'];
}
