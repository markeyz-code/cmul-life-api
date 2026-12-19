import { Controller, Get, Header, Query } from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { SurveyService } from './survey.service';

@Controller('admin/surveys')
@Roles('admin')
export class SurveyAdminController {
  constructor(private readonly surveys: SurveyService) {}

  @Get()
  list(@Query('audience') audience?: string) {
    return this.surveys.list(audience);
  }

  @Get('export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="cmul-life-survey-responses.csv"')
  @Header('Cache-Control', 'no-store')
  exportCsv(@Query('audience') audience?: string) {
    return this.surveys.exportCsv(audience);
  }
}
