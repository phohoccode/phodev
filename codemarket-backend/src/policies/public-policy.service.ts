import { Injectable } from "@nestjs/common";
import { PUBLIC_POLICIES } from "./public-policy.content";
import type {
  PublicPolicyKind,
  PublicPolicyResult,
  PublicPolicySection,
} from "./public-policy.types";

const DEFAULT_SECTION_LIMIT = 3;
const MAX_SECTION_LIMIT = 4;
const MAX_SECTION_CONTENT_CHARS = 600;

@Injectable()
export class PublicPolicyService {
  listPolicies() {
    return Object.values(PUBLIC_POLICIES).map((policy) => ({
      ...policy,
      sections: policy.sections.map((section) => ({
        ...section,
        keywords: [...section.keywords],
      })),
    }));
  }

  getPolicy(
    kind: PublicPolicyKind,
    query?: string,
    limit = DEFAULT_SECTION_LIMIT,
  ): PublicPolicyResult {
    const policy = PUBLIC_POLICIES[kind];
    const normalizedQuery = normalize(query ?? "");
    const boundedLimit = Math.min(
      Math.max(Math.trunc(limit), 1),
      MAX_SECTION_LIMIT,
    );
    const ranked = normalizedQuery
      ? policy.sections
          .map((section) => ({
            section,
            score: this.score(section, normalizedQuery),
          }))
          .filter((entry) => entry.score > 0)
          .sort((left, right) => right.score - left.score)
      : policy.sections.map((section) => ({ section, score: 1 }));
    const queryMatched = !normalizedQuery || ranked.length > 0;
    const selected = (
      ranked.length > 0
        ? ranked
        : policy.sections.map((section) => ({ section, score: 0 }))
    )
      .slice(0, boundedLimit)
      .map(({ section }) => ({
        id: section.id,
        title: section.title,
        content: truncate(section.content, MAX_SECTION_CONTENT_CHARS),
      }));

    return {
      kind: policy.kind,
      version: policy.version,
      title: policy.title,
      summary: policy.summary,
      publicPath: policy.publicPath,
      queryMatched,
      sections: selected,
    };
  }

  private score(section: PublicPolicySection, query: string) {
    const haystack = normalize(
      [section.id, section.title, section.content, ...section.keywords].join(
        " ",
      ),
    );
    const tokens = query.split(" ").filter((token) => token.length >= 2);
    return tokens.reduce(
      (score, token) => score + (haystack.includes(token) ? 1 : 0),
      0,
    );
  }
}

function normalize(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function truncate(value: string, maximum: number) {
  const characters = Array.from(value);
  return characters.length <= maximum
    ? value
    : `${characters.slice(0, maximum - 1).join("")}…`;
}
