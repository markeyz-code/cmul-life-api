import { Controller, Get, Param, Query } from '@nestjs/common';
import { ContentService } from './content.service';
import { WorldService } from './world.service';
import { Public } from '../common/decorators/public.decorator';

@Controller('content')
export class ContentController {
  constructor(
    private readonly content: ContentService,
    private readonly world: WorldService,
  ) {}

  @Public()
  @Get('map')
  map() {
    return this.content.map();
  }

  @Public()
  @Get('announcements')
  announcements() {
    return this.content.announcements();
  }

  @Public()
  @Get('events')
  events() {
    return this.content.events();
  }

  @Public()
  @Get('scenarios')
  scenarios(@Query('mode') mode?: string) {
    return this.content.scenarios(mode);
  }

  @Public()
  @Get('scenarios/:id')
  scenario(@Param('id') id: string) {
    return this.content.scenario(id);
  }

  @Public()
  @Get('scenarios/:id/guide')
  scenarioGuide(@Param('id') id: string) {
    // Same sanitised payload as the scenario endpoint: guide steps are safe to show,
    // but correct choices and expected note terms must never be exposed before scoring.
    return this.content.scenario(id);
  }

  @Public()
  @Get('quiz-courses')
  quizCourses() {
    return this.content.quizCourses();
  }

  @Public()
  @Get('clerking-cases')
  clerkingCases() {
    return this.content.clerkingCases();
  }

  @Public()
  @Get('osce-stations')
  osceStations() {
    return this.content.osceStations();
  }

  @Public()
  @Get('search')
  search(@Query('q') query = '') {
    return this.content.search(query);
  }

  @Public()
  @Get('npcs')
  npcs(@Query('scene') scene?: string) {
    return this.content.npcs(scene);
  }

  @Public()
  @Get('stats')
  stats() {
    return this.content.publicStats();
  }

  @Public()
  @Get('world-state')
  worldState() {
    return this.world.current();
  }
}
