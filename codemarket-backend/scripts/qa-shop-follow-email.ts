import "dotenv/config";
import { randomUUID } from "node:crypto";
import { ConfigService } from "@nestjs/config";
import { PrismaClient, SellerStatus, UserStatus } from "@prisma/client";
import { MailService } from "../src/auth/mail.service";
import { productPublicWhere } from "../src/notifications/shop-activity-event.service";
import { ShopFollowEmailUnsubscribeService } from "../src/notifications/shop-follow-email-unsubscribe.service";

async function main() {
  const environment = (process.env.NODE_ENV ?? "development").toLowerCase();
  if (
    environment === "production" &&
    process.env.EMAIL_QA_ALLOW_PRODUCTION !== "true"
  ) {
    throw new Error(
      "Refusing production send. Set EMAIL_QA_ALLOW_PRODUCTION=true explicitly to authorize one QA email.",
    );
  }

  const recipient = process.env.EMAIL_QA_RECIPIENT?.trim();
  if (!recipient || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) {
    throw new Error("EMAIL_QA_RECIPIENT must contain one valid test mailbox.");
  }

  const config = new ConfigService(process.env);
  const mail = new MailService(config);
  if (!mail.isConfigured()) throw new Error("SMTP is not fully configured.");

  const prisma = new PrismaClient();
  try {
    const user = await prisma.user.findUnique({
      where: { email: recipient },
      select: {
        id: true,
        fullName: true,
        username: true,
        emailVerified: true,
        status: true,
        deletedAt: true,
      },
    });
    if (
      !user ||
      !user.emailVerified ||
      user.status !== UserStatus.active ||
      user.deletedAt
    ) {
      throw new Error(
        "EMAIL_QA_RECIPIENT must belong to an active, verified local user.",
      );
    }

    const follow = await prisma.shopFollow.findFirst({
      where: {
        followerId: user.id,
        emailEnabled: true,
        seller: { status: SellerStatus.approved, deletedAt: null },
      },
      orderBy: { createdAt: "desc" },
      select: {
        sellerId: true,
        seller: { select: { shopName: true, slug: true } },
      },
    });
    if (!follow) {
      throw new Error(
        "The QA user must follow at least one approved shop with email enabled.",
      );
    }

    const now = new Date();
    const [products, vouchers] = await Promise.all([
      prisma.product.findMany({
        where: { ...productPublicWhere(), sellerId: follow.sellerId },
        orderBy: { updatedAt: "desc" },
        take: 2,
        select: { title: true, slug: true },
      }),
      prisma.coupon.findMany({
        where: {
          product: { ...productPublicWhere(), sellerId: follow.sellerId },
          deletedAt: null,
          isActive: true,
          isPublic: true,
          AND: [
            { OR: [{ startsAt: null }, { startsAt: { lte: now } }] },
            { OR: [{ endsAt: null }, { endsAt: { gt: now } }] },
          ],
        },
        orderBy: { updatedAt: "desc" },
        take: 2,
        select: {
          code: true,
          name: true,
          product: { select: { slug: true } },
        },
      }),
    ]);
    const items = [
      ...products.map((product) => ({
        type: "SHOP_NEW_PRODUCT" as const,
        title: product.title,
        href: `/products/${product.slug}`,
      })),
      ...vouchers.flatMap((voucher) =>
        voucher.product
          ? [
              {
                type: "SHOP_NEW_VOUCHER" as const,
                title: voucher.name?.trim() || voucher.code,
                href: `/products/${voucher.product.slug}`,
              },
            ]
          : [],
      ),
    ];
    if (!items.length) {
      throw new Error("The selected followed shop has no valid QA content.");
    }

    const unsubscribe = new ShopFollowEmailUnsubscribeService(
      prisma as never,
      config,
    );
    const messageId = `<shop-follow-qa.${randomUUID()}@${messageIdDomain(config)}>`;
    const result = await mail.sendShopFollowDigestEmail(
      {
        to: recipient,
        name: user.fullName ?? user.username,
        shopName: follow.seller.shopName,
        sellerSlug: follow.seller.slug,
        items,
        totalCount: items.length,
        unsubscribeToken: unsubscribe.createToken(user.id, follow.sellerId),
        subjectPrefix: environment === "production" ? "[QA]" : "[QA STAGING]",
      },
      { messageId },
    );

    process.stdout.write(
      `${JSON.stringify({
        smtpAccepted: result.acceptedCount,
        smtpRejected: result.rejectedCount,
        messageId: result.messageId ?? messageId,
        environment,
      })}\n`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

function messageIdDomain(config: ConfigService) {
  const configured = config
    .get<string>("MAIL_MESSAGE_ID_DOMAIN")
    ?.trim()
    .toLowerCase();
  if (configured && /^[a-z0-9.-]+$/.test(configured)) return configured;
  try {
    return new URL(config.get<string>("FRONTEND_URL") ?? "https://phodev.store")
      .hostname;
  } catch {
    return "phodev.store";
  }
}

void main().catch((error) => {
  process.stderr.write(
    `Shop Follow email QA failed: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});
