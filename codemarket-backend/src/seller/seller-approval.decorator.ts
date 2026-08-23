import { SetMetadata } from "@nestjs/common";

export const ALLOW_UNAPPROVED_SELLER_KEY = "allowUnapprovedSeller";

export const AllowUnapprovedSeller = () =>
  SetMetadata(ALLOW_UNAPPROVED_SELLER_KEY, true);
