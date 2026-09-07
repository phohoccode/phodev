import { randomUUID } from "crypto";
import { Readable } from "stream";
import { RoleName } from "@prisma/client";
import { PrismaService } from "../../src/prisma/prisma.service";
import { WalletService } from "../../src/wallet/wallet.service";
import {
  PayoutEvidenceService,
  validatePayoutProof,
} from "../../src/wallet/payout-evidence.service";
import { UserNotificationService } from "../../src/notifications/user-notification.service";
import { UserEmailDeliveryService } from "../../src/notifications/user-email-delivery.service";
import { NotificationPreferenceService } from "../../src/notifications/notification-preference.service";
import { AdminNotificationService } from "../../src/notifications/admin-notification.service";
import { R2ObjectReferenceService } from "../../src/storage/r2-object-reference.service";
import { WalletController } from "../../src/wallet/wallet.controller";
import { GUARDS_METADATA } from "@nestjs/common/constants";
import { JwtAuthGuard } from "../../src/common/guards/jwt-auth.guard";
import { Test } from "@nestjs/testing";
import { JwtModule, JwtService } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { ConfigService } from "@nestjs/config";
import { ValidationPipe, INestApplication } from "@nestjs/common";
import { JwtStrategy } from "../../src/auth/strategies/jwt.strategy";
import { RolesGuard } from "../../src/common/guards/roles.guard";
import { SellerApprovalGuard } from "../../src/seller/seller-approval.guard";
import { SellerApprovalService } from "../../src/seller/seller-approval.service";

describe("Payout evidence and reconciliation (MySQL)", () => {
  const prisma = new PrismaService();
  const pdf = () => {
    const buffer = Buffer.from("%PDF-1.4\nfixture");
    return {
      buffer,
      size: buffer.length,
      originalname: "receipt.pdf",
      mimetype: "application/pdf",
    };
  };
  const config = { get: () => undefined };
  const mail = { isConfigured: () => false };
  const queue = { enqueue: jest.fn().mockResolvedValue({}) };
  const storage = {
    uploadPrivateFile: jest.fn(async (file: any, options: any) => ({
      driver: "r2",
      bucket: "private",
      key: options.keyPrefix + "/" + randomUUID() + ".pdf",
      originalName: file.originalname,
      mimeType: file.mimetype,
      size: file.size,
      ext: ".pdf",
    })),
    streamPrivateFile: jest.fn(async () => ({
      stream: Readable.from(pdf().buffer),
    })),
    resolveBucket: () => "private",
  };
  const evidence = new PayoutEvidenceService(
    prisma,
    storage as any,
    queue as any,
  );
  const preferences = new NotificationPreferenceService(prisma);
  const email = new UserEmailDeliveryService(prisma, preferences);
  const notifications = new UserNotificationService(prisma, undefined, email);
  const adminNotifications = new AdminNotificationService(
    prisma,
    config as any,
    mail as any,
  );
  const service = new WalletService(
    prisma,
    mail as any,
    adminNotifications,
    notifications,
    evidence,
  );
  const users: string[] = [];
  const payouts: string[] = [];
  let owner: string,
    outsider: string,
    admin: string,
    sellerId: string,
    walletId: string;
  let app: INestApplication, baseUrl: string, jwt: JwtService;
  beforeAll(async () => {
    await prisma.$connect();
    for (const roleName of [RoleName.seller, RoleName.seller, RoleName.admin]) {
      const role = await prisma.role.upsert({
        where: { name: roleName },
        create: { name: roleName },
        update: {},
      });
      const suffix = randomUUID();
      const user = await prisma.user.create({
        data: {
          email: suffix + "@payout.test",
          username: suffix,
          roleId: role.id,
        },
      });
      users.push(user.id);
    }
    [owner, outsider, admin] = users;
    const seller = await prisma.sellerProfile.create({
      data: {
        userId: owner,
        shopName: "Payout test",
        slug: randomUUID(),
        status: "approved",
      },
    });
    sellerId = seller.id;
    const wallet = await prisma.sellerWallet.create({
      data: { sellerId, availableBalance: 1000000 },
    });
    walletId = wallet.id;
    const moduleRef = await Test.createTestingModule({
      imports: [
        PassportModule.register({ defaultStrategy: "jwt" }),
        JwtModule.register({ secret: "payout-integration-only" }),
      ],
      controllers: [WalletController],
      providers: [
        JwtStrategy,
        JwtAuthGuard,
        RolesGuard,
        SellerApprovalGuard,
        SellerApprovalService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: ConfigService,
          useValue: {
            get: (key: string) =>
              key === "JWT_ACCESS_SECRET"
                ? "payout-integration-only"
                : undefined,
          },
        },
        { provide: WalletService, useValue: service },
        { provide: PayoutEvidenceService, useValue: evidence },
      ],
    }).compile();
    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.listen(0);
    baseUrl = await app.getUrl();
    jwt = moduleRef.get(JwtService);
  });
  afterAll(async () => {
    await app?.close();
    await prisma.userEmailDelivery.deleteMany({
      where: { userId: { in: users } },
    });
    await prisma.userNotification.deleteMany({
      where: { userId: { in: users } },
    });
    await prisma.userNotificationPreference.deleteMany({
      where: { userId: { in: users } },
    });
    await prisma.adminNotificationDelivery.deleteMany({
      where: { entityId: { in: payouts } },
    });
    await prisma.auditLog.deleteMany({ where: { actorId: { in: users } } });
    await prisma.payoutIssue.deleteMany({
      where: { payoutRequestId: { in: payouts } },
    });
    await prisma.payoutPaymentProof.deleteMany({
      where: { payoutRequestId: { in: payouts } },
    });
    await prisma.sellerTransaction.deleteMany({
      where: { payoutRequestId: { in: payouts } },
    });
    await prisma.payoutRequest.deleteMany({ where: { id: { in: payouts } } });
    if (walletId) await prisma.sellerWallet.delete({ where: { id: walletId } });
    if (sellerId)
      await prisma.sellerProfile.delete({ where: { id: sellerId } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
  });
  async function fixture(
    status: "pending" | "approved" | "rejected" | "paid" = "approved",
  ) {
    const payout = await prisma.payoutRequest.create({
      data: {
        sellerId,
        walletId,
        amount: 50000,
        status,
        bankName: "Bank snapshot",
        bankAccountNumber: "123456",
        bankAccountName: "Owner",
        adminNote: "INTERNAL SECRET",
      },
    });
    payouts.push(payout.id);
    return payout;
  }
  it("requires proof and reference, rejects unsupported states without upload", async () => {
    const p = await fixture();
    await expect(
      service.markPayoutPaid(admin, p.id, { payoutReference: "REF" }),
    ).rejects.toThrow("chứng từ");
    await expect(
      service.markPayoutPaid(admin, p.id, {}, pdf()),
    ).rejects.toThrow("tham chiếu");
    for (const state of ["pending", "rejected"] as const) {
      const other = await fixture(state);
      await expect(
        service.markPayoutPaid(
          admin,
          other.id,
          { payoutReference: "REF" },
          pdf(),
        ),
      ).rejects.toThrow();
    }
    expect(storage.uploadPrivateFile).not.toHaveBeenCalled();
  });
  it("applies one debit, ledger, proof, audit and durable notification under concurrency", async () => {
    const p = await fixture();
    const before = await prisma.sellerWallet.findUniqueOrThrow({
      where: { id: walletId },
    });
    const results = await Promise.all(
      [1, 2].map(() =>
        service.markPayoutPaid(
          admin,
          p.id,
          { payoutReference: "BANK-REF" },
          pdf(),
        ),
      ),
    );
    expect(results.every((r) => r.status === "paid")).toBe(true);
    expect(JSON.stringify(results)).not.toContain("storageKey");
    expect(
      await prisma.payoutPaymentProof.count({
        where: { payoutRequestId: p.id },
      }),
    ).toBe(1);
    expect(
      await prisma.sellerTransaction.count({
        where: { payoutRequestId: p.id },
      }),
    ).toBe(1);
    expect(
      await prisma.userNotification.count({
        where: { entityId: p.id, type: "PAYOUT_PAID" },
      }),
    ).toBe(1);
    expect(
      await prisma.userEmailDelivery.count({
        where: { entityId: p.id, type: "PAYOUT_PAID" },
      }),
    ).toBe(1);
    expect(
      await prisma.auditLog.count({
        where: { entityId: p.id, action: "admin.payout.paid" },
      }),
    ).toBe(1);
    const after = await prisma.sellerWallet.findUniqueOrThrow({
      where: { id: walletId },
    });
    expect(
      Number(before.availableBalance) - Number(after.availableBalance),
    ).toBe(50000);
    await service.markPayoutPaid(admin, p.id, {});
    expect(
      await prisma.sellerTransaction.count({
        where: { payoutRequestId: p.id },
      }),
    ).toBe(1);
    const stored = await prisma.payoutPaymentProof.findUniqueOrThrow({
      where: { payoutRequestId: p.id },
    });
    expect(stored.uploadedByAdminId).toBe(admin);
    const refs = new R2ObjectReferenceService(
      prisma,
      config as any,
      storage as any,
    );
    expect(
      await refs.isReferenced({
        logicalBucket: "PRIVATE_FILES",
        key: stored.storageKey,
      }),
    ).toBe(true);
    await expect(evidence.stream(p.id, stored.id, outsider)).rejects.toThrow();
    await expect(
      evidence.stream("another-payout", stored.id, owner),
    ).rejects.toThrow();
    await expect(
      evidence.stream(p.id, stored.id, owner),
    ).resolves.toHaveProperty("stream");
    await expect(evidence.stream(p.id, stored.id)).resolves.toHaveProperty(
      "stream",
    );
    const own = await service.getSellerPayout(owner, p.id);
    expect(own.adminNote).toBeUndefined();
    expect(own.processedBy).toBeUndefined();
    await expect(service.getSellerPayout(outsider, p.id)).rejects.toThrow();
    const balance = Number(after.availableBalance);
    await Promise.all(
      [1, 2].map(() =>
        service.openPayoutIssue(owner, p.id, "Chưa nhận được tiền"),
      ),
    );
    expect(
      await prisma.payoutIssue.count({ where: { payoutRequestId: p.id } }),
    ).toBe(1);
    await expect(
      service.openPayoutIssue(outsider, p.id, "Forged"),
    ).rejects.toThrow();
    await Promise.all(
      [1, 2].map(() =>
        service.resolvePayoutIssue(
          admin,
          p.id,
          "Đã kiểm tra và liên hệ người bán.",
        ),
      ),
    );
    expect((await service.getSellerPayout(owner, p.id)).issue.status).toBe(
      "RESOLVED",
    );
    expect(
      await prisma.userNotification.count({
        where: { entityId: p.id, type: "PAYOUT_ISSUE_UPDATED" },
      }),
    ).toBe(1);
    expect(
      Number(
        (
          await prisma.sellerWallet.findUniqueOrThrow({
            where: { id: walletId },
          })
        ).availableBalance,
      ),
    ).toBe(balance);
    expect(
      (await prisma.payoutRequest.findUniqueOrThrow({ where: { id: p.id } }))
        .status,
    ).toBe("paid");
    await expect(
      prisma.payoutRequest.delete({ where: { id: p.id } }),
    ).rejects.toThrow();
  });
  it("rolls back financial effects and queues proof when database write fails", async () => {
    const p = await fixture();
    const before = await prisma.sellerWallet.findUniqueOrThrow({
      where: { id: walletId },
    });
    const failingNotifications = {
      notifyPayoutTransition: jest
        .fn()
        .mockRejectedValue(new Error("DB outbox failure")),
    };
    const failing = new WalletService(
      prisma,
      mail as any,
      adminNotifications,
      failingNotifications as any,
      evidence,
    );
    await expect(
      failing.markPayoutPaid(admin, p.id, { payoutReference: "FAIL" }, pdf()),
    ).rejects.toThrow();
    expect(
      (await prisma.payoutRequest.findUniqueOrThrow({ where: { id: p.id } }))
        .status,
    ).toBe("approved");
    expect(
      await prisma.payoutPaymentProof.count({
        where: { payoutRequestId: p.id },
      }),
    ).toBe(0);
    expect(
      await prisma.sellerTransaction.count({
        where: { payoutRequestId: p.id },
      }),
    ).toBe(0);
    expect(
      Number(
        (
          await prisma.sellerWallet.findUniqueOrThrow({
            where: { id: walletId },
          })
        ).availableBalance,
      ),
    ).toBe(Number(before.availableBalance));
    expect(queue.enqueue).toHaveBeenCalledWith(
      expect.objectContaining({ entityId: p.id }),
    );
  });
  it("preserves approved state on storage failure; legacy paid remains readable", async () => {
    const p = await fixture();
    storage.uploadPrivateFile.mockRejectedValueOnce(
      new Error("private storage unavailable"),
    );
    await expect(
      service.markPayoutPaid(admin, p.id, { payoutReference: "FAIL" }, pdf()),
    ).rejects.toThrow("Không thể tải");
    expect(
      (await prisma.payoutRequest.findUniqueOrThrow({ where: { id: p.id } }))
        .status,
    ).toBe("approved");
    await expect(
      service.openPayoutIssue(owner, p.id, "Missing"),
    ).rejects.toThrow();
    const legacy = await fixture("paid");
    expect(
      (await service.getSellerPayout(owner, legacy.id)).paymentProof,
    ).toBeNull();
    await service.markPayoutPaid(admin, legacy.id, {});
  });
  it("validates signatures, size and MIME/extension pairs; keeps route guards", () => {
    expect(() => validatePayoutProof(pdf())).not.toThrow();
    for (const override of [
      { originalname: "attack.js" },
      { mimetype: "image/png" },
      { size: 11 * 1024 * 1024 },
      { buffer: Buffer.from("fake") },
    ]) {
      expect(() => validatePayoutProof({ ...pdf(), ...override })).toThrow();
    }
    expect(Reflect.getMetadata(GUARDS_METADATA, WalletController)).toContain(
      JwtAuthGuard,
    );
    expect(
      Reflect.getMetadata("roles", WalletController.prototype.markPayoutPaid),
    ).toEqual(["admin"]);
    expect(
      Reflect.getMetadata("roles", WalletController.prototype.resolveIssue),
    ).toEqual(["admin"]);
  });
  it("enforces authentication, roles, ownership and multipart proof requirements over HTTP", async () => {
    const p = await fixture();
    const auth = (id: string) => ({
      Authorization: "Bearer " + jwt.sign({ sub: id }),
    });
    expect((await fetch(baseUrl + "/seller/payouts/" + p.id)).status).toBe(401);
    expect(
      (
        await fetch(baseUrl + "/seller/payouts/" + p.id, {
          headers: auth(outsider),
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await fetch(baseUrl + "/admin/payouts/" + p.id + "/mark-paid", {
          method: "PATCH",
          headers: auth(owner),
        })
      ).status,
    ).toBe(403);
    const forged = await fetch(
      baseUrl + "/admin/payouts/" + p.id + "/mark-paid",
      {
        method: "PATCH",
        headers: { ...auth(admin), "Content-Type": "application/json" },
        body: JSON.stringify({
          payoutReference: "REF",
          storageKey: "arbitrary/private.pdf",
        }),
      },
    );
    expect(forged.status).toBe(400);
    const missing = await fetch(
      baseUrl + "/admin/payouts/" + p.id + "/mark-paid",
      {
        method: "PATCH",
        headers: { ...auth(admin), "Content-Type": "application/json" },
        body: JSON.stringify({ payoutReference: "REF" }),
      },
    );
    expect(missing.status).toBe(400);
    const body = new FormData();
    body.set("payoutReference", "HTTP-REF");
    body.set(
      "proof",
      new Blob([pdf().buffer], { type: "application/pdf" }),
      "receipt.pdf",
    );
    const response = await fetch(
      baseUrl + "/admin/payouts/" + p.id + "/mark-paid",
      { method: "PATCH", headers: auth(admin), body },
    );
    expect(response.status).toBe(200);
    const paid = (await response.json()) as any;
    const url =
      baseUrl + "/seller/payouts/" + p.id + "/proofs/" + paid.paymentProof.id;
    expect((await fetch(url)).status).toBe(401);
    expect((await fetch(url, { headers: auth(outsider) })).status).toBe(404);
    const receipt = await fetch(url, { headers: auth(owner) });
    expect(receipt.status).toBe(200);
    expect(receipt.headers.get("cache-control")).toBe("private, no-store");
    expect(receipt.headers.get("content-disposition")).toContain("attachment;");
    await receipt.arrayBuffer();
  });
});
