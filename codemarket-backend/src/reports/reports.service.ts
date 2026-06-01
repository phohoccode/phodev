import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ProductReportStatus, ProductStatus } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductReportDto } from './dto/create-product-report.dto';
import { ReportQueryDto } from './dto/report-query.dto';
import { UpdateProductReportDto } from './dto/update-product-report.dto';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(reporterId: string, productId: string, dto: CreateProductReportDto) {
    const product = await this.prisma.product.findFirst({
      where: { id: productId, deletedAt: null },
      select: { id: true, sellerId: true },
    });
    if (!product) throw new NotFoundException('Product not found');

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const recent = await this.prisma.productReport.findFirst({
      where: { reporterId, productId, createdAt: { gte: since } },
      select: { id: true },
    });
    if (recent) {
      throw new BadRequestException('You already reported this product recently');
    }

    return this.prisma.productReport.create({
      data: {
        reporterId,
        productId,
        sellerId: product.sellerId,
        reason: dto.reason,
        description: dto.description,
      },
      include: this.include(),
    });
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
        orderBy: { createdAt: 'desc' },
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
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.productReport.count({ where }),
    ]);

    return this.paginate(items.map((item) => this.serializeUserReport(item)), total, page, limit);
  }

  async getMine(reporterId: string, id: string) {
    const report = await this.prisma.productReport.findFirst({
      where: { id, reporterId },
      include: this.userInclude(),
    });
    if (!report) throw new NotFoundException('Report not found');
    return this.serializeUserReport(report);
  }

  async getAdmin(id: string) {
    const report = await this.prisma.productReport.findUnique({
      where: { id },
      include: this.include(),
    });
    if (!report) throw new NotFoundException('Report not found');
    return report;
  }

  async updateAdmin(actorId: string, id: string, dto: UpdateProductReportDto) {
    const report = await this.prisma.productReport.update({
      where: { id },
      data: {
        status: dto.status,
        adminNote: dto.adminNote,
        resolvedById:
          dto.status === ProductReportStatus.resolved || dto.status === ProductReportStatus.rejected
            ? actorId
            : undefined,
        resolvedAt:
          dto.status === ProductReportStatus.resolved || dto.status === ProductReportStatus.rejected
            ? new Date()
            : undefined,
      },
      include: this.include(),
    });

    await this.audit(actorId, `admin.product_report.${dto.status}`, 'product_report', id, dto);
    return report;
  }

  async hideProductFromReport(actorId: string, id: string) {
    const report = await this.prisma.productReport.findUnique({
      where: { id },
      select: { productId: true },
    });
    if (!report) throw new NotFoundException('Report not found');

    await this.prisma.$transaction([
      this.prisma.product.update({
        where: { id: report.productId },
        data: { status: ProductStatus.hidden },
      }),
      this.prisma.productReport.update({
        where: { id },
        data: {
          status: ProductReportStatus.resolved,
          resolvedById: actorId,
          resolvedAt: new Date(),
        },
      }),
      this.prisma.auditLog.create({
        data: {
          actorId,
          action: 'admin.product_report.hide_product',
          entityType: 'product_report',
          entityId: id,
          metadata: { productId: report.productId },
        },
      }),
    ]);

    return this.getAdmin(id);
  }

  private include() {
    return {
      reporter: { select: { id: true, email: true, fullName: true, username: true } },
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
            orderBy: [{ isThumbnail: 'desc' as const }, { sortOrder: 'asc' as const }],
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

  private paginate(items: unknown[], total: number, page: number, limit: number) {
    const totalPages = Math.max(1, Math.ceil(total / limit));
    return { items, total, page, limit, totalPages, hasNext: page < totalPages, hasPrev: page > 1 };
  }

  private async audit(actorId: string, action: string, entityType: string, entityId: string, metadata?: unknown) {
    await this.prisma.auditLog.create({
      data: { actorId, action, entityType, entityId, metadata: metadata as any },
    });
  }
}
