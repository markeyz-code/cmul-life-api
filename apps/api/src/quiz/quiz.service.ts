import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as crypto from 'node:crypto';
import {
  quizPassed,
  quizPercent,
  type CourseMastery,
  type PlayerProfile,
  type QuizAttempt,
  type QuizAttemptPublic,
  type QuizQuestion,
  type QuizQuestionPublic,
  type QuizResult,
} from '@cmul/shared';
import { StoreService } from '../store/store.service';
import { GamificationService } from '../gamification/gamification.service';
import { AnalyticsService } from '../analytics/analytics.service';
import { StartQuizDto } from './quiz.dto';
import { WorldService } from '../content/world.service';

function publicQuestion(question: QuizQuestion): QuizQuestionPublic {
  const { correctOptionId, explanation, ...safe } = question;
  void correctOptionId;
  void explanation;
  return safe;
}

@Injectable()
export class QuizService {
  constructor(
    private readonly store: StoreService,
    private readonly gamification: GamificationService,
    private readonly analytics: AnalyticsService,
    private readonly world: WorldService,
  ) {}

  private durationFor(mode: QuizAttempt['mode']): number {
    if (mode === 'exam') return 30 * 60_000;
    if (mode === 'timed') return 15 * 60_000;
    if (mode === 'practical') return 20 * 60_000;
    return 45 * 60_000;
  }

  async start(userId: string, dto: StartQuizDto): Promise<QuizAttemptPublic> {
    const profileRecord = await this.store.findOne('profiles', { userId });
    if (!profileRecord) throw new NotFoundException('Create your character first.');
    const profile = profileRecord as unknown as PlayerProfile;
    const all = (await this.store.list('quiz')) as unknown as QuizQuestion[];
    let pool = all;
    if (dto.courseCode) pool = pool.filter((question) => question.courseCode === dto.courseCode);
    if (dto.mode === 'practical') pool = pool.filter((question) => question.type !== 'sba');
    if (!pool.length) throw new BadRequestException('No questions found for that selection.');
    const count = Math.min(dto.count ?? (dto.mode === 'exam' ? 20 : dto.mode === 'timed' ? 15 : 10), pool.length);
    const dueIds = new Set(profile.reviewQueue.filter((item) => new Date(item.dueAt).getTime() <= Date.now()).map((item) => item.questionId));
    const duePool = pool.filter((question) => dueIds.has(question.id));
    const ordered = [...duePool.sort(() => Math.random() - 0.5), ...pool.sort(() => Math.random() - 0.5)];
    const chosenMap = new Map<string, QuizQuestion>();
    for (const question of ordered) {
      if (chosenMap.size >= count) break;
      chosenMap.set(question.id, question);
    }
    const chosen = [...chosenMap.values()];
    const now = new Date();
    const attempt: QuizAttempt = {
      id: crypto.randomUUID(),
      userId,
      questionIds: chosen.map((question) => question.id),
      mode: dto.mode,
      courseCode: dto.courseCode,
      answers: {},
      startedAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + this.durationFor(dto.mode)).toISOString(),
    };
    await this.store.insert('quiz_attempts', attempt);
    await this.analytics.track('quiz_started', userId, { mode: dto.mode, meta: { count, courseCode: dto.courseCode } });
    return {
      id: attempt.id,
      mode: attempt.mode,
      courseCode: attempt.courseCode,
      questions: chosen.map(publicQuestion),
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
    };
  }

  async getAttempt(userId: string, id: string): Promise<QuizAttemptPublic> {
    const attempt = await this.store.get('quiz_attempts', id);
    if (!attempt || attempt.userId !== userId) throw new NotFoundException('Quiz attempt not found.');
    if (attempt.submittedAt) throw new BadRequestException('This attempt has already been submitted.');
    const questions = await Promise.all(attempt.questionIds.map((questionId) => this.store.get('quiz', questionId)));
    return {
      id: attempt.id,
      mode: attempt.mode,
      courseCode: attempt.courseCode,
      questions: (questions.filter(Boolean) as unknown as QuizQuestion[]).map(publicQuestion),
      startedAt: attempt.startedAt,
      expiresAt: attempt.expiresAt,
    };
  }

  async submit(userId: string, id: string, answers: Record<string, string>): Promise<QuizResult> {
    const attemptRecord = await this.store.get('quiz_attempts', id);
    if (!attemptRecord || attemptRecord.userId !== userId) throw new NotFoundException('Quiz attempt not found.');
    const attempt = attemptRecord as unknown as QuizAttempt;
    if (attempt.submittedAt) throw new BadRequestException('This attempt was already submitted.');
    const profileRecord = await this.store.findOne('profiles', { userId });
    if (!profileRecord) throw new NotFoundException('Profile not found.');
    const profile = profileRecord as unknown as PlayerProfile;
    const questions = (await Promise.all(
      attempt.questionIds.map(async (questionId) => (await this.store.get('quiz', questionId)) as unknown as QuizQuestion | null),
    )).filter(Boolean) as QuizQuestion[];
    let score = 0;
    const details: QuizResult['details'] = [];
    const masteryByCourse = new Map<string, CourseMastery>(profile.courseMastery.map((m) => [m.courseCode, m]));
    const now = new Date();
    const late = now.getTime() > new Date(attempt.expiresAt).getTime();
    for (const question of questions) {
      const chosenOptionId = answers[question.id];
      const correct = chosenOptionId === question.correctOptionId;
      if (correct) score += 1;
      details.push({
        questionId: question.id,
        stem: question.stem,
        chosenOptionId,
        correctOptionId: question.correctOptionId,
        correct,
        explanation: question.explanation,
      });
      const mastery = masteryByCourse.get(question.courseCode) ?? {
        courseCode: question.courseCode,
        correct: 0,
        attempted: 0,
        mastery: 0,
      };
      mastery.attempted += 1;
      if (correct) mastery.correct += 1;
      mastery.mastery = Math.round((mastery.correct / mastery.attempted) * 100);
      mastery.lastPracticedAt = now.toISOString();
      masteryByCourse.set(question.courseCode, mastery);

      const existingReview = profile.reviewQueue.find((item) => item.questionId === question.id);
      if (existingReview) {
        if (correct) {
          existingReview.interval = Math.min(60, Math.max(1, existingReview.interval) * 2);
          existingReview.ease = Math.min(3.5, existingReview.ease + 0.1);
          existingReview.dueAt = new Date(now.getTime() + existingReview.interval * 86_400_000).toISOString();
        } else {
          existingReview.interval = 1;
          existingReview.ease = Math.max(1.3, existingReview.ease - 0.25);
          existingReview.dueAt = new Date(now.getTime() + 10 * 60_000).toISOString();
        }
      } else {
        profile.reviewQueue.push({
          questionId: question.id,
          interval: correct ? 1 : 1,
          ease: correct ? 2.5 : 1.7,
          dueAt: new Date(now.getTime() + (correct ? 1 : 0.02) * 86_400_000).toISOString(),
        });
      }
    }
    const total = questions.length;
    const percent = quizPercent(score, total);
    const perfect = total > 0 && score === total;
    let xpAwarded = score * 6 + (perfect ? 20 : 0);
    profile.courseMastery = [...masteryByCourse.values()];
    this.gamification.progress(profile, 'quizzes', 1);
    this.gamification.progress(profile, 'questions', total);
    this.gamification.progress(profile, 'correct', score);
    const world = await this.world.current();
    const worldBonus = world.effects.quizBonusXp;
    this.gamification.addXp(profile, xpAwarded + worldBonus);
    if (perfect) profile.counters.perfectQuizzes += 1;
    let examResult;
    if (attempt.mode === 'exam') {
      const passed = quizPassed(percent, 50);
      examResult = {
        id: crypto.randomUUID(),
        title: attempt.courseCode ? `Mock exam · ${attempt.courseCode}` : 'Semester mock exam',
        score,
        total,
        passed,
        carryover: !passed,
        takenAt: now.toISOString(),
      };
      profile.examResults.unshift(examResult);
      profile.examResults = profile.examResults.slice(0, 20);
      profile.vitals.stress = Math.min(100, profile.vitals.stress + (passed ? 5 : 16));
      profile.vitals.knowledge = Math.min(100, profile.vitals.knowledge + Math.round(percent / 12));
      if (!passed) profile.vitals.patience = Math.max(0, profile.vitals.patience - 8);
    }
    if (worldBonus > 0) xpAwarded += worldBonus;
    const badges = this.gamification.evaluateBadges(profile, { perfectQuiz: perfect });
    profile.updatedAt = now.toISOString();
    await this.store.update('profiles', profile.id, profile);
    const submitted: QuizAttempt = {
      ...attempt,
      answers,
      submittedAt: now.toISOString(),
      score,
      total,
      passed: quizPassed(percent, 50),
      xpAwarded,
    };
    await this.store.update('quiz_attempts', attempt.id, submitted);
    await this.analytics.track('quiz_submitted', userId, {
      mode: attempt.mode,
      correct: perfect,
      meta: { percent, score, total, late },
    });
    return {
      attemptId: attempt.id,
      score,
      total,
      percent,
      passed: quizPassed(percent, 50),
      xpAwarded,
      mastery: profile.courseMastery,
      reviewQueued: profile.reviewQueue.filter((item) => new Date(item.dueAt).getTime() <= Date.now() + 60_000).length,
      details,
      badgesAwarded: badges,
      profileXp: profile.xp,
      level: profile.level,
      worldBonus,
    };
  }

  async reviewSummary(userId: string) {
    const profileRecord = await this.store.findOne('profiles', { userId });
    const profile = profileRecord as unknown as PlayerProfile | null;
    if (!profile) throw new NotFoundException('Profile not found.');
    const due = profile.reviewQueue.filter((item) => new Date(item.dueAt).getTime() <= Date.now());
    const allQuestions = (await this.store.list('quiz')) as unknown as QuizQuestion[];
    const dueQuestions = due
      .map((item) => allQuestions.find((question) => question.id === item.questionId))
      .filter(Boolean)
      .map((question) => ({
        id: question!.id,
        courseCode: question!.courseCode,
        stem: question!.stem,
        dueAt: due.find((item) => item.questionId === question!.id)?.dueAt,
      }));
    return {
      dueCount: due.length,
      dueQuestions,
      mastery: profile.courseMastery,
      totalReviewItems: profile.reviewQueue.length,
    };
  }

  async history(userId: string) {
    const attempts = (await this.store.list('quiz_attempts', { userId })) as unknown as QuizAttempt[];
    return attempts
      .filter((attempt) => attempt.submittedAt)
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, 30)
      .map((attempt) => ({
        id: attempt.id,
        mode: attempt.mode,
        courseCode: attempt.courseCode,
        score: attempt.score,
        total: attempt.total,
        percent: quizPercent(attempt.score ?? 0, attempt.total ?? 0),
        submittedAt: attempt.submittedAt,
      }));
  }
}
