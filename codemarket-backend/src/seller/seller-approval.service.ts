import { ForbiddenException, Injectable } from "@nestjs/common";
import { RoleName, SellerStatus } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";
import {
  SELLER_APPROVAL_MESSAGES,
  SELLER_PROFILE_REQUIRED_MESSAGE,
} from "./seller-approval.constants";

@Injectable()
export class SellerApprovalService {
  constructor(private readonly prisma: PrismaService) {}

  async assertApproved(userId: string, role?: RoleName | string) {
    if (role === RoleName.admin) return;

    const seller = await this.prisma.sellerProfile.findUnique({
      where: { userId },
      select: { status: true },
    });

    if (!seller) {
      throw new ForbiddenException(SELLER_PROFILE_REQUIRED_MESSAGE);
    }

    if (seller.status !== SellerStatus.approved) {
      throw new ForbiddenException(SELLER_APPROVAL_MESSAGES[seller.status]);
    }
  }
}
