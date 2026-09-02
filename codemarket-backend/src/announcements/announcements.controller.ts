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
import { AnnouncementsService } from "./announcements.service";
import {
  CreateAnnouncementDto,
  UpdateAnnouncementDto,
} from "./dto/announcement.dto";
import { AdminQueryDto } from "../admin/dto/admin-query.dto";

@ApiTags("Announcements")
@Controller()
export class AnnouncementsController {
  constructor(private readonly announcementsService: AnnouncementsService) {}

  @Get("announcements/active")
  @ApiOperation({ summary: "Get active public announcements" })
  active() {
    return this.announcementsService.active();
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.admin)
  @Get("admin/announcements")
  adminList() {
    return this.announcementsService.adminList();
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.admin)
  @Get("admin/announcements/page")
  adminListPage(@Query() query: AdminQueryDto) {
    return this.announcementsService.adminListPage(query);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.admin)
  @Post("admin/announcements")
  create(
    @CurrentUser("id") actorId: string,
    @Body() dto: CreateAnnouncementDto,
  ) {
    return this.announcementsService.create(actorId, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.admin)
  @Get("admin/announcements/:id")
  adminDetail(@Param("id") id: string) {
    return this.announcementsService.adminDetail(id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.admin)
  @Patch("admin/announcements/:id")
  update(
    @CurrentUser("id") actorId: string,
    @Param("id") id: string,
    @Body() dto: UpdateAnnouncementDto,
  ) {
    return this.announcementsService.update(actorId, id, dto);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.admin)
  @Patch("admin/announcements/:id/toggle")
  toggle(@CurrentUser("id") actorId: string, @Param("id") id: string) {
    return this.announcementsService.toggle(actorId, id);
  }

  @ApiBearerAuth()
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles(RoleName.admin)
  @Delete("admin/announcements/:id")
  delete(@CurrentUser("id") actorId: string, @Param("id") id: string) {
    return this.announcementsService.delete(actorId, id);
  }
}
