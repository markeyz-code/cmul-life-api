import { Body, Controller, Delete, Get, Param, Post, Query } from '@nestjs/common';
import { SocialService } from './social.service';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { BlockDto, FriendRequestDto, FriendRespondDto, GroupCreateDto, ReportDto } from './social.dto';

@Controller('social')
export class SocialController {
  constructor(private readonly social: SocialService) {}

  @Get('players')
  players(@CurrentUser() user: AuthUser, @Query('q') query = '') {
    return this.social.players(user.id, query);
  }

  @Get('mentors')
  mentors(@CurrentUser() user: AuthUser) {
    return this.social.mentors(user.id);
  }

  @Get('friends')
  friends(@CurrentUser() user: AuthUser) {
    return this.social.friends(user.id);
  }

  @Post('friends/request')
  request(@CurrentUser() user: AuthUser, @Body() dto: FriendRequestDto) {
    return this.social.sendFriendRequest(user.id, dto.targetUserId, dto.kind ?? 'friend');
  }

  @Post('friends/:id/respond')
  respond(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: FriendRespondDto) {
    return this.social.respondFriend(user.id, id, dto.accept);
  }

  @Delete('friends/:id')
  remove(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.social.removeFriend(user.id, id);
  }

  @Post('block')
  block(@CurrentUser() user: AuthUser, @Body() dto: BlockDto) {
    return this.social.block(user.id, dto.targetUserId, dto.block ?? true);
  }

  @Post('reports')
  report(@CurrentUser() user: AuthUser, @Body() dto: ReportDto) {
    return this.social.report(user.id, dto.messageId, dto.reason);
  }

  @Get('groups')
  groups() {
    return this.social.groups();
  }

  @Post('groups')
  createGroup(@CurrentUser() user: AuthUser, @Body() dto: GroupCreateDto) {
    return this.social.createGroup(user.id, dto);
  }

  @Post('groups/:id/join')
  joinGroup(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.social.joinGroup(user.id, id);
  }

  @Post('groups/:id/leave')
  leaveGroup(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.social.leaveGroup(user.id, id);
  }
}
