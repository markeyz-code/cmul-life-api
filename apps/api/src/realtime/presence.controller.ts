import { Controller, Get } from '@nestjs/common';
import { PresenceService } from './presence.service';
import { Public } from '../common/decorators/public.decorator';

@Controller('presence')
export class PresenceController {
  constructor(private readonly presence: PresenceService) {}

  @Public()
  @Get('online')
  online() {
    return { count: this.presence.count(), players: this.presence.list() };
  }
}
