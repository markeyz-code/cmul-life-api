import * as path from 'node:path';
import * as fs from 'node:fs';
import * as dotenv from 'dotenv';

function loadEnvFiles(): void {
  const cwd = process.cwd();
  const candidates = [
    path.join(cwd, '.env'),
    path.join(cwd, '../../.env'),
    path.join(cwd, '../.env'),
    path.join(process.cwd(), '.env.local'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) dotenv.config({ path: candidate });
  }
}
loadEnvFiles();

function findContentDir(): string {
  if (process.env.CONTENT_DIR) return path.resolve(process.env.CONTENT_DIR);
  const candidates = [
    path.join(process.cwd(), 'content'),
    path.join(process.cwd(), '../../content'),
    path.join(process.cwd(), '../../../content'),
    path.join(__dirname, '../../../content'),
    path.join(__dirname, '../../../../content'),
  ];
  const found = candidates.find((candidate) => fs.existsSync(path.join(candidate, 'map.json')));
  return found ?? path.join(process.cwd(), 'content');
}

const isTest = process.env.NODE_ENV === 'test';

export const config = {
  nodeEnv: process.env.NODE_ENV ?? 'development',
  isTest,
  port: Number(process.env.PORT ?? 4000),
  webOrigin: process.env.WEB_ORIGIN ?? 'http://localhost:5173',
  jwtAccessSecret: process.env.JWT_ACCESS_SECRET ?? 'dev-access-secret-change-me-please',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET ?? 'dev-refresh-secret-change-me-please',
  accessTokenTtl: process.env.ACCESS_TOKEN_TTL ?? '20m',
  refreshTokenTtl: process.env.REFRESH_TOKEN_TTL ?? '30d',
  schoolEmailDomain: (process.env.SCHOOL_EMAIL_DOMAIN ?? 'cmul.edu.ng').replace(/^@/, ''),
  schoolVerificationMode: process.env.SCHOOL_VERIFICATION_MODE ?? 'dev',
  resend: {
    apiKey: process.env.RESEND_API_KEY ?? '',
    from: process.env.RESEND_FROM ?? 'CMUL Life <onboarding@resend.dev>',
    replyTo: process.env.RESEND_REPLY_TO ?? '',
  },
  mongoUri: process.env.MONGODB_URI || '',
  mongoDb: process.env.MONGODB_DB ?? 'cmul_life',
  redisUrl: process.env.REDIS_URL || '',
  dataDir: path.resolve(process.env.DATA_DIR ?? path.join(process.cwd(), 'data')),
  contentDir: findContentDir(),
  adminEmail: (process.env.ADMIN_EMAIL ?? 'admin@cmul.life').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD ?? 'AdminLife2026!',
  adminName: process.env.ADMIN_NAME ?? 'Campus Admin',
  seedDemoPlayers: (process.env.SEED_DEMO_PLAYERS ?? 'true') === 'true',
  lowBandwidthDefault: (process.env.LOW_BANDWIDTH_DEFAULT ?? 'false') === 'true',
  surveyOpen: (process.env.SURVEY_OPEN ?? 'false') === 'true',
  surveyIngestKey: process.env.SURVEY_INGEST_KEY ?? '',
  demoPassword: 'CampusLife2026!',
};
