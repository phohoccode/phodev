import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AllowDuringMaintenance } from '../maintenance/allow-during-maintenance.decorator';
import { HealthService } from './health.service';

@ApiTags('health')
@AllowDuringMaintenance()
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get()
  @ApiOperation({ summary: 'Kiểm tra trạng thái tổng quát của backend' })
  health() {
    return this.healthService.health();
  }

  @Get('live')
  @ApiOperation({ summary: 'Liveness probe' })
  live() {
    return this.healthService.live();
  }

  @Get('ready')
  @ApiOperation({ summary: 'Readiness probe có kiểm tra database' })
  ready() {
    return this.healthService.ready();
  }
}
