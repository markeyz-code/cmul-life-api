import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { AdminService } from './admin.service';
import { Roles } from '../common/decorators/roles.decorator';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import type { Announcement, MapData, MapLocation, QuizQuestion, Scenario, SeasonEvent } from '@cmul/shared';

@Controller('admin')
export class AdminController {
  constructor(private readonly admin: AdminService) {}

  @Get('analytics')
  @Roles('admin')
  analytics() {
    return this.admin.analyticsOverview();
  }

  @Get('map')
  @Roles('admin', 'content_editor')
  map() {
    return this.admin.map();
  }

  @Put('map')
  @Roles('admin', 'content_editor')
  saveMap(@CurrentUser() user: AuthUser, @Body() map: MapData) {
    return this.admin.saveMap(map, user.id);
  }

  @Post('map/zones')
  @Roles('admin', 'content_editor')
  addZone(@CurrentUser() user: AuthUser, @Body() zone: MapLocation) {
    return this.admin.addZone(zone, user.id);
  }

  @Patch('map/zones/:id')
  @Roles('admin', 'content_editor')
  updateZone(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() patch: Partial<MapLocation>) {
    return this.admin.updateZone(id, patch, user.id);
  }

  @Delete('map/zones/:id')
  @Roles('admin', 'content_editor')
  deleteZone(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.admin.deleteZone(id, user.id);
  }

  @Get('quiz')
  @Roles('admin', 'content_editor')
  questions(@Query('q') q = '', @Query('course') course = '') {
    return this.admin.questions(q, course);
  }

  @Post('quiz')
  @Roles('admin', 'content_editor')
  saveQuestion(@CurrentUser() user: AuthUser, @Body() question: QuizQuestion) {
    return this.admin.saveQuestion(question, user.id);
  }

  @Patch('quiz/:id')
  @Roles('admin', 'content_editor')
  updateQuestion(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() question: QuizQuestion) {
    return this.admin.saveQuestion({ ...question, id }, user.id);
  }

  @Delete('quiz/:id')
  @Roles('admin', 'content_editor')
  deleteQuestion(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.admin.deleteQuestion(id, user.id);
  }

  @Get('scenarios')
  @Roles('admin', 'content_editor')
  scenarios() {
    return this.admin.scenarios();
  }

  @Post('scenarios')
  @Roles('admin', 'content_editor')
  saveScenario(@CurrentUser() user: AuthUser, @Body() scenario: Scenario) {
    return this.admin.saveScenario(scenario, user.id);
  }

  @Patch('scenarios/:id')
  @Roles('admin', 'content_editor')
  updateScenario(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() scenario: Scenario) {
    return this.admin.saveScenario({ ...scenario, id }, user.id);
  }

  @Delete('scenarios/:id')
  @Roles('admin', 'content_editor')
  deleteScenario(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.admin.deleteScenario(id, user.id);
  }

  @Post('import/:kind')
  @Roles('admin', 'content_editor')
  import(
    @CurrentUser() user: AuthUser,
    @Param('kind') kind: 'quiz' | 'scenarios',
    @Body() body: { format: 'json' | 'csv'; data: string },
  ) {
    if (!['quiz', 'scenarios'].includes(kind)) return { error: 'Unsupported import type.' };
    if (!['json', 'csv'].includes(body.format)) return { error: 'Format must be json or csv.' };
    return this.admin.importContent(kind, body.format, body.data, user.id);
  }

  @Get('announcements')
  @Roles('admin', 'content_editor', 'moderator')
  announcements() {
    return this.admin.announcements();
  }

  @Post('announcements')
  @Roles('admin', 'content_editor', 'moderator')
  saveAnnouncement(@CurrentUser() user: AuthUser, @Body() announcement: Announcement) {
    return this.admin.saveAnnouncement(announcement, user.id);
  }

  @Delete('announcements/:id')
  @Roles('admin', 'content_editor', 'moderator')
  deleteAnnouncement(@Param('id') id: string) {
    return this.admin.deleteAnnouncement(id);
  }

  @Get('events')
  @Roles('admin', 'content_editor', 'moderator')
  events() {
    return this.admin.events();
  }

  @Post('events')
  @Roles('admin', 'content_editor')
  saveEvent(@CurrentUser() user: AuthUser, @Body() event: SeasonEvent) {
    return this.admin.saveEvent(event, user.id);
  }

  @Delete('events/:id')
  @Roles('admin', 'content_editor')
  deleteEvent(@Param('id') id: string) {
    return this.admin.deleteEvent(id);
  }

  @Get('reports')
  @Roles('admin', 'moderator')
  reports(@Query('status') status = '') {
    return this.admin.reports(status);
  }

  @Post('reports/:id/moderate')
  @Roles('admin', 'moderator')
  moderate(
    @CurrentUser() user: AuthUser,
    @Param('id') id: string,
    @Body() body: { action: 'dismiss' | 'actioned'; ban?: boolean },
  ) {
    return this.admin.moderateReport(id, body.action === 'dismiss' ? 'dismiss' : 'actioned', user.id, user.displayName, Boolean(body.ban));
  }

  @Get('users')
  @Roles('admin', 'moderator')
  users(@Query('q') q = '') {
    return this.admin.users(q);
  }

  @Post('users/:id/ban')
  @Roles('admin', 'moderator')
  ban(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() body: { banned: boolean }) {
    return this.admin.setUserBan(id, Boolean(body.banned), user.id);
  }
}
