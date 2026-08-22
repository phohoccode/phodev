import { Body, Controller, Get, Header, Put, UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { RoleName } from "@prisma/client";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { AllowDuringMaintenance } from "./allow-during-maintenance.decorator";
import { UpdateMaintenanceDto } from "./dto/update-maintenance.dto";
import { MaintenanceService } from "./maintenance.service";

@ApiTags("System")
@Controller("system")
export class SystemStatusController {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  @Get("status")
  @AllowDuringMaintenance()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Get public system maintenance status" })
  getStatus() {
    return this.maintenanceService
      .getStatus()
      .then((maintenance) => ({ maintenance }));
  }
}

@ApiTags("Admin System")
@ApiBearerAuth()
@AllowDuringMaintenance()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.admin)
@Controller("admin/system/maintenance")
export class MaintenanceAdminController {
  constructor(private readonly maintenanceService: MaintenanceService) {}

  @Get()
  @Header("Cache-Control", "no-store")
  @ApiOperation({ summary: "Get maintenance settings" })
  @ApiOkResponse({ description: "Current maintenance settings" })
  getStatus() {
    return this.maintenanceService.getStatus();
  }

  @Put()
  @ApiOperation({ summary: "Update maintenance settings" })
  @ApiOkResponse({ description: "Updated maintenance settings" })
  update(
    @CurrentUser("id") actorId: string,
    @Body() dto: UpdateMaintenanceDto,
  ) {
    return this.maintenanceService.update(actorId, dto);
  }
}
