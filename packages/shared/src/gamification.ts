import { MAX_LEVEL } from './constants';

export const clamp = (value: number, min = 0, max = 100): number =>
  Math.max(min, Math.min(max, Math.round(value * 100) / 100));

export function xpForLevel(level: number): number {
  if (level <= 1) return 0;
  return 100 * Math.pow(level - 1, 2);
}

export function levelForXp(xp: number): number {
  const safeXp = Math.max(0, xp);
  return Math.min(MAX_LEVEL, Math.floor(Math.sqrt(safeXp / 100)) + 1);
}

export function levelProgress(xp: number): { level: number; current: number; next: number; percent: number } {
  const level = levelForXp(xp);
  const current = xpForLevel(level);
  const next = level >= MAX_LEVEL ? current : xpForLevel(level + 1);
  const percent = next <= current ? 100 : Math.round(((xp - current) / (next - current)) * 100);
  return { level, current, next, percent: clamp(percent) };
}

export function displayLevelTitle(level: number): string {
  if (level >= 20) return 'Consultant of the Commute';
  if (level >= 15) return 'Chief Resident';
  if (level >= 10) return 'Campus Legend';
  if (level >= 7) return 'Clinical Clerk';
  if (level >= 5) return 'Ward Wanderer';
  if (level >= 3) return 'Lecture Hall Regular';
  return 'Fresher';
}

export function awardXp(
  xp: number,
  amount: number,
): { xp: number; level: number; levelledUp: boolean; oldLevel: number } {
  const safeAmount = Math.max(0, Math.min(500, Math.round(amount)));
  const oldLevel = levelForXp(xp);
  const nextXp = xp + safeAmount;
  const level = levelForXp(nextXp);
  return { xp: nextXp, level, levelledUp: level > oldLevel, oldLevel };
}

export function streakAfterActivity(
  lastActiveDate: string,
  currentCount: number,
  now = new Date(),
): { count: number; isNew: boolean } {
  const today = now.toISOString().slice(0, 10);
  if (lastActiveDate === today) return { count: currentCount, isNew: false };
  const yesterday = new Date(now.getTime() - 86_400_000).toISOString().slice(0, 10);
  if (lastActiveDate === yesterday) return { count: currentCount + 1, isNew: true };
  return { count: 1, isNew: true };
}
