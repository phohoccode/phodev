import { randomUUID } from "node:crypto";
import {
  PayoutEvidenceService,
  validatePayoutProof,
} from "./payout-evidence.service";
import type { StorageUploadFile } from "../storage/storage.interface";
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import {
  DisputeStatus,
  PayoutRequestStatus,
  Prisma,
  RefundStatus,
  RefundWalletStatus,
  SellerTransactionStatus,
  SellerTransactionType,
  UserNotificationType,
  SellerWalletAdjustmentDirection,
} from "@prisma/client";
import { PrismaClientKnownRequestError } from "@prisma/client/runtime/library";
import { PrismaService } from "../prisma/prisma.service";
import { vietnamDayRange as getVietnamDayRange } from "../common/date/vietnam-date";
import { MailService } from "../auth/mail.service";
import { AdminNotificationService } from "../notifications/admin-notification.service";
import { UserNotificationService } from "../notifications/user-notification.service";
import { CreatePayoutRequestDto } from "./dto/create-payout-request.dto";
import { MarkPayoutPaidDto } from "./dto/mark-payout-paid.dto";
import { RejectPayoutDto } from "./dto/reject-payout.dto";
import { UpdatePayoutMethodDto } from "./dto/update-payout-method.dto";
import { WalletQueryDto } from "./dto/wallet-query.dto";
import { CreateWalletAdjustmentDto } from "./dto/create-wallet-adjustment.dto";
import { findBankByName } from "./banks";
import {
  ALLOWED_PAYOUT_AMOUNTS,
  DEFAULT_DAILY_PAYOUT_LIMIT,
  MIN_PAYOUT_AMOUNT,
} from "./payout.constants";

export type SellerTransactionAutoReleaseOutcome =
  | "released"
  | "blocked_by_dispute"
  | "blocked_by_refund"
  | "skipped";

export interface SellerTransactionAutoReleaseResult {
  transactionId: string;
  outcome: SellerTransactionAutoReleaseOutcome;
}

export type PreparedPayosSaleWallet = {
  id: string;
  sellerId: string;
};

export type PaymentLedgerMetric = {
  durationMs: number;
  operationCount: number;
};

export type PaymentLedgerMetrics = Record<string, PaymentLedgerMetric>;

type SellerTransactionReleaseResult =
  | { outcome: "released"; transaction: any }
  | {
      outcome:
        | "not_found"
        | "ineligible"
        | "blocked_by_dispute"
        | "blocked_by_refund";
    };

export interface RefundHoldResult {
  sourceTransactionId: string;
  sellerAmount: number;
  platformFee: number;
  previousStatus: SellerTransactionStatus;
  previousReleasedAt: Date | null;
  walletStatus: RefundWalletStatus;
}

@Injectable()
export class WalletService {
  private readonly logger = new Logger(WalletService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailService: MailService,
    private readonly adminNotificationService: AdminNotificationService,
    @Optional()
    private readonly userNotificationService?: UserNotificationService,
    @Optional() private readonly payoutEvidence?: PayoutEvidenceService,
  ) {}

  async preparePayosSale(
    orderItems: ReadonlyArray<{ sellerId: string }>,
  ): Promise<PreparedPayosSaleWallet[]> {
    const sellerIds = Array.from(
      new Set(orderItems.map((item) => item.sellerId)),
    ).sort();
    if (!sellerIds.length) return [];

    // Creating an empty wallet is non-financial preparation. Keeping this out
    // of the payment transaction removes two round trips from its timeout
    // budget; all balance changes still happen atomically in recordPayosSale.
    await this.prisma.sellerWallet.createMany({
      data: sellerIds.map((sellerId) => ({ sellerId })),
      skipDuplicates: true,
    });
    return this.prisma.sellerWallet.findMany({
      where: { sellerId: { in: sellerIds } },
      select: { id: true, sellerId: true },
    });
  }

  async recordPayosSale(
    tx: any,
    paymentId: string,
    orderId: string,
    metadata?: unknown,
    orderItems?: ReadonlyArray<{
      id: string;
      sellerId: string;
      productId: string;
      totalPrice: unknown;
    }>,
    options: {
      preparedWallets?: ReadonlyArray<PreparedPayosSaleWallet>;
      inspectRiskState?: boolean;
    } = {},
  ) {
    const metrics: PaymentLedgerMetrics = {};
    const measure = async <T>(
      name: string,
      operationCount: number,
      operation: () => Promise<T>,
    ) => {
      const startedAt = Date.now();
      try {
        return await operation();
      } finally {
        metrics[name] = {
          durationMs: Date.now() - startedAt,
          operationCount,
        };
      }
    };
    const items =
      orderItems ??
      (
        await tx.payment.findUnique({
          where: { id: paymentId },
          select: { order: { select: { items: true } } },
        })
      )?.order.items ??
      [];
    if (!items.length) return metrics;
    const orderItemIds = items.map((item) => item.id);
    const sellerIds = Array.from(
      new Set(items.map((item) => item.sellerId)),
    ).sort();
    let wallets = options.preparedWallets;
    if (!wallets) {
      wallets = await measure("PAYMENT_TX_LEDGER_WALLET_READ", 2, async () => {
        await tx.sellerWallet.createMany({
          data: sellerIds.map((sellerId) => ({ sellerId })),
          skipDuplicates: true,
        });
        return tx.sellerWallet.findMany({
          where: { sellerId: { in: sellerIds } },
          select: { id: true, sellerId: true },
        });
      });
    } else {
      metrics.PAYMENT_TX_LEDGER_WALLET_READ = {
        durationMs: 0,
        operationCount: 0,
      };
    }

    let openDisputes: Array<{ orderItemId: string }> = [];
    let activeRefunds: Array<{ orderItemId: string }> = [];
    if (options.inspectRiskState) {
      [openDisputes, activeRefunds] = await measure(
        "PAYMENT_TX_LEDGER_RISK_STATE",
        2,
        async () => [
          await tx.dispute.findMany({
            where: {
              orderItemId: { in: orderItemIds },
              status: { in: [DisputeStatus.open, DisputeStatus.in_review] },
            },
            select: { orderItemId: true },
          }),
          await tx.refund.findMany({
            where: {
              orderItemId: { in: orderItemIds },
              status: {
                in: [
                  RefundStatus.REQUESTED,
                  RefundStatus.APPROVED,
                  RefundStatus.FAILED,
                ],
              },
            },
            select: { orderItemId: true },
          }),
        ],
      );
    }
    const walletBySellerId = new Map<string, { id: string; sellerId: string }>(
      (wallets as Array<{ id: string; sellerId: string }>).map((wallet) => [
        wallet.sellerId,
        wallet,
      ]),
    );
    const heldItemIds = new Set([
      ...openDisputes.map((dispute) => dispute.orderItemId),
      ...activeRefunds.map((refund) => refund.orderItemId),
    ]);
    const platformFeeRate = this.platformFeeRate();
    const availableAt = new Date(
      Date.now() + this.holdDays() * 24 * 60 * 60 * 1000,
    );
    const candidates = items.map((item) => {
      const wallet = walletBySellerId.get(item.sellerId);
      if (!wallet) {
        throw new BadRequestException(
          "Ví người bán chưa sẵn sàng để nhận tiền.",
        );
      }
      const grossAmount = Number(item.totalPrice);
      const platformFee = this.platformFee(grossAmount, platformFeeRate);
      const netAmount = grossAmount - platformFee;
      return {
        id: randomUUID(),
        sellerId: item.sellerId,
        walletId: wallet.id,
        orderId,
        orderItemId: item.id,
        productId: item.productId,
        paymentId,
        grossAmount,
        platformFee,
        platformFeeRate,
        netAmount,
        type: SellerTransactionType.sale,
        status: heldItemIds.has(item.id)
          ? SellerTransactionStatus.held
          : SellerTransactionStatus.pending,
        availableAt,
        metadata: metadata as any,
      };
    });

    await measure("PAYMENT_TX_LEDGER_SELLER_TRANSACTION", 1, async () => {
      const created = await tx.sellerTransaction.createMany({
        data: candidates,
      });
      if (created.count !== candidates.length) {
        throw new ConflictException(
          "Không thể ghi nhận đầy đủ doanh thu người bán. Vui lòng thử lại.",
        );
      }
    });

    const insertedCandidates = candidates;
    const walletMovements = new Map<
      string,
      { total: number; pending: number; held: number }
    >();
    for (const item of insertedCandidates) {
      const movement = walletMovements.get(item.walletId) ?? {
        total: 0,
        pending: 0,
        held: 0,
      };
      movement.total += item.netAmount;
      if (item.status === SellerTransactionStatus.held) {
        movement.held += item.netAmount;
      } else {
        movement.pending += item.netAmount;
      }
      walletMovements.set(item.walletId, movement);
    }
    const sortedMovements = Array.from(walletMovements).sort(
      ([left], [right]) => left.localeCompare(right),
    );
    await measure(
      "PAYMENT_TX_LEDGER_WALLET_UPDATE",
      sortedMovements.length,
      async () => {
        for (const [walletId, movement] of sortedMovements) {
          await tx.sellerWallet.update({
            where: { id: walletId },
            data: {
              totalRevenue: { increment: movement.total },
              ...(movement.pending
                ? { pendingBalance: { increment: movement.pending } }
                : {}),
              ...(movement.held
                ? { heldBalance: { increment: movement.held } }
                : {}),
            },
          });
        }
      },
    );

    const commissionAudits = insertedCandidates.filter(
      (item) => item.platformFee > 0,
    );
    if (commissionAudits.length) {
      await measure("PAYMENT_TX_LEDGER_LEDGER_CREATE", 1, () =>
        tx.auditLog.createMany({
          data: commissionAudits.map((item) => ({
            action: "platform.commission.applied",
            entityType: "seller_transaction",
            entityId: item.id,
            metadata: {
              orderId,
              orderItemId: item.orderItemId,
              sellerId: item.sellerId,
              grossAmount: item.grossAmount,
              platformFee: item.platformFee,
              platformFeeRate,
              netAmount: item.netAmount,
            },
          })),
        }),
      );
    }
    return metrics;
  }

  async getSellerWallet(userId: string) {
    const seller = await this.requireSeller(userId);
    const wallet = await this.ensureWallet(seller.id);
    return this.serializeWallet(wallet);
  }

  async getAdminSellerWallet(sellerId: string) {
    const seller = await this.prisma.sellerProfile.findFirst({
      where: { id: sellerId, deletedAt: null },
      select: { id: true },
    });
    if (!seller) throw new NotFoundException("Không tìm thấy hồ sơ người bán.");
    return this.serializeWallet(await this.ensureWallet(seller.id));
  }

  async getSellerTransactions(userId: string, query: WalletQueryDto) {
    const seller = await this.requireSeller(userId);
    const { page, limit, skip } = this.page(query);
    const where = {
      sellerId: seller.id,
      ...(query.status
        ? { status: query.status as SellerTransactionStatus }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.sellerTransaction.findMany({
        where,
        include: {
          product: { select: { id: true, title: true, slug: true } },
          order: { select: { id: true, orderNumber: true } },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.sellerTransaction.count({ where }),
    ]);
    return this.paginate(
      items.map((item) => this.serializeTransaction(item)),
      total,
      page,
      limit,
    );
  }

  async getPayoutMethod(userId: string) {
    const seller = await this.requireSeller(userId);
    const payoutMethod = await this.prisma.sellerPayoutMethod.findUnique({
      where: { sellerId: seller.id },
    });
    return {
      configured: !!payoutMethod,
      payoutMethod,
    };
  }

  async updatePayoutMethod(userId: string, dto: UpdatePayoutMethodDto) {
    const seller = await this.requireSeller(userId);
    if (
      !dto.bankName?.trim() ||
      !dto.bankAccountNumber?.trim() ||
      !dto.bankAccountName?.trim()
    ) {
      throw new BadRequestException(
        "Thông tin ngân hàng chưa hợp lệ. Vui lòng kiểm tra lại.",
      );
    }
    if (!/^\d+$/.test(dto.bankAccountNumber.trim())) {
      throw new BadRequestException("Số tài khoản chỉ được chứa chữ số.");
    }
    const bank = findBankByName(dto.bankName);
    if (!bank) {
      throw new BadRequestException(
        "Thông tin ngân hàng chưa hợp lệ. Vui lòng kiểm tra lại.",
      );
    }
    const data = {
      bankName: bank.name,
      bankBin: bank.bin,
      bankAccountNumber: dto.bankAccountNumber.trim(),
      bankAccountName: dto.bankAccountName.trim().toUpperCase(),
    };
    const payoutMethod = await this.prisma.sellerPayoutMethod.upsert({
      where: { sellerId: seller.id },
      update: data,
      create: { sellerId: seller.id, ...data },
    });
    return { ...payoutMethod, message: "Lưu thông tin ngân hàng thành công." };
  }

  async listSellerPayouts(userId: string, query: WalletQueryDto) {
    const seller = await this.requireSeller(userId);
    const result = await this.listPayouts({ sellerId: seller.id }, query);
    return {
      ...result,
      items: result.items.map((item: any) => this.sellerPayout(item)),
    };
  }

  private sellerPayout(item: any) {
    const { adminNote, providerResponse, processedBy, wallet, ...visible } =
      this.serializePayout(item);
    return visible;
  }

  async getSellerPayout(userId: string, id: string) {
    const payout = await this.prisma.payoutRequest.findFirst({
      where: { id, seller: { userId } },
      include: this.payoutInclude(),
    });
    if (!payout)
      throw new NotFoundException("Không tìm thấy yêu cầu rút tiền.");
    return this.sellerPayout(payout);
  }

  async openPayoutIssue(userId: string, id: string, message: string) {
    if (!message?.trim() || message.trim().length > 2000)
      throw new BadRequestException("Mô tả vấn đề phải từ 1 đến 2000 ký tự.");
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM payout_requests WHERE id = ${id} FOR UPDATE`;
      const payout = await tx.payoutRequest.findFirst({
        where: { id, seller: { userId } },
        include: { issue: true },
      });
      if (!payout)
        throw new NotFoundException("Không tìm thấy yêu cầu rút tiền.");
      if (payout.status !== "paid")
        throw new BadRequestException(
          "Chỉ có thể đối soát yêu cầu đã được đánh dấu thanh toán.",
        );
      if (payout.issue) return; // One retained case per payout; repeated submissions are safe.
      const issue = await tx.payoutIssue.create({
        data: { payoutRequestId: id, message: message.trim() },
      });
      await tx.auditLog.create({
        data: {
          actorId: userId,
          action: "seller.payout.issue.open",
          entityType: "payout_request",
          entityId: id,
          metadata: { issueId: issue.id },
        },
      });
      await this.adminNotificationService.notify(
        {
          eventType: "PAYOUT_ISSUE_OPENED",
          entityId: id,
          idempotencyKey: `admin:payout-issue:${issue.id}`,
          subject: "[PHODEV] Yêu cầu đối soát rút tiền",
          title: "Người bán báo chưa nhận được tiền",
          message: "Vui lòng kiểm tra chứng từ và xử lý yêu cầu đối soát.",
          actionUrl: `/admin/payouts/${id}`,
          actionLabel: "Xem yêu cầu đối soát",
        },
        { prisma: tx, required: true },
      );
    });
    return this.getSellerPayout(userId, id);
  }

  async resolvePayoutIssue(actorId: string, id: string, note: string) {
    if (!note?.trim() || note.trim().length > 2000)
      throw new BadRequestException(
        "Kết quả đối soát phải từ 1 đến 2000 ký tự.",
      );
    const notifications: any[] = [];
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM payout_requests WHERE id = ${id} FOR UPDATE`;
      const issue = await tx.payoutIssue.findUnique({
        where: { payoutRequestId: id },
      });
      if (!issue)
        throw new NotFoundException("Không tìm thấy yêu cầu đối soát.");
      if (issue.status === "RESOLVED") return;
      await tx.payoutIssue.update({
        where: { id: issue.id },
        data: {
          status: "RESOLVED",
          resolutionNote: note.trim(),
          resolvedAt: new Date(),
          resolvedByAdminId: actorId,
        },
      });
      await tx.auditLog.create({
        data: {
          actorId,
          action: "admin.payout.issue.resolve",
          entityType: "payout_request",
          entityId: id,
          metadata: { issueId: issue.id },
        },
      });
      const payout = await tx.payoutRequest.findUniqueOrThrow({
        where: { id },
        select: { seller: { select: { userId: true } } },
      });
      const notification = await this.userNotificationService?.notify(
        {
          userId: payout.seller.userId,
          type: UserNotificationType.PAYOUT_ISSUE_UPDATED,
          title: "Đã có kết quả đối soát rút tiền",
          message:
            "Quản trị viên đã cập nhật kết quả đối soát. Vui lòng mở yêu cầu để xem chi tiết.",
          href: `/seller/payouts/${id}`,
          entityType: "PAYOUT",
          entityId: id,
          dedupeKey: `payout-issue-resolved:${issue.id}`,
        },
        tx,
      );
      if (notification?.created) notifications.push(notification.notification);
    });
    try {
      this.userNotificationService?.emitRealtime(notifications);
    } catch {
      this.logger.warn(
        "Payout issue realtime unavailable; durable notification retained.",
      );
    }
    return this.getAdminPayout(id);
  }

  async getPayoutLimits(userId: string) {
    const seller = await this.requireSeller(userId);
    const wallet = await this.ensureWallet(seller.id);
    return this.payoutLimits(seller.id, Number(wallet.availableBalance));
  }

  async createPayoutRequest(userId: string, dto: CreatePayoutRequestDto) {
    const seller = await this.requireSeller(userId);
    const idempotencyKey = `seller:${seller.id}:${dto.idempotencyKey}`;
    const existingPayout = await this.prisma.payoutRequest.findUnique({
      where: { idempotencyKey },
    });
    if (existingPayout) {
      await this.adminNotificationService.payoutRequested(existingPayout.id);
      return this.sellerPayout(existingPayout);
    }

    const wallet = await this.ensureWallet(seller.id);
    const amount = Number(dto.amount);
    if (!ALLOWED_PAYOUT_AMOUNTS.includes(amount as any)) {
      throw new BadRequestException("Vui lòng chọn một mức rút tiền hợp lệ.");
    }

    let payoutResult;
    try {
      payoutResult = await this.prisma.$transaction(
        async (tx) => {
          await this.lockSellerWallet(tx, wallet.id);
          const concurrentReplay = await tx.payoutRequest.findUnique({
            where: { idempotencyKey },
          });
          if (concurrentReplay) {
            return { payout: concurrentReplay, created: false };
          }

          const method = await tx.sellerPayoutMethod.findUnique({
            where: { sellerId: seller.id },
          });
          if (
            !method?.bankName ||
            !method.bankAccountNumber ||
            !method.bankAccountName
          ) {
            throw new BadRequestException(
              "Bạn cần cập nhật thông tin ngân hàng trước khi rút tiền.",
            );
          }

          const { start, end } = this.vietnamDayRange();
          const [currentWallet, activePayouts, requestedToday] =
            await Promise.all([
              tx.sellerWallet.findUniqueOrThrow({ where: { id: wallet.id } }),
              tx.payoutRequest.aggregate({
                where: {
                  sellerId: seller.id,
                  status: {
                    in: [
                      PayoutRequestStatus.pending,
                      PayoutRequestStatus.approved,
                    ],
                  },
                },
                _sum: { amount: true },
              }),
              tx.payoutRequest.aggregate({
                where: {
                  sellerId: seller.id,
                  status: {
                    in: [
                      PayoutRequestStatus.pending,
                      PayoutRequestStatus.approved,
                      PayoutRequestStatus.paid,
                    ],
                  },
                  requestedAt: { gte: start, lte: end },
                },
                _sum: { amount: true },
              }),
            ]);
          if (Number(currentWallet.availableBalance) < MIN_PAYOUT_AMOUNT) {
            throw new BadRequestException(
              "Số dư khả dụng tối thiểu để rút tiền là 50.000đ.",
            );
          }
          const currentEffectiveAvailable =
            Number(currentWallet.availableBalance) -
            Number(activePayouts._sum.amount ?? 0);
          if (amount > currentEffectiveAvailable) {
            throw new BadRequestException(
              "Số dư khả dụng không đủ để tạo yêu cầu rút tiền.",
            );
          }
          const currentRemainingToday = Math.max(
            0,
            this.dailyPayoutLimit() - Number(requestedToday._sum.amount ?? 0),
          );
          if (currentRemainingToday <= 0) {
            throw new BadRequestException(
              "Bạn đã đạt giới hạn rút tiền trong ngày. Vui lòng thử lại vào ngày mai.",
            );
          }
          if (amount > currentRemainingToday) {
            throw new BadRequestException(
              `Bạn đã vượt giới hạn rút tiền trong ngày. Hôm nay bạn còn có thể rút tối đa ${this.formatVnd(currentRemainingToday)}.`,
            );
          }
          const created = await tx.payoutRequest.create({
            data: {
              sellerId: seller.id,
              walletId: wallet.id,
              amount,
              bankName: method.bankName,
              bankBin: method.bankBin,
              bankAccountNumber: method.bankAccountNumber,
              bankAccountName: method.bankAccountName,
              idempotencyKey,
            },
          });
          await this.adminNotificationService.payoutRequested(created.id, {
            prisma: tx,
            required: true,
          });
          return { payout: created, created: true };
        },
        { isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted },
      );
    } catch (error) {
      if (
        error instanceof PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const concurrentPayout = await this.prisma.payoutRequest.findUnique({
          where: { idempotencyKey },
        });
        if (concurrentPayout) {
          await this.adminNotificationService.payoutRequested(
            concurrentPayout.id,
          );
          return this.sellerPayout(concurrentPayout);
        }
      }
      throw error;
    }
    if (payoutResult.created) {
      await this.audit(
        userId,
        "seller.payout.create",
        "payout_request",
        payoutResult.payout.id,
        { amount },
      );
    }
    return this.sellerPayout(payoutResult.payout);
  }

  async listAdminPayouts(query: WalletQueryDto) {
    return this.listPayouts({}, query);
  }

  async getAdminPayout(id: string) {
    const payout = await this.prisma.payoutRequest.findUnique({
      where: { id },
      include: this.payoutInclude(),
    });
    if (!payout)
      throw new NotFoundException("Không tìm thấy yêu cầu rút tiền.");
    return this.serializePayout(payout);
  }

  async approvePayout(actorId: string, id: string) {
    return this.transitionPayout(actorId, id, "approved");
  }

  async rejectPayout(actorId: string, id: string, dto: RejectPayoutDto) {
    return this.transitionPayout(actorId, id, "rejected", dto);
  }

  private async transitionPayout(
    actorId: string,
    id: string,
    status: "approved" | "rejected",
    dto?: RejectPayoutDto,
  ) {
    const current = await this.prisma.payoutRequest.findUnique({
      where: { id },
      select: { status: true },
    });
    if (!current)
      throw new NotFoundException("Không tìm thấy yêu cầu rút tiền.");
    if (
      current.status !== "pending" &&
      !(status === "rejected" && current.status === "approved")
    ) {
      throw new BadRequestException(
        "Yêu cầu rút tiền không còn ở trạng thái có thể xử lý.",
      );
    }
    const result = await this.prisma.$transaction(async (tx) => {
      const changed = await tx.payoutRequest.updateMany({
        where: { id, status: current.status },
        data:
          status === "approved"
            ? { status, approvedAt: new Date(), processedById: actorId }
            : {
                status,
                rejectedAt: new Date(),
                processedById: actorId,
                adminNote: dto?.adminNote,
                sellerVisibleMessage: dto?.sellerVisibleMessage?.trim(),
              },
      });
      if (changed.count !== 1)
        throw new ConflictException(
          "Yêu cầu rút tiền đã được xử lý. Vui lòng tải lại.",
        );
      await tx.auditLog.create({
        data: {
          actorId,
          action:
            status === "approved"
              ? "admin.payout.approve"
              : "admin.payout.reject",
          entityType: "payout_request",
          entityId: id,
          metadata: { oldStatus: current.status, newStatus: status },
        },
      });
      const notifications =
        (await this.userNotificationService?.notifyPayoutTransition(
          id,
          status === "approved"
            ? UserNotificationType.PAYOUT_APPROVED
            : UserNotificationType.PAYOUT_REJECTED,
          tx,
        )) ?? [];
      const payout = await tx.payoutRequest.findUniqueOrThrow({
        where: { id },
        include: this.payoutInclude(),
      });
      return { payout, notifications };
    });
    try {
      this.userNotificationService?.emitRealtime(result.notifications);
    } catch {
      this.logger.warn(
        "Payout realtime unavailable; durable notification retained.",
      );
    }
    return this.serializePayout(result.payout);
  }

  async markPayoutPaid(
    actorId: string,
    id: string,
    dto: MarkPayoutPaidDto,
    file?: StorageUploadFile,
  ) {
    const payout = await this.prisma.payoutRequest.findUnique({
      where: { id },
      include: this.payoutInclude(),
    });
    if (!payout)
      throw new NotFoundException("Không tìm thấy yêu cầu rút tiền.");
    if (payout.status === PayoutRequestStatus.paid) {
      return this.serializePayout(payout);
    }
    if (payout.status !== PayoutRequestStatus.approved) {
      throw new BadRequestException(
        "Chỉ có thể đánh dấu đã thanh toán cho yêu cầu đã được duyệt.",
      );
    }
    if (Number(payout.wallet.availableBalance) < Number(payout.amount)) {
      throw new BadRequestException("Số dư khả dụng không đủ.");
    }

    if (
      !dto.payoutReference?.trim() ||
      dto.payoutReference.trim().length > 191
    ) {
      throw new BadRequestException(
        "Vui lòng nhập mã tham chiếu giao dịch (tối đa 191 ký tự).",
      );
    }
    validatePayoutProof(file);
    if (!this.payoutEvidence)
      throw new BadRequestException("Chức năng chứng từ chưa sẵn sàng.");
    const stored = await this.payoutEvidence.upload(id, file!);
    const paidAt = new Date();
    let linked = false;
    let notifications: Awaited<
      ReturnType<UserNotificationService["notifyPayoutTransition"]>
    > = [];

    let paidResult: { id: string; transitioned: boolean };
    try {
      paidResult = await this.prisma.$transaction(async (tx) => {
        await this.lockSellerWallet(tx, payout.walletId);
        const guardedUpdate = await tx.payoutRequest.updateMany({
          where: { id, status: PayoutRequestStatus.approved },
          data: {
            status: PayoutRequestStatus.paid,
            paidAt,
            processedById: actorId,
            payoutProvider: "manual",
            payoutReference: dto.payoutReference!.trim(),
            adminNote: dto.adminNote,
            providerStatus: "paid",
          },
        });
        if (guardedUpdate.count === 0) {
          const current = await tx.payoutRequest.findUniqueOrThrow({
            where: { id },
            select: { status: true },
          });
          if (current.status === PayoutRequestStatus.paid) {
            return { id, transitioned: false };
          }
          throw new BadRequestException(
            "Yêu cầu rút tiền đã được xử lý hoặc không còn hợp lệ.",
          );
        }

        const walletMoved = await tx.sellerWallet.updateMany({
          where: {
            id: payout.walletId,
            availableBalance: { gte: payout.amount },
          },
          data: {
            availableBalance: { decrement: payout.amount },
            withdrawnBalance: { increment: payout.amount },
          },
        });
        if (walletMoved.count !== 1) {
          throw new BadRequestException("Số dư khả dụng không đủ.");
        }
        await tx.sellerTransaction.create({
          data: {
            payoutRequestId: payout.id,
            sellerId: payout.sellerId,
            walletId: payout.walletId,
            grossAmount: payout.amount,
            platformFee: 0,
            platformFeeRate: 0,
            netAmount: payout.amount,
            type: SellerTransactionType.payout,
            status: SellerTransactionStatus.paid,
            metadata: {
              payoutRequestId: payout.id,
              payoutReference: dto.payoutReference,
            },
          },
        });
        const proof = await tx.payoutPaymentProof.create({
          data: {
            payoutRequestId: id,
            storageKey: stored.key,
            originalName: stored.originalName,
            mimeType: stored.mimeType,
            size: stored.size,
            uploadedByAdminId: actorId,
          },
        });
        await tx.auditLog.create({
          data: {
            actorId,
            action: "admin.payout.paid",
            entityType: "payout_request",
            entityId: id,
            metadata: {
              oldStatus: "approved",
              newStatus: "paid",
              payoutReference: dto.payoutReference!.trim(),
              proofIds: [proof.id],
              paidAt: paidAt.toISOString(),
            },
          },
        });
        // Durable DB notification and email outbox only. External delivery happens after commit.
        notifications =
          (await this.userNotificationService?.notifyPayoutTransition(
            id,
            UserNotificationType.PAYOUT_PAID,
            tx,
          )) ?? [];
        return { id, transitioned: true };
      });
      linked = paidResult.transitioned;
    } catch (error) {
      if (
        error instanceof PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const current = await this.prisma.payoutRequest.findUnique({
          where: { id },
          include: this.payoutInclude(),
        });
        if (current?.status === PayoutRequestStatus.paid) {
          return this.serializePayout(current);
        }
        throw new ConflictException(
          "Yêu cầu rút tiền đã có bút toán thanh toán và cần được đối soát.",
        );
      }
      throw error;
    } finally {
      if (!linked) await this.payoutEvidence.compensate(id, stored);
    }
    const paid = await this.prisma.payoutRequest.findUniqueOrThrow({
      where: { id: paidResult.id },
      include: this.payoutInclude(),
    });
    if (paidResult.transitioned) {
      try {
        this.userNotificationService?.emitRealtime(notifications);
      } catch {
        this.logger.warn(
          "Payout notification realtime unavailable; durable notification retained.",
        );
      }
    }
    // PAYOUT_PAID email is delivered by UserEmailDeliveryWorker.
    return this.serializePayout(paid);
  }

  async releaseTransaction(actorId: string, transactionId: string) {
    const result = await this.releaseSellerTransaction(transactionId, {
      source: "ADMIN",
      actorId,
      now: new Date(),
    });
    if (result.outcome === "not_found") {
      throw new NotFoundException("Không tìm thấy giao dịch.");
    }
    if (result.outcome === "blocked_by_dispute") {
      throw new BadRequestException(
        "Giao dịch đang có tranh chấp chưa giải quyết.",
      );
    }
    if (result.outcome !== "released") {
      throw new BadRequestException("Không thể giải ngân giao dịch này.");
    }
    await this.audit(
      actorId,
      "admin.wallet_transaction.release",
      "seller_transaction",
      transactionId,
    );
    return this.serializeTransaction(result.transaction);
  }

  async autoReleaseTransaction(
    transactionId: string,
    now = new Date(),
  ): Promise<SellerTransactionAutoReleaseResult> {
    const result = await this.releaseSellerTransaction(transactionId, {
      source: "AUTO",
      now,
    });
    return {
      transactionId,
      outcome:
        result.outcome === "released" ||
        result.outcome === "blocked_by_dispute" ||
        result.outcome === "blocked_by_refund"
          ? result.outcome
          : "skipped",
    };
  }

  async holdTransaction(actorId: string, transactionId: string) {
    const reference = await this.prisma.sellerTransaction.findUnique({
      where: { id: transactionId },
      select: { orderItemId: true },
    });
    if (!reference) throw new NotFoundException("Không tìm thấy giao dịch.");

    const heldId = await this.prisma.$transaction(async (tx) => {
      if (reference.orderItemId) {
        await this.lockOrderItem(tx, reference.orderItemId);
      }
      await this.lockSellerTransaction(tx, transactionId);
      const txItem = await tx.sellerTransaction.findUnique({
        where: { id: transactionId },
        include: { wallet: true },
      });
      if (!txItem) throw new NotFoundException("Không tìm thấy giao dịch.");
      if (
        txItem.type !== SellerTransactionType.sale ||
        txItem.status !== SellerTransactionStatus.pending
      ) {
        throw new BadRequestException(
          "Chỉ giao dịch bán hàng đang chờ mới có thể bị giữ.",
        );
      }
      await this.lockSellerWallet(tx, txItem.walletId);
      const moved = await this.moveTransactionToHeld(tx, txItem, "ADMIN");
      if (!moved) {
        throw new BadRequestException(
          "Chỉ giao dịch bán hàng đang chờ mới có thể bị giữ.",
        );
      }
      return transactionId;
    });
    const held = await this.prisma.sellerTransaction.findUniqueOrThrow({
      where: { id: heldId },
      include: this.transactionInclude(),
    });
    await this.audit(
      actorId,
      "admin.wallet_transaction.hold",
      "seller_transaction",
      transactionId,
    );
    return this.serializeTransaction(held);
  }

  async createWalletAdjustment(
    actorId: string,
    sellerId: string,
    dto: CreateWalletAdjustmentDto,
  ) {
    if (dto.referenceId?.trim() && !dto.referenceType) {
      throw new BadRequestException(
        "Reference type là bắt buộc khi có mã tham chiếu.",
      );
    }
    const amountCents = this.parseAdjustmentAmount(dto.amount);
    const amount = amountCents / 100;
    const existing = await this.prisma.sellerWalletAdjustment.findUnique({
      where: { idempotencyKey: dto.idempotencyKey },
    });
    if (existing) {
      this.assertAdjustmentPayload(existing, actorId, sellerId, dto, amount);
      return this.serializeAdjustment(existing);
    }

    try {
      const adjustment = await this.prisma.$transaction(async (tx) => {
        const seller = await tx.sellerProfile.findFirst({
          where: { id: sellerId, deletedAt: null },
          select: { id: true, userId: true },
        });
        if (!seller)
          throw new NotFoundException("Không tìm thấy hồ sơ người bán.");
        const wallet = await this.ensureWallet(seller.id, tx);
        await this.lockSellerWallet(tx, wallet.id);
        const current = await tx.sellerWallet.findUniqueOrThrow({
          where: { id: wallet.id },
        });
        const reserved = await tx.payoutRequest.aggregate({
          where: {
            sellerId,
            status: {
              in: [PayoutRequestStatus.pending, PayoutRequestStatus.approved],
            },
          },
          _sum: { amount: true },
        });
        const available = Number(current.availableBalance);
        const spendable = available - Number(reserved._sum.amount ?? 0);
        if (
          dto.direction === SellerWalletAdjustmentDirection.DEBIT &&
          amount > spendable + 1e-9
        ) {
          throw new BadRequestException(
            "Số dư khả dụng không đủ sau khi trừ các khoản đang chờ rút.",
          );
        }
        const balanceAfter =
          dto.direction === SellerWalletAdjustmentDirection.CREDIT
            ? available + amount
            : available - amount;
        const created = await tx.sellerWalletAdjustment.create({
          data: {
            sellerId,
            walletId: wallet.id,
            direction: dto.direction,
            amount,
            balanceBefore: available,
            balanceAfter,
            reason: dto.reason,
            note: dto.note.trim(),
            referenceType: dto.referenceType ?? null,
            referenceId: dto.referenceId?.trim() || null,
            performedByAdminId: actorId,
            idempotencyKey: dto.idempotencyKey,
          },
        });
        await tx.sellerWallet.update({
          where: { id: wallet.id },
          data: { availableBalance: balanceAfter },
        });
        await tx.auditLog.create({
          data: {
            actorId,
            action: "admin.seller_wallet.adjustment",
            entityType: "seller_wallet_adjustment",
            entityId: created.id,
            metadata: {
              sellerId,
              walletId: wallet.id,
              direction: dto.direction,
              amount,
              balanceBefore: available,
              balanceAfter,
              reason: dto.reason,
              referenceType: dto.referenceType ?? null,
              referenceId: dto.referenceId ?? null,
              idempotencyKey: dto.idempotencyKey,
            },
          },
        });
        await this.userNotificationService?.notify(
          {
            userId: seller.userId,
            type: UserNotificationType.WALLET_ADJUSTED,
            title: "Số dư ví đã được điều chỉnh",
            message: `Số dư khả dụng của ví người bán đã được ${dto.direction === SellerWalletAdjustmentDirection.CREDIT ? "cộng" : "trừ"} ${this.formatVnd(amount)}.`,
            href: "/seller/wallet",
            entityType: "SELLER_WALLET_ADJUSTMENT",
            entityId: created.id,
            dedupeKey: `seller:wallet-adjustment:${created.id}`,
          },
          tx,
        );
        return created;
      });
      return this.serializeAdjustment(adjustment);
    } catch (error) {
      if (
        error instanceof PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        const concurrent = await this.prisma.sellerWalletAdjustment.findUnique({
          where: { idempotencyKey: dto.idempotencyKey },
        });
        if (concurrent) {
          this.assertAdjustmentPayload(
            concurrent,
            actorId,
            sellerId,
            dto,
            amount,
          );
          return this.serializeAdjustment(concurrent);
        }
      }
      throw error;
    }
  }

  async listWalletAdjustments(sellerId: string, query: WalletQueryDto) {
    const seller = await this.prisma.sellerProfile.findFirst({
      where: { id: sellerId, deletedAt: null },
      select: { id: true },
    });
    if (!seller) throw new NotFoundException("Không tìm thấy hồ sơ người bán.");
    const { page, limit, skip } = this.page(query);
    const [items, total] = await Promise.all([
      this.prisma.sellerWalletAdjustment.findMany({
        where: { sellerId },
        include: {
          performedByAdmin: {
            select: { id: true, email: true, fullName: true },
          },
        },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.sellerWalletAdjustment.count({ where: { sellerId } }),
    ]);
    return this.paginate(
      items.map((item) => this.serializeAdjustment(item)),
      total,
      page,
      limit,
    );
  }

  async listSellerWalletAdjustments(userId: string, query: WalletQueryDto) {
    const seller = await this.requireSeller(userId);
    const result = await this.listWalletAdjustments(seller.id, query);
    return {
      ...result,
      items: result.items.map((item: any) => {
        const {
          note: _note,
          performedByAdmin: _admin,
          idempotencyKey: _key,
          ...publicItem
        } = item;
        return publicItem;
      }),
    };
  }

  private parseAdjustmentAmount(raw: string) {
    if (!/^\d+(\.\d{1,2})?$/.test(raw))
      throw new BadRequestException("Số tiền không hợp lệ.");
    const cents = Math.round(Number(raw) * 100);
    if (!Number.isSafeInteger(cents) || cents <= 0 || cents > 999999999999)
      throw new BadRequestException("Số tiền phải lớn hơn 0.");
    return cents;
  }

  private assertAdjustmentPayload(
    existing: any,
    actorId: string,
    sellerId: string,
    dto: CreateWalletAdjustmentDto,
    amount: number,
  ) {
    if (
      existing.performedByAdminId !== actorId ||
      existing.sellerId !== sellerId ||
      existing.direction !== dto.direction ||
      Number(existing.amount) !== amount ||
      existing.reason !== dto.reason ||
      existing.note !== dto.note.trim() ||
      (existing.referenceType ?? null) !== (dto.referenceType ?? null) ||
      (existing.referenceId ?? null) !== (dto.referenceId?.trim() || null)
    ) {
      throw new ConflictException(
        "Idempotency key đã được sử dụng cho yêu cầu khác.",
      );
    }
  }

  private serializeAdjustment(item: any) {
    return {
      ...item,
      amount: Number(item.amount),
      balanceBefore: Number(item.balanceBefore),
      balanceAfter: Number(item.balanceAfter),
    };
  }

  async holdSaleTransactionForDispute(tx: any, orderItemId: string) {
    await this.lockOrderItem(tx, orderItemId);
    const reference = await tx.sellerTransaction.findFirst({
      where: { orderItemId, type: SellerTransactionType.sale },
      select: { id: true },
    });
    if (!reference) return false;

    await this.lockSellerTransaction(tx, reference.id);
    const txItem = await tx.sellerTransaction.findUnique({
      where: { id: reference.id },
      include: { wallet: true },
    });
    if (
      !txItem ||
      (txItem.status !== SellerTransactionStatus.pending &&
        txItem.status !== SellerTransactionStatus.available)
    ) {
      return false;
    }
    await this.lockSellerWallet(tx, txItem.walletId);
    return this.moveTransactionToHeld(tx, txItem, "DISPUTE");
  }

  async holdSaleTransactionForRefund(
    tx: any,
    orderItemId: string,
    options: { orderItemLocked?: boolean } = {},
  ): Promise<RefundHoldResult> {
    if (!options.orderItemLocked) {
      await this.lockOrderItem(tx, orderItemId);
    }
    const reference = await tx.sellerTransaction.findFirst({
      where: { orderItemId, type: SellerTransactionType.sale },
      select: { id: true },
    });
    if (!reference) {
      throw new BadRequestException(
        "Giao dịch người bán chưa sẵn sàng để hoàn tiền.",
      );
    }

    await this.lockSellerTransaction(tx, reference.id);
    const txItem = await tx.sellerTransaction.findUnique({
      where: { id: reference.id },
      include: { wallet: true },
    });
    if (!txItem || txItem.type !== SellerTransactionType.sale) {
      throw new BadRequestException(
        "Không thể hoàn tiền cho giao dịch người bán này.",
      );
    }
    if (
      txItem.status === SellerTransactionStatus.refunded ||
      txItem.status === SellerTransactionStatus.cancelled ||
      txItem.status === SellerTransactionStatus.paid
    ) {
      throw new BadRequestException(
        "Giao dịch người bán đã ở trạng thái kết thúc.",
      );
    }

    const result: RefundHoldResult = {
      sourceTransactionId: txItem.id,
      sellerAmount: Number(txItem.netAmount),
      platformFee: Number(txItem.platformFee),
      previousStatus: txItem.status,
      previousReleasedAt: txItem.releasedAt,
      walletStatus: RefundWalletStatus.HELD,
    };
    if (txItem.status === SellerTransactionStatus.held) return result;

    await this.lockSellerWallet(tx, txItem.walletId);
    const sourceBalance =
      txItem.status === SellerTransactionStatus.pending
        ? Number(txItem.wallet.pendingBalance)
        : Number(txItem.wallet.availableBalance);
    if (sourceBalance < Number(txItem.netAmount)) {
      if (txItem.status === SellerTransactionStatus.available) {
        return {
          ...result,
          walletStatus: RefundWalletStatus.MANUAL_REQUIRED,
        };
      }
      throw new BadRequestException(
        "Số dư ví người bán không khớp. Vui lòng liên hệ quản trị viên.",
      );
    }

    const moved = await this.moveTransactionToHeld(tx, txItem, "REFUND");
    if (!moved) {
      throw new BadRequestException("Không thể giữ giao dịch người bán này.");
    }
    return result;
  }

  async restoreSaleTransactionAfterRefundRejection(
    tx: any,
    refund: {
      id: string;
      orderItemId: string;
      sourceTransactionId: string | null;
      walletStatus: RefundWalletStatus;
      sellerStatusBeforeHold: SellerTransactionStatus | null;
      sellerReleasedAtBeforeHold: Date | null;
    },
  ) {
    if (
      !refund.sourceTransactionId ||
      refund.walletStatus !== RefundWalletStatus.HELD ||
      refund.sellerStatusBeforeHold === SellerTransactionStatus.held
    ) {
      return false;
    }

    await this.lockOrderItem(tx, refund.orderItemId);
    const blocker = await tx.dispute.findFirst({
      where: {
        orderItemId: refund.orderItemId,
        status: { in: [DisputeStatus.open, DisputeStatus.in_review] },
      },
      select: { id: true },
    });
    if (blocker) return false;

    await this.lockSellerTransaction(tx, refund.sourceTransactionId);
    const txItem = await tx.sellerTransaction.findUnique({
      where: { id: refund.sourceTransactionId },
      include: { wallet: true },
    });
    if (!txItem || txItem.status !== SellerTransactionStatus.held) return false;

    const targetStatus =
      refund.sellerStatusBeforeHold === SellerTransactionStatus.available
        ? SellerTransactionStatus.available
        : SellerTransactionStatus.pending;
    const targetBalance =
      targetStatus === SellerTransactionStatus.available
        ? "availableBalance"
        : "pendingBalance";
    await this.lockSellerWallet(tx, txItem.walletId);
    const walletMoved = await tx.sellerWallet.updateMany({
      where: {
        id: txItem.walletId,
        heldBalance: { gte: txItem.netAmount },
      },
      data: {
        heldBalance: { decrement: txItem.netAmount },
        [targetBalance]: { increment: txItem.netAmount },
      },
    });
    if (walletMoved.count !== 1) {
      throw new BadRequestException(
        "Số tiền đang giữ của người bán không khớp. Vui lòng liên hệ quản trị viên.",
      );
    }
    await tx.sellerTransaction.update({
      where: { id: txItem.id },
      data: {
        status: targetStatus,
        releasedAt:
          targetStatus === SellerTransactionStatus.available
            ? refund.sellerReleasedAtBeforeHold
            : null,
      },
    });
    return true;
  }

  /**
   * Releases funds held by an active dispute when the dispute is decided for
   * the seller.  The lock order intentionally matches every other financial
   * transition: OrderItem -> SellerTransaction -> SellerWallet.
   */
  async restoreSaleTransactionAfterDisputeResolution(
    tx: any,
    dispute: { id: string; orderItemId: string },
    options: { now?: Date } = {},
  ) {
    const now = options.now ?? new Date();
    await this.lockOrderItem(tx, dispute.orderItemId);

    const activeRefund = await tx.refund.findFirst({
      where: {
        orderItemId: dispute.orderItemId,
        status: {
          in: [
            RefundStatus.REQUESTED,
            RefundStatus.APPROVED,
            RefundStatus.FAILED,
          ],
        },
      },
      select: { id: true },
    });
    if (activeRefund) {
      throw new BadRequestException(
        "Không thể giải phóng tiền khi yêu cầu hoàn tiền còn đang xử lý.",
      );
    }

    const reference = await tx.sellerTransaction.findFirst({
      where: {
        orderItemId: dispute.orderItemId,
        type: SellerTransactionType.sale,
      },
      select: { id: true },
    });
    if (!reference) return false;

    await this.lockSellerTransaction(tx, reference.id);
    const txItem = await tx.sellerTransaction.findUnique({
      where: { id: reference.id },
      include: { wallet: true },
    });
    if (!txItem || txItem.status !== SellerTransactionStatus.held) {
      return false;
    }

    const targetStatus =
      txItem.availableAt && txItem.availableAt <= now
        ? SellerTransactionStatus.available
        : SellerTransactionStatus.pending;
    await this.lockSellerWallet(tx, txItem.walletId);
    const walletMoved = await tx.sellerWallet.updateMany({
      where: {
        id: txItem.walletId,
        heldBalance: { gte: txItem.netAmount },
      },
      data: {
        heldBalance: { decrement: txItem.netAmount },
        ...(targetStatus === SellerTransactionStatus.available
          ? { availableBalance: { increment: txItem.netAmount } }
          : { pendingBalance: { increment: txItem.netAmount } }),
      },
    });
    if (walletMoved.count !== 1) {
      throw new BadRequestException(
        "Số tiền đang giữ của người bán không khớp. Vui lòng liên hệ quản trị viên.",
      );
    }

    const updated = await tx.sellerTransaction.updateMany({
      where: {
        id: txItem.id,
        status: SellerTransactionStatus.held,
      },
      data: {
        status: targetStatus,
        releasedAt:
          targetStatus === SellerTransactionStatus.available ? now : null,
        releasedByAdminId: null,
      },
    });
    if (updated.count !== 1) {
      throw new BadRequestException(
        "Giao dịch người bán đã thay đổi đồng thời.",
      );
    }

    await tx.auditLog.create({
      data: {
        action: "seller_transaction.dispute_resolved_seller",
        entityType: "seller_transaction",
        entityId: txItem.id,
        metadata: {
          disputeId: dispute.id,
          orderItemId: dispute.orderItemId,
          amount: Number(txItem.netAmount),
          previousStatus: SellerTransactionStatus.held,
          newStatus: targetStatus,
          availableAt: txItem.availableAt?.toISOString() ?? null,
          releasedAt:
            targetStatus === SellerTransactionStatus.available
              ? now.toISOString()
              : null,
        },
      },
    });
    return true;
  }

  async reverseSaleTransactionForRefund(
    tx: any,
    refund: {
      id: string;
      orderId: string;
      orderItemId: string;
      paymentId: string;
      sellerId: string;
      sourceTransactionId: string | null;
      walletStatus: RefundWalletStatus;
    },
  ) {
    if (!refund.sourceTransactionId) {
      throw new BadRequestException(
        "Không tìm thấy giao dịch người bán; cần đối soát thủ công.",
      );
    }
    await this.lockOrderItem(tx, refund.orderItemId);
    await this.lockSellerTransaction(tx, refund.sourceTransactionId);
    const txItem = await tx.sellerTransaction.findUnique({
      where: { id: refund.sourceTransactionId },
      include: { wallet: true },
    });
    if (!txItem) {
      throw new BadRequestException("Không tìm thấy giao dịch người bán.");
    }

    const existingLedger = await tx.sellerTransaction.findUnique({
      where: {
        orderItemId_sellerId_type: {
          orderItemId: refund.orderItemId,
          sellerId: refund.sellerId,
          type: SellerTransactionType.refund,
        },
      },
      select: { id: true },
    });
    if (txItem.status === SellerTransactionStatus.refunded && existingLedger) {
      return existingLedger;
    }

    const sourceBalance =
      txItem.status === SellerTransactionStatus.held
        ? "heldBalance"
        : txItem.status === SellerTransactionStatus.pending
          ? "pendingBalance"
          : txItem.status === SellerTransactionStatus.available
            ? "availableBalance"
            : null;
    if (!sourceBalance) {
      throw new BadRequestException(
        "Không thể tự động khôi phục tiền của người bán.",
      );
    }

    await this.lockSellerWallet(tx, txItem.walletId);
    if (sourceBalance === "availableBalance") {
      const reserved = await tx.payoutRequest.aggregate({
        where: {
          sellerId: txItem.sellerId,
          status: {
            in: [PayoutRequestStatus.pending, PayoutRequestStatus.approved],
          },
        },
        _sum: { amount: true },
      });
      const recoverable =
        Number(txItem.wallet.availableBalance) -
        Number(reserved._sum.amount ?? 0);
      if (recoverable < Number(txItem.netAmount)) {
        throw new BadRequestException(
          "Tiền của người bán đang được giữ hoặc đã chi trả; cần đối soát thủ công.",
        );
      }
    }

    const walletMoved = await tx.sellerWallet.updateMany({
      where: {
        id: txItem.walletId,
        [sourceBalance]: { gte: txItem.netAmount },
        totalRevenue: { gte: txItem.netAmount },
      },
      data: {
        [sourceBalance]: { decrement: txItem.netAmount },
        totalRevenue: { decrement: txItem.netAmount },
      },
    });
    if (walletMoved.count !== 1) {
      throw new BadRequestException(
        "Không thể tự động thu hồi tiền của người bán.",
      );
    }

    const claimed = await tx.sellerTransaction.updateMany({
      where: {
        id: txItem.id,
        status: txItem.status,
        type: SellerTransactionType.sale,
      },
      data: { status: SellerTransactionStatus.refunded },
    });
    if (claimed.count !== 1) {
      throw new BadRequestException(
        "Giao dịch người bán đã thay đổi đồng thời.",
      );
    }

    return tx.sellerTransaction.create({
      data: {
        sellerId: txItem.sellerId,
        walletId: txItem.walletId,
        orderId: refund.orderId,
        orderItemId: refund.orderItemId,
        productId: txItem.productId,
        paymentId: refund.paymentId,
        grossAmount: -Number(txItem.grossAmount),
        platformFee: -Number(txItem.platformFee),
        platformFeeRate: txItem.platformFeeRate,
        netAmount: -Number(txItem.netAmount),
        type: SellerTransactionType.refund,
        status: SellerTransactionStatus.refunded,
        metadata: {
          refundId: refund.id,
          sourceTransactionId: txItem.id,
          sourceBalance,
        },
      },
      select: { id: true },
    });
  }

  private async releaseSellerTransaction(
    transactionId: string,
    context:
      | { source: "ADMIN"; actorId: string; now: Date }
      | { source: "AUTO"; now: Date },
  ): Promise<SellerTransactionReleaseResult> {
    const reference = await this.prisma.sellerTransaction.findUnique({
      where: { id: transactionId },
      select: { orderItemId: true },
    });
    if (!reference) return { outcome: "not_found" };

    const result = await this.prisma.$transaction(async (tx) => {
      if (reference.orderItemId) {
        await this.lockOrderItem(tx, reference.orderItemId);
      }
      await this.lockSellerTransaction(tx, transactionId);

      const txItem = await tx.sellerTransaction.findUnique({
        where: { id: transactionId },
        include: { wallet: true },
      });
      if (!txItem) return { outcome: "not_found" } as const;

      const autoEligible =
        context.source === "AUTO" &&
        txItem.type === SellerTransactionType.sale &&
        txItem.status === SellerTransactionStatus.pending &&
        txItem.releasedAt === null &&
        txItem.availableAt !== null &&
        txItem.availableAt <= context.now;
      const adminEligible =
        context.source === "ADMIN" &&
        txItem.type === SellerTransactionType.sale &&
        txItem.releasedAt === null &&
        (txItem.status === SellerTransactionStatus.pending ||
          txItem.status === SellerTransactionStatus.held);
      if (!autoEligible && !adminEligible) {
        return { outcome: "ineligible" } as const;
      }

      const activeRefund = txItem.orderItemId
        ? await tx.refund.findFirst({
            where: {
              orderItemId: txItem.orderItemId,
              status: {
                in: [
                  RefundStatus.REQUESTED,
                  RefundStatus.APPROVED,
                  RefundStatus.FAILED,
                ],
              },
            },
            select: { id: true },
          })
        : null;
      if (activeRefund) {
        if (txItem.status === SellerTransactionStatus.pending) {
          await this.lockSellerWallet(tx, txItem.walletId);
          await this.moveTransactionToHeld(tx, txItem, "REFUND");
        }
        return { outcome: "blocked_by_refund" } as const;
      }

      const openDispute = txItem.orderItemId
        ? await tx.dispute.findFirst({
            where: {
              orderItemId: txItem.orderItemId,
              status: { in: [DisputeStatus.open, DisputeStatus.in_review] },
            },
            select: { id: true },
          })
        : null;
      if (openDispute) {
        if (txItem.status === SellerTransactionStatus.pending) {
          await this.moveTransactionToHeld(tx, txItem, "DISPUTE");
        }
        return { outcome: "blocked_by_dispute" } as const;
      }

      const claimed = await tx.sellerTransaction.updateMany({
        where: {
          id: transactionId,
          type: SellerTransactionType.sale,
          status: txItem.status,
          releasedAt: null,
          ...(context.source === "AUTO"
            ? { availableAt: { not: null, lte: context.now } }
            : {}),
        },
        data: {
          status: SellerTransactionStatus.available,
          releasedAt: context.now,
          releasedByAdminId:
            context.source === "ADMIN" ? context.actorId : null,
        },
      });
      if (claimed.count !== 1) {
        return { outcome: "ineligible" } as const;
      }

      const sourceBalance =
        txItem.status === SellerTransactionStatus.pending
          ? "pendingBalance"
          : "heldBalance";
      await this.lockSellerWallet(tx, txItem.walletId);
      const walletMoved = await tx.sellerWallet.updateMany({
        where: {
          id: txItem.walletId,
          [sourceBalance]: { gte: txItem.netAmount },
        },
        data: {
          [sourceBalance]: { decrement: txItem.netAmount },
          availableBalance: { increment: txItem.netAmount },
        },
      });
      if (walletMoved.count !== 1) {
        throw new BadRequestException(
          sourceBalance === "pendingBalance"
            ? "Số dư đang chờ không đủ."
            : "Số dư bị giữ không đủ.",
        );
      }

      if (context.source === "AUTO") {
        await tx.auditLog.create({
          data: {
            action: "seller_transaction.auto_released",
            entityType: "seller_transaction",
            entityId: txItem.id,
            metadata: {
              transactionId: txItem.id,
              sellerId: txItem.sellerId,
              orderItemId: txItem.orderItemId,
              amount: Number(txItem.netAmount),
              availableAt: txItem.availableAt?.toISOString(),
              releasedAt: context.now.toISOString(),
              source: "AUTO",
            },
          },
        });
      }

      return { outcome: "released", transactionId } as const;
    });
    if (result.outcome !== "released") return result;

    const transaction = await this.prisma.sellerTransaction.findUniqueOrThrow({
      where: { id: result.transactionId },
      include: this.transactionInclude(),
    });
    return { outcome: "released", transaction } as const;
  }

  private async moveTransactionToHeld(
    tx: any,
    txItem: any,
    source: "ADMIN" | "DISPUTE" | "REFUND",
  ) {
    const sourceBalance =
      txItem.status === SellerTransactionStatus.pending
        ? "pendingBalance"
        : "availableBalance";
    const claimed = await tx.sellerTransaction.updateMany({
      where: {
        id: txItem.id,
        type: SellerTransactionType.sale,
        status: txItem.status,
      },
      data: {
        status: SellerTransactionStatus.held,
        ...(source === "DISPUTE"
          ? { releasedAt: null, releasedByAdminId: null }
          : {}),
      },
    });
    if (claimed.count !== 1) return false;

    const walletMoved = await tx.sellerWallet.updateMany({
      where: {
        id: txItem.walletId,
        [sourceBalance]: { gte: txItem.netAmount },
      },
      data: {
        [sourceBalance]: { decrement: txItem.netAmount },
        heldBalance: { increment: txItem.netAmount },
      },
    });
    if (walletMoved.count !== 1) {
      throw new BadRequestException(
        sourceBalance === "pendingBalance"
          ? "Số dư đang chờ không đủ."
          : "Số dư khả dụng không đủ.",
      );
    }

    if (source === "DISPUTE" || source === "REFUND") {
      await tx.auditLog.create({
        data: {
          action:
            source === "DISPUTE"
              ? "seller_transaction.dispute_held"
              : "seller_transaction.refund_held",
          entityType: "seller_transaction",
          entityId: txItem.id,
          metadata: {
            transactionId: txItem.id,
            sellerId: txItem.sellerId,
            orderItemId: txItem.orderItemId,
            amount: Number(txItem.netAmount),
            previousStatus: txItem.status,
            source: "DISPUTE",
          },
        },
      });
    }
    return true;
  }

  private async lockOrderItem(tx: any, orderItemId: string) {
    await tx.$queryRaw`SELECT id FROM order_items WHERE id = ${orderItemId} FOR UPDATE`;
  }

  private async lockSellerTransaction(tx: any, transactionId: string) {
    await tx.$queryRaw`SELECT id FROM seller_transactions WHERE id = ${transactionId} FOR UPDATE`;
  }

  private async lockSellerWallet(tx: any, walletId: string) {
    await tx.$queryRaw`SELECT id FROM seller_wallets WHERE id = ${walletId} FOR UPDATE`;
  }

  async listPendingSellerTransactions(query: WalletQueryDto) {
    const { page, limit, skip } = this.page(query);
    const search = query.q?.trim();
    const where = {
      type: SellerTransactionType.sale,
      status:
        query.status === SellerTransactionStatus.held
          ? SellerTransactionStatus.held
          : query.status === SellerTransactionStatus.pending
            ? SellerTransactionStatus.pending
            : {
                in: [
                  SellerTransactionStatus.pending,
                  SellerTransactionStatus.held,
                ],
              },
      ...(search
        ? {
            OR: [
              { id: { contains: search } },
              { seller: { shopName: { contains: search } } },
              { seller: { slug: { contains: search } } },
              { order: { orderNumber: { contains: search } } },
              { orderItem: { productTitle: { contains: search } } },
              { order: { user: { email: { contains: search } } } },
              { order: { user: { fullName: { contains: search } } } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.sellerTransaction.findMany({
        where,
        include: this.transactionInclude(),
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.sellerTransaction.count({ where }),
    ]);
    return this.paginate(
      items.map((item) => this.serializeTransaction(item)),
      total,
      page,
      limit,
    );
  }

  private async listPayouts(
    where: Record<string, unknown>,
    query: WalletQueryDto,
  ) {
    const { page, limit, skip } = this.page(query);
    if (
      query.status &&
      query.status !== "reconciliation" &&
      !Object.values(PayoutRequestStatus).includes(
        query.status as PayoutRequestStatus,
      )
    ) {
      throw new BadRequestException(
        "Trạng thái yêu cầu rút tiền không hợp lệ.",
      );
    }
    const finalWhere = {
      ...where,
      ...(query.q
        ? {
            OR: [
              { id: { contains: query.q } },
              { payoutReference: { contains: query.q } },
              { seller: { shopName: { contains: query.q } } },
              { seller: { slug: { contains: query.q } } },
              { seller: { user: { email: { contains: query.q } } } },
            ],
          }
        : {}),
      ...(query.status === "reconciliation"
        ? { issue: { status: "OPEN" as const } }
        : query.status
          ? { status: query.status as PayoutRequestStatus }
          : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.payoutRequest.findMany({
        where: finalWhere,
        include: this.payoutInclude(),
        orderBy: [{ requestedAt: "desc" }, { id: "desc" }],
        skip,
        take: limit,
      }),
      this.prisma.payoutRequest.count({ where: finalWhere }),
    ]);
    return this.paginate(
      items.map((item) => this.serializePayout(item)),
      total,
      page,
      limit,
    );
  }

  private async ensureWallet(sellerId: string, client: any = this.prisma) {
    return client.sellerWallet.upsert({
      where: { sellerId },
      update: {},
      create: { sellerId },
    });
  }

  private async createSaleTransactionIfMissing(
    tx: any,
    data: Record<string, unknown>,
  ) {
    try {
      return await tx.sellerTransaction.create({
        data,
        select: { id: true },
      });
    } catch (error) {
      if (
        error instanceof PrismaClientKnownRequestError &&
        error.code === "P2002"
      ) {
        this.logger.warn(
          `Bỏ qua giao dịch seller đã tồn tại cho orderItem ${String(
            data.orderItemId,
          )}`,
        );
        return null;
      }
      throw error;
    }
  }

  private async requireSeller(userId: string) {
    const seller = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!seller) throw new NotFoundException("Không tìm thấy hồ sơ người bán.");
    return seller;
  }

  private async requestedPayoutAmountToday(sellerId: string) {
    const { start, end } = this.vietnamDayRange();
    const aggregate = await this.prisma.payoutRequest.aggregate({
      where: {
        sellerId,
        status: {
          in: [
            PayoutRequestStatus.pending,
            PayoutRequestStatus.approved,
            PayoutRequestStatus.paid,
          ],
        },
        requestedAt: {
          gte: start,
          lte: end,
        },
      },
      _sum: { amount: true },
    });
    return Number(aggregate._sum.amount ?? 0);
  }

  private async payoutLimits(sellerId: string, availableBalance: number) {
    const dailyLimit = this.dailyPayoutLimit();
    const requestedToday = await this.requestedPayoutAmountToday(sellerId);
    return {
      dailyLimit,
      requestedToday,
      remainingToday: Math.max(0, dailyLimit - requestedToday),
      minPayoutAmount: MIN_PAYOUT_AMOUNT,
      availableBalance,
    };
  }

  private dailyPayoutLimit() {
    const value = Number(process.env.SELLER_DAILY_PAYOUT_LIMIT);
    return Number.isFinite(value) && value > 0
      ? Math.floor(value)
      : DEFAULT_DAILY_PAYOUT_LIMIT;
  }

  private vietnamDayRange(now = new Date()) {
    return getVietnamDayRange(now);
  }

  private formatVnd(amount: number) {
    return new Intl.NumberFormat("vi-VN", {
      style: "currency",
      currency: "VND",
      maximumFractionDigits: 0,
    }).format(amount);
  }

  private payoutInclude() {
    return {
      paymentProof: {
        select: {
          id: true,
          originalName: true,
          mimeType: true,
          size: true,
          createdAt: true,
        },
      },
      issue: true,
      seller: { select: { id: true, shopName: true, slug: true } },
      wallet: true,
      processedBy: { select: { id: true, email: true, fullName: true } },
    };
  }

  private platformFee(amount: number, rate = this.platformFeeRate()) {
    const fee = rate <= 1 ? amount * rate : (amount * rate) / 100;
    return Math.round(fee);
  }

  private platformFeeRate() {
    const value = Number(
      process.env.PLATFORM_COMMISSION_RATE ?? process.env.PLATFORM_FEE_RATE,
    );
    return Number.isFinite(value) && value >= 0 ? value : 10;
  }

  private holdDays() {
    const value = Number(process.env.SELLER_TRANSACTION_HOLD_DAYS ?? 7);
    return Number.isFinite(value) && value >= 0 ? value : 7;
  }

  private page(query: WalletQueryDto) {
    const page = query.page ?? 1;
    const limit = query.limit ?? 20;
    return { page, limit, skip: (page - 1) * limit };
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

  private serializeWallet(wallet: any) {
    return {
      ...wallet,
      totalRevenue: Number(wallet.totalRevenue),
      availableBalance: Number(wallet.availableBalance),
      pendingBalance: Number(wallet.pendingBalance),
      heldBalance: Number(wallet.heldBalance),
      withdrawnBalance: Number(wallet.withdrawnBalance),
    };
  }

  private serializeTransaction(item: any) {
    const publicItem = { ...item };
    delete publicItem.payoutRequestId;
    return {
      ...publicItem,
      grossAmount: Number(item.grossAmount),
      platformFee: Number(item.platformFee),
      platformFeeRate: Number(item.platformFeeRate ?? 0),
      netAmount: Number(item.netAmount),
      wallet: item.wallet ? this.serializeWallet(item.wallet) : undefined,
      order: item.order
        ? { ...item.order, total: Number(item.order.total) }
        : item.order,
      orderItem: item.orderItem
        ? {
            ...item.orderItem,
            unitPrice: Number(item.orderItem.unitPrice),
            totalPrice: Number(item.orderItem.totalPrice),
          }
        : item.orderItem,
    };
  }

  private transactionInclude() {
    return {
      seller: { select: { id: true, shopName: true, slug: true } },
      product: { select: { id: true, title: true, slug: true } },
      order: {
        select: {
          id: true,
          orderNumber: true,
          total: true,
          paidAt: true,
          user: { select: { id: true, email: true, fullName: true } },
        },
      },
      orderItem: {
        select: {
          id: true,
          productTitle: true,
          quantity: true,
          unitPrice: true,
          totalPrice: true,
        },
      },
      payment: { select: { id: true, status: true, paidAt: true } },
      wallet: true,
    };
  }

  private serializePayout(item: any) {
    return {
      ...item,
      amount: Number(item.amount),
      wallet: item.wallet ? this.serializeWallet(item.wallet) : undefined,
    };
  }

  private async audit(
    actorId: string,
    action: string,
    entityType: string,
    entityId: string,
    metadata?: unknown,
  ) {
    await this.prisma.auditLog.create({
      data: {
        actorId,
        action,
        entityType,
        entityId,
        metadata: metadata as any,
      },
    });
  }

  private maskAccountNumber(value: string) {
    const digits = value.replace(/\D/g, "");
    if (digits.length <= 4) return `****${digits}`;
    return `****${digits.slice(-4)}`;
  }

  private async notifySellerPayoutPaid(payoutId: string, actorId: string) {
    const payout = await this.prisma.payoutRequest.findUnique({
      where: { id: payoutId },
      include: {
        seller: {
          include: {
            user: {
              select: {
                email: true,
                fullName: true,
                username: true,
              },
            },
          },
        },
      },
    });

    if (
      !payout ||
      payout.status !== PayoutRequestStatus.paid ||
      !payout.paidAt
    ) {
      return;
    }

    try {
      await this.mailService.sendSellerPayoutPaidEmail({
        to: payout.seller.user.email,
        sellerName:
          payout.seller.shopName ||
          payout.seller.user.fullName ||
          payout.seller.user.username ||
          payout.seller.user.email,
        payoutCode: payout.id,
        amount: Number(payout.amount),
        bankName: payout.bankName,
        accountNumberMasked: this.maskAccountNumber(payout.bankAccountNumber),
        accountHolder: payout.bankAccountName,
        paidAt: payout.paidAt,
      });
      await this.audit(
        actorId,
        "seller.email.payout_paid.sent",
        "payout_request",
        payout.id,
        {
          sellerId: payout.sellerId,
          amount: Number(payout.amount),
          bankName: payout.bankName,
        },
      );
    } catch (error) {
      this.logger.warn(
        `Không thể gửi email thông báo payout cho seller ${payout.sellerId}: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      );
    }
  }
}
