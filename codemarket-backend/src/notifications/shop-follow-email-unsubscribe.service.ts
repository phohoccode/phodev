import { createHmac, timingSafeEqual } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { PrismaService } from "../prisma/prisma.service";

const PURPOSE = "SHOP_FOLLOW_EMAIL_UNSUBSCRIBE";
const DEFAULT_EXPIRY_DAYS = 180;

type UnsubscribePayload = {
  v: 1;
  purpose: typeof PURPOSE;
  sub: string;
  sellerId: string;
  exp: number;
};

@Injectable()
export class ShopFollowEmailUnsubscribeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  createToken(userId: string, sellerId: string) {
    const payload: UnsubscribePayload = {
      v: 1,
      purpose: PURPOSE,
      sub: userId,
      sellerId,
      exp: Math.floor(Date.now() / 1000) + this.expiryDays() * 24 * 60 * 60,
    };
    const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
    return `${encoded}.${this.signature(encoded)}`;
  }

  async preview(token: string) {
    const payload = this.verify(token);
    if (!payload) return { valid: false as const };

    const follow = await this.prisma.shopFollow.findUnique({
      where: {
        followerId_sellerId: {
          followerId: payload.sub,
          sellerId: payload.sellerId,
        },
      },
      select: {
        emailEnabled: true,
        seller: { select: { shopName: true } },
      },
    });
    if (!follow) return { valid: false as const };
    return {
      valid: true as const,
      shopName: follow.seller.shopName,
      emailEnabled: follow.emailEnabled,
    };
  }

  async unsubscribe(token: string) {
    const payload = this.verify(token);
    if (!payload) return { success: false as const, code: "TOKEN_INVALID" };

    const follow = await this.prisma.shopFollow.findUnique({
      where: {
        followerId_sellerId: {
          followerId: payload.sub,
          sellerId: payload.sellerId,
        },
      },
      select: { seller: { select: { shopName: true } } },
    });
    if (!follow) return { success: false as const, code: "TOKEN_INVALID" };

    await this.prisma.shopFollow.updateMany({
      where: { followerId: payload.sub, sellerId: payload.sellerId },
      data: { emailEnabled: false },
    });
    return {
      success: true as const,
      shopName: follow.seller.shopName,
      message: "Email từ gian hàng này đã được tắt.",
    };
  }

  private verify(token: string): UnsubscribePayload | null {
    try {
      const [encoded, signature, extra] = token.split(".");
      if (!encoded || !signature || extra) return null;
      const expected = Buffer.from(this.signature(encoded));
      const received = Buffer.from(signature);
      if (
        expected.length !== received.length ||
        !timingSafeEqual(expected, received)
      ) {
        return null;
      }
      const payload = JSON.parse(
        Buffer.from(encoded, "base64url").toString("utf8"),
      ) as Partial<UnsubscribePayload>;
      if (
        payload.v !== 1 ||
        payload.purpose !== PURPOSE ||
        typeof payload.sub !== "string" ||
        typeof payload.sellerId !== "string" ||
        typeof payload.exp !== "number" ||
        payload.exp < Math.floor(Date.now() / 1000)
      ) {
        return null;
      }
      return payload as UnsubscribePayload;
    } catch {
      return null;
    }
  }

  private signature(encoded: string) {
    return createHmac("sha256", this.secret())
      .update(encoded)
      .digest("base64url");
  }

  private secret() {
    const value =
      this.config.get<string>("SHOP_FOLLOW_UNSUBSCRIBE_SECRET")?.trim() ||
      this.config.get<string>("JWT_ACCESS_SECRET")?.trim();
    if (!value) throw new Error("Shop follow unsubscribe secret is missing");
    return value;
  }

  private expiryDays() {
    const value = Number(
      this.config.get<string>("SHOP_FOLLOW_UNSUBSCRIBE_EXPIRY_DAYS"),
    );
    return Number.isSafeInteger(value) && value >= 30 && value <= 730
      ? value
      : DEFAULT_EXPIRY_DAYS;
  }
}
