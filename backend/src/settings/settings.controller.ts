import {
  Controller,
  Get,
  Put,
  Post,
  Body,
  Param,
  UsePipes,
  ValidationPipe,
} from '@nestjs/common';
import { SettingsService, PlatformPreferences, ServiceNodeDto } from './settings.service';
import { UpdateSettingsDto } from './dto/update-settings.dto';

@Controller()
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  /**
   * GET /api/settings
   * Retrieves user-configured platform preferences or defaults.
   */
  @Get('settings')
  async getSettings(): Promise<PlatformPreferences> {
    return this.settingsService.getSettings();
  }

  /**
   * PUT /api/settings
   * Validates and updates platform preferences in PostgreSQL.
   */
  @Put('settings')
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  async updateSettings(
    @Body() dto: UpdateSettingsDto,
  ): Promise<PlatformPreferences> {
    return this.settingsService.updateSettings(dto);
  }

  /**
   * GET /api/services
   * Returns honest operational status and measured latency for each system service.
   */
  @Get('services')
  async getServices(): Promise<ServiceNodeDto[]> {
    return this.settingsService.getServices();
  }

  /**
   * POST /api/services/:id/ping
   * Executes an on-demand probe for a specific service and returns its real latency.
   */
  @Post('services/:id/ping')
  async pingService(@Param('id') id: string): Promise<ServiceNodeDto> {
    return this.settingsService.pingService(id);
  }
}
