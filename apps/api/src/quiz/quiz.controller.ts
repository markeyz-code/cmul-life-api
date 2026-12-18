import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { QuizService } from './quiz.service';
import { CurrentUser, AuthUser } from '../common/decorators/current-user.decorator';
import { StartQuizDto, SubmitQuizDto } from './quiz.dto';

@Controller('quiz')
export class QuizController {
  constructor(private readonly quiz: QuizService) {}

  @Post('start')
  start(@CurrentUser() user: AuthUser, @Body() dto: StartQuizDto) {
    return this.quiz.start(user.id, dto);
  }

  @Get('attempts/:id')
  attempt(@CurrentUser() user: AuthUser, @Param('id') id: string) {
    return this.quiz.getAttempt(user.id, id);
  }

  @Post('attempts/:id/submit')
  submit(@CurrentUser() user: AuthUser, @Param('id') id: string, @Body() dto: SubmitQuizDto) {
    return this.quiz.submit(user.id, id, dto.answers ?? {});
  }

  @Get('review')
  review(@CurrentUser() user: AuthUser) {
    return this.quiz.reviewSummary(user.id);
  }

  @Get('history')
  history(@CurrentUser() user: AuthUser) {
    return this.quiz.history(user.id);
  }
}
