import { IsBoolean, IsIn, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import type { SurveyAudience } from '../store/records';

export const SURVEY_AUDIENCES: SurveyAudience[] = ['students', 'staff', 'patients', 'departments'];

export class SubmitSurveyDto {
  @IsIn(SURVEY_AUDIENCES)
  audience!: SurveyAudience;

  @IsBoolean()
  consent!: boolean;

  @IsObject()
  answers!: Record<string, unknown>;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  formVersion?: string;
}

export const SURVEY_FORM_VERSION = '1.0';
