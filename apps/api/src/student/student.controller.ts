import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { StudentService } from './student.service';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { AttendanceDto, ClerkingCompleteDto, ClerkingStageDto, OsceSubmitDto } from './student.dto';

@Controller('student')
export class StudentController {
  constructor(private readonly student: StudentService) {}

  @Get('timetable')
  timetable(@CurrentUser() user: AuthUser) {
    return this.student.timetableFor(user.id);
  }

  @Post('attendance')
  attendance(@CurrentUser() user: AuthUser, @Body() dto: AttendanceDto) {
    return this.student.checkIn(user.id, dto.sessionId, dto.zoneId);
  }

  @Get('postings')
  postings(@CurrentUser() user: AuthUser) {
    return this.student.postings(user.id);
  }

  @Get('clerking')
  cases() {
    return this.student.clerkingCases();
  }

  @Get('clerking/:id')
  oneCase(@Param('id') id: string) {
    return this.student.clerkingCase(id);
  }

  @Post('clerking/:id/stage')
  stage(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ClerkingStageDto) {
    return this.student.clerkingStage(user.id, id, dto.stageId, dto.optionId);
  }

  @Post('clerking/:id/complete')
  complete(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: ClerkingCompleteDto) {
    return this.student.completeClerking(user.id, id, dto.answers);
  }

  @Get('osce')
  osce() {
    return this.student.osceStations();
  }

  @Post('osce/:id/submit')
  submitOsce(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: OsceSubmitDto) {
    return this.student.submitOsce(user.id, id, dto.order);
  }

  @Get('exams')
  exams(@CurrentUser() user: AuthUser) {
    return this.student.examInfo(user.id);
  }

  @Get('progress')
  progress(@CurrentUser() user: AuthUser) {
    return this.student.progress(user.id);
  }

  @Post('promote')
  promote(@CurrentUser() user: AuthUser) {
    return this.student.promote(user.id);
  }
}
