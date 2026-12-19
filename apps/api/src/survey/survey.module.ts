import { Module } from '@nestjs/common';
import { SurveyController } from './survey.controller';
import { SurveyAdminController } from './survey-admin.controller';
import { SurveyService } from './survey.service';

@Module({
  controllers: [SurveyController, SurveyAdminController],
  providers: [SurveyService],
})
export class SurveyModule {}
