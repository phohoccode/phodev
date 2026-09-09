import { IsBoolean } from "class-validator";

export class UpdateShopFollowEmailDto {
  @IsBoolean()
  emailEnabled!: boolean;
}
