import { Injectable } from "@nestjs/common";
import { PublicPolicyService } from "../policies/public-policy.service";
import type { KnowledgeDocument } from "./knowledge.types";
import { CUSTOMER_KNOWLEDGE_DOCUMENTS } from "./customer/customer-knowledge.content";

@Injectable()
export class KnowledgeCorpusSource {
  constructor(private readonly policies: PublicPolicyService) {}

  documents(): readonly KnowledgeDocument[] {
    return [
      ...CUSTOMER_KNOWLEDGE_DOCUMENTS,
      ...this.policies.listPolicies().map(
        (policy): KnowledgeDocument => ({
          id: `${policy.kind}-policy`,
          title: policy.title,
          category:
            policy.kind === "refund" ? "REFUND_POLICY" : "WARRANTY_POLICY",
          summary: policy.summary,
          tags:
            policy.kind === "refund"
              ? ["hoàn tiền", "refund", "chính sách"]
              : ["bảo hành", "hỗ trợ", "chính sách"],
          keywords: policy.sections.flatMap((section) => section.keywords),
          source: `public-policy:${policy.kind}`,
          public: true,
          version: policy.version,
          publicPath: policy.publicPath,
          sections: [
            {
              id: "summary",
              title: "Tóm tắt",
              text: policy.summary,
              keywords: [],
            },
            ...policy.sections.map((section) => ({
              id: section.id,
              title: section.title,
              text: section.content,
              keywords: [...section.keywords],
            })),
          ],
        }),
      ),
    ];
  }
}
