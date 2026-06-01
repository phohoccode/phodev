import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  DisputeStatus,
  PayoutRequestStatus,
  SellerTransactionStatus,
  SellerTransactionType,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { CreatePayoutRequestDto } from "./dto/create-payout-request.dto";
import { MarkPayoutPaidDto } from "./dto/mark-payout-paid.dto";
import { RejectPayoutDto } from "./dto/reject-payout.dto";
import { UpdatePayoutMethodDto } from "./dto/update-payout-method.dto";
import { WalletQueryDto } from "./dto/wallet-query.dto";
import { findBankByName } from "./banks";

@Injectable()
export class WalletService {
  constructor(private readonly prisma: PrismaService) {}

  async recordPayosSale(
    tx: any,
    paymentId: string,
    orderId: string,
    metadata?: unknown,
  ) {
    const payment = await tx.payment.findUnique({
      where: { id: paymentId },
      include: { order: { include: { items: true } } },
    });
    if (!payment?.order?.items?.length) return;

    for (const item of payment.order.items) {
      const existing = await tx.sellerTransaction.findUnique({
        where: {
          orderItemId_sellerId_type: {
            orderItemId: item.id,
            sellerId: item.sellerId,
            type: SellerTransactionType.sale,
          },
        },
        select: { id: true },
      });
      if (existing) continue;

      const wallet = await this.ensureWallet(item.sellerId, tx);
      const grossAmount = Number(item.totalPrice);
      const platformFee = this.platformFee(grossAmount);
      const netAmount = grossAmount - platformFee;
      const hasOpenDispute = await tx.dispute.findFirst({
        where: {
          orderItemId: item.id,
          status: { in: [DisputeStatus.open, DisputeStatus.in_review] },
        },
        select: { id: true },
      });
      const status = hasOpenDispute
        ? SellerTransactionStatus.held
        : SellerTransactionStatus.pending;

      await tx.sellerTransaction.create({
        data: {
          sellerId: item.sellerId,
          walletId: wallet.id,
          orderId,
          orderItemId: item.id,
          productId: item.productId,
          paymentId,
          grossAmount,
          platformFee,
          netAmount,
          type: SellerTransactionType.sale,
          status,
          availableAt: new Date(
            Date.now() + this.holdDays() * 24 * 60 * 60 * 1000,
          ),
          metadata: metadata as any,
        },
      });

      await tx.sellerWallet.update({
        where: { id: wallet.id },
        data: {
          totalRevenue: { increment: netAmount },
          ...(status === SellerTransactionStatus.held
            ? { heldBalance: { increment: netAmount } }
            : { pendingBalance: { increment: netAmount } }),
        },
      });
    }
  }

  async getSellerWallet(userId: string) {
    const seller = await this.requireSeller(userId);
    const wallet = await this.ensureWallet(seller.id);
    return this.serializeWallet(wallet);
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
        orderBy: { createdAt: "desc" },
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
    const bank = findBankByName(dto.bankName);
    if (!bank) {
      throw new BadRequestException("Unsupported bank");
    }
    const data = {
      bankName: bank.name,
      bankBin: bank.bin,
      bankAccountNumber: dto.bankAccountNumber,
      bankAccountName: dto.bankAccountName,
    };
    return this.prisma.sellerPayoutMethod.upsert({
      where: { sellerId: seller.id },
      update: data,
      create: { sellerId: seller.id, ...data },
    });
  }

  async listSellerPayouts(userId: string, query: WalletQueryDto) {
    const seller = await this.requireSeller(userId);
    return this.listPayouts({ sellerId: seller.id }, query);
  }

  async createPayoutRequest(userId: string, dto: CreatePayoutRequestDto) {
    const seller = await this.requireSeller(userId);
    const wallet = await this.ensureWallet(seller.id);
    const amount = Number(dto.amount);
    const reserved = await this.reservedPayoutAmount(seller.id);
    const effectiveAvailable = Number(wallet.availableBalance) - reserved;
    if (amount > effectiveAvailable) {
      throw new BadRequestException("Insufficient available balance");
    }

    const method = await this.prisma.sellerPayoutMethod.findUnique({
      where: { sellerId: seller.id },
    });
    const selectedBank = dto.bankName ? findBankByName(dto.bankName) : null;
    if (dto.bankName && !selectedBank) {
      throw new BadRequestException("Unsupported bank");
    }
    const bankName = selectedBank?.name ?? method?.bankName;
    const bankBin = selectedBank?.bin ?? method?.bankBin;
    const bankAccountNumber =
      dto.bankAccountNumber ?? method?.bankAccountNumber;
    const bankAccountName = dto.bankAccountName ?? method?.bankAccountName;
    if (!bankName || !bankAccountNumber || !bankAccountName) {
      throw new BadRequestException("Payout method is required");
    }

    const payout = await this.prisma.payoutRequest.create({
      data: {
        sellerId: seller.id,
        walletId: wallet.id,
        amount,
        bankName,
        bankBin,
        bankAccountNumber,
        bankAccountName,
        idempotencyKey: `seller-${seller.id}-${Date.now()}`,
      },
    });
    await this.audit(
      userId,
      "seller.payout.create",
      "payout_request",
      payout.id,
      { amount },
    );
    return this.serializePayout(payout);
  }

  async listAdminPayouts(query: WalletQueryDto) {
    return this.listPayouts({}, query);
  }

  async getAdminPayout(id: string) {
    const payout = await this.prisma.payoutRequest.findUnique({
      where: { id },
      include: this.payoutInclude(),
    });
    if (!payout) throw new NotFoundException("Payout request not found");
    return this.serializePayout(payout);
  }

  async approvePayout(actorId: string, id: string) {
    const payout = await this.prisma.payoutRequest.update({
      where: { id },
      data: {
        status: PayoutRequestStatus.approved,
        approvedAt: new Date(),
        processedById: actorId,
      },
      include: this.payoutInclude(),
    });
    await this.audit(actorId, "admin.payout.approve", "payout_request", id);
    return this.serializePayout(payout);
  }

  async rejectPayout(actorId: string, id: string, dto: RejectPayoutDto) {
    const payout = await this.prisma.payoutRequest.update({
      where: { id },
      data: {
        status: PayoutRequestStatus.rejected,
        rejectedAt: new Date(),
        processedById: actorId,
        adminNote: dto.adminNote,
      },
      include: this.payoutInclude(),
    });
    await this.audit(actorId, "admin.payout.reject", "payout_request", id, {
      adminNote: dto.adminNote,
    });
    return this.serializePayout(payout);
  }

  async markPayoutPaid(actorId: string, id: string, dto: MarkPayoutPaidDto) {
    const payout = await this.prisma.payoutRequest.findUnique({
      where: { id },
      include: this.payoutInclude(),
    });
    if (!payout) throw new NotFoundException("Payout request not found");
    if (payout.status !== PayoutRequestStatus.approved) {
      throw new BadRequestException("Only approved payouts can be marked paid");
    }
    if (Number(payout.wallet.availableBalance) < Number(payout.amount)) {
      throw new BadRequestException("Insufficient available balance");
    }

    const paid = await this.prisma.$transaction(async (tx) => {
      await tx.sellerWallet.update({
        where: { id: payout.walletId },
        data: {
          availableBalance: { decrement: payout.amount },
          withdrawnBalance: { increment: payout.amount },
        },
      });
      await tx.sellerTransaction.create({
        data: {
          sellerId: payout.sellerId,
          walletId: payout.walletId,
          grossAmount: payout.amount,
          platformFee: 0,
          netAmount: payout.amount,
          type: SellerTransactionType.payout,
          status: SellerTransactionStatus.paid,
          metadata: {
            payoutRequestId: payout.id,
            payoutReference: dto.payoutReference,
          },
        },
      });
      return tx.payoutRequest.update({
        where: { id },
        data: {
          status: PayoutRequestStatus.paid,
          paidAt: new Date(),
          processedById: actorId,
          payoutProvider: dto.payoutProvider ?? "manual",
          payoutReference: dto.payoutReference,
          adminNote: dto.adminNote,
          providerStatus: "paid",
        },
        include: this.payoutInclude(),
      });
    });
    await this.audit(actorId, "admin.payout.paid", "payout_request", id, {
      payoutReference: dto.payoutReference,
    });
    return this.serializePayout(paid);
  }

  async releaseTransaction(actorId: string, transactionId: string) {
    const txItem = await this.prisma.sellerTransaction.findUnique({
      where: { id: transactionId },
      include: { wallet: true },
    });
    if (!txItem) throw new NotFoundException("Transaction not found");
    if (
      txItem.status !== SellerTransactionStatus.pending &&
      txItem.status !== SellerTransactionStatus.held
    ) {
      throw new BadRequestException("Transaction cannot be released");
    }
    const openDispute = txItem.orderItemId
      ? await this.prisma.dispute.findFirst({
          where: {
            orderItemId: txItem.orderItemId,
            status: { in: [DisputeStatus.open, DisputeStatus.in_review] },
          },
          select: { id: true },
        })
      : null;
    if (openDispute) {
      throw new BadRequestException("Transaction has an open dispute");
    }
    const netAmount = Number(txItem.netAmount);
    const released = await this.prisma.$transaction(async (tx) => {
      await tx.sellerWallet.update({
        where: { id: txItem.walletId },
        data: {
          pendingBalance:
            txItem.status === SellerTransactionStatus.pending
              ? { decrement: netAmount }
              : undefined,
          heldBalance:
            txItem.status === SellerTransactionStatus.held
              ? { decrement: netAmount }
              : undefined,
          availableBalance: { increment: netAmount },
        },
      });
      return tx.sellerTransaction.update({
        where: { id: txItem.id },
        data: { status: SellerTransactionStatus.available },
      });
    });
    await this.audit(
      actorId,
      "admin.wallet_transaction.release",
      "seller_transaction",
      transactionId,
    );
    return this.serializeTransaction(released);
  }

  private async listPayouts(
    where: Record<string, unknown>,
    query: WalletQueryDto,
  ) {
    const { page, limit, skip } = this.page(query);
    const finalWhere = {
      ...where,
      ...(query.status ? { status: query.status as PayoutRequestStatus } : {}),
    };
    const [items, total] = await Promise.all([
      this.prisma.payoutRequest.findMany({
        where: finalWhere,
        include: this.payoutInclude(),
        orderBy: { requestedAt: "desc" },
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

  private async requireSeller(userId: string) {
    const seller = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    if (!seller) throw new NotFoundException("Seller profile not found");
    return seller;
  }

  private async reservedPayoutAmount(sellerId: string) {
    const aggregate = await this.prisma.payoutRequest.aggregate({
      where: {
        sellerId,
        status: {
          in: [PayoutRequestStatus.pending, PayoutRequestStatus.approved],
        },
      },
      _sum: { amount: true },
    });
    return Number(aggregate._sum.amount ?? 0);
  }

  private payoutInclude() {
    return {
      seller: { select: { id: true, shopName: true, slug: true } },
      wallet: true,
      processedBy: { select: { id: true, email: true, fullName: true } },
    };
  }

  private platformFee(amount: number) {
    const rate = Number(process.env.PLATFORM_FEE_RATE ?? 0);
    const fee = rate <= 1 ? amount * rate : (amount * rate) / 100;
    return Math.round(fee);
  }

  private holdDays() {
    return Number(process.env.SELLER_TRANSACTION_HOLD_DAYS ?? 7);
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
    return {
      ...item,
      grossAmount: Number(item.grossAmount),
      platformFee: Number(item.platformFee),
      netAmount: Number(item.netAmount),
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
}
