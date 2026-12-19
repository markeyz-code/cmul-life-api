import { Body, Controller, Headers, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { Public } from '../common/decorators/public.decorator';
import { SubmitSurveyDto } from './survey.dto';
import { SurveyService } from './survey.service';

@Controller('surveys')
export class SurveyController {
  constructor(private readonly surveys: SurveyService) {}

  @Public()
  @Post()
  @HttpCode(HttpStatus.CREATED)
  submit(@Body() dto: SubmitSurveyDto, @Headers('x-survey-ingest-key') ingestKey?: string) {
    return this.surveys.submit(dto, ingestKey);
  }
}
