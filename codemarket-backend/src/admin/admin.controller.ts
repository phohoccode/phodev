import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UseGuards,
} from "@nestjs/common";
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
import { AdminService } from "./admin.service";
import {
  AdminChatReportDetailQueryDto,
  AdminChatReportQueryDto,
} from "./dto/admin-chat-report-query.dto";
import { AdminQueryDto } from "./dto/admin-query.dto";
import { AdminProductQueryDto } from "./dto/admin-product-query.dto";
import { AdminReviewQueryDto } from "./dto/admin-review-query.dto";
import { AdminSellerQueryDto } from "./dto/admin-seller-query.dto";
import { AdminUserQueryDto } from "./dto/admin-user-query.dto";
import { AuditLogQueryDto } from "./dto/audit-log-query.dto";
import { CreateCategoryDto, UpdateCategoryDto } from "./dto/category.dto";
import { LockChatConversationDto } from "./dto/lock-chat-conversation.dto";
import { ManualApproveOrderDto } from "./dto/manual-approve-order.dto";
import { OrderQueryDto } from "./dto/order-query.dto";
import { RejectProductDto } from "./dto/reject-product.dto";
import { UpdateChatReportStatusDto } from "./dto/update-chat-report-status.dto";
import { UpdateUserRoleDto } from "./dto/update-user-role.dto";
import { UpdateUserStatusDto } from "./dto/update-user-status.dto";
import { UpdateSellerStatusDto } from "./dto/update-seller-status.dto";
import { AdminProductFileQueryDto } from "./dto/admin-product-file-query.dto";
import type { Response } from "express";
import { buildContentDisposition } from "../common/http/content-disposition.util";
import {
  ProductVersionHistoryCursorPageDto,
  ProductVersionHistoryQueryDto,
} from "../common/dto/product-version-history-query.dto";

@ApiTags("Admin")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.admin)
@Controller("admin")
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get("action-counts")
  @ApiOperation({ summary: "Số lượng công việc quản trị đang cần xử lý" })
  actionCounts() {
    return this.adminService.actionCounts();
  }

  @Get("users") users(@Query() query: AdminUserQueryDto) {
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

  @Get("sellers")
  @ApiOperation({ summary: "Danh sách hồ sơ người bán" })
  sellers(@Query() query: AdminSellerQueryDto) {
    return this.adminService.sellers(query);
  }

  @Get("sellers/:id")
  @ApiOperation({ summary: "Chi tiết hồ sơ người bán" })
  seller(@Param("id") id: string) {
    return this.adminService.seller(id);
  }

  @Patch("sellers/:id/status")
  @ApiOperation({ summary: "Cập nhật trạng thái xét duyệt người bán" })
  updateSellerStatus(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: UpdateSellerStatusDto,
  ) {
    return this.adminService.updateSellerStatus(actorId, id, dto);
  }

  @Get("products") products(@Query() query: AdminProductQueryDto) {
    return this.adminService.products(query);
  }

  @Get("files")
  @ApiOperation({ summary: "Business inventory of retained product files" })
  productFiles(@Query() query: AdminProductFileQueryDto) {
    return this.adminService.productFileInventory(query);
  }

  @Get("products/:id/files")
  @ApiOperation({
    summary: "Legacy: inspect all retained files for an Admin product",
    description:
      "Preserved for compatibility. New clients should load /files/current and cursor-paginated /versions.",
    deprecated: true,
  })
  inspectProductFiles(@Param("id") id: string) {
    return this.adminService.productFiles(id);
  }

  @Get("products/:id/files/current")
  @ApiOperation({
    summary: "Inspect current source metadata for an Admin product",
  })
  inspectCurrentProductFile(@Param("id") id: string) {
    return this.adminService.productFileSummary(id);
  }

  @Get("products/:id/versions")
  @ApiOperation({
    summary: "Inspect retained previous versions with cursor pagination",
  })
  @ApiOkResponse({ type: ProductVersionHistoryCursorPageDto })
  inspectProductVersionHistory(
    @Param("id") id: string,
    @Query() query: ProductVersionHistoryQueryDto,
  ) {
    return this.adminService.productVersionHistory(id, query);
  }

  @Get("products/:id/files/:fileId/download")
  @ApiOperation({ summary: "Download a retained product file for moderation" })
  async downloadProductFile(
    @Param("id") productId: string,
    @Param("fileId") fileId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const file = await this.adminService.prepareProductFileDownload(
      productId,
      fileId,
    );
    response.set({
      "Content-Type": file.mimeType,
      "Content-Length": file.size.toString(),
      "Content-Disposition": buildContentDisposition(file.fileName),
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    return new StreamableFile(file.stream);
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

  @Get("reviews") reviews(@Query() query: AdminReviewQueryDto) {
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

  @Get("chat-reports")
  @ApiOperation({ summary: "Danh sách báo cáo chat" })
  chatReports(@Query() query: AdminChatReportQueryDto) {
    return this.adminService.chatReports(query);
  }

  @Get("chat-reports/:id")
  @ApiOperation({ summary: "Chi tiết báo cáo chat" })
  chatReport(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Query() query: AdminChatReportDetailQueryDto,
  ) {
    return this.adminService.chatReport(actorId, id, query);
  }

  @Patch("chat-reports/:id/status")
  @ApiOperation({ summary: "Cập nhật trạng thái báo cáo chat" })
  updateChatReportStatus(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: UpdateChatReportStatusDto,
  ) {
    return this.adminService.updateChatReportStatus(actorId, id, dto);
  }

  @Patch("chat/conversations/:id/lock")
  @ApiOperation({ summary: "Khóa cuộc trò chuyện bị báo cáo" })
  lockChatConversation(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: LockChatConversationDto,
  ) {
    return this.adminService.lockChatConversation(actorId, id, dto);
  }

  @Patch("chat/conversations/:id/unlock")
  @ApiOperation({ summary: "Mở khóa cuộc trò chuyện bị báo cáo" })
  unlockChatConversation(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
  ) {
    return this.adminService.unlockChatConversation(actorId, id);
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
