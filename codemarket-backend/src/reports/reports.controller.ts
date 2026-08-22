import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { RoleName } from "@prisma/client";
import { MaintenanceScope } from "@prisma/client";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { MaintenanceScopes } from "../maintenance/maintenance-scope.decorator";
import { CreateProductReportDto } from "./dto/create-product-report.dto";
import { ReportQueryDto } from "./dto/report-query.dto";
import { UpdateProductReportDto } from "./dto/update-product-report.dto";
import { ReportsService } from "./reports.service";

@ApiTags("Reports")
@Controller()
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @ApiBearerAuth()
  @ApiOperation({ summary: "Report a product" })
  @UseGuards(JwtAuthGuard)
  @Post("products/:productId/reports")
  @MaintenanceScopes(MaintenanceScope.REVIEWS_REPORTS, MaintenanceScope.UPLOADS)
  create(
    @CurrentUser("id") userId: string,
    @Param("productId") productId: string,
    @Body() dto: CreateProductReportDto,
  ) {
    return this.reportsService.create(userId, productId, dto);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: "List current user's product reports" })
  @UseGuards(JwtAuthGuard)
  @Get("reports/my")
  listMine(@CurrentUser("id") userId: string, @Query() query: ReportQueryDto) {
    return this.reportsService.listMine(userId, query);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: "Get current user's product report detail" })
  @UseGuards(JwtAuthGuard)
  @Get("reports/my/:id")
  getMine(@CurrentUser("id") userId: string, @Param("id") id: string) {
    return this.reportsService.getMine(userId, id);
  }

  @ApiBearerAuth()
  @ApiOperation({ summary: "Admin list product reports" })
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.admin)
  @Get("reports/admin")
  listAdmin(@Query() query: ReportQueryDto) {
    return this.reportsService.listAdmin(query);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.admin)
  @Get("reports/admin/:id")
  getAdmin(@Param("id") id: string) {
    return this.reportsService.getAdmin(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.admin)
  @Patch("reports/admin/:id")
  updateAdmin(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: UpdateProductReportDto,
  ) {
    return this.reportsService.updateAdmin(actorId, id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.admin)
  @Patch("reports/admin/:id/hide-product")
  hideProduct(@CurrentUser("id") actorId: string, @Param("id") id: string) {
    return this.reportsService.hideProductFromReport(actorId, id);
  }
}
