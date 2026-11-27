import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { Response } from 'express';
import { PrismaService } from '../prisma/prisma.service';

@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Liveness Probe: Returns HTTP 200 if the NestJS backend application is running.
   */
  @Get()
  getLiveness() {
    return {
      status: 'ok',
      service: 'customer-intelligence-backend',
      uptimeSeconds: Math.floor(process.uptime()),
      timestamp: new Date().toISOString(),
    };
  }

  /**
   * Readiness Probe: Verifies PostgreSQL database connectivity via Prisma.
   * Returns HTTP 200 if database is accepting queries, or HTTP 503 if unreachable.
   */
  @Get('ready')
  async getReadiness(@Res() res: Response) {
    const dbHealth = await this.prisma.checkDatabaseHealth();

    if (dbHealth.isHealthy) {
      return res.status(HttpStatus.OK).json({
        status: 'ok',
        service: 'customer-intelligence-backend',
        database: {
          status: 'up',
          latencyMs: dbHealth.latencyMs,
        },
        timestamp: new Date().toISOString(),
      });
    }

    return res.status(HttpStatus.SERVICE_UNAVAILABLE).json({
      status: 'error',
      service: 'customer-intelligence-backend',
      database: {
        status: 'down',
        latencyMs: dbHealth.latencyMs,
        error: dbHealth.error,
      },
      timestamp: new Date().toISOString(),
    });
  }
}
