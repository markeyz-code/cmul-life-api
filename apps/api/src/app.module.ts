import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { StoreModule } from './store/store.module';
import { CacheModule } from './cache/cache.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { GamificationModule } from './gamification/gamification.module';
import { AuthModule } from './auth/auth.module';
import { ContentModule } from './content/content.module';
import { GameModule } from './game/game.module';
import { QuizModule } from './quiz/quiz.module';
import { JourneysModule } from './journeys/journeys.module';
import { StudentModule } from './student/student.module';
import { SocialModule } from './social/social.module';
import { AdminModule } from './admin/admin.module';
import { RealtimeModule } from './realtime/realtime.module';
import { SeedModule } from './seed/seed.module';
import { SurveyModule } from './survey/survey.module';
import { HealthController } from './health.controller';
import { AuthGuard } from './common/guards/auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { ApiExceptionFilter } from './common/filters/api-exception.filter';

@Module({
  imports: [
    StoreModule,
    CacheModule,
    AnalyticsModule,
    GamificationModule,
    AuthModule,
    ContentModule,
    GameModule,
    QuizModule,
    JourneysModule,
    StudentModule,
    RealtimeModule,
    SocialModule,
    AdminModule,
    SeedModule,
    SurveyModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_GUARD, useClass: AuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
