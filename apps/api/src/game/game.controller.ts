import { Body, Controller, Get, Patch, Post, Query } from '@nestjs/common';
import { GameService } from './game.service';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { AvatarDto, CreateCharacterDto, GameActionDto, NpcTalkDto, SettingsDto } from './game.dto';

@Controller('game')
export class GameController {
  constructor(private readonly game: GameService) {}

  @Post('character')
  async createCharacter(@CurrentUser() user: AuthUser, @Body() dto: CreateCharacterDto) {
    return this.game.createCharacter(user.id, dto);
  }

  @Get('profile')
  async profile(@CurrentUser() user: AuthUser) {
    return this.game.getProfile(user.id);
  }

  @Post('action')
  async action(@CurrentUser() user: AuthUser, @Body() dto: GameActionDto) {
    return this.game.action(user.id, dto);
  }

  @Patch('settings')
  async settings(@CurrentUser() user: AuthUser, @Body() dto: SettingsDto) {
    return this.game.updateSettings(user.id, dto);
  }

  @Patch('avatar')
  async avatar(@CurrentUser() user: AuthUser, @Body() dto: AvatarDto) {
    return this.game.updateAvatar(user.id, dto);
  }

  @Post('npc-talk')
  npcTalk(@CurrentUser() user: AuthUser, @Body() dto: NpcTalkDto) {
    return this.game.talkToNpc(user.id, dto.npcId, dto.topicId);
  }

  @Post('allowance')
  async allowance(@CurrentUser() user: AuthUser) {
    return this.game.weeklyAllowance(user.id);
  }

  @Post('rent')
  async rent(@CurrentUser() user: AuthUser) {
    return this.game.payRent(user.id);
  }

  @Get('leaderboard')
  async leaderboard(
    @CurrentUser() user: AuthUser,
    @Query('period') period: 'all' | 'weekly' = 'all',
    @Query('limit') limit = 25,
  ) {
    return this.game.leaderboard(period === 'weekly' ? 'weekly' : 'all', Number(limit), user.id);
  }
}
