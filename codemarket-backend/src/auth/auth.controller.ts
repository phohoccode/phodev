import {
  Body,
  Controller,
  Get,
  HttpException,
  HttpCode,
  HttpStatus,
  Logger,
  Patch,
  Post,
  Req,
  Res,
  UseGuards,
} from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from "@nestjs/swagger";
import { Throttle } from "@nestjs/throttler";
import type { Request, Response } from "express";
import { ConfigService } from "@nestjs/config";
import { CurrentUser } from "../common/decorators/current-user.decorator";
import { JwtAuthGuard } from "../common/guards/jwt-auth.guard";
import { AllowDuringMaintenance } from "../maintenance/allow-during-maintenance.decorator";
import { AllowDuringReadOnly } from "../maintenance/allow-during-read-only.decorator";
import { AuthResponseDto, MessageResponseDto } from "./dto/auth-response.dto";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { LoginDto } from "./dto/login.dto";
import { RefreshTokenDto } from "./dto/refresh-token.dto";
import { RegisterDto } from "./dto/register.dto";
import { ResendVerificationEmailDto } from "./dto/resend-verification-email.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { VerifyEmailDto } from "./dto/verify-email.dto";
import { ZaloMiniAppLinkDto } from './dto/zalo-miniapp-link.dto';
import { ZaloMiniAppLoginDto } from './dto/zalo-miniapp-login.dto';
import { ZaloMiniAppRefreshDto } from './dto/zalo-miniapp-refresh.dto';
import { ACCOUNT_BLOCKED_MESSAGE, AuthService } from "./auth.service";
import { GoogleOAuthFlowError } from "./google-oauth.error";
import { ZaloAuthService } from './providers/zalo/zalo-auth.service';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
  clearAuthCookie,
  setAuthCookie,
} from "./auth-cookie.helper";

@ApiTags("Auth")
@Controller("auth")
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly authService: AuthService,
    private readonly configService: ConfigService,
    private readonly zaloAuthService: ZaloAuthService,
  ) {}

  @Post("register")
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @ApiOperation({ summary: "Register user account" })
  @ApiCreatedResponse({ type: MessageResponseDto })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Post("login")
  @AllowDuringMaintenance()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Login and receive access/refresh tokens" })
  @ApiOkResponse({ type: AuthResponseDto })
  async login(
    @Body() dto: LoginDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const auth = await this.authService.login(dto);
    this.setAuthCookies(response, auth.accessToken, auth.refreshToken);
    return { user: auth.user };
  }

  @Post("logout")
  @AllowDuringMaintenance()
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Logout and revoke refresh token" })
  @ApiOkResponse({ type: MessageResponseDto })
  async logout(
    @Body() dto: Partial<RefreshTokenDto>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken =
      dto.refreshToken ?? this.readCookie(request, "refresh_token");
    const result = refreshToken
      ? await this.authService.logout(refreshToken)
      : { message: "Đăng xuất thành công" };
    this.clearAuthCookies(response);
    return result;
  }

  @Post("refresh")
  @AllowDuringMaintenance()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Rotate refresh token and issue new tokens" })
  @ApiOkResponse({ type: AuthResponseDto })
  async refresh(
    @Body() dto: Partial<RefreshTokenDto>,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    const refreshToken =
      dto.refreshToken ?? this.readCookie(request, "refresh_token");
    const auth = await this.authService.refresh(refreshToken ?? "");
    this.setAuthCookies(response, auth.accessToken, auth.refreshToken);
    return { user: auth.user };
  }

  @Get("me")
  @AllowDuringMaintenance()
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Get current authenticated user" })
  getMe(@CurrentUser("id") userId: string) {
    return this.authService.getMe(userId);
  }

  @Post('zalo/miniapp')
  @AllowDuringMaintenance()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Authenticate a Zalo Mini App access token' })
  async loginWithZaloMiniApp(@Body() dto: ZaloMiniAppLoginDto) {
    const auth = await this.zaloAuthService.login(dto.accessToken);
    return { accessToken: auth.accessToken, refreshToken: auth.refreshToken, user: auth.user };
  }

  @Post('zalo/link')
  @AllowDuringMaintenance()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Link a verified Zalo identity to a CodeMarket account' })
  async linkZaloMiniApp(@Body() dto: ZaloMiniAppLinkDto) {
    const auth = await this.zaloAuthService.link(dto);
    return { accessToken: auth.accessToken, refreshToken: auth.refreshToken, user: auth.user };
  }

  @Post('zalo/refresh')
  @AllowDuringMaintenance()
  @Throttle({ default: { ttl: 60000, limit: 10 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate a CodeMarket refresh token for Mini App clients' })
  async refreshZaloMiniApp(@Body() dto: ZaloMiniAppRefreshDto) {
    const auth = await this.authService.refresh(dto.refreshToken);
    return { accessToken: auth.accessToken, refreshToken: auth.refreshToken, user: auth.user };
  }

  @Post('zalo/logout')
  @AllowDuringMaintenance()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Revoke a Mini App refresh token' })
  async logoutZaloMiniApp(@Body() dto: ZaloMiniAppRefreshDto) {
    return this.authService.logout(dto.refreshToken);
  }

  @Patch("change-password")
  @UseGuards(JwtAuthGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: "Change current user password" })
  @ApiOkResponse({ type: MessageResponseDto })
  changePassword(
    @CurrentUser("id") userId: string,
    @Body() dto: ChangePasswordDto,
  ) {
    return this.authService.changePassword(userId, dto);
  }

  @Post("forgot-password")
  @AllowDuringReadOnly()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Send password reset instructions" })
  @ApiOkResponse({ type: MessageResponseDto })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.authService.forgotPassword(dto);
  }

  @Post("reset-password")
  @AllowDuringReadOnly()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Reset password using reset token" })
  @ApiOkResponse({ type: MessageResponseDto })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.authService.resetPassword(dto);
  }

  @Post("verify-email")
  @AllowDuringReadOnly()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Verify email by token" })
  @ApiOkResponse({ type: MessageResponseDto })
  verifyEmail(@Body() dto: VerifyEmailDto) {
    return this.authService.verifyEmail(dto);
  }

  @Post("resend-verification-email")
  @AllowDuringReadOnly()
  @Throttle({ default: { ttl: 60000, limit: 5 } })
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "Resend verification email" })
  @ApiOkResponse({ type: MessageResponseDto })
  resendVerificationEmail(@Body() dto: ResendVerificationEmailDto) {
    return this.authService.resendVerificationEmail(dto);
  }

  @Get("google")
  @AllowDuringMaintenance()
  @ApiOperation({ summary: "Redirect to Google login" })
  google(@Res() response: Response) {
    response.redirect(this.authService.getGoogleAuthUrl());
  }

  @Get("google/callback")
  @AllowDuringMaintenance()
  @ApiOperation({ summary: "Handle Google login callback" })
  async googleCallback(@Req() request: Request, @Res() response: Response) {
    const code = String(request.query.code ?? "");

    if (!code) {
      return response.redirect(`${this.frontendUrl()}/login?google=failed`);
    }

    try {
      const auth = await this.authService.loginWithGoogle(code);
      this.setAuthCookies(response, auth.accessToken, auth.refreshToken);
      this.logger.log(
        JSON.stringify({
          event: "google_oauth_callback_succeeded",
          requestId: this.requestId(request),
        }),
      );
      return response.redirect(
        `${this.frontendUrl()}/auth/callback?success=true`,
      );
    } catch (error) {
      if (this.isAccountBlockedError(error)) {
        this.logger.warn(
          JSON.stringify(
            this.googleOAuthFailureLog(error, request, "account_blocked"),
          ),
        );
        this.clearAuthCookies(response);
        return response.redirect(
          `${this.frontendUrl()}/login?error=account_blocked`,
        );
      }
      this.logger.error(
        JSON.stringify(this.googleOAuthFailureLog(error, request)),
      );
      return response.redirect(`${this.frontendUrl()}/login?google=failed`);
    }
  }

  private googleOAuthFailureLog(
    error: unknown,
    request: Request,
    outcome = "failed",
  ) {
    const flowError = error instanceof GoogleOAuthFlowError ? error : undefined;
    const rootError = flowError?.originalError ?? error;
    return {
      event: "google_oauth_callback_failed",
      requestId: this.requestId(request),
      outcome,
      stage: flowError?.stage ?? "unknown",
      errorType: this.errorType(rootError),
      errorMessage: this.safeErrorMessage(rootError),
      status: flowError?.providerStatus ?? this.errorStatus(rootError),
      responseCode:
        flowError?.providerCode ??
        flowError?.networkCode ??
        this.errorCode(rootError),
    };
  }

  private requestId(request: Request) {
    const value =
      (request as Request & { id?: string }).id ??
      request.header("x-request-id");
    return value && value.length <= 128 && /^[a-z0-9._:-]+$/i.test(value)
      ? value
      : undefined;
  }

  private errorType(error: unknown) {
    if (error instanceof Error) return error.name;
    return error === null ? "null" : typeof error;
  }

  private errorStatus(error: unknown) {
    if (error instanceof HttpException) return error.getStatus();
    if (!error || typeof error !== "object" || !("status" in error)) {
      return undefined;
    }
    return typeof error.status === "number" ? error.status : undefined;
  }

  private errorCode(error: unknown) {
    if (!error || typeof error !== "object" || !("code" in error)) {
      return undefined;
    }
    const code = error.code;
    return typeof code === "string" || typeof code === "number"
      ? String(code).slice(0, 100)
      : undefined;
  }

  private safeErrorMessage(error: unknown) {
    const rawMessage =
      error instanceof Error
        ? error.message
        : error && typeof error === "object" && "message" in error
          ? String(error.message)
          : "Unknown error";
    return rawMessage
      .replace(
        /([?&](?:code|client_secret|access_token|refresh_token|id_token)=)[^&\s]+/gi,
        "$1[REDACTED]",
      )
      .replace(
        /((?:code|client_secret|access_token|refresh_token|id_token)\s*[=:]\s*)(?:"[^"]*"|'[^']*'|[^\s&,]+)/gi,
        "$1[REDACTED]",
      )
      .replace(/Bearer\s+[^\s,]+/gi, "Bearer [REDACTED]")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 500);
  }

  private isAccountBlockedError(error: unknown) {
    if (error instanceof Error && error.message === ACCOUNT_BLOCKED_MESSAGE) {
      return true;
    }

    if (
      error &&
      typeof error === "object" &&
      "getResponse" in error &&
      typeof error.getResponse === "function"
    ) {
      const response = error.getResponse() as string | { message?: unknown };
      if (typeof response === "string") return response === ACCOUNT_BLOCKED_MESSAGE;
      return response.message === ACCOUNT_BLOCKED_MESSAGE;
    }

    return false;
  }

  private setAuthCookies(
    response: Response,
    accessToken: string,
    refreshToken: string,
  ) {
    setAuthCookie(
      response,
      this.configService,
      ACCESS_TOKEN_COOKIE,
      accessToken,
      this.cookieMaxAge("JWT_ACCESS_EXPIRES_IN", 15 * 60 * 1000),
    );
    setAuthCookie(
      response,
      this.configService,
      REFRESH_TOKEN_COOKIE,
      refreshToken,
      this.cookieMaxAge("JWT_REFRESH_EXPIRES_IN", 7 * 24 * 60 * 60 * 1000),
    );
  }

  private clearAuthCookies(response: Response) {
    clearAuthCookie(response, this.configService, ACCESS_TOKEN_COOKIE);
    clearAuthCookie(response, this.configService, REFRESH_TOKEN_COOKIE);
  }

  private readCookie(request: Request, name: string) {
    const parsedCookie = (request as Request & { cookies?: Record<string, string> })
      .cookies?.[name];
    if (parsedCookie) return parsedCookie;

    const cookieHeader = request.headers.cookie;
    if (!cookieHeader) return undefined;
    const cookies = Object.fromEntries(
      cookieHeader.split(";").map((cookie) => {
        const [key, ...value] = cookie.trim().split("=");
        return [key, decodeURIComponent(value.join("="))];
      }),
    );
    return cookies[name];
  }

  private cookieMaxAge(key: string, fallback: number) {
    const value = this.configService.get<string>(key);
    const match = value ? /^(\d+)([smhd])?$/.exec(value) : null;
    if (!match) return fallback;
    const amount = Number(match[1]);
    const unit = match[2] ?? "s";
    const multipliers: Record<string, number> = {
      s: 1000,
      m: 60000,
      h: 3600000,
      d: 86400000,
    };
    return amount * multipliers[unit];
  }

  private frontendUrl() {
    const configured = this.configService.get<string>("FRONTEND_URL")?.trim();
    if (configured) return configured.replace(/\/+$/, "");
    return this.configService.get<string>("NODE_ENV") === "production"
      ? "https://phodev.xyz"
      : "http://localhost:3000";
  }
}
