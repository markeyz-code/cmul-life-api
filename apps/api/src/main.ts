import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, Logger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { json, urlencoded } from 'express';
import helmet from 'helmet';
import compression from 'compression';
import { AppModule } from './app.module';
import { config } from './config';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn', 'log'],
    bodyParser: false,
  });
  app.use(json({ limit: '5mb' }));
  app.use(urlencoded({ extended: true, limit: '5mb' }));
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: [config.webOrigin, 'http://localhost:5173', 'http://127.0.0.1:5173'],
    credentials: true,
  });
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
  app.use(compression());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
      transformOptions: { enableImplicitConversion: true },
    }),
  );
  app.enableShutdownHooks();
  await app.listen(config.port, '0.0.0.0');
  Logger.log(`CMUL Life API listening on http://localhost:${config.port}/api`, 'Bootstrap');
  Logger.log(`Storage: ${config.mongoUri ? 'MongoDB' : 'JSON file'} · Redis: ${config.redisUrl ? 'on' : 'in-process'}`, 'Bootstrap');
}
void bootstrap();
