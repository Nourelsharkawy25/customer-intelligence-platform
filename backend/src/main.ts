import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/http-exception.filter';

async function bootstrap() {
  const logger = new Logger('Bootstrap');
  const app = await NestFactory.create(AppModule);

  // Set global API prefix
  app.setGlobalPrefix('api');

  // Configure CORS for the frontend Vite application
  const frontendUrl = process.env.FRONTEND_URL || 'http://localhost:3000';
  app.enableCors({
    origin: [frontendUrl, 'http://127.0.0.1:3000', 'http://localhost:3000'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  // Centralized exception filter
  app.useGlobalFilters(new AllExceptionsFilter());

  const port = parseInt(process.env.PORT || '3001', 10);
  await app.listen(port);

  logger.log(`=======================================================`);
  logger.log(` Customer Intelligence Platform Backend Started`);
  logger.log(` Runtime Node.js Version: ${process.version}`);
  logger.log(` Application Listening: http://localhost:${port}/api`);
  logger.log(` Liveness Endpoint:     http://localhost:${port}/api/health`);
  logger.log(` Readiness Endpoint:    http://localhost:${port}/api/health/ready`);
  logger.log(` CORS Allowed Origin:   ${frontendUrl}`);
  logger.log(`=======================================================`);
}

bootstrap().catch((err) => {
  console.error('Fatal error during backend bootstrap:', err);
  process.exit(1);
});
