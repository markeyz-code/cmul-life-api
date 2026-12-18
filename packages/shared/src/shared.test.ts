import { describe, expect, it } from 'vitest';
import { levelForXp, levelProgress, streakAfterActivity, xpForLevel } from './gamification';
import { filterProfanity, sanitizeChat } from './profanity';
import { advanceClock, formatGameClock, wayfindingScore } from './scoring';
import { clockFromParts } from './scoring';

describe('gamification', () => {
  it('maps XP to levels without skipping', () => {
    expect(levelForXp(0)).toBe(1);
    expect(levelForXp(99)).toBe(1);
    expect(levelForXp(100)).toBe(2);
    expect(levelForXp(400)).toBe(3);
    expect(xpForLevel(4)).toBe(900);
    expect(levelProgress(100).percent).toBe(0);
  });
  it('handles streaks', () => {
    const now = new Date('2026-10-27T10:00:00Z');
    expect(streakAfterActivity('2026-10-26', 4, now)).toEqual({ count: 5, isNew: true });
    expect(streakAfterActivity('2026-10-27', 4, now)).toEqual({ count: 4, isNew: false });
    expect(streakAfterActivity('2026-10-20', 4, now)).toEqual({ count: 1, isNew: true });
  });
});

describe('profanity filter', () => {
  it('masks blocked words and strips tags', () => {
    expect(filterProfanity('this is shit').filtered).toBe(true);
    expect(filterProfanity('this is shit').text).toBe('this is s***');
    expect(sanitizeChat('<b>hello</b> werey')).toEqual({ text: 'hello w****', filtered: true });
  });
});

describe('wayfinding scoring', () => {
  it('rewards clean, fast, cheap routes', () => {
    expect(wayfindingScore({ wrongTurns: 0, elapsedMinutes: 10, idealMinutes: 10, spent: 0 })).toBe(1000);
    expect(wayfindingScore({ wrongTurns: 2, elapsedMinutes: 30, idealMinutes: 10, spent: 1000 })).toBeLessThan(800);
    expect(wayfindingScore({ wrongTurns: 99, elapsedMinutes: 999, idealMinutes: 10, spent: 99999 })).toBe(100);
  });
});

describe('game clock', () => {
  it('rolls over days and weeks', () => {
    const clock = advanceClock(clockFromParts(1, 23, 30), 90);
    expect(clock.day).toBe(2);
    expect(clock.hour).toBe(1);
    expect(formatGameClock(clock)).toContain('Tuesday');
  });
});
