import { Module } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import OpenAI from "openai";
import { MaintenanceModule } from "../maintenance/maintenance.module";
import { PublicPolicyModule } from "../policies/public-policy.module";
import { ProductsModule } from "../products/products.module";
import { getAiConfig } from "./ai.config";
import { AiService } from "./ai.service";
import { AI_RESPONSES_CLIENT, type AiResponsesClient } from "./ai.types";
import { AiToolExecutor } from "./tools/ai-tool.executor";
import { AiToolRegistry } from "./tools/ai-tool.registry";
import {
  GetRefundPolicyTool,
  GetWarrantyPolicyTool,
} from "./tools/policy-tools";
import {
  CheckStockTool,
  GetProductTool,
  SearchProductsTool,
} from "./tools/product-tools";

@Module({
  imports: [ProductsModule, PublicPolicyModule, MaintenanceModule],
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
    SearchProductsTool,
    GetProductTool,
    CheckStockTool,
    GetWarrantyPolicyTool,
    GetRefundPolicyTool,
    AiToolRegistry,
    AiToolExecutor,
    AiService,
  ],
  exports: [AiService, AiToolExecutor],
})
export class AiModule {}
