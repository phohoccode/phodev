import {
  BadRequestException,
  Injectable,
  Optional,
  UnauthorizedException,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { RoleName, UserStatus } from "@prisma/client";
import * as bcrypt from "bcrypt";
import { createHash, randomBytes } from "crypto";
import { DatabaseObservabilityService } from "../common/database/database-observability.service";
import { PrismaService } from "../prisma/prisma.service";
import { UsersService } from "../users/users.service";
import { ChangePasswordDto } from "./dto/change-password.dto";
import { ForgotPasswordDto } from "./dto/forgot-password.dto";
import { LoginDto } from "./dto/login.dto";
import { RegisterDto } from "./dto/register.dto";
import { ResendVerificationEmailDto } from "./dto/resend-verification-email.dto";
import { ResetPasswordDto } from "./dto/reset-password.dto";
import { VerifyEmailDto } from "./dto/verify-email.dto";
import { JwtPayload } from "./interfaces/jwt-payload.interface";
import { MailService } from "./mail.service";
import { GoogleOAuthFlowError, GoogleOAuthStage } from "./google-oauth.error";

export const ACCOUNT_BLOCKED_MESSAGE =
  "Tài khoản của bạn đã bị khóa. Vui lòng liên hệ quản trị viên.";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly mailService: MailService,
    @Optional()
    private readonly databaseObservability?: DatabaseObservabilityService,
  ) {}

  async register(dto: RegisterDto) {
    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.usersService.createUser({
      email: dto.email,
      passwordHash,
      username: dto.username,
      fullName: dto.fullName,
      roleName: RoleName.user,
    });

    await this.createAndSendVerificationToken(user.id, user.email);

    return {
      message:
        "Đăng ký thành công. Vui lòng kiểm tra email để xác thực tài khoản.",
      user,
    };
  }

  async login(dto: LoginDto) {
    const user = await this.usersService.findByEmailWithPassword(dto.email);

    this.assertActiveUser(user);

    if (!user || user.status !== UserStatus.active || !user.passwordHash) {
      throw new UnauthorizedException("Email hoặc mật khẩu không đúng");
    }

    const passwordMatched = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );

    if (!passwordMatched) {
      throw new UnauthorizedException("Email hoặc mật khẩu không đúng");
    }

    if (!user.emailVerified) {
      throw new UnauthorizedException(
        "Tài khoản chưa xác thực email. Vui lòng kiểm tra hộp thư.",
      );
    }

    return this.issueTokens(this.toSafeUser(user));
  }

  async logout(refreshToken: string): Promise<{ message: string }> {
    const tokenHash = this.hashToken(refreshToken);

    await this.prisma.refreshToken.updateMany({
      where: {
        tokenHash,
        revokedAt: null,
      },
      data: {
        revokedAt: new Date(),
      },
    });

    return { message: "Đăng xuất thành công" };
  }

  async refresh(refreshToken: string) {
    const payload = await this.verifyRefreshToken(refreshToken);
    const tokenHash = this.hashToken(refreshToken);

    const findStoredToken = () =>
      this.prisma.refreshToken.findFirst({
        where: {
          tokenHash,
          userId: payload.sub,
          revokedAt: null,
          expiresAt: { gt: new Date() },
        },
      });
    const storedToken = this.databaseObservability
      ? await this.databaseObservability.measureOperation(
          "auth_refresh.token_lookup",
          findStoredToken,
        )
      : await findStoredToken();

    if (!storedToken) {
      throw new UnauthorizedException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    }

    const user = await this.usersService.findById(payload.sub);
    this.assertActiveUser(user);

    await this.prisma.refreshToken.update({
      where: { id: storedToken.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokens(user);
  }

  async getMe(userId: string) {
    return this.usersService.findById(userId);
  }

  async issueTokensForUserId(userId: string) {
    const user = await this.usersService.findByIdWithPassword(userId);
    this.assertActiveUser(user);
    if (!user) throw new UnauthorizedException('Không tìm thấy người dùng.');
    return this.issueTokens(this.toSafeUser(user));
  }

  async changePassword(userId: string, dto: ChangePasswordDto) {
    const user = await this.usersService.findByIdWithPassword(userId);

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException("Không tìm thấy người dùng.");
    }

    const passwordMatched = await bcrypt.compare(
      dto.currentPassword,
      user.passwordHash,
    );

    if (!passwordMatched) {
      throw new BadRequestException("Mật khẩu hiện tại không đúng.");
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.usersService.updatePassword(userId, passwordHash);
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    return { message: "Đổi mật khẩu thành công" };
  }

  async forgotPassword(dto: ForgotPasswordDto) {
    const user = await this.usersService.findByEmailWithPassword(dto.email);
    const message =
      "Nếu email tồn tại, hệ thống đã gửi hướng dẫn đặt lại mật khẩu.";

    if (!user) {
      return { message };
    }

    const resetToken = randomBytes(32).toString("hex");
    const expiresIn =
      this.configService.get<string>("PASSWORD_RESET_EXPIRES_IN") ?? "15m";

    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(resetToken),
        expiresAt: this.addDuration(expiresIn),
      },
    });

    const resetLink = `${this.frontendUrl()}/reset-password?token=${resetToken}`;
    await this.mailService.sendPasswordResetEmail({
      to: user.email,
      name: user.fullName ?? user.username ?? user.email,
      resetUrl: resetLink,
      expiresInLabel: this.humanDuration(expiresIn),
    });

    return { message };
  }

  async resetPassword(dto: ResetPasswordDto) {
    if (dto.newPassword !== dto.confirmPassword) {
      throw new BadRequestException("Mật khẩu xác nhận không khớp");
    }

    const tokenHash = this.hashToken(dto.token);
    const storedToken = await this.prisma.passwordResetToken.findFirst({
      where: {
        tokenHash,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (!storedToken) {
      throw new BadRequestException(
        "Token đặt lại mật khẩu không hợp lệ hoặc đã hết hạn",
      );
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: storedToken.userId },
        data: { passwordHash },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: storedToken.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: storedToken.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { message: "Đặt lại mật khẩu thành công" };
  }

  async verifyEmail(dto: VerifyEmailDto) {
    const tokenHash = this.hashToken(dto.token);
    const storedToken = await this.prisma.emailVerificationToken.findFirst({
      where: {
        tokenHash,
        usedAt: null,
        expiresAt: { gt: new Date() },
      },
    });

    if (!storedToken) {
      throw new BadRequestException(
        "Token xác thực email không hợp lệ hoặc đã hết hạn",
      );
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: storedToken.userId },
        data: { emailVerified: true, emailVerifiedAt: new Date() },
      }),
      this.prisma.emailVerificationToken.update({
        where: { id: storedToken.id },
        data: { usedAt: new Date() },
      }),
    ]);

    return {
      message: "Xác thực email thành công. Bạn có thể đăng nhập.",
    };
  }

  async resendVerificationEmail(dto: ResendVerificationEmailDto) {
    const message =
      "Nếu tài khoản cần xác thực, hệ thống đã gửi lại email xác thực.";
    const user = await this.usersService.findByEmailWithPassword(dto.email);

    if (!user || user.emailVerified) {
      return { message };
    }

    await this.createAndSendVerificationToken(user.id, user.email);
    return { message };
  }

  getGoogleAuthUrl() {
    const clientId = this.configService.get<string>("GOOGLE_CLIENT_ID");
    const callbackUrl = this.configService.get<string>("GOOGLE_CALLBACK_URL");

    if (!clientId || !callbackUrl) {
      throw new BadRequestException("Đăng nhập Google chưa được cấu hình.");
    }

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: callbackUrl,
      response_type: "code",
      scope: "openid email profile",
      prompt: "select_account",
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  async loginWithGoogle(code: string) {
    const profile = await this.fetchGoogleProfile(code);

    if (!profile.email) {
      throw new UnauthorizedException("Google không trả về email hợp lệ");
    }

    if (!profile.verified_email) {
      throw new UnauthorizedException("Email Google chưa được xác thực");
    }

    const existingUser = await this.runGoogleOAuthStage("user_lookup", () =>
      this.usersService.findByEmailWithPassword(profile.email),
    );

    this.assertActiveUser(existingUser);

    const user = existingUser
      ? await this.runGoogleOAuthStage("user_update", () =>
          this.prisma.user.update({
            where: { id: existingUser.id },
            data: {
              googleId: existingUser.googleId ?? profile.id,
              provider:
                existingUser.provider === "credentials"
                  ? "credentials"
                  : "google",
              avatarUrl: existingUser.avatarUrl ?? profile.picture,
              fullName: existingUser.fullName ?? profile.name,
              emailVerified: true,
              emailVerifiedAt: existingUser.emailVerifiedAt ?? new Date(),
            },
            include: {
              role: { select: { id: true, name: true } },
              sellerProfile: { select: { id: true } },
            },
          }),
        )
      : await this.runGoogleOAuthStage("user_create", () =>
          this.usersService.createUser({
            email: profile.email,
            fullName: profile.name,
            avatarUrl: profile.picture,
            passwordHash: null,
            provider: "google",
            googleId: profile.id,
            emailVerified: true,
            emailVerifiedAt: new Date(),
            roleName: RoleName.user,
          }),
        );

    return this.runGoogleOAuthStage("token_issue", () =>
      this.issueTokens(this.toSafeUser(user)),
    );
  }

  private async issueTokens(user: {
    id: string;
    email: string;
    status?: UserStatus;
    role: { name: RoleName };
  }) {
    this.assertActiveUser(user);

    const payload: JwtPayload = {
      sub: user.id,
      email: user.email,
      role: user.role.name,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret:
        this.configService.get<string>("JWT_ACCESS_SECRET") ??
        "change-me-access",
      expiresIn:
        this.configService.get<string>("JWT_ACCESS_EXPIRES_IN") ?? "15m",
    });

    const refreshExpiresIn =
      this.configService.get<string>("JWT_REFRESH_EXPIRES_IN") ?? "7d";
    const refreshToken = await this.jwtService.signAsync(payload, {
      secret:
        this.configService.get<string>("JWT_REFRESH_SECRET") ??
        "change-me-refresh",
      expiresIn: refreshExpiresIn,
    });

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(refreshToken),
        expiresAt: this.addDuration(refreshExpiresIn),
      },
    });

    return {
      accessToken,
      refreshToken,
      user,
    };
  }

  private async verifyRefreshToken(refreshToken: string): Promise<JwtPayload> {
    try {
      return await this.jwtService.verifyAsync<JwtPayload>(refreshToken, {
        secret:
          this.configService.get<string>("JWT_REFRESH_SECRET") ??
          "change-me-refresh",
      });
    } catch {
      throw new UnauthorizedException("Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.");
    }
  }

  private hashToken(token: string): string {
    return createHash("sha256").update(token).digest("hex");
  }

  private assertActiveUser(user?: { status?: UserStatus | null } | null) {
    if (user?.status === UserStatus.blocked) {
      throw new UnauthorizedException(ACCOUNT_BLOCKED_MESSAGE);
    }
  }

  private async createAndSendVerificationToken(userId: string, email: string) {
    await this.prisma.emailVerificationToken.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: new Date() },
    });

    const token = randomBytes(32).toString("hex");
    const expiresIn =
      this.configService.get<string>("EMAIL_VERIFICATION_EXPIRES_IN") ?? "24h";

    await this.prisma.emailVerificationToken.create({
      data: {
        userId,
        tokenHash: this.hashToken(token),
        expiresAt: this.addDuration(expiresIn),
      },
    });

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { fullName: true, username: true },
    });

    await this.mailService.sendVerificationEmail({
      to: email,
      name: user?.fullName ?? user?.username ?? email,
      verifyUrl: `${this.frontendUrl()}/verify-email?token=${token}`,
      expiresInLabel: this.humanDuration(expiresIn),
    });
  }

  private frontendUrl() {
    const configured = this.configService.get<string>("FRONTEND_URL")?.trim();
    if (configured) return configured.replace(/\/+$/, "");
    return this.configService.get<string>("NODE_ENV") === "production"
      ? "https://phodev.xyz"
      : "http://localhost:3000";
  }

  private humanDuration(value: string) {
    const match = /^(\d+)([smhd])?$/.exec(value);
    if (!match) return "một thời gian ngắn";
    const amount = Number(match[1]);
    const unit = match[2] ?? "s";
    const labels: Record<string, string> = {
      s: "giây",
      m: "phút",
      h: "giờ",
      d: "ngày",
    };
    return `${amount} ${labels[unit]}`;
  }

  private async fetchGoogleProfile(code: string): Promise<{
    id: string;
    email: string;
    verified_email: boolean;
    name?: string;
    picture?: string;
  }> {
    const clientId = this.configService.get<string>("GOOGLE_CLIENT_ID");
    const clientSecret = this.configService.get<string>("GOOGLE_CLIENT_SECRET");
    const callbackUrl = this.configService.get<string>("GOOGLE_CALLBACK_URL");

    if (!clientId || !clientSecret || !callbackUrl) {
      throw new BadRequestException("Đăng nhập Google chưa được cấu hình.");
    }

    let tokenResponse: Response;
    try {
      tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: callbackUrl,
          grant_type: "authorization_code",
        }),
      });
    } catch (error) {
      throw new GoogleOAuthFlowError(
        "token_exchange",
        "Google token endpoint request failed",
        {
          networkCode: this.errorCode(error),
          cause: error,
        },
      );
    }

    if (!tokenResponse.ok) {
      throw new GoogleOAuthFlowError(
        "token_exchange",
        "Google token endpoint rejected the request",
        {
          providerStatus: tokenResponse.status,
          providerCode: await this.googleErrorCode(tokenResponse),
        },
      );
    }

    const tokenData = (await tokenResponse.json()) as { access_token?: string };

    if (!tokenData.access_token) {
      throw new UnauthorizedException("Google không trả về access token");
    }

    let profileResponse: Response;
    try {
      profileResponse = await fetch(
        "https://www.googleapis.com/oauth2/v2/userinfo",
        { headers: { Authorization: `Bearer ${tokenData.access_token}` } },
      );
    } catch (error) {
      throw new GoogleOAuthFlowError(
        "userinfo",
        "Google userinfo endpoint request failed",
        {
          networkCode: this.errorCode(error),
          cause: error,
        },
      );
    }

    if (!profileResponse.ok) {
      throw new GoogleOAuthFlowError(
        "userinfo",
        "Google userinfo endpoint rejected the request",
        {
          providerStatus: profileResponse.status,
          providerCode: await this.googleErrorCode(profileResponse),
        },
      );
    }

    return profileResponse.json() as Promise<{
      id: string;
      email: string;
      verified_email: boolean;
      name?: string;
      picture?: string;
    }>;
  }

  private async runGoogleOAuthStage<T>(
    stage: GoogleOAuthStage,
    operation: () => Promise<T>,
  ): Promise<T> {
    try {
      return await operation();
    } catch (error) {
      if (error instanceof GoogleOAuthFlowError) throw error;
      throw new GoogleOAuthFlowError(stage, `Google login failed at ${stage}`, {
        cause: error,
      });
    }
  }

  private async googleErrorCode(response: Response) {
    const payload = (await response.json().catch(() => null)) as {
      error?: unknown;
    } | null;
    const code = payload?.error;
    return typeof code === "string" && /^[a-z0-9._-]{1,100}$/i.test(code)
      ? code
      : undefined;
  }

  private errorCode(error: unknown) {
    if (!error || typeof error !== "object") return undefined;
    const directCode = "code" in error ? error.code : undefined;
    if (typeof directCode === "string") return directCode;
    const cause = "cause" in error ? error.cause : undefined;
    if (!cause || typeof cause !== "object" || !("code" in cause)) {
      return undefined;
    }
    return typeof cause.code === "string" ? cause.code : undefined;
  }

  private addDuration(value: string): Date {
    const match = /^(\d+)([smhd])?$/.exec(value);

    if (!match) {
      return new Date(Date.now() + 15 * 60 * 1000);
    }

    const amount = Number(match[1]);
    const unit = match[2] ?? "s";
    const multipliers: Record<string, number> = {
      s: 1000,
      m: 60 * 1000,
      h: 60 * 60 * 1000,
      d: 24 * 60 * 60 * 1000,
    };

    return new Date(Date.now() + amount * multipliers[unit]);
  }

  private toSafeUser(user: {
    id: string;
    email: string;
    username: string | null;
    fullName: string | null;
    avatarUrl: string | null;
    phone: string | null;
    provider?: string;
    googleId?: string | null;
    emailVerified?: boolean;
    emailVerifiedAt?: Date | null;
    status: UserStatus;
    role: { id: string; name: RoleName };
    sellerProfile?: { id: string } | null;
    hasSellerProfile?: boolean;
    sellerProfileId?: string | null;
    createdAt: Date;
    updatedAt: Date;
  }) {
    const sellerProfileId =
      user.sellerProfileId ?? user.sellerProfile?.id ?? null;

    return {
      id: user.id,
      email: user.email,
      username: user.username,
      fullName: user.fullName,
      avatarUrl: user.avatarUrl,
      phone: user.phone,
      provider: user.provider,
      googleId: user.googleId,
      emailVerified: user.emailVerified,
      emailVerifiedAt: user.emailVerifiedAt,
      status: user.status,
      role: user.role,
      hasSellerProfile: user.hasSellerProfile ?? Boolean(sellerProfileId),
      sellerProfileId,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
