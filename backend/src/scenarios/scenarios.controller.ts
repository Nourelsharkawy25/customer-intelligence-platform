import {
  Controller,
  Post,
  Body,
  UsePipes,
  ValidationPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ScenariosService, SimulationResultDto } from './scenarios.service';
import { SimulateScenarioDto } from './dto/simulate-scenario.dto';

@Controller('scenarios')
export class ScenariosController {
  constructor(private readonly scenariosService: ScenariosService) {}

  /**
   * POST /api/scenarios/simulate
   * Deterministically calculates customer retention simulation outcomes
   */
  @Post('simulate')
  @HttpCode(HttpStatus.OK)
  @UsePipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  simulate(@Body() dto: SimulateScenarioDto): SimulationResultDto {
    return this.scenariosService.simulate(dto);
  }
}
