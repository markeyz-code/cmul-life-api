import { ArrayNotEmpty, IsArray, IsInt, IsObject, IsString } from 'class-validator';

export class AttendanceDto {
  @IsString()
  sessionId: string;

  @IsString()
  zoneId: string;
}

export class ClerkingStageDto {
  @IsString()
  stageId: string;

  @IsString()
  optionId: string;
}

export class ClerkingCompleteDto {
  @IsObject()
  answers: Record<string, string>;
}

export class OsceSubmitDto {
  @IsArray()
  @ArrayNotEmpty()
  @IsInt({ each: true })
  order: number[];
}
