import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import type { Scenario, QuizQuestion } from '@cmul/shared';
import { AppModule } from '../src/app.module';

interface Player {
  token: string;
  refreshToken: string;
  userId: string;
  email: string;
  password: string;
}

const CONTENT = path.resolve(__dirname, '../../../content');
const scenarioBank = JSON.parse(fs.readFileSync(path.join(CONTENT, 'scenarios.json'), 'utf8')) as Scenario[];
const quizBank = JSON.parse(fs.readFileSync(path.join(CONTENT, 'quiz-bank.json'), 'utf8')) as QuizQuestion[];

describe('CMUL Life API (e2e)', () => {
  let app: INestApplication;
  let http: any;
  let student: Player;
  let patient: Player;
  let adminToken: string;

  const signup = async (email: string, password = 'E2eLife2026!', displayName = 'E2E Player'): Promise<Player> => {
    const res = await request(http)
      .post('/api/auth/signup')
      .send({ email, displayName, password, consent: true, ageConfirm: true })
      .expect(201);
    return { token: res.body.accessToken, refreshToken: res.body.refreshToken, userId: res.body.user.id, email, password };
  };

  const createStudent = async (player: Player) => {
    const res = await request(http)
      .post('/api/game/character')
      .set('Authorization', `Bearer ${player.token}`)
      .send({ mode: 'student', displayName: 'E2E Student', studentLevel: 400, studentProgram: 'MBBS', avatar: { skin: '#5C3317', outfit: '#0B3D2E', accessory: 'lanyard', hair: 'afro', hairColor: '#1A120C', facialHair: 'beard', pattern: 'ankara' } })
      .expect(201);
    expect(res.body.mode).toBe('student');
    expect(res.body.money).toBeGreaterThan(0);
    expect(res.body.avatar.hairColor).toBe('#1A120C');
    expect(res.body.avatar.facialHair).toBe('beard');
    expect(res.body.avatar.pattern).toBe('ankara');
  };

  const masterCourse = async (player: Player, courseCode: string, count = 3) => {
    const start = await request(http)
      .post('/api/quiz/start')
      .set('Authorization', `Bearer ${player.token}`)
      .send({ mode: 'practice', courseCode, count })
      .expect(201);
    const answers: Record<string, string> = {};
    for (const question of start.body.questions) {
      answers[question.id] = quizBank.find((item) => item.id === question.id)!.correctOptionId;
    }
    return request(http)
      .post(`/api/quiz/attempts/${start.body.id}/submit`)
      .set('Authorization', `Bearer ${player.token}`)
      .send({ answers })
      .expect(201);
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    http = app.getHttpServer();

    student = await signup(`student-e2e-${Date.now()}@example.com`);
    await createStudent(student);
    patient = await signup(`patient-e2e-${Date.now()}@example.com`);
    await request(http)
      .post('/api/game/character')
      .set('Authorization', `Bearer ${patient.token}`)
      .send({ mode: 'patient', displayName: 'E2E Patient', complaint: 'Fictional fever follow-up' })
      .expect(201);
    const admin = await request(http)
      .post('/api/auth/login')
      .send({ identifier: 'admin@cmul.life', password: 'AdminLife2026!' })
      .expect(200);
    adminToken = admin.body.accessToken;
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  it('serves health and seeded content without leaking quiz answers', async () => {
    const health = await request(http).get('/api/health').expect(200);
    expect(health.body.status).toBe('ok');
    expect(health.body.content.questions).toBe(100);

    const map = await request(http).get('/api/content/map').expect(200);
    expect(map.body.locations.length).toBe(39);
    expect(map.body.locations.every((zone: any) => Boolean(zone.verifyFlag))).toBe(true);

    const scenarios = await request(http).get('/api/content/scenarios').expect(200);
    expect(scenarios.body.filter((scenario: any) => scenario.mode === 'patient')).toHaveLength(3);
    expect(scenarios.body.filter((scenario: any) => scenario.mode === 'visitor')).toHaveLength(2);
    expect(scenarios.body.filter((scenario: any) => scenario.mode === 'practitioner')).toHaveLength(2);
    expect(JSON.stringify(scenarios.body)).not.toContain('"correct":true');
    expect(JSON.stringify(scenarios.body)).not.toContain('expectedTerms');

    const world = await request(http).get('/api/content/world-state').expect(200);
    expect(world.body.event.title).toBeTruthy();
    expect(world.body.effects).toBeDefined();
  });

  it('signs up, restores the session, rotates refresh tokens and rejects reuse', async () => {
    const me = await request(http).get('/api/auth/me').set('Authorization', `Bearer ${student.token}`).expect(200);
    expect(me.body.user.email).toBe(student.email);
    expect(me.body.profile.mode).toBe('student');

    const refreshed = await request(http).post('/api/auth/refresh').send({ refreshToken: student.refreshToken }).expect(200);
    expect(refreshed.body.accessToken).toBeTruthy();
    expect(refreshed.body.refreshToken).not.toBe(student.refreshToken);
    await request(http).post('/api/auth/refresh').send({ refreshToken: student.refreshToken }).expect(401);
    student.token = refreshed.body.accessToken;
    student.refreshToken = refreshed.body.refreshToken;
    await request(http).get('/api/game/profile').set('Authorization', `Bearer ${student.token}`).expect(200);
  });

  it('denies player access to admin APIs and allows admin analytics', async () => {
    await request(http).get('/api/admin/analytics').set('Authorization', `Bearer ${student.token}`).expect(403);
    const analytics = await request(http).get('/api/admin/analytics').set('Authorization', `Bearer ${adminToken}`).expect(200);
    expect(analytics.body.totalUsers).toBeGreaterThan(0);
    expect(analytics.body.modeBreakdown.length).toBeGreaterThan(0);
  });

  it('applies zone-gated actions, money and locked areas', async () => {
    const cafeteriaAction = await request(http)
      .post('/api/game/action')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ type: 'eat', zoneId: 'cafeteria' })
      .expect(201);
    expect(cafeteriaAction.body.profile.needs.hunger).toBeGreaterThan(50);
    expect(cafeteriaAction.body.profile.money).toBeLessThan(4500);

    await request(http)
      .post('/api/game/action')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ type: 'study', zoneId: 'cafeteria' })
      .expect(400);

    await request(http)
      .post('/api/game/action')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ type: 'fun', zoneId: 'theatre-complex' })
      .expect(400);

    await new Promise((resolve) => setTimeout(resolve, 1000));
    const transport = await request(http)
      .post('/api/game/action')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ type: 'transport', zoneId: 'transport-park' })
      .expect(201);
    expect(transport.body.message).toMatch(/fictional/i);
  });

  it('serves the fictional cast and awards a conversation once', async () => {
    const npcs = await request(http).get('/api/content/npcs').expect(200);
    expect(npcs.body.length).toBeGreaterThanOrEqual(40);
    const hospitalCast = npcs.body.filter((npc: any) => npc.scene === 'hospital');
    expect(hospitalCast.length).toBeGreaterThanOrEqual(30);
    const guard = npcs.body.find((npc: any) => npc.id === 'security-gate');
    expect(guard.topics.length).toBeGreaterThan(0);
    const talk = await request(http)
      .post('/api/game/npc-talk')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ npcId: 'security-gate', topicId: guard.topics[0].id })
      .expect(201);
    expect(talk.body.response.length).toBeGreaterThan(20);
    expect(talk.body.firstTime).toBe(true);
    expect(talk.body.xpAwarded).toBeGreaterThan(0);
  });

  it('scores a quiz on the server and never exposes the key before submission', async () => {
    const start = await request(http)
      .post('/api/quiz/start')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ mode: 'practice', courseCode: 'ANA101', count: 5 })
      .expect(201);
    expect(start.body.questions).toHaveLength(5);
    expect(start.body.questions.some((question: any) => 'correctOptionId' in question)).toBe(false);
    const answers: Record<string, string> = {};
    for (const question of start.body.questions) {
      answers[question.id] = quizBank.find((item) => item.id === question.id)!.correctOptionId;
    }
    const result = await request(http)
      .post(`/api/quiz/attempts/${start.body.id}/submit`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers })
      .expect(201);
    expect(result.body.score).toBe(5);
    expect(result.body.percent).toBe(100);
    expect(result.body.details.every((detail: any) => detail.correct)).toBe(true);
    expect(result.body.mastery.find((entry: any) => entry.courseCode === 'ANA101').mastery).toBe(100);
    await masterCourse(student, 'PHS101', 3);
    await masterCourse(student, 'BCH101', 3);
    await request(http)
      .post(`/api/quiz/attempts/${start.body.id}/submit`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers })
      .expect(400);
  });

  it('scores a full wayfinding journey with a wrong turn and printable guide', async () => {
    const scenario = scenarioBank.find((entry) => entry.id === 'patient-new-opd-card')!;
    const start = await request(http)
      .post(`/api/journeys/${scenario.id}/start`)
      .set('Authorization', `Bearer ${student.token}`)
      .expect(201);
    let run = start.body.run;
    let current = start.body.currentStep;
    const wrong = await request(http)
      .post(`/api/journeys/runs/${run.id}/step`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ stepId: current.id, zoneId: 'cafeteria' })
      .expect(201);
    expect(wrong.body.wrong).toBe(true);
    expect(wrong.body.run.wrongTurns).toBe(1);

    let completed: any = null;
    for (let guard = 0; guard < 20 && !completed; guard += 1) {
      const hidden = scenario.steps.find((entry) => entry.id === current.id)!;
      const body: any = { stepId: current.id };
      if (hidden.type === 'navigate') body.zoneId = hidden.targetZoneIds![0];
      if (hidden.type === 'choose' || hidden.type === 'queue') body.choiceId = hidden.choices!.find((choice) => choice.correct)!.id;
      if (hidden.type === 'write') body.note = `${hidden.expectedTerms!.join(' ')} complete fictional structured handover.`;
      const step = await request(http)
        .post(`/api/journeys/runs/${run.id}/step`)
        .set('Authorization', `Bearer ${student.token}`)
        .send(body)
        .expect(201);
      if (step.body.completed) {
        completed = step.body;
        break;
      }
      current = step.body.nextStep;
    }
    expect(completed).toBeTruthy();
    expect(completed.score).toBeGreaterThan(0);
    expect(completed.score).toBeLessThanOrEqual(1000);
    expect(completed.awards.xp).toBeGreaterThan(0);

    const guide = await request(http).get(`/api/content/scenarios/${scenario.id}/guide`).expect(200);
    expect(guide.body.guide.length).toBeGreaterThan(3);
    expect(guide.body.verifyFlag).toMatch(/verify/i);
    expect(JSON.stringify(guide.body)).not.toContain('"correct":true');
    expect(JSON.stringify(guide.body)).not.toContain('expectedTerms');

    const history = await request(http).get('/api/journeys/history').set('Authorization', `Bearer ${student.token}`).expect(200);
    expect(history.body[0].status).toBe('completed');
    const analytics = await request(http).get('/api/admin/analytics').set('Authorization', `Bearer ${adminToken}`).expect(200);
    expect(analytics.body.journeysCompleted).toBeGreaterThan(0);
  });

  it('promotes a student after a passing mock exam and three mastered courses', async () => {
    const exam = await request(http)
      .post('/api/quiz/start')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ mode: 'exam', count: 20 })
      .expect(201);
    const answers: Record<string, string> = {};
    for (const question of exam.body.questions) {
      answers[question.id] = quizBank.find((item) => item.id === question.id)!.correctOptionId;
    }
    const result = await request(http)
      .post(`/api/quiz/attempts/${exam.body.id}/submit`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ answers })
      .expect(201);
    expect(result.body.percent).toBe(100);

    const progress = await request(http).get('/api/student/progress').set('Authorization', `Bearer ${student.token}`).expect(200);
    expect(progress.body.eligible).toBe(true);
    expect(progress.body.requirements.masteryCourses).toBeGreaterThanOrEqual(3);
    const promo = await request(http).post('/api/student/promote').set('Authorization', `Bearer ${student.token}`).expect(201);
    expect(promo.body.graduating).toBe(false);
    expect(promo.body.profile.student.semester).toBe(2);
    expect(promo.body.profile.student.level).toBe(400);
    expect(promo.body.progress.history.length).toBe(1);
  });

  it('supports student attendance, clerking, OSCE and exam desk', async () => {
    const timetable = await request(http).get('/api/student/timetable').set('Authorization', `Bearer ${student.token}`).expect(200);
    expect(timetable.body.sessions.length).toBeGreaterThan(10);
    const session = timetable.body.today[0] ?? timetable.body.sessions[0];
    const attendance = await request(http)
      .post('/api/student/attendance')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ sessionId: session.id, zoneId: session.zoneId })
      .expect(201);
    expect(attendance.body.xp).toBeGreaterThan(0);

    const cases = await request(http).get('/api/student/clerking').set('Authorization', `Bearer ${student.token}`).expect(200);
    expect(cases.body.length).toBeGreaterThanOrEqual(3);
    expect(JSON.stringify(cases.body)).not.toContain('"correct":true');
    const osceStations = await request(http).get('/api/content/osce-stations').expect(200);
    expect(osceStations.body.length).toBeGreaterThanOrEqual(5);
    expect(osceStations.body[0].correctOrder).toEqual([]);
    const submit = await request(http)
      .post(`/api/student/osce/${osceStations.body[0].id}/submit`)
      .set('Authorization', `Bearer ${student.token}`)
      .send({ order: [5, 4, 3, 2, 1, 0] })
      .expect(201);
    expect(submit.body.total).toBe(6);
    const exams = await request(http).get('/api/student/exams').set('Authorization', `Bearer ${student.token}`).expect(200);
    expect(exams.body.examWindows.length).toBeGreaterThan(0);
  });

  it('supports friendships, mentorship requests and study groups', async () => {
    const players = await request(http).get('/api/social/players').set('Authorization', `Bearer ${student.token}`).expect(200);
    expect(players.body.some((player: any) => player.userId === patient.userId)).toBe(true);
    const friendRequest = await request(http)
      .post('/api/social/friends/request')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ targetUserId: patient.userId })
      .expect(201);
    const accepted = await request(http)
      .post(`/api/social/friends/${friendRequest.body.id}/respond`)
      .set('Authorization', `Bearer ${patient.token}`)
      .send({ accept: true })
      .expect(201);
    expect(accepted.body.status).toBe('accepted');
    const group = await request(http)
      .post('/api/social/groups')
      .set('Authorization', `Bearer ${student.token}`)
      .send({ name: 'E2E Study Crew', description: 'Fictional test group', courseCode: 'ANA101', meetingZoneId: 'cmul-library' })
      .expect(201);
    const joined = await request(http)
      .post(`/api/social/groups/${group.body.id}/join`)
      .set('Authorization', `Bearer ${patient.token}`)
      .expect(201);
    expect(joined.body.memberIds).toContain(patient.userId);
    const leaderboard = await request(http).get('/api/game/leaderboard?period=all').set('Authorization', `Bearer ${student.token}`).expect(200);
    expect(leaderboard.body.length).toBeGreaterThan(0);
  });

  it('runs dev school-email verification and account deletion with cascade', async () => {
    const email = `student-verify-${Date.now()}@cmul.edu.ng`;
    const account = await signup(email);
    const requestCode = await request(http)
      .post('/api/auth/school-email/request')
      .set('Authorization', `Bearer ${account.token}`)
      .expect(201);
    expect(requestCode.body.devCode).toMatch(/^\d{6}$/);
    await request(http)
      .post('/api/auth/school-email/confirm')
      .set('Authorization', `Bearer ${account.token}`)
      .send({ code: requestCode.body.devCode })
      .expect(201);
    const me = await request(http).get('/api/auth/me').set('Authorization', `Bearer ${account.token}`).expect(200);
    expect(me.body.user.schoolEmailVerified).toBe(true);

    const deleteAccount = await request(http)
      .delete('/api/auth/account')
      .set('Authorization', `Bearer ${account.token}`)
      .send({ password: account.password, confirmation: 'DELETE' })
      .expect(200);
    expect(deleteAccount.body.deleted).toBe(true);
    await request(http).get('/api/game/profile').set('Authorization', `Bearer ${account.token}`).expect(401);
  });

  it('imports quiz content as CSV with validation and reports errors', async () => {
    const csv = [
      'courseCode,courseTitle,phase,type,difficulty,stem,option1,option2,option3,option4,correctOptionId,explanation,tags,sourceNote',
      'TST101,Test Course,preclinical,sba,easy,"Sample stem, with comma?","Option A","Option B","Option C","Option D",A,Sample explanation,sample|import,Sample note',
      'TST101,Test Course,preclinical,sba,easy,"Broken question","Only one",,,,,A,Missing options,sample,Bad row',
    ].join('\n');
    const result = await request(http)
      .post('/api/admin/import/quiz')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ format: 'csv', data: csv })
      .expect(201);
    expect(result.body.imported).toBe(1);
    expect(result.body.skipped).toBe(1);
    expect(result.body.errors.length).toBe(1);
    const bank = await request(http).get('/api/admin/quiz?q=Sample%20stem').set('Authorization', `Bearer ${adminToken}`).expect(200);
    expect(bank.body.length).toBe(1);
  });

  it('moderates reports and protects admin-only analytics from editors', async () => {
    const reports = await request(http).get('/api/admin/reports?status=open').set('Authorization', `Bearer ${adminToken}`).expect(200);
    expect(reports.body.length).toBeGreaterThan(0);
    const moderated = await request(http)
      .post(`/api/admin/reports/${reports.body[0].id}/moderate`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ action: 'dismiss' })
      .expect(201);
    expect(moderated.body.moderated).toBe(true);
    const loginEditor = await request(http)
      .post('/api/auth/login')
      .send({ identifier: 'editor@cmul.life', password: 'CampusLife2026!' })
      .expect(200);
    await request(http).get('/api/admin/analytics').set('Authorization', `Bearer ${loginEditor.body.accessToken}`).expect(403);
    await request(http).get('/api/admin/map').set('Authorization', `Bearer ${loginEditor.body.accessToken}`).expect(200);
  });
});

describe('Survey submissions', () => {
  let app: INestApplication;
  let http: any;
  let adminToken: string;

  beforeAll(async () => {
    process.env.SURVEY_INGEST_KEY = 'e2e-survey-key';
    // config is loaded before this block; set the runtime fields directly for the test.
    const { config } = await import('../src/config');
    config.surveyOpen = true;
    config.surveyIngestKey = 'e2e-survey-key';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
    http = app.getHttpServer();
    const admin = await request(http)
      .post('/api/auth/login')
      .send({ identifier: 'admin@cmul.life', password: 'AdminLife2026!' })
      .expect(200);
    adminToken = admin.body.accessToken;
  }, 60_000);

  afterAll(async () => {
    await app?.close();
  });

  it('refuses submissions while the survey is closed', async () => {
    const { config } = await import('../src/config');
    const previous = config.surveyOpen;
    config.surveyOpen = false;
    try {
      await request(http)
        .post('/api/surveys')
        .set('x-survey-ingest-key', 'e2e-survey-key')
        .send({ audience: 'staff', consent: true, answers: { 'staff-q1': 'Internal Medicine' } })
        .expect(403);
    } finally {
      config.surveyOpen = previous;
    }
  });

  it('rejects submissions without the ingest key', async () => {
    await request(http)
      .post('/api/surveys')
      .send({ audience: 'students', consent: true, answers: { 'student-q1': 'Nursing' } })
      .expect(401);
  });

  it('stores anonymous answers and returns an admin export', async () => {
    const submitted = await request(http)
      .post('/api/surveys')
      .set('x-survey-ingest-key', 'e2e-survey-key')
      .send({
        audience: 'students',
        consent: true,
        answers: { 'student-q1': 'Nursing', 'student-q1__other': 'Another programme' },
      })
      .expect(201);
    expect(submitted.body.id).toBeTruthy();

    const list = await request(http)
      .get('/api/admin/surveys?audience=students')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(list.body.total).toBe(1);
    expect(list.body.responses[0].answers['student-q1']).toBe('Nursing');

    const csv = await request(http)
      .get('/api/admin/surveys/export.csv?audience=students')
      .set('Authorization', `Bearer ${adminToken}`)
      .expect(200);
    expect(csv.text).toContain('student-q1');
    expect(csv.text).toContain('Nursing');
  });

  it('rejects an invalid audience and missing consent', async () => {
    await request(http)
      .post('/api/surveys')
      .set('x-survey-ingest-key', 'e2e-survey-key')
      .send({ audience: 'nobody', consent: true, answers: { 'x': 'y' } })
      .expect(400);
    await request(http)
      .post('/api/surveys')
      .set('x-survey-ingest-key', 'e2e-survey-key')
      .send({ audience: 'staff', consent: false, answers: { 'x': 'y' } })
      .expect(400);
  });
});
