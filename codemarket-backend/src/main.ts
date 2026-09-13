import { Logger, ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { createHash } from "crypto";
import type { Request, Response, NextFunction } from "express";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { HttpExceptionFilter } from "./common/filters/http-exception.filter";

const DEFAULT_ALLOWED_ORIGINS = [
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "https://phodev.xyz",
  "https://www.phodev.xyz",
];
const ZALO_MINI_APP_ORIGIN = "https://h5.zdn.vn";

function logOpenAiKeyDiagnostic() {
  const raw = process.env.OPENAI_API_KEY ?? "";
  const trimmed = raw.trim();
  const fingerprint = trimmed
    ? createHash("sha256").update(trimmed).digest("hex").slice(0, 12)
    : null;

  new Logger("Bootstrap").log({
    event: "openai_key_diagnostic",
    configured: trimmed.length > 0,
    trimmedLength: trimmed.length,
    hasLeadingWhitespace: raw !== raw.trimStart(),
    hasTrailingWhitespace: raw !== raw.trimEnd(),
    hasWrappingQuotes:
      (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")),
    fingerprint,
  });
}

function parseOriginList(value?: string) {
  return (value ?? "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/+$/, ""))
    .filter(Boolean);
}

function parseCookies(
  request: Request,
  _response: Response,
  next: NextFunction,
) {
  const cookieHeader = request.headers.cookie;
  (request as Request & { cookies?: Record<string, string> }).cookies = {};
  if (cookieHeader) {
    (request as Request & { cookies: Record<string, string> }).cookies =
      Object.fromEntries(
        cookieHeader.split(";").map((cookie) => {
          const [key, ...value] = cookie.trim().split("=");
          return [key, decodeURIComponent(value.join("="))];
        }),
      );
  }
  next();
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true,
  });
  logOpenAiKeyDiagnostic();
  const configService = app.get(ConfigService);
  const configuredOrigins = [
    ...parseOriginList(configService.get<string>("ALLOWED_ORIGINS")),
    ...parseOriginList(configService.get<string>("CORS_ORIGIN")),
    ...parseOriginList(configService.get<string>("FRONTEND_URL")),
    ZALO_MINI_APP_ORIGIN,
  ];
  const allowedOrigins =
    configuredOrigins.length > 0
      ? Array.from(new Set(configuredOrigins))
      : process.env.NODE_ENV === "production"
        ? []
        : DEFAULT_ALLOWED_ORIGINS;

  app.setGlobalPrefix("api");
  app.set("trust proxy", 1);
  app.disable("x-powered-by");
  app.use(helmet());
  const bodyLimit = configService.get<string>("JSON_BODY_LIMIT") ?? "1mb";
  app.useBodyParser("json", { limit: bodyLimit });
  app.useBodyParser("urlencoded", {
    extended: true,
    limit: bodyLimit,
  });
  app.use(parseCookies);
  app.use("/auth/google", (request: Request, response: Response) => {
    response.redirect(307, `/api${request.originalUrl}`);
  });
  app.useStaticAssets(
    configService.get<string>("UPLOAD_IMAGE_DIR") ?? "uploads/images",
    {
      prefix: "/uploads/images/",
    },
  );

  app.enableCors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin.replace(/\/+$/, ""))) {
        callback(null, true);
        return;
      }
      callback(new Error(`CORS origin is not allowed: ${origin}`));
    },
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new HttpExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle("CodeMarket API")
    .setDescription("REST API for CodeMarket marketplace")
    .setVersion("1.0.0")
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup("api/docs", app, document);

  app.enableShutdownHooks();

  const port = Number(configService.get<string>("PORT") ?? 3001);
  await app.listen(port);
}

void bootstrap();
