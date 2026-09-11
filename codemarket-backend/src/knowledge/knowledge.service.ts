import { Injectable, Logger, type OnModuleInit } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { getKnowledgeConfig } from "./knowledge.config";
import { KnowledgeCorpusSource } from "./knowledge-corpus.source";
import { KnowledgeChunker } from "./knowledge-chunker";
import { KnowledgeLoader } from "./knowledge-loader";
import { KnowledgeRetriever } from "./knowledge-retriever";
import type {
  KnowledgeHealth,
  KnowledgeSearchInput,
  KnowledgeSearchResult,
} from "./knowledge.types";

@Injectable()
export class KnowledgeService implements OnModuleInit {
  private readonly logger = new Logger(KnowledgeService.name);
  private initialized = false;
  private healthState: KnowledgeHealth = {
    available: false,
    documentCount: 0,
    chunkCount: 0,
    rejectedDocumentCount: 0,
    lastLoadedAt: null,
  };

  constructor(
    private readonly configService: ConfigService,
    private readonly source: KnowledgeCorpusSource,
    private readonly loader: KnowledgeLoader,
    private readonly chunker: KnowledgeChunker,
    private readonly retriever: KnowledgeRetriever,
  ) {}

  onModuleInit() {
    this.initialize();
  }

  initialize() {
    if (this.initialized) return this.health();
    this.initialized = true;
    const config = getKnowledgeConfig(this.configService);
    if (!config.enabled) return this.health();

    try {
      const loaded = this.loader.load(this.source.documents());
      const chunks = this.chunker.chunk(loaded.documents, config.chunkMaxChars);
      this.retriever.buildIndex(chunks);
      this.healthState = {
        available: loaded.documents.length > 0 && chunks.length > 0,
        documentCount: loaded.documents.length,
        chunkCount: chunks.length,
        rejectedDocumentCount: loaded.issues.length,
        lastLoadedAt: new Date().toISOString(),
      };
      this.logger.log(
        JSON.stringify({
          event: "customer_knowledge_loaded",
          documents: this.healthState.documentCount,
          chunks: this.healthState.chunkCount,
          rejectedDocuments: this.healthState.rejectedDocumentCount,
          available: this.healthState.available,
        }),
      );
    } catch {
      this.logger.error(
        JSON.stringify({ event: "customer_knowledge_load_failed" }),
      );
    }
    return this.health();
  }

  async searchKnowledge(
    input: KnowledgeSearchInput,
  ): Promise<KnowledgeSearchResult> {
    if (!this.initialized) this.initialize();
    const config = getKnowledgeConfig(this.configService);
    if (!config.enabled || !this.healthState.available) {
      return {
        available: false,
        queryMatched: false,
        matches: [],
        count: 0,
        contextChars: 0,
        documentIds: [],
      };
    }
    return this.retriever.search(input, {
      maximumResults: config.maxResults,
      maximumContextChars: config.maxContextChars,
    });
  }

  health(): KnowledgeHealth {
    return { ...this.healthState };
  }
}
