import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as bcrypt from 'bcryptjs';
import * as crypto from 'node:crypto';
import {
  DEFAULT_AVATAR,
  type Announcement,
  type ClerkingCase,
  type MapData,
  type OsceStation,
  type PlayerProfile,
  type QuizQuestion,
  type Scenario,
  type SeasonEvent,
  type StudyGroup,
  type UserRole,
  type WorldEvent,
  type AmbientNpc,
} from '@cmul/shared';
import { config } from '../config';
import { StoreService } from '../store/store.service';
import { GamificationService } from '../gamification/gamification.service';
import { AnalyticsService } from '../analytics/analytics.service';
import type { AnalyticsEvent, AnalyticsEvent as EventRecord, BaseRecord, UserRecord } from '../store/records';

const SEED_VERSION = '1.4.1';

@Injectable()
export class SeedService implements OnModuleInit {
  private readonly logger = new Logger(SeedService.name);

  constructor(
    private readonly store: StoreService,
    private readonly gamification: GamificationService,
    private readonly analytics: AnalyticsService,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.seed();
  }

  private readJson<T>(file: string): T {
    const fullPath = path.join(config.contentDir, file);
    if (!fs.existsSync(fullPath)) {
      throw new Error(`Seed content missing: ${fullPath}`);
    }
    return JSON.parse(fs.readFileSync(fullPath, 'utf8')) as T;
  }

  async seed(): Promise<void> {
    const marker = await this.store.get('meta', 'seed');
    if (marker && marker.version === SEED_VERSION) {
      return;
    }
    this.logger.log(`Seeding CMUL Life content v${SEED_VERSION} from ${config.contentDir}`);
    const now = new Date().toISOString();
    const map = this.readJson<MapData>('map.json');
    await this.store.insert('maps', { ...map, id: 'main' } as unknown as MapData & BaseRecord);
    const questions = this.readJson<QuizQuestion[]>('quiz-bank.json');
    for (const question of questions) await this.store.insert('quiz', question as QuizQuestion & BaseRecord);
    const scenarios = this.readJson<Scenario[]>('scenarios.json');
    for (const scenario of scenarios) await this.store.insert('scenarios', scenario as Scenario & BaseRecord);
    const clerking = this.readJson<ClerkingCase[]>('clerking.json');
    for (const item of clerking) await this.store.insert('clerking_cases', item as ClerkingCase & BaseRecord);
    const osce = this.readJson<OsceStation[]>('osce.json');
    for (const station of osce) await this.store.insert('osce_stations', station as OsceStation & BaseRecord);
    const announcements = this.readJson<Announcement[]>('announcements.json');
    for (const announcement of announcements)
      await this.store.insert('announcements', announcement as Announcement & BaseRecord);
    const events = this.readJson<SeasonEvent[]>('events.json');
    for (const event of events) await this.store.insert('events', event as SeasonEvent & BaseRecord);
    const worldEvents = this.readJson<WorldEvent[]>('world-events.json');
    for (const event of worldEvents) await this.store.insert('world_events', event);
    const npcs = this.readJson<AmbientNpc[]>('npcs.json');
    for (const npc of npcs) await this.store.insert('npcs', npc);
    await this.seedAccounts(now);
    if (config.seedDemoPlayers) {
      await this.seedDemoPlayers(now);
      await this.seedSampleAnalytics(now);
      await this.seedChatAndReports(now);
    }
    await this.store.insert('meta', { id: 'seed', version: SEED_VERSION, seededAt: now, sampleData: true });
    this.logger.log(
      `Seeded ${questions.length} questions, ${scenarios.length} scenarios, ${map.locations.length} map zones.`,
    );
  }

  private async createUser(
    email: string,
    displayName: string,
    role: UserRole,
    password: string,
    isSeed: boolean,
    now: string,
  ): Promise<UserRecord> {
    const existing = await this.store.findOne('users', { email });
    if (existing) return existing;
    const user: UserRecord = {
      id: crypto.randomUUID(),
      email,
      phone: null,
      passwordHash: await bcrypt.hash(password, 10),
      displayName,
      role,
      schoolEmail: role === 'player' ? email : null,
      schoolEmailVerified: email.endsWith(`@${config.schoolEmailDomain}`) && role === 'player',
      consentAt: now,
      banned: false,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
      isSeed,
    };
    await this.store.insert('users', user);
    return user;
  }

  private baseProfile(
    userId: string,
    displayName: string,
    mode: PlayerProfile['mode'],
    xp: number,
    money: number,
    overrides: Partial<PlayerProfile> = {},
  ): PlayerProfile {
    const now = new Date().toISOString();
    return {
      id: crypto.randomUUID(),
      userId,
      mode,
      displayName,
      avatar: { ...DEFAULT_AVATAR },
      needs: { hunger: 76, energy: 72, hygiene: 80, bladder: 70, fun: 64, social: 70 },
      vitals: { stress: 25, health: 92, patience: 82, knowledge: 22 },
      clock: { day: 1, weekday: 0, hour: 7, minute: 50, semesterWeek: 1, season: 'Orientation Week' },
      money,
      xp,
      level: Math.min(50, Math.floor(Math.sqrt(xp / 100)) + 1),
      weeklyXp: Math.min(280, Math.round(xp / 3)),
      streakCount: 2,
      lastActiveDate: new Date().toISOString().slice(0, 10),
      badges: [],
      quests: { date: '', weekKey: '', items: [] },
      courseMastery: [],
      reviewQueue: [],
      counters: {
        lecturesAttended: Math.min(8, Math.round(xp / 90)),
        quizzesTaken: Math.min(10, Math.round(xp / 100)),
        questionsAnswered: Math.min(80, Math.round(xp / 8)),
        correctAnswers: Math.min(60, Math.round(xp / 12)),
        journeysCompleted: mode === 'practitioner' ? 1 : 0,
        shiftsCompleted: mode === 'practitioner' ? 1 : 0,
        studySessions: Math.min(10, Math.round(xp / 70)),
        chatsSent: 0,
        perfectQuizzes: 0,
        bestJourneyScore: mode === 'patient' || mode === 'visitor' ? 840 : 0,
      },
      journeyHistory: [],
      examResults: [],
      activeJourneyRunId: null,
      settings: { lowBandwidth: false, sound: true, reduceMotion: false },
      cosmetics: { owned: ['fit-forest', 'fit-lime', 'accessory-lanyard', 'accessory-glasses'] },
      blockedUserIds: [],
      lastTickAt: now,
      isSeed: true,
      createdAt: now,
      updatedAt: now,
      ...overrides,
    };
  }

  private async seedAccounts(now: string): Promise<void> {
    await this.createUser(config.adminEmail, config.adminName, 'admin', config.adminPassword, true, now);
    if (!config.seedDemoPlayers) return;
    await this.createUser('editor@cmul.life', 'Content Editor', 'content_editor', config.demoPassword, true, now);
    await this.createUser('moderator@cmul.life', 'Campus Moderator', 'moderator', config.demoPassword, true, now);
  }

  private async seedDemoPlayers(now: string): Promise<void> {
    const accounts = [
      { email: 'student@cmul.life', name: 'Tola Adebayo', mode: 'student' as const, xp: 680, money: 5400 },
      { email: 'patient@cmul.life', name: 'Ngozi Okafor', mode: 'patient' as const, xp: 340, money: 7600 },
      { email: 'visitor@cmul.life', name: 'Ibrahim Bello', mode: 'visitor' as const, xp: 220, money: 6100 },
      { email: 'doctor@cmul.life', name: 'Dr. Ada Nwosu', mode: 'practitioner' as const, xp: 860, money: 10400 },
    ];
    for (const account of accounts) {
      const user = await this.createUser(account.email, account.name, 'player', config.demoPassword, true, now);
      const existingProfile = await this.store.findOne('profiles', { userId: user.id });
      if (existingProfile) continue;
      const overrides: Partial<PlayerProfile> = {};
      if (account.mode === 'student') {
        overrides.student = {
          program: 'MBBS',
          level: 400,
          phase: 'clinical',
          postings: ['Internal Medicine', 'Surgery'],
          attendance: [],
          semester: 1,
          graduated: false,
          promotionHistory: [],
          matricNumber: 'SAMPLE/400/001',
        };
        overrides.courseMastery = [
          { courseCode: 'PHS101', courseTitle: undefined, correct: 8, attempted: 10, mastery: 80, lastPracticedAt: now } as never,
          { courseCode: 'ANA101', courseTitle: undefined, correct: 6, attempted: 10, mastery: 60, lastPracticedAt: now } as never,
          { courseCode: 'BCH101', courseTitle: undefined, correct: 7, attempted: 10, mastery: 70, lastPracticedAt: now } as never,
        ];
        overrides.clock = { day: 1, weekday: 0, hour: 7, minute: 55, semesterWeek: 1, season: 'Orientation Week' };
      }
      if (account.mode === 'patient') {
        overrides.patient = { complaint: 'Fictional fever follow-up', isEmergency: false };
        overrides.vitals = { stress: 34, health: 74, patience: 68, knowledge: 4 };
      }
      if (account.mode === 'visitor') {
        overrides.visitor = { visitingWard: 'Sample Ward B', relationship: 'Sibling' };
      }
      if (account.mode === 'practitioner') {
        overrides.practitioner = {
          role: 'house_officer',
          department: 'Internal Medicine',
          callShift: 'Sample night call — verify official rota',
        };
      }
      const profile = this.baseProfile(user.id, account.name, account.mode, account.xp, account.money, overrides);
      this.gamification.ensureQuests(profile);
      this.gamification.addXp(profile, 0);
      this.gamification.evaluateBadges(profile);
      await this.store.insert('profiles', profile);
    }

    const npcProfiles = [
      { name: 'Zainab O.', xp: 3500, mode: 'student' as const, level: 600 },
      { name: 'Emeka N.', xp: 2600, mode: 'student' as const, level: 500 },
      { name: 'Fatima S.', xp: 1900, mode: 'student' as const, level: 500 },
      { name: 'Chidi A.', xp: 1450, mode: 'student' as const, level: 400 },
      { name: 'Bolaji K.', xp: 1000, mode: 'practitioner' as const, level: 600 },
      { name: 'Amaka U.', xp: 620, mode: 'visitor' as const, level: 400 },
      { name: 'Musa T.', xp: 420, mode: 'patient' as const, level: 400 },
      { name: 'Ifeoma C.', xp: 220, mode: 'student' as const, level: 300 },
    ];
    const createdNpcIds: string[] = [];
    for (const [index, npc] of npcProfiles.entries()) {
      const email = `campus-legend-${index + 1}@cmul.life`;
      const user = await this.createUser(email, npc.name, 'player', config.demoPassword, true, now);
      createdNpcIds.push(user.id);
      if (await this.store.findOne('profiles', { userId: user.id })) continue;
      const overrides: Partial<PlayerProfile> = {
        weeklyXp: Math.max(20, Math.round(npc.xp / 18)),
        streakCount: 4 + index,
        vitals: { stress: 30, health: 90, patience: 85, knowledge: 70 },
      };
      if (npc.mode === 'student') {
        overrides.student = {
          program: 'MBBS',
          level: npc.level,
          phase: npc.level >= 400 ? 'clinical' : 'paraclinical',
          postings: npc.level >= 400 ? ['Medicine', 'Surgery'] : [],
          attendance: [],
          semester: 1,
          graduated: false,
          promotionHistory: [],
        };
      }
      if (npc.mode === 'practitioner') {
        overrides.practitioner = { role: 'resident', department: 'Paediatrics', callShift: 'Sample rota' };
      }
      if (npc.mode === 'patient') overrides.patient = { complaint: 'Sample follow-up', isEmergency: false };
      if (npc.mode === 'visitor') overrides.visitor = { visitingWard: 'Sample Ward A', relationship: 'Friend' };
      const profile = this.baseProfile(user.id, npc.name, npc.mode, npc.xp, 9000, overrides);
      profile.avatar = {
        ...DEFAULT_AVATAR,
        outfit: ['#0B3D2E', '#D7FF3F', '#FF5A36', '#FFC53D', '#1D4ED8', '#7C3AED'][index % 6],
        accessory: ['lanyard', 'glasses', 'stethoscope', 'cap', 'none'][index % 5],
        skin: ['#5C3317', '#8D5524', '#C68642', '#E0AC69', '#F1C27D'][index % 5],
      };
      this.gamification.ensureQuests(profile);
      this.gamification.evaluateBadges(profile);
      await this.store.insert('profiles', profile);
    }

    const sampleGroups: StudyGroup[] = [
      {
        id: 'group-anatomy-hustle',
        name: 'Anatomy After Dark',
        description: 'Sample study group for spotter practice. Fictional members.',
        courseCode: 'ANA101',
        meetingZoneId: 'anatomy-dissection',
        ownerId: createdNpcIds[0] ?? 'seed',
        ownerName: 'Zainab O.',
        memberIds: createdNpcIds.slice(0, 3),
        createdAt: now,
        sampleData: true,
      },
      {
        id: 'group-physio-pulse',
        name: 'Physio Pulse',
        description: 'Sample group for physiology problem sets and data interpretation.',
        courseCode: 'PHS101',
        meetingZoneId: 'physiology-lab',
        ownerId: createdNpcIds[1] ?? 'seed',
        ownerName: 'Emeka N.',
        memberIds: createdNpcIds.slice(1, 4),
        createdAt: now,
        sampleData: true,
      },
    ];
    for (const group of sampleGroups) await this.store.insert('study_groups', group);
  }

  private async seedSampleAnalytics(now: string): Promise<void> {
    const existing = await this.store.count('analytics');
    if (existing > 0) return;
    const profiles = (await this.store.list('profiles')) as unknown as PlayerProfile[];
    const userIds = profiles.map((profile) => profile.userId);
    const events: EventRecord[] = [];
    const scenarios = this.readJson<Scenario[]>('scenarios.json');
    const steps = scenarios.flatMap((scenario) =>
      scenario.steps.map((step) => ({ scenarioId: scenario.id, stepId: step.id, stepTitle: step.title })),
    );
    for (let day = 6; day >= 0; day -= 1) {
      const date = new Date(Date.now() - day * 86_400_000);
      const count = 3 + ((day * 3) % 5);
      for (let index = 0; index < count; index += 1) {
        const userId = userIds[(day + index) % Math.max(1, userIds.length)] ?? null;
        const at = new Date(date);
        at.setHours(8 + index, 10, 0, 0);
        const base = {
          id: crypto.randomUUID(),
          userId,
          createdAt: at.toISOString(),
          sampleData: true,
        };
        if (index % 4 === 0) {
          const step = steps[(day + index) % steps.length];
          events.push({
            ...base,
            event: 'journey_step_failed',
            scenarioId: step.scenarioId,
            stepId: step.stepId,
            stepTitle: step.stepTitle,
            mode: 'patient',
            meta: { sampleData: true },
          });
        } else if (index % 4 === 1) {
          events.push({ ...base, event: 'journey_completed', scenarioId: scenarios[(day + index) % scenarios.length].id, mode: 'patient', correct: true });
        } else if (index % 4 === 2) {
          events.push({ ...base, event: 'quiz_submitted', correct: index % 3 === 0, mode: 'practice', meta: { sampleData: true } });
        } else {
          events.push({ ...base, event: 'game_action', meta: { action: 'study', sampleData: true } });
        }
      }
    }
    for (const event of events) await this.store.insert('analytics', event);
  }

  private async seedChatAndReports(now: string): Promise<void> {
    if ((await this.store.count('chat_messages')) > 0) return;
    const profiles = (await this.store.list('profiles')) as unknown as PlayerProfile[];
    if (!profiles.length) return;
    const samples = [
      'Anyone heading to the library? I need a study buddy for physiology.',
      'The rain is doing overtime today. Add extra travel time.',
      'Reminder: this is a game map, please verify real routes at the information desk.',
      'Just finished the emergency route journey. The triage priority question got me!',
      'Study group “Anatomy After Dark” is meeting at the dissection hall zone.',
    ];
    for (const [index, text] of samples.entries()) {
      const profile = profiles[index % profiles.length];
      await this.store.insert('chat_messages', {
        id: crypto.randomUUID(),
        userId: profile.userId,
        displayName: profile.displayName,
        text,
        createdAt: new Date(Date.now() - (5 - index) * 60_000).toISOString(),
        channel: 'campus',
        filtered: false,
      });
    }
    if ((await this.store.count('reports')) === 0) {
      const reporter = profiles[0];
      const reported = profiles[1];
      const message = await this.store.list('chat_messages');
      const target = message[0];
      await this.store.insert('reports', {
        id: crypto.randomUUID(),
        reporterId: reporter.userId,
        reporterName: reporter.displayName,
        reportedUserId: reported.userId,
        reportedName: reported.displayName,
        messageId: target.id,
        messageText: target.text,
        reason: 'Sample report for the moderator demo. Not a real incident.',
        status: 'open',
        createdAt: now,
      });
    }
  }
}
