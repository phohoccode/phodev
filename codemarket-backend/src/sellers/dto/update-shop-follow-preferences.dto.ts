import { IsBoolean, IsOptional } from "class-validator";

export class UpdateShopFollowPreferencesDto {
  @IsOptional()
  @IsBoolean()
  notifyNewProducts?: boolean;

  @IsOptional()
  @IsBoolean()
  notifyVouchers?: boolean;

  @IsOptional()
  @IsBoolean()
  emailEnabled?: boolean;
}
