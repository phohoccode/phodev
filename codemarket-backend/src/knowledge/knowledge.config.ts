import { ConfigService } from "@nestjs/config";

export const DEFAULT_KNOWLEDGE_MAX_RESULTS = 4;
export const DEFAULT_KNOWLEDGE_MAX_CONTEXT_CHARS = 6_000;
export const DEFAULT_KNOWLEDGE_CHUNK_MAX_CHARS = 2_000;

export type KnowledgeConfig = {
  enabled: boolean;
  maxResults: number;
  maxContextChars: number;
  chunkMaxChars: number;
};

export function getKnowledgeConfig(config: ConfigService): KnowledgeConfig {
  return {
    enabled: booleanValue(config.get<string>("MESSENGER_AI_KNOWLEDGE_ENABLED")),
    maxResults: integerValue(
      config.get<string>("KNOWLEDGE_MAX_RESULTS"),
      DEFAULT_KNOWLEDGE_MAX_RESULTS,
      1,
      8,
    ),
    maxContextChars: integerValue(
      config.get<string>("KNOWLEDGE_MAX_CONTEXT_CHARS"),
      DEFAULT_KNOWLEDGE_MAX_CONTEXT_CHARS,
      500,
      12_000,
    ),
    chunkMaxChars: integerValue(
      config.get<string>("KNOWLEDGE_CHUNK_MAX_CHARS"),
      DEFAULT_KNOWLEDGE_CHUNK_MAX_CHARS,
      300,
      4_000,
    ),
  };
}

function integerValue(
  value: string | undefined,
  fallback: number,
  minimum: number,
  maximum: number,
) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= minimum && parsed <= maximum
    ? parsed
    : fallback;
}

function booleanValue(value?: string) {
  return value?.trim().toLowerCase() === "true";
}
