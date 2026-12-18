import { GamificationService } from './gamification.service';
import type { PlayerProfile } from '@cmul/shared';

function profile(): PlayerProfile {
  return {
    id: 'profile-1',
    userId: 'user-1',
    mode: 'student',
    displayName: 'Test Student',
    avatar: { skin: '#8D5524', outfit: '#0B3D2E', accessory: 'lanyard', hair: 'afro' },
    needs: { hunger: 80, energy: 80, hygiene: 80, bladder: 80, fun: 70, social: 70 },
    vitals: { stress: 20, health: 90, patience: 80, knowledge: 20 },
    clock: { day: 1, weekday: 0, hour: 8, minute: 0, semesterWeek: 1, season: 'Orientation Week' },
    money: 1000,
    xp: 0,
    level: 1,
    weeklyXp: 0,
    streakCount: 0,
    lastActiveDate: '',
    badges: [],
    quests: { date: '', weekKey: '', items: [] },
    courseMastery: [],
    reviewQueue: [],
    counters: { lecturesAttended: 0, quizzesTaken: 0, questionsAnswered: 0, correctAnswers: 0, journeysCompleted: 0, shiftsCompleted: 0, studySessions: 0, chatsSent: 0, perfectQuizzes: 0, bestJourneyScore: 0 },
    journeyHistory: [],
    examResults: [],
    activeJourneyRunId: null,
    settings: { lowBandwidth: false, sound: true, reduceMotion: false },
    cosmetics: { owned: [] },
    blockedUserIds: [],
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

describe('GamificationService', () => {
  const store = { update: jest.fn(), findOne: jest.fn() } as any;
  const analytics = { track: jest.fn() } as any;
  const service = new GamificationService(store, analytics);

  beforeEach(() => jest.clearAllMocks());

  it('creates 3 daily and 2 weekly quests deterministically', () => {
    const first = profile();
    const second = profile();
    service.ensureQuests(first);
    service.ensureQuests(second);
    expect(first.quests.items.filter((item) => item.kind === 'daily')).toHaveLength(3);
    expect(first.quests.items.filter((item) => item.kind === 'weekly')).toHaveLength(2);
    expect(first.quests.items.map((item) => item.id)).toEqual(second.quests.items.map((item) => item.id));
  });

  it('levels up, tracks weekly XP and awards badges', () => {
    const player = profile();
    for (let xp = 0; xp < 500; xp += 100) service.addXp(player, 100);
    expect(player.xp).toBe(500);
    expect(player.level).toBeGreaterThanOrEqual(3);
    player.counters.correctAnswers = 1;
    player.counters.journeysCompleted = 1;
    player.counters.bestJourneyScore = 950;
    player.streakCount = 3;
    const badges = service.evaluateBadges(player);
    expect(badges).toEqual(expect.arrayContaining(['first-step', 'road-scholar', 'navigator', 'campus-regular']));
  });

  it('progresses matching quests and claims completed rewards', async () => {
    const player = profile();
    service.ensureQuests(player);
    player.quests.items.push({ id: 'manual', title: 'Manual test', description: 'Test', target: 1, progress: 0, xp: 50, claimed: false, kind: 'daily' });
    player.quests.items[player.quests.items.length - 1].progress = 1;
    store.findOne.mockResolvedValue(player);
    const result = await service.claimQuest('user-1', 'manual');
    expect(result.claimed.claimed).toBe(true);
    expect(result.profile.xp).toBeGreaterThan(0);
    expect(store.update).toHaveBeenCalled();
  });
});
