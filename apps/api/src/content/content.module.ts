import { Global, Module } from '@nestjs/common';
import { ContentService } from './content.service';
import { ContentController } from './content.controller';
import { WorldService } from './world.service';

@Global()
@Module({
  controllers: [ContentController],
  providers: [ContentService, WorldService],
  exports: [ContentService, WorldService],
})
export class ContentModule {}
