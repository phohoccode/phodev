import { ConfigService } from "@nestjs/config";
import {
  Controller,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Post,
  ServiceUnavailableException,
} from "@nestjs/common";
import { ApiExcludeEndpoint, ApiOperation } from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import { AllowDuringMaintenance } from "../maintenance/allow-during-maintenance.decorator";
import { AuthService } from "./auth.service";
import { UsersService } from "../users/users.service";

@Controller("auth")
export class DevAuthController {
  constructor(
    private readonly configService: ConfigService,
    private readonly authService: AuthService,
    private readonly usersService: UsersService,
  ) {}

  @Post("dev-login")
  @AllowDuringMaintenance()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @HttpCode(HttpStatus.OK)
  @ApiExcludeEndpoint()
  @ApiOperation({ summary: "Development-only simulator authentication" })
  async login() {
    if (this.configService.get<string>("NODE_ENV") !== "development") {
      throw new NotFoundException();
    }
    const email = this.configService.get<string>("DEV_AUTH_USER_EMAIL")?.trim();
    if (!email)
      throw new ServiceUnavailableException(
        "Development auth is not configured.",
      );

    const user = await this.usersService.findByEmailWithPassword(email);
    if (!user)
      throw new ServiceUnavailableException(
        "Development auth user is not available.",
      );

    const auth = await this.authService.issueTokensForUserId(user.id);
    return {
      accessToken: auth.accessToken,
      refreshToken: auth.refreshToken,
      user: auth.user,
    };
  }
}
