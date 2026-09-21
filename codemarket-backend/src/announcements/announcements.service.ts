import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { AnnouncementType } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  CreateAnnouncementDto,
  UpdateAnnouncementDto,
} from "./dto/announcement.dto";
import { AdminQueryDto } from "../admin/dto/admin-query.dto";

@Injectable()
export class AnnouncementsService {
  constructor(private readonly prisma: PrismaService) {}

  async adminList() {
    const items = await this.prisma.announcement.findMany({
      include: {
        createdBy: { select: { id: true, email: true, fullName: true } },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    });
    return { items: items.map((item) => this.serialize(item)) };
  }

  async adminListPage(query: AdminQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const search = query.q?.trim();
    const where = search
      ? {
          OR: [
            { title: { contains: search } },
            { content: { contains: search } },
          ],
        }
      : undefined;
    const [items, total] = await Promise.all([
      this.prisma.announcement.findMany({
        where,
        include: {
          createdBy: { select: { id: true, email: true, fullName: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.announcement.count({ where }),
    ]);
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      items: items.map((item) => this.serialize(item)),
      total,
      page,
      limit,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    };
  }

  async adminDetail(id: string) {
    const item = await this.prisma.announcement.findUnique({
      where: { id },
      include: {
        createdBy: { select: { id: true, email: true, fullName: true } },
      },
    });
    if (!item) throw new NotFoundException("Không tìm thấy thông báo.");
    return this.serialize(item);
  }

  async create(actorId: string, dto: CreateAnnouncementDto) {
    this.validatePayload(dto);
    const item = await this.prisma.announcement.create({
      data: {
        title: dto.title,
        content: dto.content,
        type: dto.type ?? AnnouncementType.INFO,
        isActive: dto.isActive ?? true,
        startsAt: dto.startsAt ? new Date(dto.startsAt) : null,
        endsAt: dto.endsAt ? new Date(dto.endsAt) : null,
        createdById: actorId,
      },
      include: {
        createdBy: { select: { id: true, email: true, fullName: true } },
      },
    });
    await this.audit(actorId, "admin.announcement.create", item.id, dto);
    return this.serialize(item);
  }

  async update(actorId: string, id: string, dto: UpdateAnnouncementDto) {
    await this.assertExists(id);
    this.validatePayload(dto);
    const item = await this.prisma.announcement.update({
      where: { id },
      data: {
        ...(dto.title !== undefined ? { title: dto.title } : {}),
        ...(dto.content !== undefined ? { content: dto.content } : {}),
        ...(dto.type !== undefined ? { type: dto.type } : {}),
        ...(dto.isActive !== undefined ? { isActive: dto.isActive } : {}),
        ...(dto.startsAt !== undefined
          ? { startsAt: dto.startsAt ? new Date(dto.startsAt) : null }
          : {}),
        ...(dto.endsAt !== undefined
          ? { endsAt: dto.endsAt ? new Date(dto.endsAt) : null }
          : {}),
      },
      include: {
        createdBy: { select: { id: true, email: true, fullName: true } },
      },
    });
    await this.audit(actorId, "admin.announcement.update", id, dto);
    return this.serialize(item);
  }

  async toggle(actorId: string, id: string) {
    const current = await this.assertExists(id);
    const item = await this.prisma.announcement.update({
      where: { id },
      data: { isActive: !current.isActive },
      include: {
        createdBy: { select: { id: true, email: true, fullName: true } },
      },
    });
    await this.audit(actorId, "admin.announcement.toggle", id, {
      isActive: item.isActive,
    });
    return this.serialize(item);
  }

  async delete(actorId: string, id: string) {
    await this.assertExists(id);
    await this.prisma.announcement.delete({ where: { id } });
    await this.audit(actorId, "admin.announcement.delete", id);
    return { message: "Đã xóa thông báo." };
  }

  async active() {
    const now = new Date();
    const items = await this.prisma.announcement.findMany({
      where: {
        isActive: true,
        OR: [{ startsAt: null }, { startsAt: { lte: now } }],
        AND: [{ OR: [{ endsAt: null }, { endsAt: { gte: now } }] }],
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: 5,
    });
    return {
      items: items.map((item) => ({
        id: item.id,
        title: item.title,
        content: item.content,
        type: item.type,
        createdAt: item.createdAt,
      })),
    };
  }

  private validatePayload(dto: CreateAnnouncementDto | UpdateAnnouncementDto) {
    if ("title" in dto && dto.title !== undefined && !dto.title.trim()) {
      throw new BadRequestException("Vui lòng nhập tiêu đề thông báo.");
    }
    if ("content" in dto && dto.content !== undefined && !dto.content.trim()) {
      throw new BadRequestException("Vui lòng nhập nội dung thông báo.");
    }
    if (dto.startsAt && dto.endsAt) {
      const startsAt = new Date(dto.startsAt);
      const endsAt = new Date(dto.endsAt);
      if (endsAt <= startsAt) {
        throw new BadRequestException(
          "Thời gian kết thúc phải lớn hơn thời gian bắt đầu.",
        );
      }
    }
  }

  private async assertExists(id: string) {
    const item = await this.prisma.announcement.findUnique({ where: { id } });
    if (!item) throw new NotFoundException("Không tìm thấy thông báo.");
    return item;
  }

  private serialize(item: any) {
    return {
      ...item,
      createdBy: item.createdBy ?? null,
    };
  }

  private async audit(
    actorId: string,
    action: string,
    entityId: string,
    metadata?: unknown,
  ) {
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action,
        entityType: "announcement",
        entityId,
        metadata: metadata as any,
      },
    });
  }
}
