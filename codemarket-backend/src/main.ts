import { ValidationPipe } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { json, urlencoded } from "express";
import helmet from "helmet";
import { AppModule } from "./app.module";
import { HttpExceptionFilter } from "./common/filters/http-exception.filter";

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get(ConfigService);
  const nodeEnv = configService.get<string>("NODE_ENV") ?? "development";
  const configuredOrigins =
    configService
      .get<string>("CORS_ORIGIN")
      ?.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean) ??
    configService
      .get<string>("FRONTEND_URL")
      ?.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean) ??
    [];

  app.setGlobalPrefix("api");
  app.disable("x-powered-by");
  app.use(helmet());
  app.use(
    json({ limit: configService.get<string>("JSON_BODY_LIMIT") ?? "1mb" }),
  );
  app.use(
    urlencoded({
      extended: true,
      limit: configService.get<string>("JSON_BODY_LIMIT") ?? "1mb",
    }),
  );
  app.useStaticAssets(
    configService.get<string>("UPLOAD_IMAGE_DIR") ?? "uploads/images",
    {
      prefix: "/uploads/images/",
    },
  );

  app.enableCors({
    origin:
      configuredOrigins.length > 0
        ? configuredOrigins
        : nodeEnv === "production"
          ? false
          : true,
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
