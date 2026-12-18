import { IsIn, IsInt, IsObject, IsOptional, IsString, Max, Min } from 'class-validator';

export class StartQuizDto {
  @IsIn(['practice', 'timed', 'exam', 'practical'])
  mode: 'practice' | 'timed' | 'exam' | 'practical';

  @IsOptional()
  @IsString()
  courseCode?: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  count?: number;
}

export class SubmitQuizDto {
  @IsObject()
  answers: Record<string, string>;
}
