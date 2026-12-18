import { Injectable, NotFoundException } from '@nestjs/common';
import type {
  Announcement,
  ClerkingCase,
  MapData,
  AmbientNpc,
  OsceStation,
  QuizQuestion,
  Scenario,
  ScenarioPublic,
  SeasonEvent,
} from '@cmul/shared';
import { StoreService } from '../store/store.service';

@Injectable()
export class ContentService {
  constructor(private readonly store: StoreService) {}

  async map(): Promise<MapData> {
    const map = await this.store.get('maps', 'main');
    if (!map) throw new NotFoundException('Map content is unavailable.');
    return map as unknown as MapData;
  }

  async announcements(publicOnly = true): Promise<Announcement[]> {
    const records = (await this.store.list('announcements')) as unknown as Announcement[];
    return records
      .filter((item) => (publicOnly ? item.active : true))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt));
  }

  async events(publicOnly = true): Promise<SeasonEvent[]> {
    const records = (await this.store.list('events')) as unknown as SeasonEvent[];
    const now = Date.now();
    return records
      .filter((event) => (publicOnly ? event.active && new Date(event.endsAt).getTime() >= now : true))
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  }

  sanitizeScenario(scenario: Scenario): ScenarioPublic {
    return {
      ...scenario,
      steps: scenario.steps.map((step) => ({
        ...step,
        choices: step.choices?.map(({ id, label, cost, minutes }) => ({ id, label, cost, minutes })),
        expectedTerms: undefined,
      })),
    };
  }

  async scenarios(mode?: string): Promise<ScenarioPublic[]> {
    const records = (await this.store.list('scenarios')) as unknown as Scenario[];
    return records
      .filter((scenario) => (mode ? scenario.mode === mode : true))
      .sort((a, b) => a.mode.localeCompare(b.mode) || a.difficulty.localeCompare(b.difficulty))
      .map((scenario) => this.sanitizeScenario(scenario));
  }

  async scenario(id: string): Promise<ScenarioPublic> {
    const scenario = await this.store.get('scenarios', id);
    if (!scenario) throw new NotFoundException('Scenario not found.');
    return this.sanitizeScenario(scenario as unknown as Scenario);
  }

  async scenarioGuide(id: string): Promise<Scenario> {
    const scenario = await this.store.get('scenarios', id);
    if (!scenario) throw new NotFoundException('Scenario not found.');
    return scenario as unknown as Scenario;
  }

  async quizCourses() {
    const questions = (await this.store.list('quiz')) as unknown as QuizQuestion[];
    const courses = new Map<string, { courseCode: string; courseTitle: string; phase: string; count: number }>();
    for (const question of questions) {
      const existing = courses.get(question.courseCode);
      if (existing) existing.count += 1;
      else
        courses.set(question.courseCode, {
          courseCode: question.courseCode,
          courseTitle: question.courseTitle,
          phase: question.phase,
          count: 1,
        });
    }
    return [...courses.values()].sort((a, b) => a.courseCode.localeCompare(b.courseCode));
  }

  async clerkingCases(publicOnly = true): Promise<ClerkingCase[]> {
    const cases = (await this.store.list('clerking_cases')) as unknown as ClerkingCase[];
    if (!publicOnly) return cases;
    return cases.map((item) => ({
      ...item,
      stages: item.stages.map((stage) => ({
        ...stage,
        options: stage.options.map(({ id, label }) => ({ id, label, correct: false, feedback: '' })),
      })),
    }));
  }

  async osceStations(): Promise<OsceStation[]> {
    const records = (await this.store.list('osce_stations')) as unknown as OsceStation[];
    return records.map((station) => ({ ...station, correctOrder: [] }));
  }

  async search(query: string) {
    const q = query.trim().toLowerCase();
    if (!q) return { locations: [], scenarios: [] };
    const map = await this.map();
    const locations = map.locations
      .filter(
        (location) =>
          location.name.toLowerCase().includes(q) ||
          location.description.toLowerCase().includes(q) ||
          location.category.toLowerCase().includes(q) ||
          (location.actions ?? []).some((action) => action.includes(q)),
      )
      .map((location) => ({
        id: location.id,
        name: location.name,
        category: location.category,
        description: location.description,
        verifyFlag: location.verifyFlag,
      }));
    const scenarios = (await this.store.list('scenarios')) as unknown as Scenario[];
    const matchedScenarios = scenarios
      .filter(
        (scenario) =>
          scenario.title.toLowerCase().includes(q) ||
          scenario.summary.toLowerCase().includes(q) ||
          scenario.tags.some((tag) => tag.toLowerCase().includes(q)),
      )
      .map((scenario) => ({
        id: scenario.id,
        title: scenario.title,
        mode: scenario.mode,
        summary: scenario.summary,
        guide: scenario.guide,
        verifyFlag: scenario.verifyFlag,
      }));
    return { locations, scenarios: matchedScenarios };
  }

  async npcs(scene?: string): Promise<AmbientNpc[]> {
    const records = (await this.store.list('npcs')) as unknown as AmbientNpc[];
    return records
      .filter((npc) => (scene ? npc.scene === scene : true))
      .sort((a, b) => a.scene.localeCompare(b.scene) || a.zoneId.localeCompare(b.zoneId));
  }

  async publicStats() {
    return {
      questions: await this.store.count('quiz'),
      scenarios: (await this.store.count('scenarios')) + (await this.store.count('osce_stations')),
      locations: (await this.map()).locations.length,
      characters: await this.store.count('npcs'),
      sampleData: true,
    };
  }
}
