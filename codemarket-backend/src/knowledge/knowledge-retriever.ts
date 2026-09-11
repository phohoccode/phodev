import type {
  KnowledgeChunk,
  KnowledgeSearchInput,
  KnowledgeSearchResult,
} from "./knowledge.types";

export type KnowledgeSearchLimits = {
  maximumResults: number;
  maximumContextChars: number;
};

export abstract class KnowledgeRetriever {
  abstract buildIndex(chunks: readonly KnowledgeChunk[]): void;
  abstract search(
    input: KnowledgeSearchInput,
    limits: KnowledgeSearchLimits,
  ): Promise<KnowledgeSearchResult>;
}
