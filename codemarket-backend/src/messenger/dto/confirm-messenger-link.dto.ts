import { IsString, Length } from "class-validator";

export class ConfirmMessengerLinkDto {
  @IsString()
  @Length(40, 200)
  token!: string;
}
