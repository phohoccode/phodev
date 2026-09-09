import { IsString, Length } from "class-validator";

export class ShopFollowUnsubscribeQueryDto {
  @IsString()
  @Length(20, 2048)
  token!: string;
}

export class ShopFollowUnsubscribeDto {
  @IsString()
  @Length(20, 2048)
  token!: string;
}
