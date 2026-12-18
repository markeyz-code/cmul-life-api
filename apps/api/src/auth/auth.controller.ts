import { Body, Controller, Delete, Get, HttpCode, Post, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { Public } from '../common/decorators/public.decorator';
import { DeleteAccountDto, LoginDto, RefreshDto, SignupDto, VerifyEmailConfirmDto } from './auth.dto';
import { StoreService } from '../store/store.service';
import type { PlayerProfile } from '@cmul/shared';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly store: StoreService,
  ) {}

  @Public()
  @Post('signup')
  async signup(@Body() dto: SignupDto) {
    return this.auth.signup(dto);
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto) {
    return this.auth.login(dto);
  }

  @Public()
  @Post('refresh')
  @HttpCode(200)
  async refresh(@Body() dto: RefreshDto) {
    const tokens = await this.auth.refresh(dto.refreshToken);
    return tokens;
  }

  @Public()
  @Post('logout')
  @HttpCode(200)
  async logout(@Body() body: Partial<RefreshDto>) {
    return this.auth.logout(body.refreshToken);
  }

  @Get('me')
  async me(@CurrentUser() user: AuthUser) {
    const record = await this.store.get('users', user.id);
    const profile = await this.store.findOne('profiles', { userId: user.id });
    return {
      user: record ? this.auth.publicUser(record) : null,
      profile: (profile as unknown as PlayerProfile) ?? null,
    };
  }

  @Post('school-email/request')
  async requestSchool(@CurrentUser() user: AuthUser) {
    return this.auth.requestSchoolVerification(user.id);
  }

  @Post('school-email/confirm')
  async confirmSchool(@CurrentUser() user: AuthUser, @Body() dto: VerifyEmailConfirmDto) {
    return this.auth.confirmSchoolVerification(user.id, dto.code);
  }

  @Get('export')
  async export(@CurrentUser() user: AuthUser) {
    return this.auth.exportData(user.id);
  }

  @Delete('account')
  async deleteAccount(@CurrentUser() user: AuthUser, @Body() dto: DeleteAccountDto) {
    return this.auth.deleteAccount(user, dto);
  }
}
