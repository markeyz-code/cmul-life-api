import type { GameClock } from './types';
import { clamp } from './gamification';

export interface WayfindingInput {
  wrongTurns: number;
  elapsedMinutes: number;
  idealMinutes: number;
  spent: number;
}

/** Scores real navigation decisions: accuracy first, time second, spending third. */
export function wayfindingScore({ wrongTurns, elapsedMinutes, idealMinutes, spent }: WayfindingInput): number {
  const wrongPenalty = Math.max(0, wrongTurns) * 60;
  const tardy = Math.max(0, elapsedMinutes - idealMinutes - 3);
  const timePenalty = Math.min(180, tardy * 8);
  const moneyPenalty = Math.min(120, Math.max(0, spent) / 25);
  return clamp(1000 - wrongPenalty - timePenalty - moneyPenalty, 100, 1000);
}

export function quizPercent(score: number, total: number): number {
  if (total <= 0) return 0;
  return Math.round((score / total) * 100);
}

export function quizPassed(percent: number, passMark = 50): boolean {
  return percent >= passMark;
}

export function gameClockToMinutes(clock: GameClock): number {
  return clock.day * 24 * 60 + clock.hour * 60 + clock.minute;
}

const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const SEASONS = [
  { id: 'orientation', label: 'Orientation Week', startWeek: 1, endWeek: 1 },
  { id: 'rainy-semester', label: 'Rainy Semester Hustle', startWeek: 2, endWeek: 7 },
  { id: 'exam-season', label: 'Exam Season', startWeek: 8, endWeek: 10 },
  { id: 'convocation', label: 'Convocation Season', startWeek: 11, endWeek: 12 },
];

export function seasonForWeek(week: number): string {
  return SEASONS.find((s) => week >= s.startWeek && week <= s.endWeek)?.label ?? 'Campus Time';
}

export function advanceClock(clock: GameClock, minutes: number): GameClock {
  const total = gameClockToMinutes(clock) + Math.max(0, Math.round(minutes));
  const day = Math.floor(total / (24 * 60));
  const hour = Math.floor((total % (24 * 60)) / 60);
  const minute = total % 60;
  const semesterWeek = Math.min(12, Math.max(1, Math.ceil(day / 7)));
  return {
    day,
    weekday: Math.max(0, (day - 1) % 7),
    hour,
    minute,
    semesterWeek,
    season: seasonForWeek(semesterWeek),
  };
}

export function formatGameClock(clock: GameClock): string {
  const h = String(clock.hour).padStart(2, '0');
  const m = String(clock.minute).padStart(2, '0');
  return `${WEEKDAYS[clock.weekday]} · Day ${clock.day} · ${h}:${m}`;
}

export function clockFromParts(day: number, hour: number, minute: number): GameClock {
  const semesterWeek = Math.min(12, Math.max(1, Math.ceil(day / 7)));
  return {
    day,
    weekday: Math.max(0, (day - 1) % 7),
    hour,
    minute,
    semesterWeek,
    season: seasonForWeek(semesterWeek),
  };
}

export function compactClock(clock: GameClock): string {
  return `${String(clock.hour).padStart(2, '0')}:${String(clock.minute).padStart(2, '0')}`;
}

export function formatGameNaira(amount: number): string {
  return `₲${Math.round(amount).toLocaleString('en-NG')}`;
}

export function ageOfCaseLabel(fictional: boolean): string {
  return fictional ? 'Fictional case — no real patient data' : 'Sample educational case';
}
