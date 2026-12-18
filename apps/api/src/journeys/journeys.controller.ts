import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { JourneysService } from './journeys.service';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { JourneyStepDto } from './journeys.dto';

@Controller('journeys')
export class JourneysController {
  constructor(private readonly journeys: JourneysService) {}

  @Get('active')
  active(@CurrentUser() user: AuthUser) {
    return this.journeys.active(user.id);
  }

  @Post(':scenarioId/start')
  start(@CurrentUser() user: AuthUser, @Param('scenarioId') scenarioId: string) {
    return this.journeys.start(user.id, scenarioId);
  }

  @Post('runs/:runId/step')
  step(@CurrentUser() user: AuthUser, @Param('runId') runId: string, @Body() dto: JourneyStepDto) {
    return this.journeys.step(user.id, runId, dto);
  }

  @Post('runs/:runId/abandon')
  abandon(@CurrentUser() user: AuthUser, @Param('runId') runId: string) {
    return this.journeys.abandon(user.id, runId);
  }

  @Get('history')
  history(@CurrentUser() user: AuthUser) {
    return this.journeys.history(user.id);
  }
}
