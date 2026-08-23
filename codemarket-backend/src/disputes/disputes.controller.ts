import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UploadedFiles,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FilesInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { DisputeReason, MaintenanceScope, RoleName } from '@prisma/client';
import { CurrentUser } from '../common/decorators/current-user.decorator';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { MaintenanceScopes } from '../maintenance/maintenance-scope.decorator';
import { AuthenticatedUser } from '../auth/interfaces/jwt-payload.interface';
import { CreateDisputeCommentDto } from './dto/create-dispute-comment.dto';
import { CreateDisputeDto } from './dto/create-dispute.dto';
import { DisputeQueryDto } from './dto/dispute-query.dto';
import { UpdateDisputeDto } from './dto/update-dispute.dto';
import { DisputesService } from './disputes.service';
import { SellerApprovalGuard } from '../seller/seller-approval.guard';
import type { StorageUploadFile } from '../storage/storage.interface';
import {
  resolveDisputeAttachmentLimits,
  validateDisputeAttachmentFileType,
} from './attachments/dispute-attachment.validation';

const DISPUTE_CREATE_LIMITS = resolveDisputeAttachmentLimits({
  get: (key: string) => process.env[key],
});

@ApiTags('Disputes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('disputes')
export class DisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  @ApiOperation({ summary: 'Buyer creates dispute for paid order item' })
  @Post()
  @MaintenanceScopes(MaintenanceScope.REVIEWS_REPORTS)
  @UseInterceptors(
    FilesInterceptor('attachments', DISPUTE_CREATE_LIMITS.maxFiles, {
      limits: {
        files: DISPUTE_CREATE_LIMITS.maxFiles,
        fileSize: DISPUTE_CREATE_LIMITS.maxSizeBytes,
      },
      fileFilter: (_request, file, callback) => {
        try {
          validateDisputeAttachmentFileType(file);
          callback(null, true);
        } catch (error) {
          callback(error as Error, false);
        }
      },
    }),
  )
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['orderId', 'orderItemId', 'reason', 'description'],
      properties: {
        orderId: { type: 'string' },
        orderItemId: { type: 'string' },
        reason: { type: 'string', enum: Object.values(DisputeReason) },
        description: { type: 'string', minLength: 10, maxLength: 3000 },
        attachments: {
          type: 'array',
          maxItems: DISPUTE_CREATE_LIMITS.maxFiles,
          items: { type: 'string', format: 'binary' },
        },
      },
    },
  })
  create(
    @CurrentUser('id') userId: string,
    @Body() dto: CreateDisputeDto,
    @UploadedFiles() files: StorageUploadFile[] = [],
  ) {
    return this.disputesService.create(userId, dto, files);
  }

  @Get('mine')
  mine(@CurrentUser() user: AuthenticatedUser, @Query() query: DisputeQueryDto) {
    return this.disputesService.listForUser(user.id, user.role, 'buyer', query);
  }

  @UseGuards(RolesGuard, SellerApprovalGuard)
  @Roles(RoleName.seller, RoleName.admin)
  @Get('seller')
  seller(@CurrentUser() user: AuthenticatedUser, @Query() query: DisputeQueryDto) {
    return this.disputesService.listForUser(user.id, user.role, 'seller', query);
  }

  @UseGuards(RolesGuard)
  @Roles(RoleName.admin)
  @Get('admin')
  admin(@CurrentUser() user: AuthenticatedUser, @Query() query: DisputeQueryDto) {
    return this.disputesService.listForUser(user.id, user.role, 'admin', query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.disputesService.get(user.id, user.role, id);
  }

  @Post(':id/comments')
  @MaintenanceScopes(MaintenanceScope.REVIEWS_REPORTS)
  comment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateDisputeCommentDto,
  ) {
    return this.disputesService.addComment(user.id, user.role, id, dto);
  }

  @UseGuards(RolesGuard)
  @Roles(RoleName.admin)
  @Patch('admin/:id')
  updateAdmin(
    @CurrentUser('id') actorId: string,
    @Param('id') id: string,
    @Body() dto: UpdateDisputeDto,
  ) {
    return this.disputesService.updateAdmin(actorId, id, dto);
  }
}

@ApiTags('My Disputes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard)
@Controller('me/disputes')
export class MyDisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  @Get()
  mine(@CurrentUser() user: AuthenticatedUser, @Query() query: DisputeQueryDto) {
    return this.disputesService.listForUser(user.id, user.role, 'buyer', query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.disputesService.get(user.id, user.role, id);
  }

  @Post(':id/messages')
  @MaintenanceScopes(MaintenanceScope.REVIEWS_REPORTS)
  comment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateDisputeCommentDto,
  ) {
    return this.disputesService.addComment(user.id, user.role, id, dto);
  }
}

@ApiTags('Seller Disputes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard, SellerApprovalGuard)
@Roles(RoleName.seller, RoleName.admin)
@Controller('seller/disputes')
export class SellerDisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: DisputeQueryDto) {
    return this.disputesService.listForUser(user.id, user.role, 'seller', query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.disputesService.get(user.id, user.role, id);
  }

  @Post(':id/messages')
  @MaintenanceScopes(MaintenanceScope.REVIEWS_REPORTS)
  comment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateDisputeCommentDto,
  ) {
    return this.disputesService.addComment(user.id, user.role, id, dto);
  }
}

@ApiTags('Admin Disputes')
@ApiBearerAuth()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles(RoleName.admin)
@Controller('admin/disputes')
export class AdminDisputesController {
  constructor(private readonly disputesService: DisputesService) {}

  @Get()
  list(@CurrentUser() user: AuthenticatedUser, @Query() query: DisputeQueryDto) {
    return this.disputesService.listForUser(user.id, user.role, 'admin', query);
  }

  @Get(':id')
  get(@CurrentUser() user: AuthenticatedUser, @Param('id') id: string) {
    return this.disputesService.get(user.id, user.role, id);
  }

  @Post(':id/messages')
  comment(
    @CurrentUser() user: AuthenticatedUser,
    @Param('id') id: string,
    @Body() dto: CreateDisputeCommentDto,
  ) {
    return this.disputesService.addComment(user.id, user.role, id, dto);
  }

  @Patch(':id/status')
  updateStatus(
    @CurrentUser('id') actorId: string,
    @Param('id') id: string,
    @Body() dto: UpdateDisputeDto,
  ) {
    return this.disputesService.updateAdmin(actorId, id, dto);
  }
}
