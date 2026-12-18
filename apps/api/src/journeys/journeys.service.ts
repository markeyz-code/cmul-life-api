import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'node:crypto';
import {
  advanceClock,
  clamp,
  wayfindingScore,
  type JourneyRun,
  type JourneyStepResult,
  type PlayerProfile,
  type Scenario,
  type ScenarioPublic,
  type ScenarioPublicStep,
  type ScenarioStep,
} from '@cmul/shared';
import { StoreService } from '../store/store.service';
import { ContentService } from '../content/content.service';
import { GamificationService } from '../gamification/gamification.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { JourneyStepDto } from './journeys.dto';
import { WorldService } from '../content/world.service';

@Injectable()
export class JourneysService {
  constructor(
    private readonly store: StoreService,
    private readonly content: ContentService,
    private readonly gamification: GamificationService,
    private readonly analytics: AnalyticsService,
    private readonly world: WorldService,
  ) {}

  private sanitizeCurrentStep(step: ScenarioStep | undefined): ScenarioPublicStep | undefined {
    if (!step) return undefined;
    return {
      id: step.id,
      title: step.title,
      instruction: step.instruction,
      type: step.type,
      targetZoneIds: step.targetZoneIds,
      choices: step.choices?.map(({ id, label, cost, minutes }) => ({ id, label, cost, minutes })),
      cost: step.cost,
      minutes: step.minutes,
      guide: step.guide,
      why: step.why,
    };
  }

  private async activeRun(userId: string): Promise<JourneyRun | null> {
    const runs = await this.store.list('journey_runs', { userId, status: 'active' });
    return (runs[0] as unknown as JourneyRun) ?? null;
  }

  private async runPayload(run: JourneyRun) {
    const scenarioRecord = await this.store.get('scenarios', run.scenarioId);
    if (!scenarioRecord) throw new NotFoundException('Scenario content missing.');
    const scenario = scenarioRecord as unknown as Scenario;
    return {
      run,
      scenario: this.content.sanitizeScenario(scenario),
      currentStep: this.sanitizeCurrentStep(scenario.steps[run.stepIndex]),
      progress: { current: run.stepIndex + 1, total: scenario.steps.length },
    };
  }

  async active(userId: string) {
    const run = await this.activeRun(userId);
    if (!run) return { active: false, run: null };
    return { active: true, ...(await this.runPayload(run)) };
  }

  async start(userId: string, scenarioId: string) {
    const existing = await this.activeRun(userId);
    if (existing) {
      if (existing.scenarioId === scenarioId) return this.runPayload(existing);
      throw new ConflictException({
        message: 'You already have an active journey. Finish or abandon it first.',
        activeRunId: existing.id,
      });
    }
    const scenarioRecord = await this.store.get('scenarios', scenarioId);
    if (!scenarioRecord) throw new NotFoundException('Scenario not found.');
    const scenario = scenarioRecord as unknown as Scenario;
    const profileRecord = await this.store.findOne('profiles', { userId });
    if (!profileRecord) throw new NotFoundException('Create your character first.');
    const profile = profileRecord as unknown as PlayerProfile;
    const now = new Date().toISOString();
    const run: JourneyRun = {
      id: crypto.randomUUID(),
      userId,
      scenarioId,
      scenarioTitle: scenario.title,
      mode: scenario.mode,
      stepIndex: 0,
      wrongTurns: 0,
      correctSteps: 0,
      spent: 0,
      startedAt: now,
      lastStepAt: now,
      status: 'active',
    };
    await this.store.insert('journey_runs', run);
    profile.activeJourneyRunId = run.id;
    profile.updatedAt = now;
    await this.store.update('profiles', profile.id, profile);
    await this.analytics.track('journey_started', userId, {
      scenarioId,
      mode: scenario.mode,
      meta: { title: scenario.title },
    });
    return this.runPayload(run);
  }

  async step(userId: string, runId: string, dto: JourneyStepDto): Promise<JourneyStepResult> {
    const runRecord = await this.store.get('journey_runs', runId);
    if (!runRecord || runRecord.userId !== userId) throw new NotFoundException('Journey run not found.');
    const run = runRecord as unknown as JourneyRun;
    if (run.status !== 'active') throw new BadRequestException('This journey is no longer active.');
    const scenarioRecord = await this.store.get('scenarios', run.scenarioId);
    if (!scenarioRecord) throw new NotFoundException('Scenario content missing.');
    const scenario = scenarioRecord as unknown as Scenario;
    const profileRecord = await this.store.findOne('profiles', { userId });
    if (!profileRecord) throw new NotFoundException('Profile not found.');
    const profile = profileRecord as unknown as PlayerProfile;
    const step = scenario.steps[run.stepIndex];
    if (!step) throw new BadRequestException('This journey has no current step.');
    if (dto.stepId !== step.id) throw new BadRequestException('That step does not match your journey position.');

    let accepted = false;
    let feedback = '';
    let wrong = false;
    let cost = 0;
    let minutes = 0;

    if (step.type === 'navigate') {
      const zoneMatches = Boolean(dto.zoneId && step.targetZoneIds?.includes(dto.zoneId));
      if (!zoneMatches) {
        wrong = true;
        feedback =
          step.why ||
          'That is not the next stop. Check the sign or ask a staff member at an information desk, then try again.';
        await this.analytics.track('journey_step_failed', userId, {
          scenarioId: scenario.id,
          stepId: step.id,
          stepTitle: step.title,
          mode: scenario.mode,
          meta: { enteredZoneId: dto.zoneId ?? null },
        });
      } else {
        accepted = true;
        feedback = step.why;
        cost = step.cost ?? 0;
        minutes = step.minutes ?? 5;
      }
    } else if (step.type === 'choose' || step.type === 'queue') {
      const choice = step.choices?.find((item) => item.id === dto.choiceId);
      if (!choice) throw new BadRequestException('Choose one of the listed options.');
      cost = choice.cost ?? 0;
      minutes = choice.minutes ?? 0;
      if (choice.correct) {
        accepted = true;
        feedback = choice.feedback;
      } else {
        wrong = true;
        feedback = choice.feedback;
        await this.analytics.track('journey_step_failed', userId, {
          scenarioId: scenario.id,
          stepId: step.id,
          stepTitle: step.title,
          mode: scenario.mode,
          meta: { choiceId: choice.id },
        });
      }
    } else if (step.type === 'write') {
      const note = (dto.note ?? '').toLowerCase();
      const terms = step.expectedTerms ?? [];
      const hits = terms.filter((term) => note.includes(term.toLowerCase())).length;
      if (note.length >= 40 && hits >= Math.max(2, Math.ceil(terms.length / 2))) {
        accepted = true;
        feedback = step.why;
        minutes = step.minutes ?? 5;
      } else {
        wrong = true;
        feedback = `${step.why} Include at least ${Math.max(2, Math.ceil(terms.length / 2))} of the safety-critical elements from the prompt.`;
        await this.analytics.track('journey_step_failed', userId, {
          scenarioId: scenario.id,
          stepId: step.id,
          stepTitle: step.title,
          mode: scenario.mode,
          meta: { wordCount: note.split(/\s+/).length, hits },
        });
      }
    } else {
      throw new BadRequestException('Unsupported step type.');
    }

    const world = await this.world.current();
    if (accepted && step.type === 'navigate') minutes += world.effects.navigationMinutes;
    if (accepted && step.type === 'queue') minutes += world.effects.queueMinutes;
    if (cost > 0) {
      if (profile.money < cost) {
        throw new BadRequestException('Not enough Game Naira for this step. This is fictional currency — try a side hustle.');
      }
      profile.money -= cost;
      run.spent += cost;
    }
    if (minutes > 0) profile.clock = advanceClock(profile.clock, minutes);

    if (wrong) {
      run.wrongTurns += 1;
      run.lastStepAt = new Date().toISOString();
      profile.vitals.stress = clamp(profile.vitals.stress + 2);
      profile.updatedAt = new Date().toISOString();
      await this.store.update('journey_runs', run.id, run);
      await this.store.update('profiles', profile.id, profile);
      return {
        accepted: false,
        completed: false,
        wrong: true,
        feedback,
        run,
        nextStep: this.sanitizeCurrentStep(step),
      };
    }

    if (!accepted) throw new BadRequestException('Could not process that step.');
    run.stepIndex += 1;
    run.correctSteps += 1;
    run.lastStepAt = new Date().toISOString();
    const completed = run.stepIndex >= scenario.steps.length;
    let score: number | undefined;
    let awards: { xp: number; badges: string[]; worldBonus?: number } | undefined;

    if (completed) {
      const elapsedRealMinutes = Math.max(0, (Date.now() - new Date(run.startedAt).getTime()) / 60_000);
      score = wayfindingScore({
        wrongTurns: run.wrongTurns,
        elapsedMinutes: Math.min(180, elapsedRealMinutes),
        idealMinutes: scenario.estimatedMinutes,
        spent: run.spent,
      });
      run.status = 'completed';
      run.completedAt = new Date().toISOString();
      run.score = score;
      profile.activeJourneyRunId = null;
      profile.journeyHistory.unshift({
        runId: run.id,
        scenarioId: scenario.id,
        title: scenario.title,
        mode: scenario.mode,
        score,
        wrongTurns: run.wrongTurns,
        completedAt: run.completedAt,
        gameNairaSpent: run.spent,
      });
      profile.journeyHistory = profile.journeyHistory.slice(0, 30);
      if (scenario.mode === 'practitioner') {
        this.gamification.progress(profile, 'shifts', 1);
      }
      this.gamification.progress(profile, 'journeys', 1);
      profile.counters.bestJourneyScore = Math.max(profile.counters.bestJourneyScore, score);
      const baseXp = Math.max(20, Math.round((scenario.xpReward * score) / 1000));
      const worldBonus = scenario.mode === 'practitioner' ? world.effects.shiftBonusXp : 0;
      const xp = baseXp + worldBonus;
      this.gamification.addXp(profile, xp);
      profile.vitals.knowledge = clamp(profile.vitals.knowledge + 3);
      profile.vitals.stress = clamp(profile.vitals.stress - 3);
      const badges = this.gamification.evaluateBadges(profile, {
        completedShift: scenario.mode === 'practitioner',
        bestJourneyScore: score,
      });
      awards = { xp, badges, worldBonus };
      await this.analytics.track('journey_completed', userId, {
        scenarioId: scenario.id,
        mode: scenario.mode,
        meta: { score, wrongTurns: run.wrongTurns, spent: run.spent, elapsedRealMinutes },
      });
    }

    profile.updatedAt = new Date().toISOString();
    await this.store.update('journey_runs', run.id, run);
    await this.store.update('profiles', profile.id, profile);
    return {
      accepted: true,
      completed,
      wrong: false,
      feedback,
      run,
      score,
      nextStep: this.sanitizeCurrentStep(scenario.steps[run.stepIndex]),
      awards,
      worldEvent: world.event.title,
    };
  }

  async abandon(userId: string, runId: string) {
    const runRecord = await this.store.get('journey_runs', runId);
    if (!runRecord || runRecord.userId !== userId) throw new NotFoundException('Journey run not found.');
    const run = runRecord as unknown as JourneyRun;
    if (run.status !== 'active') throw new BadRequestException('Journey is not active.');
    await this.store.update('journey_runs', run.id, { status: 'abandoned' });
    const profileRecord = await this.store.findOne('profiles', { userId });
    if (profileRecord) {
      const profile = profileRecord as unknown as PlayerProfile;
      profile.activeJourneyRunId = null;
      profile.updatedAt = new Date().toISOString();
      await this.store.update('profiles', profile.id, profile);
    }
    await this.analytics.track('journey_abandoned', userId, { scenarioId: run.scenarioId, mode: run.mode });
    return { abandoned: true };
  }

  async history(userId: string) {
    const runs = (await this.store.list('journey_runs', { userId })) as unknown as JourneyRun[];
    return runs.sort((a, b) => b.startedAt.localeCompare(a.startedAt)).slice(0, 30);
  }
}
