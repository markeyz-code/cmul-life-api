import { IsBoolean, IsIn, IsOptional, IsString, Length, MaxLength } from 'class-validator';

export class FriendRequestDto {
  @IsString()
  targetUserId: string;

  @IsOptional()
  @IsIn(['friend', 'mentor'])
  kind?: 'friend' | 'mentor';
}

export class FriendRespondDto {
  @IsBoolean()
  accept: boolean;
}

export class BlockDto {
  @IsString()
  targetUserId: string;

  @IsOptional()
  @IsBoolean()
  block?: boolean;
}

export class GroupCreateDto {
  @IsString()
  @Length(3, 60)
  name: string;

  @IsString()
  @MaxLength(300)
  description: string;

  @IsString()
  courseCode: string;

  @IsString()
  meetingZoneId: string;
}

export class ReportDto {
  @IsString()
  messageId: string;

  @IsString()
  @Length(3, 300)
  reason: string;
}
