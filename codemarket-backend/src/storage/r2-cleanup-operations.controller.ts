import {
  Body,
  Controller,
  Get,
  Header,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RoleName } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { AllowDuringMaintenance } from '../maintenance/allow-during-maintenance.decorator';
import { R2CleanupBulkRetryDto } from './dto/r2-cleanup-bulk-retry.dto';
import { R2CleanupJobQueryDto } from './dto/r2-cleanup-job-query.dto';
import { R2CleanupOperationsService } from './r2-cleanup-operations.service';

@ApiTags('Admin System R2 Cleanup')
@ApiBearerAuth()
@AllowDuringMaintenance()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.admin)
@Controller('admin/system/r2-cleanup')
export class R2CleanupOperationsController {
  constructor(private readonly operations: R2CleanupOperationsService) {}

  @Get('summary')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'R2 cleanup operational summary' })
  summary() {
    return this.operations.summary();
  }

  @Get('jobs')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'Paginated R2 cleanup jobs' })
  jobs(@Query() query: R2CleanupJobQueryDto) {
    return this.operations.jobs(query);
  }

  @Post('jobs/retry-failed')
  @ApiOperation({ summary: 'Retry a bounded selection of failed cleanup jobs' })
  retryFailedBulk(
    @CurrentUser('id') actorId: string,
    @Body() dto: R2CleanupBulkRetryDto,
  ) {
    return this.operations.retryFailedBulk(actorId, dto);
  }

  @Get('jobs/:id')
  @Header('Cache-Control', 'no-store')
  @ApiOperation({ summary: 'R2 cleanup job detail' })
  job(@Param('id') id: string) {
    return this.operations.job(id);
  }

  @Post('jobs/:id/retry')
  @ApiOperation({ summary: 'Requeue one terminal failed cleanup job' })
  retryFailed(@CurrentUser('id') actorId: string, @Param('id') id: string) {
    return this.operations.retryFailed(actorId, id);
  }
}
