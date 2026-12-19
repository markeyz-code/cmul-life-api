import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';
import * as crypto from 'node:crypto';
import { Resend } from 'resend';
import { config } from '../config';
import { StoreService } from '../store/store.service';
import { CacheService } from '../cache/cache.service';
import type { SessionRecord, UserRecord, VerificationRecord } from '../store/records';
import type { AuthSession, PlayerProfile, PublicUser } from '@cmul/shared';
import { DeleteAccountDto, LoginDto, SignupDto } from './auth.dto';

interface TokenPair {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly store: StoreService,
    private readonly cache: CacheService,
  ) {}

  publicUser(user: UserRecord): PublicUser {
    return {
      id: user.id,
      email: user.email,
      phone: user.phone,
      displayName: user.displayName,
      role: user.role,
      schoolEmailVerified: Boolean(user.schoolEmailVerified),
      createdAt: user.createdAt,
    };
  }

  private normaliseIdentifier(identifier: string): string {
    return identifier.trim().toLowerCase();
  }

  private async findByIdentifier(identifier: string): Promise<UserRecord | null> {
    const value = this.normaliseIdentifier(identifier);
    const byEmail = await this.store.findOne('users', { email: value });
    if (byEmail) return byEmail;
    const byPhone = await this.store.findOne('users', { phone: value });
    if (byPhone) return byPhone;
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      return this.store.findOne('users', { schoolEmail: value });
    }
    return null;
  }

  private async findProfile(userId: string): Promise<PlayerProfile | null> {
    const profile = await this.store.findOne('profiles', { userId });
    return (profile as unknown as PlayerProfile) ?? null;
  }

  async signup(dto: SignupDto): Promise<AuthSession> {
    if (!dto.consent) throw new BadRequestException('You must accept the privacy policy and terms to play.');
    if (!dto.ageConfirm) throw new BadRequestException('CMUL Life is for users aged 13 and over.');
    if (!dto.email && !dto.phone) throw new BadRequestException('Add an email address or phone number.');
    const email = dto.email?.trim().toLowerCase() || null;
    const phone = dto.phone?.replace(/[\s-]/g, '') || null;
    if (email && (await this.store.findOne('users', { email }))) {
      throw new ConflictException('An account already uses that email address.');
    }
    if (phone && (await this.store.findOne('users', { phone }))) {
      throw new ConflictException('An account already uses that phone number.');
    }
    const rateKey = `signup:${email ?? phone}`;
    const limit = await this.cache.rateLimit(rateKey, 5, 3600);
    if (!limit.allowed) throw new BadRequestException('Too many sign-up attempts. Try again later.');

    const now = new Date().toISOString();
    const user: UserRecord = {
      id: crypto.randomUUID(),
      email,
      phone,
      passwordHash: await bcrypt.hash(dto.password, 10),
      displayName: dto.displayName.trim(),
      role: 'player',
      schoolEmail: null,
      schoolEmailVerified: false,
      consentAt: now,
      banned: false,
      lastSeenAt: now,
      createdAt: now,
      updatedAt: now,
    };
    await this.store.insert('users', user);
    const tokens = await this.issueSession(user);
    return {
      user: this.publicUser(user),
      profile: null,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  async login(dto: LoginDto): Promise<AuthSession> {
    const identifier = this.normaliseIdentifier(dto.identifier);
    const limit = await this.cache.rateLimit(`login:${identifier}`, 12, 600);
    if (!limit.allowed) throw new BadRequestException('Too many sign-in attempts. Wait a few minutes and try again.');
    const user = await this.findByIdentifier(identifier);
    if (!user) throw new UnauthorizedException('Incorrect email/phone or password.');
    if (user.banned) throw new ForbiddenException('This account has been suspended.');
    const passwordOk = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordOk) throw new UnauthorizedException('Incorrect email/phone or password.');
    await this.store.update('users', user.id, { lastSeenAt: new Date().toISOString() });
    const tokens = await this.issueSession(user);
    return {
      user: this.publicUser(user),
      profile: await this.findProfile(user.id),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
    };
  }

  private signAccess(user: UserRecord): string {
    return jwt.sign(
      { sub: user.id, role: user.role, type: 'access', name: user.displayName },
      config.jwtAccessSecret,
      { expiresIn: config.accessTokenTtl as jwt.SignOptions['expiresIn'] },
    );
  }

  private signRefresh(user: UserRecord, jti: string): string {
    return jwt.sign(
      { sub: user.id, role: user.role, type: 'refresh', jti },
      config.jwtRefreshSecret,
      { expiresIn: config.refreshTokenTtl as jwt.SignOptions['expiresIn'] },
    );
  }

  private async issueSession(user: UserRecord): Promise<TokenPair> {
    const jti = crypto.randomUUID();
    const refreshToken = this.signRefresh(user, jti);
    const accessToken = this.signAccess(user);
    const now = new Date();
    const refreshMs = this.ttlToMs(config.refreshTokenTtl);
    const record: SessionRecord = {
      id: crypto.randomUUID(),
      userId: user.id,
      jti,
      refreshHash: crypto.createHash('sha256').update(refreshToken).digest('hex'),
      createdAt: now.toISOString(),
      expiresAt: new Date(now.getTime() + refreshMs).toISOString(),
      revokedAt: null,
    };
    await this.store.insert('sessions', record);
    return { accessToken, refreshToken, sessionId: record.id };
  }

  private ttlToMs(value: string): number {
    const match = /^(\d+)([smhd])$/.exec(value);
    if (!match) return 30 * 86_400_000;
    const amount = Number(match[1]);
    const unit = match[2];
    const factor = unit === 's' ? 1000 : unit === 'm' ? 60_000 : unit === 'h' ? 3_600_000 : 86_400_000;
    return amount * factor;
  }

  async refresh(refreshToken: string): Promise<TokenPair> {
    let payload: jwt.JwtPayload;
    try {
      payload = jwt.verify(refreshToken, config.jwtRefreshSecret) as jwt.JwtPayload;
    } catch {
      throw new UnauthorizedException('Refresh token expired. Sign in again.');
    }
    if (payload.type !== 'refresh' || !payload.jti || !payload.sub) {
      throw new UnauthorizedException('Invalid refresh token.');
    }
    const session = await this.store.findOne('sessions', { jti: String(payload.jti), userId: String(payload.sub) });
    if (!session || session.revokedAt) throw new UnauthorizedException('Session has been revoked.');
    if (new Date(session.expiresAt).getTime() < Date.now()) throw new UnauthorizedException('Session expired.');
    const hash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    if (hash !== session.refreshHash) throw new UnauthorizedException('Invalid refresh token.');
    const user = await this.store.get('users', String(payload.sub));
    if (!user || user.banned) throw new UnauthorizedException('Account unavailable.');
    await this.store.update('sessions', session.id, { revokedAt: new Date().toISOString() });
    return this.issueSession(user);
  }

  async logout(refreshToken?: string): Promise<{ signedOut: boolean }> {
    if (!refreshToken) return { signedOut: true };
    try {
      const payload = jwt.verify(refreshToken, config.jwtRefreshSecret) as jwt.JwtPayload;
      const session = await this.store.findOne('sessions', { jti: String(payload.jti) });
      if (session) await this.store.update('sessions', session.id, { revokedAt: new Date().toISOString() });
    } catch {
      /* logout is idempotent */
    }
    return { signedOut: true };
  }

  async requestSchoolVerification(userId: string): Promise<{ sent: boolean; devCode?: string; email?: string }> {
    const user = await this.store.get('users', userId);
    if (!user) throw new NotFoundException('Account not found');
    if (!user.email) throw new BadRequestException('Add an email address to your account first.');
    if (!user.email.endsWith(`@${config.schoolEmailDomain}`)) {
      throw new BadRequestException(
        `School verification needs an @${config.schoolEmailDomain} email. This is a configurable sample domain — your institution may use a different domain.`,
      );
    }
    await this.store.deleteWhere('verifications', { userId });
    const code = String(crypto.randomInt(100000, 999999));
    const record: VerificationRecord = {
      id: crypto.randomUUID(),
      userId,
      code,
      email: user.email,
      expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
      usedAt: null,
    };
    await this.store.insert('verifications', record);
    let sent = false;
    if (config.resend.apiKey) {
      try {
        const resend = new Resend(config.resend.apiKey);
        const result = await resend.emails.send({
          from: config.resend.from,
          to: user.email,
          subject: 'Your CMUL Life school verification code',
          text: `Your CMUL Life school verification code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`,
          html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#10130f">
            <h1 style="font-size:22px;margin:0 0 12px">CMUL Life school verification</h1>
            <p style="font-size:14px;line-height:1.6">Use this code to verify your school email. It expires in 10 minutes.</p>
            <p style="font-family:monospace;font-size:34px;letter-spacing:8px;font-weight:bold;margin:20px 0">${code}</p>
            <p style="font-size:12px;line-height:1.6;color:#555">If you did not request this, you can ignore this email. CMUL Life is an unofficial educational game; never send real patient information.</p>
          </div>`,
          ...(config.resend.replyTo ? { replyTo: config.resend.replyTo } : {}),
        });
        if (result.error) {
          throw new Error(result.error.message || 'Resend rejected the message');
        }
        sent = true;
      } catch (error) {
        this.logger.error(`Resend delivery failed: ${(error as Error).message}`);
        throw new ServiceUnavailableException('Verification email could not be sent right now. Please try again shortly.');
      }
    } else if (config.nodeEnv === 'production') {
      throw new ServiceUnavailableException('Email delivery is not configured. Set RESEND_API_KEY on the API service.');
    } else {
      this.logger.warn(`RESEND_API_KEY not configured. Dev verification code for ${user.email}: ${code}`);
    }
    return {
      sent,
      email: user.email,
      ...(config.schoolVerificationMode === 'dev' && config.nodeEnv !== 'production' ? { devCode: code } : {}),
    };
  }

  async confirmSchoolVerification(userId: string, code: string): Promise<{ verified: boolean }> {
    const record = await this.store.findOne('verifications', { userId });
    if (!record) throw new BadRequestException('Request a verification code first.');
    if (new Date(record.expiresAt).getTime() < Date.now()) {
      throw new BadRequestException('That code has expired. Request a new one.');
    }
    if (record.code !== code) throw new BadRequestException('Incorrect verification code.');
    await this.store.update('verifications', record.id, { usedAt: new Date().toISOString() });
    await this.store.update('users', userId, {
      schoolEmail: record.email,
      schoolEmailVerified: true,
      updatedAt: new Date().toISOString(),
    });
    return { verified: true };
  }

  async deleteAccount(actor: AuthUserLike, dto: DeleteAccountDto): Promise<{ deleted: boolean }> {
    if (dto.confirmation !== 'DELETE') throw new BadRequestException('Type DELETE to confirm.');
    const user = await this.store.get<UserRecord>('users', actor.id);
    if (!user) throw new NotFoundException('Account not found');
    const passwordOk = await bcrypt.compare(dto.password, user.passwordHash);
    if (!passwordOk) throw new UnauthorizedException('Password is incorrect.');
    await this.store.deleteWhere('sessions', { userId: user.id });
    await this.store.deleteWhere('verifications', { userId: user.id });
    await this.store.deleteWhere('profiles', { userId: user.id });
    await this.store.deleteWhere('journey_runs', { userId: user.id });
    await this.store.deleteWhere('quiz_attempts', { userId: user.id });
    await this.store.deleteWhere('friendships', { requesterId: user.id });
    await this.store.deleteWhere('friendships', { addresseeId: user.id });
    await this.store.deleteWhere('chat_messages', { userId: user.id });
    await this.store.deleteWhere('analytics', { userId: user.id });
    const reports = await this.store.list('reports');
    for (const report of reports) {
      if (report.reportedUserId === user.id || report.reporterId === user.id) {
        await this.store.update('reports', report.id, {
          ...(report.reportedUserId === user.id ? { reportedName: '[deleted account]' } : {}),
          ...(report.reporterId === user.id ? { reporterName: '[deleted account]' } : {}),
        });
      }
    }
    const groups = await this.store.list('study_groups');
    for (const group of groups) {
      if (group.ownerId === user.id) await this.store.delete('study_groups', group.id);
      else if (group.memberIds.includes(user.id)) {
        await this.store.update('study_groups', group.id, {
          memberIds: group.memberIds.filter((id) => id !== user.id),
        });
      }
    }
    await this.store.delete('users', user.id);
    return { deleted: true };
  }

  async exportData(userId: string): Promise<Record<string, unknown>> {
    const user = await this.store.get('users', userId);
    if (!user) throw new NotFoundException('Account not found');
    const profile = await this.findProfile(userId);
    const attempts = await this.store.list('quiz_attempts', { userId });
    const runs = await this.store.list('journey_runs', { userId });
    return {
      exportedAt: new Date().toISOString(),
      account: this.publicUser(user),
      profile,
      quizAttempts: attempts,
      journeyRuns: runs,
      note: 'No real patient data is collected by CMUL Life. All game patients and cases are fictional.',
    };
  }
}

interface AuthUserLike {
  id: string;
}
