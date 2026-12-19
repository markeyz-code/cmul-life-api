import type {
  AmbientNpc,
  Announcement,
  ChatMessage,
  ClerkingCase,
  FriendRecord,
  JourneyRun,
  MapData,
  OsceStation,
  PlayerProfile,
  QuizAttempt,
  QuizQuestion,
  ReportRecord,
  Scenario,
  SeasonEvent,
  StudyGroup,
  UserRole,
  WorldEvent,
} from '@cmul/shared';

export interface BaseRecord {
  id: string;
  [key: string]: unknown;
}

export interface UserRecord extends BaseRecord {
  email: string | null;
  phone: string | null;
  passwordHash: string;
  displayName: string;
  role: UserRole;
  schoolEmail: string | null;
  schoolEmailVerified: boolean;
  consentAt: string;
  banned: boolean;
  lastSeenAt: string;
  createdAt: string;
  updatedAt: string;
  isSeed?: boolean;
}

export interface SessionRecord extends BaseRecord {
  userId: string;
  jti: string;
  refreshHash: string;
  userAgent?: string;
  createdAt: string;
  expiresAt: string;
  revokedAt?: string | null;
}

export interface VerificationRecord extends BaseRecord {
  userId: string;
  code: string;
  email: string;
  expiresAt: string;
  usedAt?: string | null;
}

export interface AnalyticsEvent extends BaseRecord {
  userId: string | null;
  event: string;
  scenarioId?: string;
  stepId?: string;
  stepTitle?: string;
  correct?: boolean;
  mode?: string;
  meta?: Record<string, unknown>;
  sampleData?: boolean;
  createdAt: string;
}


export type SurveyAudience = 'students' | 'staff' | 'patients' | 'departments';

export interface SurveyResponseRecord extends BaseRecord {
  audience: SurveyAudience;
  formVersion: string;
  consent: boolean;
  answers: Record<string, unknown>;
  createdAt: string;
}

export interface CollectionRecords {
  users: UserRecord;
  sessions: SessionRecord;
  verifications: VerificationRecord;
  profiles: PlayerProfile & BaseRecord;
  maps: MapData & BaseRecord;
  quiz: QuizQuestion & BaseRecord;
  scenarios: Scenario & BaseRecord;
  clerking_cases: ClerkingCase & BaseRecord;
  osce_stations: OsceStation & BaseRecord;
  announcements: Announcement & BaseRecord;
  events: SeasonEvent & BaseRecord;
  journey_runs: JourneyRun & BaseRecord;
  quiz_attempts: QuizAttempt & BaseRecord;
  chat_messages: ChatMessage & BaseRecord;
  reports: ReportRecord & BaseRecord;
  friendships: FriendRecord & BaseRecord;
  study_groups: StudyGroup & BaseRecord;
  world_events: WorldEvent & BaseRecord;
  npcs: AmbientNpc & BaseRecord;
  analytics: AnalyticsEvent & BaseRecord;
  survey_responses: SurveyResponseRecord;
  meta: BaseRecord;
}

export type CollectionName = keyof CollectionRecords;
export type RecordFor<C extends CollectionName> = CollectionRecords[C];
