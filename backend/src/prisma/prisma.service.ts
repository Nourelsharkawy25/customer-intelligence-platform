import { Injectable, OnModuleInit, OnModuleDestroy, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);

  async onModuleInit() {
    try {
      await this.$connect();
      this.logger.log('Prisma Client successfully connected to PostgreSQL.');
    } catch (error) {
      this.logger.error(`Prisma Client failed to connect to PostgreSQL: ${error.message}`);
    }
  }

  async onModuleDestroy() {
    await this.$disconnect();
    this.logger.log('Prisma Client disconnected from PostgreSQL.');
  }

  async checkDatabaseHealth(): Promise<{ isHealthy: boolean; latencyMs: number; error?: string }> {
    const start = Date.now();
    try {
      await this.$queryRaw`SELECT 1`;
      const latencyMs = Date.now() - start;
      return { isHealthy: true, latencyMs };
    } catch (error) {
      const latencyMs = Date.now() - start;
      return {
        isHealthy: false,
        latencyMs,
        error: error instanceof Error ? error.message : 'Unknown database error',
      };
    }
  }
}
