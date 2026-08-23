import { CanActivate, ExecutionContext, Injectable } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { AuthenticatedUser } from "../auth/interfaces/jwt-payload.interface";
import { ALLOW_UNAPPROVED_SELLER_KEY } from "./seller-approval.decorator";
import { SellerApprovalService } from "./seller-approval.service";

@Injectable()
export class SellerApprovalGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sellerApprovalService: SellerApprovalService,
  ) {}

  async canActivate(context: ExecutionContext) {
    const allowUnapproved = this.reflector.getAllAndOverride<boolean>(
      ALLOW_UNAPPROVED_SELLER_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (allowUnapproved) return true;

    const request = context.switchToHttp().getRequest<{
      user?: AuthenticatedUser;
    }>();
    if (!request.user) return false;

    await this.sellerApprovalService.assertApproved(
      request.user.id,
      request.user.role,
    );
    return true;
  }
}
