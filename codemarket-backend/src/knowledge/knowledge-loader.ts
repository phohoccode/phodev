import { Injectable, Logger } from "@nestjs/common";
import {
  KNOWLEDGE_CATEGORIES,
  type KnowledgeCategory,
  type KnowledgeDocument,
  type KnowledgeLoadIssue,
  type KnowledgeLoadIssueCode,
  type KnowledgeLoadResult,
  type KnowledgeSection,
} from "./knowledge.types";

const MAX_DOCUMENT_CHARS = 20_000;
const ALLOWED_SOURCE_PREFIXES = ["customer-guide:", "public-policy:"];
const SAFE_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HTML_TAG = /<\/?[a-z][^>]*>/i;

@Injectable()
export class KnowledgeLoader {
  private readonly logger = new Logger(KnowledgeLoader.name);

  load(rawDocuments: readonly unknown[]): KnowledgeLoadResult {
    const documents: KnowledgeDocument[] = [];
    const issues: KnowledgeLoadIssue[] = [];
    const seenIds = new Set<string>();

    rawDocuments.forEach((raw, index) => {
      const id = candidateId(raw);
      const issue = this.validate(raw, seenIds);
      if (issue) {
        issues.push({ index, ...(id ? { id } : {}), code: issue });
        this.logger.warn(
          JSON.stringify({
            event: "customer_knowledge_document_skipped",
            index,
            ...(id ? { id } : {}),
            reason: issue,
          }),
        );
        return;
      }

      const document = cloneDocument(raw as KnowledgeDocument);
      seenIds.add(document.id);
      documents.push(document);
    });

    return { documents, issues };
  }

  private validate(
    raw: unknown,
    seenIds: ReadonlySet<string>,
  ): KnowledgeLoadIssueCode | undefined {
    if (!isRecord(raw)) return "INVALID_DOCUMENT";
    if (raw.public !== true) return "NOT_PUBLIC";
    if (!validText(raw.id, 100) || !SAFE_ID.test(raw.id)) {
      return "INVALID_DOCUMENT";
    }
    if (seenIds.has(raw.id)) return "DUPLICATE_ID";
    const source = raw.source;
    if (
      typeof source !== "string" ||
      !validText(source, 160) ||
      !ALLOWED_SOURCE_PREFIXES.some((prefix) => source.startsWith(prefix))
    ) {
      return "SOURCE_NOT_ALLOWED";
    }
    if (
      !validText(raw.title, 200) ||
      !validText(raw.summary, 1_000) ||
      !isCategory(raw.category) ||
      !stringArray(raw.tags, 30, 100) ||
      !stringArray(raw.keywords, 60, 100) ||
      !Array.isArray(raw.sections) ||
      raw.sections.length === 0 ||
      raw.sections.length > 50 ||
      !raw.sections.every(validSection) ||
      (raw.version !== undefined && !validText(raw.version, 100)) ||
      (raw.publicPath !== undefined && !validPublicPath(raw.publicPath))
    ) {
      return "INVALID_DOCUMENT";
    }

    const content = [
      raw.title,
      raw.summary,
      ...raw.sections.flatMap((section) =>
        isRecord(section) ? [section.title, section.text] : [],
      ),
    ].join("\n");
    if (codePointLength(content) > MAX_DOCUMENT_CHARS) {
      return "CONTENT_TOO_LARGE";
    }
    if (HTML_TAG.test(content)) return "UNSAFE_HTML";
    return undefined;
  }
}

function validSection(value: unknown): value is KnowledgeSection {
  return (
    isRecord(value) &&
    validText(value.id, 100) &&
    SAFE_ID.test(value.id) &&
    validText(value.title, 200) &&
    validText(value.text, 10_000) &&
    stringArray(value.keywords, 30, 100)
  );
}

function isCategory(value: unknown): value is KnowledgeCategory {
  return (
    typeof value === "string" &&
    KNOWLEDGE_CATEGORIES.includes(value as KnowledgeCategory)
  );
}

function validText(value: unknown, maximum: number): value is string {
  return (
    typeof value === "string" &&
    Boolean(value.trim()) &&
    codePointLength(value) <= maximum
  );
}

function stringArray(
  value: unknown,
  maximumItems: number,
  maximumChars: number,
) {
  return (
    Array.isArray(value) &&
    value.length <= maximumItems &&
    value.every((item) => validText(item, maximumChars))
  );
}

function validPublicPath(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.startsWith("/") &&
    !value.startsWith("//") &&
    !value.includes("..") &&
    codePointLength(value) <= 300
  );
}

function candidateId(value: unknown) {
  return isRecord(value) && validText(value.id, 100) ? value.id : undefined;
}

function cloneDocument(document: KnowledgeDocument): KnowledgeDocument {
  return {
    id: document.id,
    title: document.title,
    category: document.category,
    summary: document.summary,
    tags: [...document.tags],
    keywords: [...document.keywords],
    source: document.source,
    public: true,
    ...(document.version ? { version: document.version } : {}),
    ...(document.publicPath ? { publicPath: document.publicPath } : {}),
    sections: document.sections.map((section) => ({
      id: section.id,
      title: section.title,
      text: section.text,
      keywords: [...section.keywords],
    })),
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function codePointLength(value: string) {
  return Array.from(value).length;
}
