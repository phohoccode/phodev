export const KNOWLEDGE_CATEGORIES = [
  "FAQ",
  "PURCHASE_GUIDE",
  "PAYMENT_GUIDE",
  "DELIVERY_GUIDE",
  "WARRANTY_POLICY",
  "REFUND_POLICY",
  "ACCOUNT_GUIDE",
  "TROUBLESHOOTING",
  "GENERAL",
] as const;

export type KnowledgeCategory = (typeof KNOWLEDGE_CATEGORIES)[number];

export type KnowledgeSection = {
  id: string;
  title: string;
  text: string;
  keywords: string[];
};

export type KnowledgeDocument = {
  id: string;
  title: string;
  category: KnowledgeCategory;
  summary: string;
  tags: string[];
  keywords: string[];
  source: string;
  public: true;
  version?: string;
  publicPath?: string;
  sections: KnowledgeSection[];
};

export type KnowledgeChunk = {
  id: string;
  documentId: string;
  title: string;
  category: KnowledgeCategory;
  section: string;
  text: string;
  tags: string[];
  keywords: string[];
  source: string;
  version?: string;
  publicPath?: string;
};

export type KnowledgeSearchInput = {
  query: string;
  categories?: KnowledgeCategory[];
  limit?: number;
};

export type KnowledgeMatch = Omit<KnowledgeChunk, "tags" | "keywords"> & {
  score: number;
};

export type KnowledgeSearchResult = {
  available: boolean;
  queryMatched: boolean;
  matches: KnowledgeMatch[];
  count: number;
  contextChars: number;
  documentIds: string[];
};

export type KnowledgeLoadIssueCode =
  | "INVALID_DOCUMENT"
  | "DUPLICATE_ID"
  | "NOT_PUBLIC"
  | "SOURCE_NOT_ALLOWED"
  | "CONTENT_TOO_LARGE"
  | "UNSAFE_HTML";

export type KnowledgeLoadIssue = {
  index: number;
  id?: string;
  code: KnowledgeLoadIssueCode;
};

export type KnowledgeLoadResult = {
  documents: KnowledgeDocument[];
  issues: KnowledgeLoadIssue[];
};

export type KnowledgeHealth = {
  available: boolean;
  documentCount: number;
  chunkCount: number;
  rejectedDocumentCount: number;
  lastLoadedAt: string | null;
};
