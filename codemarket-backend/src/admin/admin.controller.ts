import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { RoleName } from "@prisma/client";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { AdminService } from "./admin.service";
import { AdminQueryDto } from "./dto/admin-query.dto";
import { AuditLogQueryDto } from "./dto/audit-log-query.dto";
import { CreateCategoryDto, UpdateCategoryDto } from "./dto/category.dto";
import { ManualApproveOrderDto } from "./dto/manual-approve-order.dto";
import { OrderQueryDto } from "./dto/order-query.dto";
import { RejectProductDto } from "./dto/reject-product.dto";
import { UpdateUserRoleDto } from "./dto/update-user-role.dto";
import { UpdateUserStatusDto } from "./dto/update-user-status.dto";

@ApiTags("Admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.admin)
@Controller("admin")
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get("users") users(@Query() query: AdminQueryDto) {
    return this.adminService.users(query);
  }
  @Get("users/:id") user(@Param("id") id: string) {
    return this.adminService.user(id);
  }
  @Patch("users/:id/status") updateUserStatus(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: UpdateUserStatusDto,
  ) {
    return this.adminService.updateUserStatus(actorId, id, dto);
  }
  @Patch("users/:id/role") updateUserRole(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: UpdateUserRoleDto,
  ) {
    return this.adminService.updateUserRole(actorId, id, dto);
  }

  @Get("products") products(@Query() query: AdminQueryDto) {
    return this.adminService.products(query);
  }
  @Patch("products/:id/approve") approveProduct(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
  ) {
    return this.adminService.approveProduct(actorId, id);
  }
  @Patch("products/:id/reject") rejectProduct(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: RejectProductDto,
  ) {
    return this.adminService.rejectProduct(actorId, id, dto);
  }

  @Patch("products/:id/hide") hideProduct(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
  ) {
    return this.adminService.hideProduct(actorId, id);
  }

  @Patch("products/:id/show") showProduct(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
  ) {
    return this.adminService.showProduct(actorId, id);
  }

  @Delete("products/:id") deleteProduct(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
  ) {
    return this.adminService.deleteProduct(actorId, id);
  }

  @Get("categories") categories(@Query() query: AdminQueryDto) {
    return this.adminService.categories(query);
  }
  @Post("categories") createCategory(
    @CurrentUser("id") actorId: string,
    @Body() dto: CreateCategoryDto,
  ) {
    return this.adminService.createCategory(actorId, dto);
  }
  @Patch("categories/:id") updateCategory(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: UpdateCategoryDto,
  ) {
    return this.adminService.updateCategory(actorId, id, dto);
  }
  @Delete("categories/:id") deleteCategory(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
  ) {
    return this.adminService.deleteCategory(actorId, id);
  }

  @Get("orders") orders(@Query() query: OrderQueryDto) {
    return this.adminService.orders(query);
  }
  @Post("orders/:id/manual-approve")
  @ApiOperation({ summary: "Duyệt thủ công đơn hàng đã thanh toán" })
  manualApproveOrder(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: ManualApproveOrderDto,
  ) {
    return this.adminService.manualApproveOrder(actorId, id, dto);
  }
  @Get("orders/:id") order(@Param("id") id: string) {
    return this.adminService.order(id);
  }

  @Get("reviews") reviews(@Query() query: AdminQueryDto) {
    return this.adminService.reviews(query);
  }
  @Patch("reviews/:id/hide") hideReview(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
  ) {
    return this.adminService.hideReview(actorId, id);
  }

  @Patch("reviews/:id/show") showReview(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
  ) {
    return this.adminService.showReview(actorId, id);
  }

  @Delete("reviews/:id") deleteReview(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
  ) {
    return this.adminService.deleteReview(actorId, id);
  }

  @Get("reports") reports() {
    return this.adminService.reports();
  }
  @Get("audit-logs")
  @ApiOperation({ summary: "Danh sách nhật ký hệ thống" })
  auditLogs(@Query() query: AuditLogQueryDto) {
    return this.adminService.auditLogs(query);
  }

  @Get("audit-logs/:id")
  @ApiOperation({ summary: "Chi tiết nhật ký hệ thống" })
  auditLog(@Param("id") id: string) {
    return this.adminService.auditLog(id);
  }
}
