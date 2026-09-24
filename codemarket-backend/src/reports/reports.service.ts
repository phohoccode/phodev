import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  Prisma,
  ProductReportStatus,
  ProductStatus,
  UserNotificationType,
} from "@prisma/client";
import {
  HIGH_RISK_PRODUCT_REPORT_REASONS,
  ProductReportNotificationService,
} from "../notifications/product-report-notification.service";
import { UserNotificationService } from "../notifications/user-notification.service";
import { PrismaService } from "../prisma/prisma.service";
import { CreateProductReportDto } from "./dto/create-product-report.dto";
import { ReportQueryDto } from "./dto/report-query.dto";
import { UpdateProductReportDto } from "./dto/update-product-report.dto";

@Injectable()
export class ReportsService {
  private readonly logger = new Logger(ReportsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly productReportNotifications: ProductReportNotificationService,
    @Optional()
    private readonly userNotificationService?: UserNotificationService,
  ) {}

  async create(
    reporterId: string,
    productId: string,
    dto: CreateProductReportDto,
  ) {
    const reportId = await this.prisma.$transaction(async (tx) => {
      await this.lockProduct(tx, productId);
      const product = await tx.product.findFirst({
        where: { id: productId, deletedAt: null },
        select: { id: true, sellerId: true },
      });
      if (!product) throw new NotFoundException("Không tìm thấy sản phẩm.");

      const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
      const recent = await tx.productReport.findFirst({
        where: { reporterId, productId, createdAt: { gte: since } },
        select: { id: true },
      });
      if (recent) {
        throw new BadRequestException(
          "Bạn đã báo cáo sản phẩm này gần đây. Vui lòng chờ xử lý.",
        );
      }

      const now = new Date();
      const highRisk = HIGH_RISK_PRODUCT_REPORT_REASONS.has(dto.reason);
      let incident = await tx.productReportIncident.findUnique({
        where: { activeKey: productId },
      });

      if (!incident) {
        const activeStats = await this.activeIncidentStats(tx, productId);
        incident = await tx.productReportIncident.create({
          data: {
            productId,
            activeKey: productId,
            firstReportId: activeStats.first?.id,
            activeReportCount: activeStats.count + 1,
            highRiskDetected:
              highRisk ||
              activeStats.highRiskCount > 0,
            firstReportedAt: activeStats.first?.createdAt ?? now,
            lastReportedAt: now,
          },
        });
        if (activeStats.count) {
          await tx.productReport.updateMany({
            where: {
              productId,
              status: { in: this.activeReportStatuses() },
              OR: [{ incidentId: null }, { incidentId: { not: incident.id } }],
            },
            data: { incidentId: incident.id },
          });
        }
      } else {
        incident = await tx.productReportIncident.update({
          where: { id: incident.id },
          data: {
            activeReportCount: { increment: 1 },
            highRiskDetected: incident.highRiskDetected || highRisk,
            lastReportedAt: now,
          },
        });
      }

      const created = await tx.productReport.create({
        data: {
          reporterId,
          productId,
          sellerId: product.sellerId,
          incidentId: incident.id,
          reason: dto.reason,
          description: dto.description,
        },
      });

      if (!incident.firstReportId) {
        await tx.productReportIncident.update({
          where: { id: incident.id },
          data: { firstReportId: created.id },
        });
      }
      return created.id;
    });

    const report = await this.prisma.productReport.findUniqueOrThrow({
      where: { id: reportId },
      include: this.include(),
    });

    try {
      await this.productReportNotifications.handleNewReport(report.id);
    } catch (error) {
      this.logger.error({
        event: "product_report_notification_failed",
        reportId: report.id,
        productId,
        reason: error instanceof Error ? error.message : "Unknown error",
      });
    }

    return report;
  }

  async listAdmin(query: ReportQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const where = {
      ...(query.status ? { status: query.status } : {}),
      ...(query.q
        ? {
            OR: [
              { description: { contains: query.q } },
              { product: { title: { contains: query.q } } },
              { reporter: { email: { contains: query.q } } },
              { seller: { shopName: { contains: query.q } } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.productReport.findMany({
        where,
        include: this.include(),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.productReport.count({ where }),
    ]);

    return this.paginate(items, total, page, limit);
  }

  async listMine(reporterId: string, query: ReportQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    const skip = (page - 1) * limit;
    const where = {
      reporterId,
      ...(query.status ? { status: query.status } : {}),
    };

    const [items, total] = await Promise.all([
      this.prisma.productReport.findMany({
        where,
        include: this.userInclude(),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.productReport.count({ where }),
    ]);

    return this.paginate(
      items.map((item) => this.serializeUserReport(item)),
      total,
      page,
      limit,
    );
  }

  async getMine(reporterId: string, id: string) {
    const report = await this.prisma.productReport.findFirst({
      where: { id, reporterId },
      include: this.userInclude(),
    });
    if (!report) throw new NotFoundException("Không tìm thấy báo cáo sản phẩm.");
    return this.serializeUserReport(report);
  }

  async getAdmin(id: string) {
    const report = await this.prisma.productReport.findUnique({
      where: { id },
      include: this.include(),
    });
    if (!report) throw new NotFoundException("Không tìm thấy báo cáo sản phẩm.");
    return report;
  }

  async updateAdmin(actorId: string, id: string, dto: UpdateProductReportDto) {
    const initial = await this.prisma.productReport.findUnique({
      where: { id },
      select: { productId: true },
    });
    if (!initial) throw new NotFoundException("Không tìm thấy báo cáo sản phẩm.");

    await this.prisma.$transaction(async (tx) => {
      await this.lockProduct(tx, initial.productId);
      const current = await tx.productReport.findUnique({
        where: { id },
        select: { incidentId: true, productId: true },
      });
      if (!current) throw new NotFoundException("Không tìm thấy báo cáo sản phẩm.");

      await tx.productReport.update({
        where: { id },
        data: {
          status: dto.status,
          adminNote: dto.adminNote,
          resolvedById:
            dto.status === ProductReportStatus.resolved ||
            dto.status === ProductReportStatus.rejected
              ? actorId
              : undefined,
          resolvedAt:
            dto.status === ProductReportStatus.resolved ||
            dto.status === ProductReportStatus.rejected
              ? new Date()
              : undefined,
        },
      });

      await this.reconcileActiveIncident(
        tx,
        current.productId,
        current.incidentId,
      );
      await tx.auditLog.create({
        data: {
          actorId,
          action: `admin.product_report.${dto.status}`,
          entityType: "product_report",
          entityId: id,
          metadata: {
            status: dto.status,
            ...(dto.adminNote !== undefined
              ? { adminNote: dto.adminNote }
              : {}),
          },
        },
      });
    });
    return this.getAdmin(id);
  }

  async hideProductFromReport(actorId: string, id: string) {
    const report = await this.prisma.productReport.findUnique({
      where: { id },
      select: { productId: true },
    });
    if (!report) throw new NotFoundException("Không tìm thấy báo cáo sản phẩm.");

    const realtimeNotifications = await this.prisma.$transaction(async (tx) => {
      await this.lockProduct(tx, report.productId);
      const product = await tx.product.findUnique({
        where: { id: report.productId },
        select: { status: true },
      });
      if (!product) throw new NotFoundException("Không tìm thấy sản phẩm.");
      const current = await tx.productReport.findUnique({
        where: { id },
        select: { incidentId: true },
      });
      if (!current) throw new NotFoundException("Không tìm thấy báo cáo sản phẩm.");

      await tx.product.update({
        where: { id: report.productId },
        data: { status: ProductStatus.admin_hidden },
      });
      await tx.productReport.update({
        where: { id },
        data: {
          status: ProductReportStatus.resolved,
          resolvedById: actorId,
          resolvedAt: new Date(),
        },
      });
      await this.reconcileActiveIncident(
        tx,
        report.productId,
        current.incidentId,
      );
      await tx.auditLog.create({
        data: {
          actorId,
          action: "admin.product_report.hide_product",
          entityType: "product_report",
          entityId: id,
          metadata: { productId: report.productId },
        },
      });
      if (product.status !== ProductStatus.admin_hidden) {
        return (
          (await this.userNotificationService?.notifyProductTransition(
            report.productId,
            UserNotificationType.PRODUCT_ADMIN_HIDDEN,
            tx,
          )) ?? []
        );
      }
      return [];
    });
    this.userNotificationService?.emitRealtime(realtimeNotifications);

    return this.getAdmin(id);
  }

  private include() {
    return {
      reporter: {
        select: { id: true, email: true, fullName: true, username: true },
      },
      product: { select: { id: true, title: true, slug: true, status: true } },
      seller: { select: { id: true, shopName: true, slug: true } },
      resolvedBy: { select: { id: true, email: true, fullName: true } },
    };
  }

  private userInclude() {
    return {
      product: {
        select: {
          id: true,
          title: true,
          slug: true,
          status: true,
          images: {
            orderBy: [
              { isThumbnail: "desc" as const },
              { sortOrder: "asc" as const },
            ],
            take: 1,
            select: { url: true },
          },
        },
      },
      seller: { select: { id: true, shopName: true, slug: true } },
      resolvedBy: { select: { id: true, fullName: true } },
    };
  }

  private serializeUserReport(report: any) {
    return {
      id: report.id,
      productId: report.productId,
      productName: report.product?.title,
      productSlug: report.product?.slug,
      productThumbnail: report.product?.images?.[0]?.url ?? null,
      sellerName: report.seller?.shopName ?? null,
      reason: report.reason,
      description: report.description,
      status: report.status,
      adminNote: report.adminNote,
      createdAt: report.createdAt,
      updatedAt: report.updatedAt,
      resolvedAt: report.resolvedAt,
      product: report.product
        ? {
            id: report.product.id,
            title: report.product.title,
            slug: report.product.slug,
            status: report.product.status,
            thumbnail: report.product.images?.[0]?.url ?? null,
          }
        : null,
      seller: report.seller,
      resolvedBy: report.resolvedBy,
    };
  }

  private paginate(
    items: unknown[],
    total: number,
    page: number,
    limit: number,
  ) {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return {
      items,
      total,
      page,
      limit,
      totalPages,
      hasNext: page < totalPages,
      hasPrev: page > 1,
    };
  }

  private activeReportStatuses(): ProductReportStatus[] {
    return [ProductReportStatus.pending, ProductReportStatus.reviewing];
  }

  private async lockProduct(tx: Prisma.TransactionClient, productId: string) {
    const rows = await tx.$queryRaw<Array<{ id: string }>>(Prisma.sql`
      SELECT id
      FROM products
      WHERE id = ${productId}
      FOR UPDATE
    `);
    if (!rows.length) throw new NotFoundException("Không tìm thấy sản phẩm.");
  }

  private async reconcileActiveIncident(
    tx: Prisma.TransactionClient,
    productId: string,
    preferredIncidentId: string | null,
  ) {
    const activeStats = await this.activeIncidentStats(tx, productId);
    const activeIncident = await tx.productReportIncident.findUnique({
      where: { activeKey: productId },
    });

    if (!activeStats.count) {
      if (activeIncident) {
        await tx.productReportIncident.update({
          where: { id: activeIncident.id },
          data: {
            activeKey: null,
            activeReportCount: 0,
            closedAt: new Date(),
          },
        });
      }
      return;
    }

    let incident = activeIncident;
    if (!incident && preferredIncidentId) {
      const preferred = await tx.productReportIncident.findUnique({
        where: { id: preferredIncidentId },
      });
      if (preferred) {
        incident = await tx.productReportIncident.update({
          where: { id: preferred.id },
          data: { activeKey: productId, closedAt: null },
        });
      }
    }

    if (!incident) {
      incident = await tx.productReportIncident.create({
        data: {
          productId,
          activeKey: productId,
          firstReportId: activeStats.first!.id,
          activeReportCount: activeStats.count,
          highRiskDetected: activeStats.highRiskCount > 0,
          firstReportedAt: activeStats.first!.createdAt,
          lastReportedAt: activeStats.last!.createdAt,
        },
      });
    }

    await tx.productReport.updateMany({
      where: {
        productId,
        status: { in: this.activeReportStatuses() },
        OR: [{ incidentId: null }, { incidentId: { not: incident.id } }],
      },
      data: { incidentId: incident.id },
    });

    await tx.productReportIncident.update({
      where: { id: incident.id },
      data: {
        activeReportCount: activeStats.count,
        highRiskDetected: activeStats.highRiskCount > 0,
        lastReportedAt: activeStats.last!.createdAt,
        closedAt: null,
      },
    });
  }

  private async activeIncidentStats(
    tx: Prisma.TransactionClient,
    productId: string,
  ) {
    const status = { in: this.activeReportStatuses() };
    const [count, first, last, highRiskCount] = await Promise.all([
      tx.productReport.count({ where: { productId, status } }),
      tx.productReport.findFirst({
        where: { productId, status },
        orderBy: [{ createdAt: "asc" }, { id: "asc" }],
        select: { id: true, createdAt: true },
      }),
      tx.productReport.findFirst({
        where: { productId, status },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, createdAt: true },
      }),
      tx.productReport.count({
        where: {
          productId,
          status,
          reason: { in: Array.from(HIGH_RISK_PRODUCT_REPORT_REASONS) },
        },
      }),
    ]);
    return { count, first, last, highRiskCount };
  }
}
