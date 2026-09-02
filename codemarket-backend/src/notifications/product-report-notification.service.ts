import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  AdminNotificationDeliveryStatus,
  ProductReportReason,
  ProductReportStatus,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  AdminNotificationResult,
  AdminNotificationService,
} from "./admin-notification.service";

const DEFAULT_COOLDOWN_MINUTES = 360;
const DEFAULT_ESCALATION_THRESHOLD = 5;
const DESCRIPTION_PREVIEW_LENGTH = 500;

const ACTIVE_PRODUCT_REPORT_STATUSES: ProductReportStatus[] = [
  ProductReportStatus.pending,
  ProductReportStatus.reviewing,
];

export const HIGH_RISK_PRODUCT_REPORT_REASONS = new Set<ProductReportReason>([
  ProductReportReason.copyright,
  ProductReportReason.spam_or_scam,
]);

export type ProductReportNotificationOutcome =
  | "FIRST_QUEUED"
  | "AGGREGATED"
  | "ESCALATION_QUEUED"
  | "DUPLICATE"
  | "FAILED"
  | "SKIPPED";

type EscalationReason = "HIGH_RISK" | "THRESHOLD" | "HIGH_RISK_AND_THRESHOLD";

@Injectable()
export class ProductReportNotificationService {
  private readonly logger = new Logger(ProductReportNotificationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly adminNotifications: AdminNotificationService,
  ) {}

  async handleNewReport(
    reportId: string,
  ): Promise<ProductReportNotificationOutcome> {
    try {
      const report = await this.loadReport(reportId);
      if (!report?.incidentId || !report.incident) {
        return this.failed(
          reportId,
          report?.productId,
          "Report incident not found.",
        );
      }

      const incident = report.incident;
      const threshold = this.escalationThreshold();
      const cooldownMinutes = this.cooldownMinutes();
      const firstKey = this.firstIdempotencyKey(incident.id);
      const firstDelivery =
        await this.prisma.adminNotificationDelivery.findUnique({
          where: { idempotencyKey: firstKey },
          select: { id: true },
        });

      if (!firstDelivery) {
        const firstReport = await this.loadReport(
          incident.firstReportId || report.id,
        );
        if (!firstReport) {
          return this.failed(
            report.id,
            report.productId,
            "First report context not found.",
          );
        }

        const firstResult = await this.sendFirst(
          firstReport,
          incident.id,
          incident.activeReportCount,
          cooldownMinutes,
        );
        const firstOutcome = this.outcomeForDelivery(
          firstResult,
          "FIRST_QUEUED",
        );
        this.logDeliveryOutcome(
          firstOutcome,
          firstResult,
          report.id,
          report.productId,
          incident.id,
          incident.activeReportCount,
        );

        if (firstResult.status !== "DUPLICATE") return firstOutcome;
      }

      const activeReportCount = await this.prisma.productReport.count({
        where: {
          incidentId: incident.id,
          status: { in: ACTIVE_PRODUCT_REPORT_STATUSES },
        },
      });
      const highRiskReport = await this.prisma.productReport.findFirst({
        where: {
          incidentId: incident.id,
          status: { in: ACTIVE_PRODUCT_REPORT_STATUSES },
          reason: { in: [...HIGH_RISK_PRODUCT_REPORT_REASONS] },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: { id: true, reason: true },
      });
      const highRisk = Boolean(highRiskReport);
      const thresholdReached = activeReportCount >= threshold;

      if (highRisk || thresholdReached) {
        const escalationReason = this.escalationReason(
          highRisk,
          thresholdReached,
        );
        const existingEscalation =
          await this.prisma.adminNotificationDelivery.findUnique({
            where: {
              idempotencyKey: this.escalationIdempotencyKey(incident.id),
            },
            select: { id: true, status: true },
          });
        if (existingEscalation) {
          this.logger.log({
            event: "product_report_notification_duplicate",
            reportId: report.id,
            productId: report.productId,
            incidentId: incident.id,
            activeReportCount,
            escalationReason,
            deliveryId: existingEscalation.id,
            status: existingEscalation.status,
          });
          return "AGGREGATED";
        }
        const escalationResult = await this.sendEscalation(
          report,
          incident.id,
          activeReportCount,
          threshold,
          cooldownMinutes,
          escalationReason,
          highRiskReport?.reason,
        );
        const escalationOutcome = this.outcomeForDelivery(
          escalationResult,
          "ESCALATION_QUEUED",
        );
        this.logDeliveryOutcome(
          escalationOutcome,
          escalationResult,
          report.id,
          report.productId,
          incident.id,
          activeReportCount,
          escalationReason,
        );
        return escalationOutcome;
      }

      const cooldownActive = await this.isCooldownActive(
        incident.id,
        cooldownMinutes,
      );
      this.logger.log({
        event: "product_report_aggregated",
        reportId: report.id,
        productId: report.productId,
        incidentId: incident.id,
        activeReportCount,
        cooldownActive,
      });
      return report.id === incident.firstReportId ? "DUPLICATE" : "AGGREGATED";
    } catch (error) {
      return this.failed(reportId, undefined, this.safeErrorMessage(error));
    }
  }

  private loadReport(reportId: string) {
    return this.prisma.productReport.findUnique({
      where: { id: reportId },
      select: {
        id: true,
        productId: true,
        incidentId: true,
        reason: true,
        description: true,
        createdAt: true,
        reporter: {
          select: { email: true, fullName: true, username: true },
        },
        product: { select: { id: true, title: true } },
        seller: {
          select: {
            id: true,
            shopName: true,
            user: {
              select: { email: true, fullName: true, username: true },
            },
          },
        },
        incident: {
          select: {
            id: true,
            firstReportId: true,
            activeReportCount: true,
          },
        },
      },
    });
  }

  private sendFirst(
    report: NonNullable<Awaited<ReturnType<typeof this.loadReport>>>,
    incidentId: string,
    activeReportCount: number,
    cooldownMinutes: number,
  ) {
    const highRisk = HIGH_RISK_PRODUCT_REPORT_REASONS.has(report.reason);
    return this.adminNotifications.notify({
      eventType: "PRODUCT_REPORT_FIRST",
      entityId: incidentId,
      idempotencyKey: this.firstIdempotencyKey(incidentId),
      subject: highRisk
        ? "[PHODEV] Cảnh báo nghiêm trọng: sản phẩm mới bị báo cáo"
        : "[PHODEV] Sản phẩm mới bị báo cáo",
      title: highRisk
        ? "Báo cáo sản phẩm rủi ro cao"
        : "Sản phẩm mới bị báo cáo",
      message: [
        `Sản phẩm: ${report.product.title}`,
        `Product ID: ${report.productId}`,
        `Seller: ${report.seller.shopName} (${this.userLabel(report.seller.user)})`,
        `Reporter: ${this.userLabel(report.reporter)}`,
        `Lý do: ${this.humanize(report.reason)}`,
        highRisk ? "Phân loại: HIGH RISK" : null,
        `Report ID: ${report.id}`,
        `Số báo cáo đang cần xử lý: ${activeReportCount}`,
        `Mô tả: ${this.truncate(report.description, DESCRIPTION_PREVIEW_LENGTH)}`,
        `Thời gian tạo: ${report.createdAt.toISOString()}`,
      ]
        .filter((line): line is string => Boolean(line))
        .join("\n"),
      actionUrl: `/admin/reports/${report.id}`,
      actionLabel: "Xem báo cáo",
      metadata: {
        notificationKind: "FIRST",
        priority: highRisk ? "CRITICAL" : "NORMAL",
        incidentId,
        productId: report.productId,
        reportId: report.id,
        activeReportCount,
        cooldownMinutes,
      },
    });
  }

  private sendEscalation(
    report: NonNullable<Awaited<ReturnType<typeof this.loadReport>>>,
    incidentId: string,
    activeReportCount: number,
    threshold: number,
    cooldownMinutes: number,
    escalationReason: EscalationReason,
    highRiskReason?: ProductReportReason,
  ) {
    const highRisk = escalationReason !== "THRESHOLD";
    return this.adminNotifications.notify({
      eventType: "PRODUCT_REPORT_ESCALATED",
      entityId: incidentId,
      idempotencyKey: this.escalationIdempotencyKey(incidentId),
      subject: highRisk
        ? "[PHODEV] Cảnh báo nghiêm trọng về sản phẩm"
        : "[PHODEV] Cảnh báo: sản phẩm nhận nhiều báo cáo",
      title: "Báo cáo sản phẩm cần ưu tiên xử lý",
      message: [
        `Sản phẩm: ${report.product.title}`,
        `Product ID: ${report.productId}`,
        `Seller: ${report.seller.shopName} (${this.userLabel(report.seller.user)})`,
        `Số báo cáo đang cần xử lý: ${activeReportCount}`,
        `Báo cáo mới nhất: ${report.id}`,
        `Lý do mới nhất: ${this.humanize(report.reason)}`,
        highRiskReason
          ? `Lý do rủi ro cao: ${this.humanize(highRiskReason)}`
          : null,
        `Nguyên nhân escalation: ${this.humanize(escalationReason)}`,
      ]
        .filter((line): line is string => Boolean(line))
        .join("\n"),
      actionUrl: `/admin/reports/${report.id}`,
      actionLabel: "Xem báo cáo",
      metadata: {
        notificationKind: "ESCALATED",
        priority: highRisk ? "CRITICAL" : "HIGH",
        escalationReason,
        incidentId,
        productId: report.productId,
        reportId: report.id,
        activeReportCount,
        threshold,
        cooldownMinutes,
        highRiskReason: highRiskReason || null,
      },
    });
  }

  private firstIdempotencyKey(incidentId: string) {
    return `admin:product-report:first:${incidentId}`;
  }

  private escalationIdempotencyKey(incidentId: string) {
    return `admin:product-report:escalated:${incidentId}`;
  }

  private async isCooldownActive(incidentId: string, cooldownMinutes: number) {
    const latestSent = await this.prisma.adminNotificationDelivery.findFirst({
      where: {
        entityId: incidentId,
        eventType: {
          in: ["PRODUCT_REPORT_FIRST", "PRODUCT_REPORT_ESCALATED"],
        },
        status: {
          in: [
            AdminNotificationDeliveryStatus.PENDING,
            AdminNotificationDeliveryStatus.PROCESSING,
            AdminNotificationDeliveryStatus.SENT,
          ],
        },
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { createdAt: true },
    });
    if (!latestSent) return false;
    return (
      Date.now() - latestSent.createdAt.getTime() < cooldownMinutes * 60 * 1000
    );
  }

  private cooldownMinutes() {
    return this.positiveIntegerConfig(
      "ADMIN_PRODUCT_REPORT_COOLDOWN_MINUTES",
      DEFAULT_COOLDOWN_MINUTES,
      1,
    );
  }

  private escalationThreshold() {
    return this.positiveIntegerConfig(
      "ADMIN_PRODUCT_REPORT_ESCALATION_THRESHOLD",
      DEFAULT_ESCALATION_THRESHOLD,
      2,
    );
  }

  private positiveIntegerConfig(
    key: string,
    fallback: number,
    minimum: number,
  ) {
    const raw = this.configService.get<string>(key)?.trim();
    if (!raw) return fallback;
    const value = Number(raw);
    return Number.isSafeInteger(value) && value >= minimum ? value : fallback;
  }

  private escalationReason(highRisk: boolean, thresholdReached: boolean) {
    if (highRisk && thresholdReached) return "HIGH_RISK_AND_THRESHOLD";
    return highRisk ? "HIGH_RISK" : "THRESHOLD";
  }

  private outcomeForDelivery(
    result: AdminNotificationResult,
    queuedOutcome: "FIRST_QUEUED" | "ESCALATION_QUEUED",
  ): ProductReportNotificationOutcome {
    if (result.status === "QUEUED") return queuedOutcome;
    if (result.status === "DUPLICATE") return "DUPLICATE";
    if (result.status === "SKIPPED") return "SKIPPED";
    return "FAILED";
  }

  private logDeliveryOutcome(
    outcome: ProductReportNotificationOutcome,
    result: AdminNotificationResult,
    reportId: string,
    productId: string,
    incidentId: string,
    activeReportCount: number,
    escalationReason?: EscalationReason,
  ) {
    const event =
      outcome === "FIRST_QUEUED"
        ? "product_report_notification_first_queued"
        : outcome === "ESCALATION_QUEUED"
          ? "product_report_escalation_queued"
          : outcome === "DUPLICATE"
            ? "product_report_notification_duplicate"
            : "product_report_notification_failed";
    const payload = {
      event,
      reportId,
      productId,
      incidentId,
      activeReportCount,
      escalationReason,
      deliveryId: "deliveryId" in result ? result.deliveryId : undefined,
      status: result.status,
      reason: "reason" in result ? result.reason : undefined,
    };
    if (outcome === "FAILED" || outcome === "SKIPPED") {
      this.logger.warn(payload);
    } else {
      this.logger.log(payload);
    }
  }

  private failed(
    reportId: string,
    productId: string | undefined,
    reason: string,
  ) {
    this.logger.error({
      event: "product_report_notification_failed",
      reportId,
      productId,
      reason,
    });
    return "FAILED" as const;
  }

  private userLabel(user: {
    email: string;
    fullName?: string | null;
    username?: string | null;
  }) {
    const name = user.fullName || user.username;
    return name ? `${name} (${user.email})` : user.email;
  }

  private humanize(value: string) {
    return value.replace(/_/g, " ").toUpperCase();
  }

  private truncate(value: string | null, maxLength: number) {
    if (!value?.trim()) return "Không có";
    const normalized = value.trim();
    return normalized.length <= maxLength
      ? normalized
      : `${normalized.slice(0, maxLength - 1)}…`;
  }

  private safeErrorMessage(error: unknown) {
    return (error instanceof Error ? error.message : "Unknown error")
      .replace(/([a-z][a-z0-9+.-]*:\/\/[^:\s/]+:)[^@\s/]+@/gi, "$1[REDACTED]@")
      .replace(
        /(pass(?:word)?|secret|token|authorization)\s*[:=]\s*[^\s,;]+/gi,
        "$1=[REDACTED]",
      )
      .slice(0, 1000);
  }
}
