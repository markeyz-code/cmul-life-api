import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { config } from '../config';
import { StoreService } from '../store/store.service';
import type { SurveyAudience, SurveyResponseRecord } from '../store/records';
import { SubmitSurveyDto, SURVEY_FORM_VERSION } from './survey.dto';

const MAX_ANSWERS = 220;
const MAX_VALUE_LENGTH = 6000;
const MAX_ARRAY_ITEMS = 120;
const MAX_OBJECT_KEYS = 100;
const MAX_PAYLOAD_BYTES = 250_000;
const TOP_LEVEL_AUDIENCE: SurveyAudience[] = ['students', 'staff', 'patients', 'departments'];
const BLOCKED_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

@Injectable()
export class SurveyService {
  constructor(private readonly store: StoreService) {}

  async submit(dto: SubmitSurveyDto, ingestKey?: string) {
    if (!config.surveyOpen) {
      throw new ForbiddenException('The survey is closed until approvals are complete.');
    }
    if (!config.surveyIngestKey) {
      throw new ServiceUnavailableException('Survey submissions are not configured.');
    }
    if (!ingestKey || ingestKey !== config.surveyIngestKey) {
      throw new UnauthorizedException('Survey submission key is invalid.');
    }
    if (dto.consent !== true) {
      throw new BadRequestException('Consent is required before submitting.');
    }
    if (!TOP_LEVEL_AUDIENCE.includes(dto.audience)) {
      throw new BadRequestException('Unknown survey audience.');
    }

    const answers = this.cleanAnswers(dto.answers);
    const createdAt = new Date().toISOString();
    const record: SurveyResponseRecord = {
      id: randomUUID(),
      audience: dto.audience,
      formVersion: (dto.formVersion ?? SURVEY_FORM_VERSION).slice(0, 20),
      consent: true,
      answers,
      createdAt,
    };

    await this.store.insert('survey_responses', record);
    return { id: record.id, receivedAt: createdAt };
  }

  async list(audience?: string) {
    if (audience && !TOP_LEVEL_AUDIENCE.includes(audience as SurveyAudience)) {
      throw new BadRequestException('Unknown survey audience.');
    }
    const where = audience ? { audience: audience as SurveyAudience } : {};
    const responses = await this.store.list<SurveyResponseRecord>('survey_responses', where);
    responses.sort((left, right) => String(right.createdAt).localeCompare(String(left.createdAt)));
    return {
      total: responses.length,
      surveyOpen: config.surveyOpen,
      responses,
    };
  }

  async exportCsv(audience?: string): Promise<string> {
    const { responses } = await this.list(audience);
    const answerKeys = Array.from(
      new Set(responses.flatMap((response) => Object.keys(response.answers ?? {}))),
    ).sort();

    const header = ['id', 'createdAt', 'audience', 'formVersion', 'consent', ...answerKeys];
    const lines = [header.map((value) => this.csvCell(value)).join(',')];

    for (const response of responses) {
      const row = [
        response.id,
        response.createdAt,
        response.audience,
        response.formVersion,
        response.consent,
        ...answerKeys.map((key) => this.csvValue(response.answers?.[key])),
      ];
      lines.push(row.map((value) => this.csvCell(value)).join(','));
    }
    return lines.join('\n');
  }

  private cleanAnswers(input: Record<string, unknown>): Record<string, unknown> {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
      throw new BadRequestException('Answers must be an object.');
    }
    const entries = Object.entries(input);
    if (!entries.length) {
      throw new BadRequestException('At least one answer is required.');
    }
    if (entries.length > MAX_ANSWERS) {
      throw new BadRequestException('Too many answers were submitted.');
    }

    const clean: Record<string, unknown> = {};
    for (const [key, value] of entries) {
      this.guardKey(key);
      clean[key] = this.cleanValue(value, 0);
    }

    if (Buffer.byteLength(JSON.stringify(clean), 'utf8') > MAX_PAYLOAD_BYTES) {
      throw new BadRequestException('The submission is too large.');
    }
    return clean;
  }

  private cleanValue(value: unknown, depth: number): unknown {
    if (typeof value === 'string') {
      if (value.length > MAX_VALUE_LENGTH) {
        throw new BadRequestException('An answer is too long.');
      }
      return value.trim();
    }
    if (typeof value === 'number' || typeof value === 'boolean' || value === null) return value;
    if (Array.isArray(value)) {
      if (depth > 2 || value.length > MAX_ARRAY_ITEMS) throw new BadRequestException('An answer is too large.');
      return value.map((item) => this.cleanValue(item, depth + 1));
    }
    if (typeof value === 'object') {
      if (depth > 2) throw new BadRequestException('An answer is too deeply nested.');
      const entries = Object.entries(value as Record<string, unknown>);
      if (entries.length > MAX_OBJECT_KEYS) throw new BadRequestException('An answer is too large.');
      const result: Record<string, unknown> = {};
      for (const [key, nested] of entries) {
        this.guardKey(key);
        result[key] = this.cleanValue(nested, depth + 1);
      }
      return result;
    }
    throw new BadRequestException('Unsupported answer value.');
  }

  private guardKey(key: string): void {
    if (BLOCKED_KEYS.has(key) || !/^[a-zA-Z0-9_-]{1,100}$/.test(key)) {
      throw new BadRequestException('An answer contains an invalid field name.');
    }
  }

  private csvValue(value: unknown): string {
    if (value === undefined || value === null) return '';
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
    return JSON.stringify(value);
  }

  private csvCell(value: unknown): string {
    const text = value === undefined || value === null ? '' : String(value);
    return `"${text.replace(/"/g, '""')}"`;
  }
}
