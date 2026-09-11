import { Module } from "@nestjs/common";
import { PublicPolicyModule } from "../policies/public-policy.module";
import { KeywordKnowledgeRetriever } from "./keyword-knowledge.retriever";
import { KnowledgeChunker } from "./knowledge-chunker";
import { KnowledgeCorpusSource } from "./knowledge-corpus.source";
import { KnowledgeLoader } from "./knowledge-loader";
import { KnowledgeRetriever } from "./knowledge-retriever";
import { KnowledgeService } from "./knowledge.service";

@Module({
  imports: [PublicPolicyModule],
  providers: [
    KnowledgeCorpusSource,
    KnowledgeLoader,
    KnowledgeChunker,
    KeywordKnowledgeRetriever,
    {
      provide: KnowledgeRetriever,
      useExisting: KeywordKnowledgeRetriever,
    },
    KnowledgeService,
  ],
  exports: [KnowledgeService],
})
export class KnowledgeModule {}
