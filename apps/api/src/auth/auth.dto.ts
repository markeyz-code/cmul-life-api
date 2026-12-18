import {
  IsBoolean,
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MinLength,
} from 'class-validator';

export class SignupDto {
  @IsOptional()
  @IsEmail({}, { message: 'Enter a valid email address' })
  email?: string;

  @IsOptional()
  @Matches(/^\+?[0-9][0-9\s-]{6,17}$/, { message: 'Enter a valid phone number' })
  phone?: string;

  @IsString()
  @Length(2, 40, { message: 'Display name must be 2–40 characters' })
  displayName: string;

  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters' })
  password: string;

  @IsBoolean()
  consent: boolean;

  @IsBoolean()
  ageConfirm: boolean;
}

export class LoginDto {
  @IsString()
  identifier: string;

  @IsString()
  password: string;
}

export class RefreshDto {
  @IsString()
  refreshToken: string;
}

export class VerifyEmailConfirmDto {
  @IsString()
  @Matches(/^\d{6}$/)
  code: string;
}

export class DeleteAccountDto {
  @IsString()
  password: string;

  @IsString()
  confirmation: string;
}
