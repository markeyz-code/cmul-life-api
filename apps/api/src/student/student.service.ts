import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { config } from '../config';
import { StoreService } from '../store/store.service';
import { GamificationService } from '../gamification/gamification.service';
import { AnalyticsService } from '../analytics/analytics.service';
import type {
  ClerkingCase,
  OsceStation,
  PlayerProfile,
  TimetableSession,
} from '@cmul/shared';
import { advanceClock, clamp } from '@cmul/shared';

interface TimetableFile {
  sampleData: boolean;
  disclaimer: string;
  cohorts: Record<
    string,
    {
      phase: string;
      title: string;
      sessions: Omit<TimetableSession, 'sampleData'>[];
    }
  >;
  examWindows: { id: string; title: string; week: number; note: string }[];
  postings: { id: string; name: string; focus: string; sampleData: boolean }[];
}

@Injectable()
export class StudentService {
  private timetableCache: TimetableFile | null = null;

  constructor(
    private readonly store: StoreService,
    private readonly gamification: GamificationService,
    private readonly analytics: AnalyticsService,
  ) {}

  private timetable(): TimetableFile {
    if (this.timetableCache) return this.timetableCache;
    const file = path.join(config.contentDir, 'timetable.json');
    if (!fs.existsSync(file)) throw new NotFoundException('Timetable sample content is missing.');
    this.timetableCache = JSON.parse(fs.readFileSync(file, 'utf8')) as TimetableFile;
    return this.timetableCache;
  }

  private async profile(userId: string): Promise<PlayerProfile> {
    const record = await this.store.findOne('profiles', { userId });
    if (!record) throw new NotFoundException('Create your character first.');
    return record as unknown as PlayerProfile;
  }

  async timetableFor(userId: string) {
    const profile = await this.profile(userId);
    if (profile.mode !== 'student' || !profile.student) {
      throw new BadRequestException('The timetable is available in Student mode.');
    }
    const file = this.timetable();
    const cohort = file.cohorts[String(profile.student.level)];
    if (!cohort) throw new NotFoundException('No sample timetable for that level yet.');
    const sessions: TimetableSession[] = cohort.sessions.map((session) => ({
      ...session,
      sampleData: true,
    }));
    const nowMinutes = profile.clock.hour * 60 + profile.clock.minute;
    const today = sessions
      .filter((session) => session.day === profile.clock.weekday)
      .sort((a, b) => a.startMinute - b.startMinute);
    const active =
      today.find((session) => nowMinutes >= session.startMinute - 120 && nowMinutes <= session.endMinute + 180) ?? null;
    const next = today.find((session) => session.startMinute > nowMinutes) ?? today[0] ?? null;
    return {
      level: profile.student.level,
      phase: profile.student.phase,
      title: cohort.title,
      sessions,
      today,
      active,
      next,
      clock: profile.clock,
      attendance: profile.student.attendance,
      attendanceCount: profile.student.attendance.length,
      examWindows: file.examWindows,
      postings: file.postings,
      sampleData: file.sampleData,
      disclaimer: file.disclaimer,
    };
  }

  async checkIn(userId: string, sessionId: string, zoneId: string) {
    const profile = await this.profile(userId);
    if (profile.mode !== 'student' || !profile.student) {
      throw new BadRequestException('Attendance check-in is for Student mode.');
    }
    const cohort = this.timetable().cohorts[String(profile.student.level)];
    if (!cohort) throw new NotFoundException('Timetable not found.');
    const session = cohort.sessions.find((item) => item.id === sessionId);
    if (!session) throw new NotFoundException('Class session not found.');
    if (session.day !== profile.clock.weekday) {
      throw new BadRequestException(
        `That class is scheduled for day ${session.day + 1}; today is day ${profile.clock.weekday + 1}. Check the timetable.`,
      );
    }
    const nowMinutes = profile.clock.hour * 60 + profile.clock.minute;
    if (nowMinutes < session.startMinute - 180 || nowMinutes > session.endMinute + 180) {
      throw new BadRequestException(
        `Check-in opens around the class time (${formatMinutes(session.startMinute)}–${formatMinutes(session.endMinute)} game time).`,
      );
    }
    if (session.zoneId !== zoneId) {
      throw new BadRequestException(`That class is scheduled at ${session.zoneName}. You are checking in somewhere else.`);
    }
    const already = profile.student.attendance.some(
      (record) => record.sessionId === session.id && record.gameDay === profile.clock.day,
    );
    if (already) throw new BadRequestException('Attendance already recorded for this session today.');
    profile.student.attendance.unshift({
      sessionId: session.id,
      courseCode: session.courseCode,
      attendedAt: new Date().toISOString(),
      gameDay: profile.clock.day,
    });
    profile.student.attendance = profile.student.attendance.slice(0, 120);
    profile.vitals.knowledge = clamp(profile.vitals.knowledge + 2);
    profile.vitals.stress = clamp(profile.vitals.stress - 1);
    profile.needs.energy = clamp(profile.needs.energy - 4);
    profile.clock = advanceClock(profile.clock, 30);
    this.gamification.progress(profile, 'lectures', 1);
    this.gamification.addXp(profile, 12);
    const badges = this.gamification.evaluateBadges(profile);
    profile.updatedAt = new Date().toISOString();
    await this.store.update('profiles', profile.id, profile);
    await this.analytics.track('attendance_checkin', userId, {
      mode: 'student',
      meta: { sessionId, courseCode: session.courseCode },
    });
    return {
      profile,
      session,
      xp: 12,
      badges,
      note: 'Attendance recorded for this game day. Real attendance policies may differ — verify with CMUL.',
    };
  }

  async postings(userId: string) {
    const profile = await this.profile(userId);
    if (profile.mode !== 'student' || !profile.student) {
      throw new BadRequestException('Postings are available in Student mode.');
    }
    const file = this.timetable();
    return {
      phase: profile.student.phase,
      level: profile.student.level,
      activePostings: profile.student.postings,
      availablePostings: file.postings,
      clinicalReady: profile.student.level >= 400,
      note:
        profile.student.level >= 400
          ? 'Posting rotation sequence is sample content. Verify your official CMUL rotation schedule.'
          : 'Clinical postings begin in the clinical phase in this sample pathway.',
      verifyFlag: 'Sample educational content. Verify with official CMUL or LUTH sources.',
    };
  }

  async clerkingCases() {
    const cases = (await this.store.list('clerking_cases')) as unknown as ClerkingCase[];
    return cases.map((item) => ({
      ...item,
      stages: item.stages.map((stage) => ({
        id: stage.id,
        title: stage.title,
        prompt: stage.prompt,
        options: stage.options.map(({ id, label }) => ({ id, label })),
      })),
    }));
  }

  async clerkingCase(id: string) {
    const record = await this.store.get('clerking_cases', id);
    if (!record) throw new NotFoundException('Clerking case not found.');
    const item = record as unknown as ClerkingCase;
    return {
      ...item,
      stages: item.stages.map((stage) => ({
        id: stage.id,
        title: stage.title,
        prompt: stage.prompt,
        options: stage.options.map(({ id, label }) => ({ id, label })),
      })),
    };
  }

  async clerkingStage(userId: string, caseId: string, stageId: string, optionId: string) {
    const record = await this.store.get('clerking_cases', caseId);
    if (!record) throw new NotFoundException('Clerking case not found.');
    const item = record as unknown as ClerkingCase;
    const stage = item.stages.find((entry) => entry.id === stageId);
    if (!stage) throw new NotFoundException('Clerking stage not found.');
    const option = stage.options.find((entry) => entry.id === optionId);
    if (!option) throw new BadRequestException('Choose a listed option.');
    await this.analytics.track('clerking_stage', userId, {
      mode: 'student',
      correct: option.correct,
      meta: { caseId, stageId, optionId },
    });
    return {
      correct: option.correct,
      feedback: option.feedback,
      stageId,
      teachingPoint: option.correct ? item.teachingPoint : undefined,
    };
  }

  async completeClerking(userId: string, caseId: string, answers: Record<string, string>) {
    const record = await this.store.get('clerking_cases', caseId);
    if (!record) throw new NotFoundException('Clerking case not found.');
    const item = record as unknown as ClerkingCase;
    let score = 0;
    const details = item.stages.map((stage) => {
      const chosen = stage.options.find((option) => option.id === answers[stage.id]);
      const correctOption = stage.options.find((option) => option.correct);
      if (chosen?.correct) score += 1;
      return {
        stageId: stage.id,
        title: stage.title,
        chosenOptionId: chosen?.id,
        correctOptionId: correctOption?.id,
        correct: Boolean(chosen?.correct),
        feedback: chosen?.feedback ?? 'No option selected.',
      };
    });
    const total = item.stages.length;
    const percent = Math.round((score / total) * 100);
    const profile = await this.profile(userId);
    const xp = Math.round(percent / 4);
    this.gamification.addXp(profile, xp);
    profile.vitals.knowledge = clamp(profile.vitals.knowledge + Math.round(percent / 20));
    const badges = this.gamification.evaluateBadges(profile);
    profile.updatedAt = new Date().toISOString();
    await this.store.update('profiles', profile.id, profile);
    await this.analytics.track('clerking_completed', userId, {
      mode: 'student',
      correct: percent >= 60,
      meta: { caseId, percent, score, total },
    });
    return {
      caseId,
      score,
      total,
      percent,
      passed: percent >= 60,
      details,
      teachingPoint: item.teachingPoint,
      verifyFlag: item.verifyFlag,
      xp,
      badges,
      profile,
    };
  }

  async osceStations() {
    const stations = (await this.store.list('osce_stations')) as unknown as OsceStation[];
    return stations.map((station) => ({ ...station, correctOrder: [] }));
  }

  async submitOsce(userId: string, stationId: string, order: number[]) {
    const record = await this.store.get('osce_stations', stationId);
    if (!record) throw new NotFoundException('OSCE station not found.');
    const station = record as unknown as OsceStation;
    if (!Array.isArray(order) || order.length !== station.steps.length) {
      throw new BadRequestException('Submit a complete ordered list of steps.');
    }
    const correctCount = station.correctOrder.filter((value, index) => value === order[index]).length;
    const percent = Math.round((correctCount / station.steps.length) * 100);
    const profile = await this.profile(userId);
    if (profile.mode !== 'student') throw new BadRequestException('OSCE stations are for Student mode.');
    const xp = Math.max(10, Math.round(percent / 3));
    this.gamification.addXp(profile, xp);
    profile.vitals.knowledge = clamp(profile.vitals.knowledge + Math.round(percent / 25));
    profile.vitals.stress = clamp(profile.vitals.stress + 3);
    const badges = this.gamification.evaluateBadges(profile);
    profile.updatedAt = new Date().toISOString();
    await this.store.update('profiles', profile.id, profile);
    await this.analytics.track('osce_completed', userId, {
      mode: 'student',
      correct: percent >= 60,
      meta: { stationId, percent },
    });
    return {
      stationId,
      percent,
      correctCount,
      total: station.steps.length,
      passed: percent >= 60,
      correctOrder: station.correctOrder,
      steps: station.steps,
      teachingPoint: station.teachingPoint,
      xp,
      badges,
      profile,
    };
  }

  private academicProgress(profile: PlayerProfile) {
    const student = profile.student!;
    const lastPromotion = student.lastPromotionAt ? new Date(student.lastPromotionAt).getTime() : 0;
    const passedSince = profile.examResults.filter(
      (result) => result.passed && new Date(result.takenAt).getTime() > lastPromotion,
    );
    const masteryCourses = profile.courseMastery.filter((entry) => entry.attempted > 0 && entry.mastery >= 50);
    const semester = student.semester ?? 1;
    const graduated = Boolean(student.graduated);
    const needsLevelUp = semester >= 2 && student.level < 600;
    const nextLevel = graduated ? student.level : needsLevelUp ? student.level + 100 : student.level;
    const nextSemester = graduated ? semester : semester >= 2 ? 1 : 2;
    const eligible = !graduated && passedSince.length >= 1 && masteryCourses.length >= 3;
    return {
      level: student.level,
      phase: student.phase,
      semester,
      graduated,
      eligible,
      next: graduated
        ? null
        : {
            level: nextLevel,
            semester: nextSemester,
            graduation: student.level >= 600 && semester >= 2,
            label:
              student.level >= 600 && semester >= 2
                ? 'Graduate'
                : `MBBS ${nextLevel} · Semester ${nextSemester}`,
          },
      requirements: {
        passedMockExams: passedSince.length,
        requiredPassedMockExams: 1,
        masteryCourses: masteryCourses.length,
        requiredMasteryCourses: 3,
      },
      recentExam: profile.examResults.slice(0, 3),
      history: student.promotionHistory ?? [],
      note: 'Semester review is fictional. It is not official academic progression and does not replace CMUL assessments.',
    };
  }

  async progress(userId: string) {
    const profile = await this.profile(userId);
    if (profile.mode !== 'student' || !profile.student) {
      throw new BadRequestException('Academic progression is available in Student mode.');
    }
    return this.academicProgress(profile);
  }

  async promote(userId: string) {
    const profile = await this.profile(userId);
    if (profile.mode !== 'student' || !profile.student) {
      throw new BadRequestException('Academic progression is available in Student mode.');
    }
    const current = this.academicProgress(profile);
    if (current.graduated) throw new BadRequestException('You have already graduated in this game.');
    if (!current.eligible) {
      throw new BadRequestException(
        `Semester review needs ${current.requirements.requiredPassedMockExams} passing mock exam since your last review and ${current.requirements.requiredMasteryCourses} courses at 50%+ mastery.`,
      );
    }
    const student = profile.student;
    const semester = student.semester ?? 1;
    const now = new Date().toISOString();
    const graduating = student.level >= 600 && semester >= 2;
    let nextLevel = student.level;
    let nextSemester: 1 | 2 = semester;
    if (!graduating) {
      if (semester >= 2) {
        nextLevel = Math.min(600, student.level + 100);
        nextSemester = 1;
      } else {
        nextSemester = 2;
      }
    } else {
      nextSemester = 2;
    }
    profile.student = {
      ...student,
      level: nextLevel,
      phase: nextLevel <= 200 ? 'preclinical' : nextLevel === 300 ? 'paraclinical' : 'clinical',
      postings: clinicalPostingsFor(nextLevel),
      semester: nextSemester,
      graduated: graduating,
      lastPromotionAt: now,
      promotionHistory: [
        ...(student.promotionHistory ?? []),
        { level: nextLevel, semester: nextSemester, promotedAt: now, graduated: graduating },
      ].slice(-16),
    };
    profile.clock = advanceClock(profile.clock, 7 * 24 * 60);
    this.gamification.addXp(profile, graduating ? 500 : 80);
    const badges = this.gamification.evaluateBadges(profile);
    profile.updatedAt = now;
    await this.store.update('profiles', profile.id, profile);
    await this.analytics.track(graduating ? 'student_graduated' : 'student_promoted', userId, {
      mode: 'student',
      meta: { level: nextLevel, semester: nextSemester },
    });
    return {
      profile,
      progress: this.academicProgress(profile),
      graduating,
      badges,
      message: graduating
        ? 'MBBS pathway complete in-game. Convocation unlocked — this has no real academic standing.'
        : `Semester review passed. You are now in MBBS ${nextLevel}, semester ${nextSemester}.`,
    };
  }

  async examInfo(userId: string) {
    const profile = await this.profile(userId);
    return {
      season: profile.clock.season,
      semesterWeek: profile.clock.semesterWeek,
      stress: profile.vitals.stress,
      knowledge: profile.vitals.knowledge,
      examWindows: this.timetable().examWindows,
      results: profile.examResults,
      carryovers: profile.examResults.filter((result) => result.carryover).length,
      note: 'Mock exams use sample questions. Passing in-game has no real academic standing.',
      disclaimer: this.timetable().disclaimer,
      mastery: profile.courseMastery,
    };
  }
}

function clinicalPostingsFor(level: number): string[] {
  if (level < 400) return [];
  if (level === 400) return ['Internal Medicine', 'Surgery'];
  if (level === 500) return ['Paediatrics', 'Obstetrics & Gynaecology', 'Community Health'];
  return ['Medicine', 'Surgery', 'Paediatrics', 'O&G', 'Psychiatry', 'Community Health'];
}

function formatMinutes(totalMinutes: number): string {
  return `${String(Math.floor(totalMinutes / 60)).padStart(2, '0')}:${String(totalMinutes % 60).padStart(2, '0')}`;
}
