import { Body, Controller, Get, Post, Query } from "@nestjs/common";
import { ApiTags } from "@nestjs/swagger";
import {
  ShopFollowUnsubscribeDto,
  ShopFollowUnsubscribeQueryDto,
} from "./dto/shop-follow-unsubscribe.dto";
import { ShopFollowEmailUnsubscribeService } from "./shop-follow-email-unsubscribe.service";

@ApiTags("Shop Follow Email")
@Controller("shop-follow-email")
export class ShopFollowEmailController {
  constructor(
    private readonly unsubscribeService: ShopFollowEmailUnsubscribeService,
  ) {}

  @Get("unsubscribe")
  preview(@Query() query: ShopFollowUnsubscribeQueryDto) {
    return this.unsubscribeService.preview(query.token);
  }

  @Post("unsubscribe")
  unsubscribe(@Body() dto: ShopFollowUnsubscribeDto) {
    return this.unsubscribeService.unsubscribe(dto.token);
  }
}
