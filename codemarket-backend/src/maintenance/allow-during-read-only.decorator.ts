import { SetMetadata } from "@nestjs/common";

export const ALLOW_DURING_READ_ONLY_KEY = "allowDuringReadOnly";

export const AllowDuringReadOnly = () =>
  SetMetadata(ALLOW_DURING_READ_ONLY_KEY, true);
