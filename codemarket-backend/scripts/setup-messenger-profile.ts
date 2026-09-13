import { Logger, Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { NestFactory } from "@nestjs/core";
import { MessengerProfileService } from "../src/messenger/messenger-profile.service";

@Module({
  imports: [ConfigModule.forRoot({ isGlobal: true, envFilePath: ".env" })],
  providers: [MessengerProfileService],
})
class MessengerProfileSetupModule {}

async function main() {
  const app = await NestFactory.createApplicationContext(
    MessengerProfileSetupModule,
    { logger: ["log", "error", "warn"] },
  );
  try {
    const profiles = app.get(MessengerProfileService);
    if (process.argv.includes("--reset")) {
      await profiles.reset();
    } else {
      await profiles.setup();
    }
  } finally {
    await app.close();
  }
}

void main().catch((error) => {
  new Logger("MessengerProfileSetup").error(
    JSON.stringify({
      event: "messenger_profile_setup_failed",
      reason: error instanceof Error ? error.constructor.name : "unknown_error",
    }),
  );
  process.exitCode = 1;
});
