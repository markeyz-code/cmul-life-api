import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import * as crypto from 'node:crypto';
import type {
  AnalyticsOverview,
  Announcement,
  MapData,
  MapLocation,
  PlayerMode,
  PlayerProfile,
  QuizQuestion,
  ReportRecord,
  Scenario,
  SeasonEvent,
} from '@cmul/shared';
import { StoreService } from '../store/store.service';
import { AnalyticsService } from '../analytics/analytics.service';

const COLLECTION = {
  map: 'maps',
  quiz: 'quiz',
  scenarios: 'scenarios',
  announcements: 'announcements',
  events: 'events',
} as const;

function parseCsv(input: string): Record<string, string>[] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (quoted) {
      if (char === '"' && input[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ',') {
      row.push(field.trim());
      field = '';
    } else if (char === '\n') {
      row.push(field.trim());
      if (row.some((value) => value.length)) rows.push(row);
      row = [];
      field = '';
    } else if (char !== '\r') {
      field += char;
    }
  }
  row.push(field.trim());
  if (row.some((value) => value.length)) rows.push(row);
  if (!rows.length) return [];
  const headers = rows[0].map((header) => header.trim());
  return rows.slice(1).map((cells) => Object.fromEntries(headers.map((header, index) => [header, cells[index] ?? ''])));
}

@Injectable()
export class AdminService {
  constructor(
    private readonly store: StoreService,
    private readonly analytics: AnalyticsService,
  ) {}

  async map(): Promise<MapData> {
    const map = await this.store.get('maps', 'main');
    if (!map) throw new NotFoundException('Map not found.');
    return map as unknown as MapData;
  }

  private validateMap(input: MapData): MapData {
    if (!input || !Array.isArray(input.locations)) throw new BadRequestException('Map must include a locations array.');
    if (!Number.isFinite(input.width) || !Number.isFinite(input.height)) {
      throw new BadRequestException('Map width and height are required.');
    }
    const ids = new Set<string>();
    for (const location of input.locations) {
      if (!location.id || ids.has(location.id)) throw new BadRequestException('Location IDs must be unique and present.');
      ids.add(location.id);
      if (!location.name || !location.entrance) throw new BadRequestException(`Location ${location.id} needs a name and entrance.`);
      for (const key of ['x', 'y', 'w', 'h'] as const) {
        if (!Number.isFinite(location[key])) throw new BadRequestException(`Location ${location.id} has an invalid ${key}.`);
      }
      if (!location.verifyFlag) {
        throw new BadRequestException(`Location ${location.id} must include a verify flag. No unverified navigation claim may ship.`);
      }
      location.sampleData = true;
    }
    if (!input.disclaimer) throw new BadRequestException('A map disclaimer is required.');
    return { ...input, updatedAt: new Date().toISOString() };
  }

  async saveMap(map: MapData, userId: string) {
    const safe = this.validateMap(map);
    await this.store.insert('maps', { ...safe, id: 'main' });
    await this.analytics.track('admin_map_saved', userId, {});
    return safe;
  }

  async addZone(zone: MapLocation, userId: string) {
    const map = await this.map();
    if (!zone.id || map.locations.some((location) => location.id === zone.id)) {
      throw new BadRequestException('A unique zone id is required.');
    }
    zone.verifyFlag = zone.verifyFlag || 'Sample zone. Verify with official LUTH or CMUL sources.';
    zone.sampleData = true;
    map.locations.push(zone);
    return this.saveMap(map, userId);
  }

  async updateZone(id: string, patch: Partial<MapLocation>, userId: string) {
    const map = await this.map();
    const index = map.locations.findIndex((location) => location.id === id);
    if (index < 0) throw new NotFoundException('Zone not found.');
    map.locations[index] = { ...map.locations[index], ...patch, id };
    return this.saveMap(map, userId);
  }

  async deleteZone(id: string, userId: string) {
    const map = await this.map();
    if (map.locations.length <= 1) throw new BadRequestException('The map needs at least one zone.');
    map.locations = map.locations.filter((location) => location.id !== id);
    return this.saveMap(map, userId);
  }

  async questions(query = '', course = '') {
    const records = (await this.store.list('quiz')) as unknown as QuizQuestion[];
    const q = query.toLowerCase();
    return records
      .filter((question) => !q || question.stem.toLowerCase().includes(q) || question.id.includes(q))
      .filter((question) => !course || question.courseCode === course)
      .sort((a, b) => a.courseCode.localeCompare(b.courseCode))
      .slice(0, 300);
  }

  private validateQuestion(question: QuizQuestion): QuizQuestion {
    if (!question.stem || !question.courseCode || !question.courseTitle) {
      throw new BadRequestException('Question needs a stem, course code and course title.');
    }
    if (!Array.isArray(question.options) || question.options.length < 2) {
      throw new BadRequestException('Question needs at least two options.');
    }
    if (!question.options.some((option) => option.id === question.correctOptionId)) {
      throw new BadRequestException('correctOptionId must match one of the options.');
    }
    if (!question.explanation) throw new BadRequestException('Every question needs an explanation.');
    if (!question.verifyFlag) {
      throw new BadRequestException('Every question must carry a verification/source note.');
    }
    return {
      ...question,
      id: question.id || crypto.randomUUID(),
      sampleData: true,
      sourceNote: question.sourceNote || 'Sample content. Verify against official course material and local protocols.',
      updatedAt: new Date().toISOString(),
    };
  }

  async saveQuestion(question: QuizQuestion, userId: string) {
    const safe = this.validateQuestion(question);
    await this.store.insert('quiz', safe);
    await this.analytics.track('admin_quiz_saved', userId, { meta: { questionId: safe.id } });
    return safe;
  }

  async deleteQuestion(id: string, userId: string) {
    const deleted = await this.store.delete('quiz', id);
    if (!deleted) throw new NotFoundException('Question not found.');
    await this.analytics.track('admin_quiz_deleted', userId, { meta: { questionId: id } });
    return { deleted: true };
  }

  private validateScenario(scenario: Scenario): Scenario {
    if (!scenario.title || !scenario.summary) throw new BadRequestException('Scenario needs a title and summary.');
    if (!['patient', 'visitor', 'practitioner'].includes(scenario.mode)) {
      throw new BadRequestException('Scenario mode is invalid.');
    }
    if (!Array.isArray(scenario.steps) || scenario.steps.length < 2) {
      throw new BadRequestException('Scenario needs at least two steps.');
    }
    for (const step of scenario.steps) {
      if (!step.id || !step.title || !step.instruction) throw new BadRequestException('Every step needs id, title and instruction.');
      if (step.type === 'navigate' && !step.targetZoneIds?.length) {
        throw new BadRequestException(`Navigation step ${step.id} needs targetZoneIds.`);
      }
      if ((step.type === 'choose' || step.type === 'queue') && !step.choices?.some((choice) => choice.correct)) {
        throw new BadRequestException(`Step ${step.id} needs at least one correct choice.`);
      }
      if (step.type === 'write' && !step.expectedTerms?.length) {
        throw new BadRequestException(`Write step ${step.id} needs expectedTerms.`);
      }
    }
    if (!scenario.verifyFlag || !scenario.disclaimer) {
      throw new BadRequestException('Scenarios must carry a verify flag and educational disclaimer.');
    }
    return {
      ...scenario,
      id: scenario.id || crypto.randomUUID(),
      sampleData: true,
      fictionalCase: true,
      updatedAt: new Date().toISOString(),
    };
  }

  async scenarios() {
    return (await this.store.list('scenarios')) as unknown as Scenario[];
  }

  async saveScenario(scenario: Scenario, userId: string) {
    const safe = this.validateScenario(scenario);
    await this.store.insert('scenarios', safe);
    await this.analytics.track('admin_scenario_saved', userId, { scenarioId: safe.id });
    return safe;
  }

  async deleteScenario(id: string, userId: string) {
    const deleted = await this.store.delete('scenarios', id);
    if (!deleted) throw new NotFoundException('Scenario not found.');
    await this.analytics.track('admin_scenario_deleted', userId, { scenarioId: id });
    return { deleted: true };
  }

  async importContent(
    kind: 'quiz' | 'scenarios',
    format: 'json' | 'csv',
    data: string,
    userId: string,
  ): Promise<{ imported: number; skipped: number; errors: string[] }> {
    if (!data?.trim()) throw new BadRequestException('Import data is empty.');
    let items: Record<string, unknown>[] = [];
    if (format === 'json') {
      let parsed: unknown;
      try {
        parsed = JSON.parse(data);
      } catch {
        throw new BadRequestException('Invalid JSON. Check for trailing commas or unquoted keys.');
      }
      items = Array.isArray(parsed) ? (parsed as Record<string, unknown>[]) : [parsed as Record<string, unknown>];
    } else {
      const rows = parseCsv(data);
      if (!rows.length) throw new BadRequestException('CSV has no data rows.');
      items = rows;
    }
    let imported = 0;
    let skipped = 0;
    const errors: string[] = [];
    for (const [index, item] of items.entries()) {
      try {
        if (kind === 'quiz') {
          const question = this.normaliseQuizImport(item);
          this.validateQuestion(question);
          await this.store.insert('quiz', question);
        } else {
          const scenario = this.normaliseScenarioImport(item);
          this.validateScenario(scenario);
          await this.store.insert('scenarios', scenario);
        }
        imported += 1;
      } catch (error) {
        skipped += 1;
        errors.push(`Row ${index + 1}: ${(error as Error).message}`);
      }
    }
    await this.analytics.track('admin_import', userId, { meta: { kind, format, imported, skipped } });
    return { imported, skipped, errors: errors.slice(0, 25) };
  }

  private normaliseQuizImport(item: Record<string, unknown>): QuizQuestion {
    if (typeof item.steps === 'string') throw new BadRequestException('Expected a quiz row.');
    const options = [1, 2, 3, 4, 5]
      .map((number) => ({
        id: String(item[`option${number}Id`] ?? String.fromCharCode(64 + number)),
        text: String(item[`option${number}`] ?? ''),
      }))
      .filter((option) => option.text.length > 0);
    return {
      id: String(item.id ?? crypto.randomUUID()),
      courseCode: String(item.courseCode ?? ''),
      courseTitle: String(item.courseTitle ?? ''),
      phase: (item.phase as QuizQuestion['phase']) ?? 'preclinical',
      type: (item.type as QuizQuestion['type']) ?? 'mcq',
      difficulty: (item.difficulty as QuizQuestion['difficulty']) ?? 'medium',
      stem: String(item.stem ?? ''),
      options:
        Array.isArray(item.options) && item.options.length
          ? (item.options as QuizQuestion['options'])
          : options,
      correctOptionId: String(item.correctOptionId ?? ''),
      explanation: String(item.explanation ?? ''),
      tags: String(item.tags ?? 'sample')
        .split('|')
        .map((tag) => tag.trim())
        .filter(Boolean),
      sampleData: true,
      sourceNote: String(item.sourceNote ?? 'Sample content. Verify against official course material.'),
      verifyFlag: String(item.verifyFlag ?? 'Sample content. Verify with official CMUL sources.'),
      updatedAt: new Date().toISOString(),
    } as QuizQuestion;
  }

  private normaliseScenarioImport(item: Record<string, unknown>): Scenario {
    const steps = typeof item.steps === 'string' ? JSON.parse(item.steps) : item.steps;
    const guide = typeof item.guide === 'string' ? JSON.parse(item.guide) : item.guide;
    return {
      id: String(item.id ?? crypto.randomUUID()),
      title: String(item.title ?? ''),
      summary: String(item.summary ?? ''),
      mode: (item.mode as Scenario['mode']) ?? 'patient',
      difficulty: (item.difficulty as Scenario['difficulty']) ?? 'starter',
      estimatedMinutes: Number(item.estimatedMinutes ?? 20),
      xpReward: Number(item.xpReward ?? 60),
      tags: String(item.tags ?? 'sample')
        .split('|')
        .map((tag) => tag.trim())
        .filter(Boolean),
      fictionalCase: true,
      disclaimer:
        String(item.disclaimer ?? '') ||
        'Fictional scenario for orientation only, not medical advice. In an emergency go to the nearest emergency unit.',
      verifyFlag: String(item.verifyFlag ?? '') || 'Sample route. Verify with official LUTH or CMUL signage and staff.',
      startZoneId: String(item.startZoneId ?? ''),
      steps,
      guide,
      passScore: Number(item.passScore ?? 600),
      sampleData: true,
      updatedAt: new Date().toISOString(),
    } as Scenario;
  }

  async announcements() {
    return this.store.list('announcements');
  }

  async saveAnnouncement(input: Announcement, userId: string) {
    if (!input.title?.trim() || !input.body?.trim()) throw new BadRequestException('Title and body are required.');
    const record: Announcement = {
      ...input,
      id: input.id || crypto.randomUUID(),
      publishedAt: input.publishedAt || new Date().toISOString(),
      active: input.active ?? true,
      pinned: Boolean(input.pinned),
      level: input.level || 'info',
    };
    await this.store.insert('announcements', record);
    await this.analytics.track('admin_announcement_saved', userId, { meta: { id: record.id } });
    return record;
  }

  async deleteAnnouncement(id: string) {
    return { deleted: await this.store.delete('announcements', id) };
  }

  async events() {
    return this.store.list('events');
  }

  async saveEvent(input: SeasonEvent, userId: string) {
    if (!input.title || !input.startsAt || !input.endsAt) throw new BadRequestException('Event needs a title and date range.');
    const record: SeasonEvent = {
      ...input,
      id: input.id || crypto.randomUUID(),
      active: input.active ?? true,
      sampleData: true,
    };
    await this.store.insert('events', record);
    await this.analytics.track('admin_event_saved', userId, { meta: { id: record.id } });
    return record;
  }

  async deleteEvent(id: string) {
    return { deleted: await this.store.delete('events', id) };
  }

  async reports(status = '') {
    const records = (await this.store.list('reports')) as unknown as ReportRecord[];
    return records
      .filter((report) => !status || report.status === status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async moderateReport(
    id: string,
    action: 'dismiss' | 'actioned',
    reviewerId: string,
    reviewerName: string,
    ban = false,
  ) {
    const record = await this.store.get('reports', id);
    if (!record) throw new NotFoundException('Report not found.');
    const report = record as unknown as ReportRecord;
    await this.store.update('reports', id, {
      status: action,
      reviewedBy: reviewerName,
    });
    if (ban) {
      const user = await this.store.get('users', report.reportedUserId);
      if (!user) throw new NotFoundException('Reported user no longer exists.');
      if (user.role === 'admin') throw new ForbiddenException('Administrators cannot be banned from this panel.');
      await this.store.update('users', user.id, { banned: true, updatedAt: new Date().toISOString() });
      await this.store.deleteWhere('sessions', { userId: user.id });
    }
    await this.analytics.track('report_moderated', reviewerId, {
      meta: { reportId: id, action, ban, reportedUserId: report.reportedUserId },
    });
    return { moderated: true, banned: ban };
  }

  async users(query = '') {
    const q = query.toLowerCase();
    const users = await this.store.list('users');
    return users
      .filter((user) => !q || user.displayName.toLowerCase().includes(q) || (user.email ?? '').includes(q))
      .slice(0, 200)
      .map((user) => ({
        id: user.id,
        displayName: user.displayName,
        email: user.email,
        role: user.role,
        banned: user.banned,
        lastSeenAt: user.lastSeenAt,
        createdAt: user.createdAt,
      }));
  }

  async setUserBan(userId: string, banned: boolean, actorId: string) {
    const user = await this.store.get('users', userId);
    if (!user) throw new NotFoundException('User not found.');
    if (user.role === 'admin') throw new ForbiddenException('Use another admin account to change an admin.');
    await this.store.update('users', userId, { banned, updatedAt: new Date().toISOString() });
    if (banned) await this.store.deleteWhere('sessions', { userId });
    await this.analytics.track('user_ban_changed', actorId, { meta: { userId, banned } });
    return { userId, banned };
  }

  async analyticsOverview(): Promise<AnalyticsOverview> {
    const [users, profiles, journeys, attempts, messages, reports, events] = await Promise.all([
      this.store.list('users'),
      this.store.list('profiles'),
      this.store.list('journey_runs'),
      this.store.list('quiz_attempts'),
      this.store.list('chat_messages'),
      this.store.list('reports'),
      this.store.list('analytics'),
    ]);
    const now = Date.now();
    const today = new Date().toISOString().slice(0, 10);
    const weekAgo = now - 7 * 86_400_000;
    const activeToday = users.filter((user) => user.lastSeenAt?.slice(0, 10) === today).length;
    const active7d = users.filter((user) => new Date(user.lastSeenAt ?? 0).getTime() >= weekAgo).length;
    const completed = journeys.filter((run) => run.status === 'completed');
    const submittedAttempts = attempts.filter((attempt) => attempt.submittedAt);
    const averageQuizScore = submittedAttempts.length
      ? Math.round(
          submittedAttempts.reduce((sum, attempt) => sum + ((attempt.score ?? 0) / Math.max(1, attempt.total ?? 1)) * 100, 0) /
            submittedAttempts.length,
        )
      : 0;
    const failedEvents = events.filter((event) => event.event === 'journey_step_failed');
    const failureMap = new Map<string, { scenarioId: string; scenarioTitle: string; stepId: string; stepTitle: string; failures: number }>();
    for (const event of failedEvents) {
      if (!event.scenarioId || !event.stepId) continue;
      const key = `${event.scenarioId}:${event.stepId}`;
      const existing = failureMap.get(key);
      if (existing) existing.failures += 1;
      else
        failureMap.set(key, {
          scenarioId: event.scenarioId,
          scenarioTitle: event.scenarioId,
          stepId: event.stepId,
          stepTitle: event.stepTitle ?? event.stepId,
          failures: 1,
        });
    }
    const scenarios = (await this.store.list('scenarios')) as unknown as Scenario[];
    for (const failure of failureMap.values()) {
      const scenario = scenarios.find((entry) => entry.id === failure.scenarioId);
      if (scenario) failure.scenarioTitle = scenario.title;
    }
    const modeMap = new Map<PlayerMode, number>();
    for (const profile of profiles as unknown as PlayerProfile[]) {
      modeMap.set(profile.mode, (modeMap.get(profile.mode) ?? 0) + 1);
    }
    const dailyActive = Array.from({ length: 7 }, (_, offset) => {
      const date = new Date(now - (6 - offset) * 86_400_000).toISOString().slice(0, 10);
      const unique = new Set<string>();
      for (const event of events) {
        if (event.createdAt.slice(0, 10) === date && event.userId) unique.add(event.userId);
      }
      for (const user of users) {
        if (user.lastSeenAt?.slice(0, 10) === date) unique.add(user.id);
      }
      return { date, count: unique.size };
    });
    return {
      totalUsers: users.length,
      activeToday,
      active7d,
      totalProfiles: profiles.length,
      journeysStarted: journeys.length,
      journeysCompleted: completed.length,
      completionRate: journeys.length ? Math.round((completed.length / journeys.length) * 100) : 0,
      quizAttempts: submittedAttempts.length,
      averageQuizScore,
      chatMessages: messages.length,
      openReports: reports.filter((report) => report.status === 'open').length,
      topFailedSteps: [...failureMap.values()].sort((a, b) => b.failures - a.failures).slice(0, 8),
      modeBreakdown: [...modeMap.entries()].map(([mode, count]) => ({ mode, count })),
      dailyActive,
    };
  }

  assertRole(role: string, allowed: string[]): void {
    if (!allowed.includes(role)) throw new ForbiddenException('Your role cannot perform this action.');
  }
}
