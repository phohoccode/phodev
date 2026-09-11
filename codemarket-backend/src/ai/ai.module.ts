import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import OpenAI from "openai";
import { getAiConfig } from "./ai.config";
import { AiService } from "./ai.service";
import { AI_RESPONSES_CLIENT, type AiResponsesClient } from "./ai.types";

@Module({
  providers: [
    {
      provide: AI_RESPONSES_CLIENT,
      inject: [ConfigService],
      useFactory: (configService: ConfigService): AiResponsesClient | null => {
        const config = getAiConfig(configService);
        if (!config.enabled || !config.apiKey) return null;

        const client = new OpenAI({
          apiKey: config.apiKey,
          timeout: config.timeoutMs,
          maxRetries: 0,
        });

        return {
          responses: {
            create: (body, options) => client.responses.create(body, options),
          },
        };
      },
    },
    AiService,
  ],
  exports: [AiService],
})
export class AiModule {}
