export type PlayerMode = 'student' | 'patient' | 'visitor' | 'practitioner';
export type UserRole = 'player' | 'admin' | 'content_editor' | 'moderator';
export type PractitionerRole = 'house_officer' | 'resident' | 'consultant' | 'nurse' | 'lab_scientist' | 'pharmacist';
export type StudentPhase = 'preclinical' | 'paraclinical' | 'clinical';

export interface PublicUser {
  id: string;
  email?: string | null;
  phone?: string | null;
  displayName: string;
  role: UserRole;
  schoolEmailVerified: boolean;
  createdAt: string;
}

export interface AuthSession {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
  profile: PlayerProfile | null;
}

export interface AvatarConfig {
  skin: string;
  outfit: string;
  accessory: string;
  hair: string;
  hairColor?: string;
  facialHair?: 'none' | 'beard' | 'moustache' | 'goatee';
  pattern?: 'solid' | 'ankara' | 'stripes';
}

export interface Needs {
  hunger: number;
  energy: number;
  hygiene: number;
  bladder: number;
  fun: number;
  social: number;
}

export interface Vitals {
  stress: number;
  health: number;
  patience: number;
  knowledge: number;
}

export interface GameClock {
  day: number;
  weekday: number;
  hour: number;
  minute: number;
  semesterWeek: number;
  season: string;
}

export interface CourseMastery {
  courseCode: string;
  correct: number;
  attempted: number;
  mastery: number;
  lastPracticedAt?: string;
}

export interface AttendanceRecord {
  sessionId: string;
  courseCode: string;
  attendedAt: string;
  gameDay: number;
}

export interface QuestItem {
  id: string;
  title: string;
  description: string;
  target: number;
  progress: number;
  xp: number;
  claimed: boolean;
  kind: 'daily' | 'weekly';
}

export interface BadgeAward {
  id: string;
  awardedAt: string;
}

export interface JourneyRunSummary {
  runId: string;
  scenarioId: string;
  title: string;
  mode: string;
  score: number;
  wrongTurns: number;
  completedAt: string;
  gameNairaSpent: number;
}

export interface ExamResult {
  id: string;
  title: string;
  score: number;
  total: number;
  passed: boolean;
  carryover: boolean;
  takenAt: string;
}

export interface PlayerCounters {
  lecturesAttended: number;
  quizzesTaken: number;
  questionsAnswered: number;
  correctAnswers: number;
  journeysCompleted: number;
  shiftsCompleted: number;
  studySessions: number;
  chatsSent: number;
  perfectQuizzes: number;
  bestJourneyScore: number;
}

export interface ProfileState {
  needs: Needs;
  vitals: Vitals;
  clock: GameClock;
  money: number;
}

export interface PlayerProfile extends ProfileState {
  id: string;
  userId: string;
  mode: PlayerMode;
  displayName: string;
  avatar: AvatarConfig;
  student?: {
    program: 'MBBS' | 'BDS' | 'BSc Nursing' | 'Pharmacy' | 'Medical Laboratory Science';
    level: number;
    phase: StudentPhase;
    matricNumber?: string;
    postings: string[];
    attendance: AttendanceRecord[];
    semester?: 1 | 2;
    graduated?: boolean;
    promotionHistory?: { level: number; semester: 1 | 2; promotedAt: string; graduated: boolean }[];
    lastPromotionAt?: string;
    elective?: string;
  };
  practitioner?: {
    role: PractitionerRole;
    department: string;
    callShift: string;
  };
  patient?: {
    complaint: string;
    isEmergency: boolean;
  };
  visitor?: {
    visitingWard: string;
    relationship: string;
  };
  xp: number;
  level: number;
  weeklyXp: number;
  streakCount: number;
  lastActiveDate: string;
  badges: BadgeAward[];
  quests: { date: string; weekKey: string; items: QuestItem[] };
  courseMastery: CourseMastery[];
  reviewQueue: { questionId: string; dueAt: string; interval: number; ease: number }[];
  counters: PlayerCounters;
  journeyHistory: JourneyRunSummary[];
  examResults: ExamResult[];
  activeJourneyRunId?: string | null;
  settings: {
    lowBandwidth: boolean;
    sound: boolean;
    reduceMotion: boolean;
  };
  cosmetics: { owned: string[] };
  blockedUserIds: string[];
  isSeed?: boolean;
  lastTickAt?: string;
  lastActionAt?: string;
  allowanceWeek?: number;
  rentPaidSemester?: number;
  createdAt: string;
  updatedAt: string;
}

export interface PublicProfileSummary {
  userId: string;
  displayName: string;
  mode: PlayerMode;
  level: number;
  xp: number;
  weeklyXp: number;
  avatar: AvatarConfig;
  online?: boolean;
  isSeed?: boolean;
}

export interface MapLocation {
  id: string;
  name: string;
  shortName: string;
  category: string;
  kind:
    | 'academic'
    | 'clinical'
    | 'support'
    | 'social'
    | 'spiritual'
    | 'residential'
    | 'transport'
    | 'outdoor';
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  icon: string;
  description: string;
  entrance: { x: number; y: number };
  unlockLevel: number;
  sampleData: boolean;
  verifyFlag: string;
  actions?: string[];
  interior?: boolean;
  houseStyle?: 'bungalow' | 'duplex' | 'hostel' | 'block';
}

export interface MapData {
  id: string;
  version: number;
  name: string;
  subtitle: string;
  disclaimer: string;
  width: number;
  height: number;
  spawn: { x: number; y: number };
  locations: MapLocation[];
  roads: { x: number; y: number; w: number; h: number; label?: string; orientation: 'h' | 'v' }[];
  ponds: { x: number; y: number; w: number; h: number }[];
  trees: { x: number; y: number; r: number }[];
  updatedAt: string;
}

export type JourneyMode = 'patient' | 'visitor' | 'practitioner';

export interface ScenarioChoice {
  id: string;
  label: string;
  correct: boolean;
  feedback: string;
  cost?: number;
  minutes?: number;
}

export interface ScenarioStep {
  id: string;
  title: string;
  instruction: string;
  type: 'navigate' | 'choose' | 'queue' | 'write';
  targetZoneIds?: string[];
  choices?: ScenarioChoice[];
  expectedTerms?: string[];
  cost?: number;
  minutes?: number;
  guide: string;
  why: string;
}

export interface ScenarioGuideStep {
  order: number;
  zoneId?: string;
  zoneName?: string;
  action: string;
  note: string;
}

export interface Scenario {
  id: string;
  title: string;
  summary: string;
  mode: JourneyMode;
  difficulty: 'starter' | 'intermediate' | 'advanced';
  estimatedMinutes: number;
  xpReward: number;
  tags: string[];
  fictionalCase: boolean;
  disclaimer: string;
  verifyFlag: string;
  startZoneId: string;
  steps: ScenarioStep[];
  guide: ScenarioGuideStep[];
  passScore: number;
  sampleData: boolean;
  updatedAt: string;
}

export interface ScenarioPublicStep extends Omit<ScenarioStep, 'choices' | 'expectedTerms'> {
  choices?: { id: string; label: string; cost?: number; minutes?: number }[];
}

export interface ScenarioPublic extends Omit<Scenario, 'steps'> {
  steps: ScenarioPublicStep[];
}

export interface JourneyRun {
  id: string;
  userId: string;
  scenarioId: string;
  scenarioTitle: string;
  mode: JourneyMode;
  stepIndex: number;
  wrongTurns: number;
  correctSteps: number;
  spent: number;
  startedAt: string;
  lastStepAt: string;
  completedAt?: string;
  score?: number;
  status: 'active' | 'completed' | 'abandoned';
  notes?: string;
}

export interface JourneyStepResult {
  accepted: boolean;
  completed: boolean;
  wrong: boolean;
  feedback: string;
  scene?: string;
  run: JourneyRun;
  score?: number;
  nextStep?: ScenarioPublicStep;
  awards?: { xp: number; badges: string[]; worldBonus?: number };
  worldEvent?: string;
}

export interface QuizOption {
  id: string;
  text: string;
}

export interface QuizQuestion {
  id: string;
  courseCode: string;
  courseTitle: string;
  phase: StudentPhase;
  type: 'mcq' | 'sba' | 'osce';
  difficulty: 'easy' | 'medium' | 'hard';
  stem: string;
  options: QuizOption[];
  correctOptionId: string;
  explanation: string;
  tags: string[];
  sampleData: boolean;
  sourceNote: string;
  verifyFlag: string;
  updatedAt: string;
}

export interface QuizQuestionPublic extends Omit<QuizQuestion, 'correctOptionId' | 'explanation'> {}

export interface QuizAttempt {
  id: string;
  userId: string;
  questionIds: string[];
  mode: 'practice' | 'timed' | 'exam' | 'practical';
  courseCode?: string;
  answers: Record<string, string>;
  startedAt: string;
  expiresAt: string;
  submittedAt?: string;
  score?: number;
  total?: number;
  passed?: boolean;
  xpAwarded?: number;
}

export interface QuizAttemptPublic {
  id: string;
  mode: QuizAttempt['mode'];
  courseCode?: string;
  questions: QuizQuestionPublic[];
  startedAt: string;
  expiresAt: string;
}

export interface QuizResult {
  attemptId: string;
  score: number;
  total: number;
  percent: number;
  passed: boolean;
  xpAwarded: number;
  mastery: CourseMastery[];
  reviewQueued: number;
  details: {
    questionId: string;
    stem: string;
    chosenOptionId?: string;
    correctOptionId: string;
    correct: boolean;
    explanation: string;
  }[];
  badgesAwarded: string[];
  profileXp: number;
  worldBonus?: number;
  level: number;
}

export interface TimetableSession {
  id: string;
  courseCode: string;
  courseTitle: string;
  day: number;
  startMinute: number;
  endMinute: number;
  zoneId: string;
  zoneName: string;
  type: 'lecture' | 'practical' | 'dissection' | 'clinic' | 'ward-round' | 'seminar';
  topic: string;
  sampleData: boolean;
}

export interface ClerkingCase {
  id: string;
  title: string;
  posting: string;
  presentation: string;
  fictionalCase: boolean;
  stages: {
    id: 'history' | 'examination' | 'investigation' | 'diagnosis' | 'management';
    title: string;
    prompt: string;
    options: { id: string; label: string; correct: boolean; feedback: string }[];
  }[];
  teachingPoint: string;
  verifyFlag: string;
}

export interface OsceStation {
  id: string;
  title: string;
  courseCode: string;
  scenario: string;
  timeLimitSeconds: number;
  steps: string[];
  correctOrder: number[];
  teachingPoint: string;
  sampleData: boolean;
}

export interface Announcement {
  id: string;
  title: string;
  body: string;
  level: 'info' | 'warning' | 'success';
  publishedAt: string;
  active: boolean;
  pinned: boolean;
}

export interface SeasonEvent {
  id: string;
  title: string;
  description: string;
  startsAt: string;
  endsAt: string;
  accent: string;
  active: boolean;
  sampleData: boolean;
}

export interface BadgeDefinition {
  id: string;
  name: string;
  description: string;
  icon: string;
  tier: 'bronze' | 'silver' | 'gold' | 'special';
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  displayName: string;
  level: number;
  xp: number;
  weeklyXp: number;
  mode: PlayerMode;
  avatar: AvatarConfig;
  isCurrentUser?: boolean;
  isSeed?: boolean;
}

export interface ChatMessage {
  id: string;
  userId: string;
  displayName: string;
  text: string;
  createdAt: string;
  channel: 'campus';
  filtered?: boolean;
}

export interface PresencePlayer {
  socketId: string;
  userId: string;
  displayName: string;
  x: number;
  y: number;
  mode: PlayerMode;
  avatar: AvatarConfig;
  emote?: string;
  updatedAt: number;
}

export type NpcScene = 'campus' | 'hospital';
export type NpcKind = 'staff' | 'patient' | 'relative' | 'student' | 'vendor' | 'support';
export type NpcMood = 'content' | 'cheerful' | 'busy' | 'tired' | 'worried' | 'friendly' | 'focused' | 'in_discomfort' | 'calm';
export type NpcProp =
  | 'folder'
  | 'clipboard'
  | 'stethoscope'
  | 'mop'
  | 'tray'
  | 'phone'
  | 'baby'
  | 'walking-stick'
  | 'crutches'
  | 'wheelchair'
  | 'handbag'
  | 'security-radio'
  | 'none';

export interface NpcTopic {
  id: string;
  label: string;
  response: string;
  xp: number;
  safety?: boolean;
}

export interface AmbientNpc {
  id: string;
  name: string;
  role: string;
  zoneId: string;
  scene: NpcScene;
  kind: NpcKind;
  mood: NpcMood;
  x: number;
  y: number;
  ageGroup?: 'child' | 'young' | 'adult' | 'elder';
  avatar: AvatarConfig;
  prop?: NpcProp;
  greeting: string;
  ambientLines: string[];
  topics: NpcTopic[];
  fictional: boolean;
  sampleData: boolean;
  verifyFlag: string;
}

export interface NpcTalkResult {
  npcId: string;
  npcName: string;
  role: string;
  topicId: string;
  response: string;
  xpAwarded: number;
  firstTime: boolean;
  profile: PlayerProfile;
}

export type WorldEventKind = 'rain' | 'transport-delay' | 'power-outage' | 'long-queues' | 'surprise-quiz' | 'ward-emergency' | 'strike-notice';

export interface WorldEvent {
  id: string;
  kind: WorldEventKind;
  title: string;
  description: string;
  effectNote: string;
  icon: string;
  accent: string;
  sampleData: boolean;
}

export interface WorldState {
  event: WorldEvent;
  startedAt: string;
  endsAt: string;
  nextRotationAt: string;
  effects: {
    navigationMinutes: number;
    queueMinutes: number;
    movementMultiplier: number;
    workBlocked: boolean;
    quizBonusXp: number;
    shiftBonusXp: number;
    darkOverlay: boolean;
  };
}

export interface StudyGroup {
  id: string;
  name: string;
  description: string;
  courseCode: string;
  meetingZoneId: string;
  ownerId: string;
  ownerName: string;
  memberIds: string[];
  createdAt: string;
  sampleData?: boolean;
}

export interface FriendRecord {
  id: string;
  requesterId: string;
  addresseeId: string;
  requesterName: string;
  addresseeName: string;
  status: 'pending' | 'accepted' | 'mentor-pending' | 'mentor';
  createdAt: string;
}

export interface ReportRecord {
  id: string;
  reporterId: string;
  reporterName: string;
  reportedUserId: string;
  reportedName: string;
  messageId: string;
  messageText: string;
  reason: string;
  status: 'open' | 'dismissed' | 'actioned';
  createdAt: string;
  reviewedBy?: string;
}

export interface AnalyticsOverview {
  totalUsers: number;
  activeToday: number;
  active7d: number;
  totalProfiles: number;
  journeysStarted: number;
  journeysCompleted: number;
  completionRate: number;
  quizAttempts: number;
  averageQuizScore: number;
  chatMessages: number;
  openReports: number;
  topFailedSteps: { scenarioId: string; scenarioTitle: string; stepId: string; stepTitle: string; failures: number }[];
  modeBreakdown: { mode: PlayerMode; count: number }[];
  dailyActive: { date: string; count: number }[];
}

export interface ApiError {
  statusCode: number;
  message: string | string[];
  error?: string;
}

export interface ApiEnvelope<T> {
  data: T;
  meta?: Record<string, unknown>;
}
