import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  SellerTransactionStatus,
  SellerTransactionType,
} from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import { WalletService } from "./wallet.service";

const DEFAULT_POLL_INTERVAL_MS = 60_000;
const DEFAULT_BATCH_SIZE = 50;

export interface SellerTransactionReleaseCycleResult {
  eligible: number;
  released: number;
  blockedByDispute: number;
  blockedByRefund: number;
  skipped: number;
  failed: number;
}

@Injectable()
export class SellerTransactionReleaseWorker
  implements OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(SellerTransactionReleaseWorker.name);
  private timer?: ReturnType<typeof setTimeout>;
  private activeRun?: Promise<SellerTransactionReleaseCycleResult>;
  private stopped = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly walletService: WalletService,
  ) {}

  onModuleInit() {
    if (!this.isEnabled()) return;
    this.schedule(0);
  }

  async onModuleDestroy() {
    this.stopped = true;
    if (this.timer) clearTimeout(this.timer);
    await this.activeRun;
  }

  async processOnce(
    now = new Date(),
  ): Promise<SellerTransactionReleaseCycleResult> {
    const startedAt = Date.now();
    const candidates = await this.prisma.sellerTransaction.findMany({
      where: {
        type: SellerTransactionType.sale,
        status: SellerTransactionStatus.pending,
        releasedAt: null,
        availableAt: { not: null, lte: now },
      },
      orderBy: [{ availableAt: "asc" }, { id: "asc" }],
      take: this.batchSize(),
      select: { id: true },
    });
    const result: SellerTransactionReleaseCycleResult = {
      eligible: candidates.length,
      released: 0,
      blockedByDispute: 0,
      blockedByRefund: 0,
      skipped: 0,
      failed: 0,
    };

    for (const candidate of candidates) {
      try {
        const release = await this.walletService.autoReleaseTransaction(
          candidate.id,
          now,
        );
        if (release.outcome === "released") result.released += 1;
        else if (release.outcome === "blocked_by_dispute") {
          result.blockedByDispute += 1;
        } else if (release.outcome === "blocked_by_refund") {
          result.blockedByRefund += 1;
        } else result.skipped += 1;
      } catch (error) {
        result.failed += 1;
        this.logger.error(
          JSON.stringify({
            event: "seller_transaction_auto_release_failed",
            transactionId: candidate.id,
            reason: this.safeErrorMessage(error),
          }),
        );
      }
    }

    if (result.eligible > 0 || result.failed > 0) {
      this.logger.log(
        JSON.stringify({
          event: "seller_transaction_release_cycle",
          ...result,
          durationMs: Date.now() - startedAt,
        }),
      );
    }
    return result;
  }

  private schedule(delayMs: number) {
    if (this.stopped) return;
    this.timer = setTimeout(() => void this.tick(), delayMs);
    this.timer.unref?.();
  }

  private async tick() {
    if (this.stopped) return;
    this.activeRun = this.processOnce();
    try {
      await this.activeRun;
    } catch (error) {
      this.logger.error(
        JSON.stringify({
          event: "seller_transaction_release_worker_poll_failed",
          reason: this.safeErrorMessage(error),
        }),
      );
    } finally {
      this.activeRun = undefined;
      this.schedule(this.pollIntervalMs());
    }
  }

  private isEnabled() {
    const configured = this.configService
      .get<string>("SELLER_TRANSACTION_RELEASE_WORKER_ENABLED")
      ?.trim()
      .toLowerCase();
    if (configured) return configured === "true";
    return this.configService.get<string>("NODE_ENV") !== "test";
  }

  private pollIntervalMs() {
    return this.integerConfig(
      "SELLER_TRANSACTION_RELEASE_POLL_INTERVAL_MS",
      DEFAULT_POLL_INTERVAL_MS,
      30_000,
      3_600_000,
    );
  }

  private batchSize() {
    return this.integerConfig(
      "SELLER_TRANSACTION_RELEASE_BATCH_SIZE",
      DEFAULT_BATCH_SIZE,
      1,
      500,
    );
  }

  private integerConfig(
    key: string,
    fallback: number,
    minimum: number,
    maximum: number,
  ) {
    const value = Number(this.configService.get<string>(key));
    if (!Number.isFinite(value)) return fallback;
    return Math.min(maximum, Math.max(minimum, Math.floor(value)));
  }

  private safeErrorMessage(error: unknown) {
    return (error instanceof Error ? error.message : "Unknown error")
      .replace(
        /(pass(?:word)?|secret|token|authorization)\s*[:=]\s*[^\s,;]+/gi,
        "$1=[REDACTED]",
      )
      .slice(0, 1_000);
  }
}
