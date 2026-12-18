import {
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import type { AvatarConfig, PlayerMode, PractitionerRole, StudentPhase } from '@cmul/shared';

const MODES: PlayerMode[] = ['student', 'patient', 'visitor', 'practitioner'];
const PRACTITIONER_ROLES: PractitionerRole[] = [
  'house_officer',
  'resident',
  'consultant',
  'nurse',
  'lab_scientist',
  'pharmacist',
];

export class CreateCharacterDto {
  @IsIn(MODES)
  mode: PlayerMode;

  @IsString()
  @Length(2, 30)
  displayName: string;

  @IsOptional()
  avatar?: AvatarConfig;

  @ValidateIf((o) => o.mode === 'student')
  @IsIn([100, 200, 300, 400, 500, 600])
  studentLevel?: number;

  @ValidateIf((o) => o.mode === 'student')
  @IsIn(['MBBS'])
  studentProgram?: 'MBBS';

  @ValidateIf((o) => o.mode === 'practitioner')
  @IsIn(PRACTITIONER_ROLES)
  practitionerRole?: PractitionerRole;

  @ValidateIf((o) => o.mode === 'practitioner')
  @IsString()
  department?: string;

  @ValidateIf((o) => o.mode === 'patient')
  @IsString()
  @Length(3, 160)
  complaint?: string;

  @ValidateIf((o) => o.mode === 'patient')
  @IsOptional()
  @IsBoolean()
  isEmergency?: boolean;

  @ValidateIf((o) => o.mode === 'visitor')
  @IsString()
  @Length(2, 80)
  visitingWard?: string;

  @ValidateIf((o) => o.mode === 'visitor')
  @IsString()
  @Length(2, 40)
  relationship?: string;
}

export class GameActionDto {
  @IsIn(['eat', 'rest', 'shower', 'toilet', 'fun', 'study', 'work', 'transport'])
  type: 'eat' | 'rest' | 'shower' | 'toilet' | 'fun' | 'study' | 'work' | 'transport';

  @IsString()
  zoneId: string;
}

export class NpcTalkDto {
  @IsString()
  npcId: string;

  @IsString()
  topicId: string;
}

export class SettingsDto {
  @IsOptional()
  @IsBoolean()
  lowBandwidth?: boolean;

  @IsOptional()
  @IsBoolean()
  sound?: boolean;

  @IsOptional()
  @IsBoolean()
  reduceMotion?: boolean;
}

export class AvatarDto {
  @IsString()
  skin: string;

  @IsString()
  outfit: string;

  @IsString()
  accessory: string;

  @IsString()
  hair: string;

  @IsOptional()
  @IsString()
  hairColor?: string;

  @IsOptional()
  @IsIn(['none', 'beard', 'moustache', 'goatee'])
  facialHair?: AvatarConfig['facialHair'];

  @IsOptional()
  @IsIn(['solid', 'ankara', 'stripes'])
  pattern?: AvatarConfig['pattern'];
}

export function phaseForLevel(level: number): StudentPhase {
  if (level <= 200) return 'preclinical';
  if (level === 300) return 'paraclinical';
  return 'clinical';
}
