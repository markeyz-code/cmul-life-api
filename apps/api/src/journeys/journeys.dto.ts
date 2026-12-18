import { IsOptional, IsString, MaxLength } from 'class-validator';

export class JourneyStepDto {
  @IsString()
  stepId: string;

  @IsOptional()
  @IsString()
  zoneId?: string;

  @IsOptional()
  @IsString()
  choiceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  note?: string;
}
