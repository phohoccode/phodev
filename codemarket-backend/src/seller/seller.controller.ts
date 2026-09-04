import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  StreamableFile,
  UploadedFile,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { FilesInterceptor } from "@nestjs/platform-express";
import { FileFieldsInterceptor } from "@nestjs/platform-express";
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { MaintenanceScope, RoleName } from "@prisma/client";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { Roles } from "../common/decorators/roles.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { RolesGuard } from "../common/guards/roles.guard";
import { MaintenanceScopes } from "../maintenance/maintenance-scope.decorator";
import { AuthenticatedUser } from "../auth/interfaces/jwt-payload.interface";
import { CreateSellerProductDto } from "./dto/create-seller-product.dto";
import { CreateProductVersionDto } from "./dto/create-product-version.dto";
import { CreateProductSourceUploadSessionDto } from "./dto/create-product-source-upload-session.dto";
import { FinalizeProductVersionDto } from "./dto/finalize-product-version.dto";
import { UpdateSellerProductDto } from "./dto/update-seller-product.dto";
import { UpsertSellerProfileDto } from "./dto/upsert-seller-profile.dto";
import { SellerService } from "./seller.service";
import { AllowUnapprovedSeller } from "./seller-approval.decorator";
import { SellerApprovalGuard } from "./seller-approval.guard";
import { OrderQueryDto } from "../orders/dto/order-query.dto";
import { ReviewQueryDto } from "../reviews/dto/review-query.dto";
import type { Request, Response } from "express";
import { buildContentDisposition } from "../common/http/content-disposition.util";
import {
  ProductVersionHistoryCursorPageDto,
  ProductVersionHistoryQueryDto,
} from "../common/dto/product-version-history-query.dto";

const MAX_PRODUCT_IMAGES = Number(process.env.MAX_PRODUCT_IMAGES ?? 11);

@ApiTags("Seller")
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, SellerApprovalGuard)
@Roles(RoleName.seller, RoleName.admin)
@Controller("seller")
export class SellerController {
  constructor(private readonly sellerService: SellerService) {}

  @Get("profile")
  @AllowUnapprovedSeller()
  @ApiOperation({ summary: "Get seller profile" })
  getProfile(@CurrentUser("id") userId: string) {
    return this.sellerService.getProfile(userId);
  }

  @Get("action-counts")
  @ApiOperation({ summary: "Số lượng công việc người bán cần xử lý" })
  actionCounts(@CurrentUser() user: AuthenticatedUser) {
    return this.sellerService.actionCounts(user.id, user.role);
  }

  @Patch("profile")
  @AllowUnapprovedSeller()
  @MaintenanceScopes(MaintenanceScope.SELLER_OPERATIONS)
  @ApiOperation({ summary: "Create or update seller profile" })
  upsertProfile(
    @CurrentUser("id") userId: string,
    @Body() dto: UpsertSellerProfileDto,
  ) {
    return this.sellerService.upsertProfile(userId, dto);
  }

  @Post("profile/avatar")
  @AllowUnapprovedSeller()
  @MaintenanceScopes(
    MaintenanceScope.SELLER_OPERATIONS,
    MaintenanceScope.UPLOADS,
  )
  @UseInterceptors(FileInterceptor("file"))
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: { file: { type: "string", format: "binary" } },
    },
  })
  @ApiOperation({ summary: "Upload seller shop avatar" })
  uploadProfileAvatar(
    @CurrentUser() user: AuthenticatedUser,
    @UploadedFile() file: any,
  ) {
    return this.sellerService.uploadProfileAvatar(user.id, user.role, file);
  }

  @Post("become")
  @AllowUnapprovedSeller()
  @MaintenanceScopes(
    MaintenanceScope.SELLER_OPERATIONS,
    MaintenanceScope.UPLOADS,
  )
  @Roles(RoleName.user, RoleName.seller, RoleName.admin)
  @UseInterceptors(FileInterceptor("avatar"))
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["shopName"],
      properties: {
        shopName: { type: "string", example: "DevKit Studio" },
        bio: {
          type: "string",
          example: "Source code and dashboard templates.",
        },
        avatar: { type: "string", format: "binary" },
      },
    },
  })
  @ApiOperation({
    summary: "Create seller profile and promote current user to seller",
  })
  becomeSeller(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpsertSellerProfileDto,
    @UploadedFile() avatar?: any,
  ) {
    return this.sellerService.becomeSeller(user.id, user.role, dto, avatar);
  }

  @Get("products")
  @ApiOperation({ summary: "List seller products" })
  listProducts(@CurrentUser() user: AuthenticatedUser) {
    return this.sellerService.listProducts(user.id, user.role);
  }

  @Get("products/page")
  @ApiOperation({ summary: "List seller products with pagination" })
  listProductsPage(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: OrderQueryDto,
  ) {
    return this.sellerService.listProductsPage(user.id, user.role, query);
  }

  @Post("products")
  @MaintenanceScopes(
    MaintenanceScope.SELLER_OPERATIONS,
    MaintenanceScope.UPLOADS,
  )
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: "sourceFile", maxCount: 1 },
      { name: "demoImages", maxCount: MAX_PRODUCT_IMAGES },
    ]),
  )
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Create seller product" })
  createProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSellerProductDto,
    @UploadedFiles() files?: { sourceFile?: any[]; demoImages?: any[] },
    @Req() request?: Request & { id?: string; startedAtNs?: bigint },
  ) {
    return this.sellerService.createProduct(
      user.id,
      user.role,
      dto,
      {
        sourceFile: files?.sourceFile?.[0],
        demoImages: files?.demoImages ?? [],
      },
      {
        requestId: request?.id,
        requestStartedAtNs: request?.startedAtNs,
      },
    );
  }

  @Post("product-source/upload-session")
  @MaintenanceScopes(
    MaintenanceScope.SELLER_OPERATIONS,
    MaintenanceScope.UPLOADS,
  )
  @ApiOperation({
    summary: "Create a direct R2 upload session for a new product source",
  })
  createInitialSourceUploadSession(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateProductSourceUploadSessionDto,
  ) {
    return this.sellerService.createProductSourceUploadSession(
      user.id,
      user.role,
      dto,
    );
  }

  @Get("products/:id")
  @ApiOperation({ summary: "Get seller product detail" })
  getProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
  ) {
    return this.sellerService.getProduct(user.id, user.role, productId);
  }

  @Get("products/:id/source")
  @ApiOperation({ summary: "Get active source metadata for an owned product" })
  getProductSource(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
  ) {
    return this.sellerService.getActiveSource(user.id, user.role, productId);
  }

  @Post("products/:id/source/upload-session")
  @MaintenanceScopes(
    MaintenanceScope.SELLER_OPERATIONS,
    MaintenanceScope.UPLOADS,
  )
  @ApiOperation({
    summary: "Create a direct R2 upload session for a product version",
  })
  createVersionSourceUploadSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
    @Body() dto: CreateProductSourceUploadSessionDto,
  ) {
    return this.sellerService.createProductSourceUploadSession(
      user.id,
      user.role,
      dto,
      productId,
    );
  }

  @Get("products/:id/source/download")
  @MaintenanceScopes(MaintenanceScope.DOWNLOADS)
  @ApiOperation({ summary: "Download active source for an owned product" })
  async downloadProductSource(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const file = await this.sellerService.prepareSourceDownload(
      user.id,
      user.role,
      productId,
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

  @Get("products/:id/versions")
  @ApiOperation({
    summary: "Legacy: list every retained version for an owned product",
    description: "Deprecated. New clients must use the cursor-paginated /versions/page endpoint.",
    deprecated: true,
  })
  listProductVersions(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
  ) {
    return this.sellerService.listProductVersions(
      user.id,
      user.role,
      productId,
    );
  }

  @Get("products/:id/versions/page")
  @ApiOperation({ summary: "List retained previous versions with cursor pagination" })
  @ApiOkResponse({ type: ProductVersionHistoryCursorPageDto })
  listProductVersionsPage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
    @Query() query: ProductVersionHistoryQueryDto,
  ) {
    return this.sellerService.listProductVersionsPage(
      user.id,
      user.role,
      productId,
      query,
    );
  }

  @Post("products/:id/versions")
  @MaintenanceScopes(
    MaintenanceScope.SELLER_OPERATIONS,
    MaintenanceScope.UPLOADS,
  )
  @UseInterceptors(FileInterceptor("file"))
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      required: ["version", "changelog", "file"],
      properties: {
        version: { type: "string", example: "1.1.0" },
        changelog: { type: "string", maxLength: 5000 },
        file: { type: "string", format: "binary" },
      },
    },
  })
  @ApiOperation({ summary: "Create an immutable product version" })
  createProductVersion(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
    @Body() dto: CreateProductVersionDto,
    @UploadedFile() file: any,
    @Req() request?: Request & { id?: string; startedAtNs?: bigint },
  ) {
    return this.sellerService.createProductVersion(
      user.id,
      user.role,
      productId,
      dto,
      file,
      {
        requestId: request?.id,
        requestStartedAtNs: request?.startedAtNs,
      },
    );
  }

  @Post("products/:id/versions/finalize")
  @MaintenanceScopes(
    MaintenanceScope.SELLER_OPERATIONS,
    MaintenanceScope.UPLOADS,
  )
  @ApiOperation({
    summary:
      "Verify a direct R2 upload and create an immutable product version",
  })
  finalizeProductVersion(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
    @Body() dto: FinalizeProductVersionDto,
  ) {
    return this.sellerService.finalizeProductVersion(
      user.id,
      user.role,
      productId,
      dto,
    );
  }

  @Get("products/:id/versions/:versionId/download")
  @MaintenanceScopes(MaintenanceScope.DOWNLOADS)
  @ApiOperation({ summary: "Download an owned historical product version" })
  async downloadProductVersion(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
    @Param("versionId") versionId: string,
    @Res({ passthrough: true }) response: Response,
  ) {
    const file = await this.sellerService.prepareVersionDownload(
      user.id,
      user.role,
      productId,
      versionId,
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

  @Patch("products/:id")
  @MaintenanceScopes(
    MaintenanceScope.SELLER_OPERATIONS,
    MaintenanceScope.UPLOADS,
  )
  @UseInterceptors(
    FileFieldsInterceptor([
      { name: "sourceFile", maxCount: 1 },
      { name: "demoImages", maxCount: MAX_PRODUCT_IMAGES },
    ]),
  )
  @ApiConsumes("multipart/form-data")
  @ApiOperation({ summary: "Update seller product" })
  updateProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
    @Body() dto: UpdateSellerProductDto,
    @UploadedFiles() files?: { sourceFile?: any[]; demoImages?: any[] },
  ) {
    return this.sellerService.updateProduct(
      user.id,
      user.role,
      productId,
      dto,
      {
        sourceFile: files?.sourceFile?.[0],
        demoImages: files?.demoImages ?? [],
      },
    );
  }

  @Patch("products/:id/submit")
  @MaintenanceScopes(MaintenanceScope.SELLER_OPERATIONS)
  @ApiOperation({ summary: "Submit product for admin approval" })
  submitProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
  ) {
    return this.sellerService.submitProduct(user.id, user.role, productId);
  }

  @Patch("products/:id/hide")
  @MaintenanceScopes(MaintenanceScope.SELLER_OPERATIONS)
  @ApiOperation({ summary: "Hide product" })
  hideProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
  ) {
    return this.sellerService.hideProduct(user.id, user.role, productId);
  }

  @Patch("products/:id/show")
  @MaintenanceScopes(MaintenanceScope.SELLER_OPERATIONS)
  @ApiOperation({
    summary: "Show product by moving it back to pending approval",
  })
  showProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
  ) {
    return this.sellerService.showProduct(user.id, user.role, productId);
  }

  @Delete("products/:id")
  @MaintenanceScopes(MaintenanceScope.SELLER_OPERATIONS)
  @ApiOperation({ summary: "Soft delete seller product" })
  softDeleteProduct(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
  ) {
    return this.sellerService.softDeleteProduct(user.id, user.role, productId);
  }

  @Post("products/:id/images")
  @MaintenanceScopes(
    MaintenanceScope.SELLER_OPERATIONS,
    MaintenanceScope.UPLOADS,
  )
  @UseInterceptors(FilesInterceptor("demoImages", MAX_PRODUCT_IMAGES))
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: {
        demoImages: {
          type: "array",
          items: { type: "string", format: "binary" },
        },
      },
    },
  })
  @ApiOperation({ summary: "Upload product demo images" })
  uploadImages(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
    @UploadedFiles() files: any[],
  ) {
    return this.sellerService.uploadImages(
      user.id,
      user.role,
      productId,
      files,
    );
  }

  @Delete("products/:productId/images/:imageId")
  @MaintenanceScopes(
    MaintenanceScope.SELLER_OPERATIONS,
    MaintenanceScope.UPLOADS,
  )
  @ApiOperation({ summary: "Delete product demo image" })
  deleteImage(
    @CurrentUser() user: AuthenticatedUser,
    @Param("productId") productId: string,
    @Param("imageId") imageId: string,
  ) {
    return this.sellerService.deleteImage(
      user.id,
      user.role,
      productId,
      imageId,
    );
  }

  @Patch("products/:productId/images/reorder")
  @MaintenanceScopes(
    MaintenanceScope.SELLER_OPERATIONS,
    MaintenanceScope.UPLOADS,
  )
  @ApiOperation({ summary: "Reorder product demo images" })
  reorderImages(
    @CurrentUser() user: AuthenticatedUser,
    @Param("productId") productId: string,
    @Body() body: { imageIds: string[] },
  ) {
    return this.sellerService.reorderImages(
      user.id,
      user.role,
      productId,
      body.imageIds ?? [],
    );
  }

  @Post("products/:id/files")
  @MaintenanceScopes(
    MaintenanceScope.SELLER_OPERATIONS,
    MaintenanceScope.UPLOADS,
  )
  @UseInterceptors(FileInterceptor("file"))
  @ApiConsumes("multipart/form-data")
  @ApiBody({
    schema: {
      type: "object",
      properties: { file: { type: "string", format: "binary" } },
    },
  })
  @ApiOperation({ summary: "Upload protected source file .zip/.rar" })
  uploadSourceFile(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") productId: string,
    @UploadedFile() file: any,
  ) {
    return this.sellerService.uploadSourceFile(
      user.id,
      user.role,
      productId,
      file,
    );
  }

  @Get("orders")
  @ApiOperation({ summary: "List orders containing seller products" })
  listOrders(@CurrentUser() user: AuthenticatedUser) {
    return this.sellerService.listOrders(user.id, user.role);
  }

  @Get("orders/page")
  @ApiOperation({ summary: "List seller orders with pagination" })
  listOrdersPage(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: OrderQueryDto,
  ) {
    return this.sellerService.listOrdersPage(user.id, user.role, query);
  }

  @Get("orders/:id")
  @ApiOperation({ summary: "Get seller-scoped order detail" })
  getOrder(
    @CurrentUser() user: AuthenticatedUser,
    @Param("id") orderId: string,
  ) {
    return this.sellerService.getOrder(user.id, user.role, orderId);
  }

  @Get("revenue")
  @ApiOperation({ summary: "Get seller revenue report" })
  @ApiOkResponse({ description: "Revenue summary by seller" })
  getRevenue(@CurrentUser() user: AuthenticatedUser) {
    return this.sellerService.getRevenue(user.id, user.role);
  }

  @Get("reviews")
  @ApiOperation({ summary: "List reviews for seller products" })
  listReviews(@CurrentUser() user: AuthenticatedUser) {
    return this.sellerService.listReviews(user.id, user.role);
  }

  @Get("reviews/page")
  @ApiOperation({ summary: "List seller reviews with pagination" })
  listReviewsPage(
    @CurrentUser() user: AuthenticatedUser,
    @Query() query: ReviewQueryDto,
  ) {
    return this.sellerService.listReviewsPage(user.id, user.role, query);
  }
}
