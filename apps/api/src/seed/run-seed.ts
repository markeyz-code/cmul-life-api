import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from '../app.module';
import { Logger } from '@nestjs/common';

async function run() {
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['log', 'warn', 'error'] });
  Logger.log('Seed command completed. The same idempotent seed runs at API startup.', 'Seed');
  await app.close();
}
void run();
