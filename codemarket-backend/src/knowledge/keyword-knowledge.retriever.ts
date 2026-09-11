import { Injectable } from "@nestjs/common";
import type {
  KnowledgeChunk,
  KnowledgeMatch,
  KnowledgeSearchInput,
  KnowledgeSearchResult,
} from "./knowledge.types";
import {
  KnowledgeRetriever,
  type KnowledgeSearchLimits,
} from "./knowledge-retriever";

const MINIMUM_RELEVANCE_SCORE = 8;
const STOP_WORDS = new Set([
  "a",
  "bao",
  "bi",
  "cai",
  "can",
  "cho",
  "co",
  "cua",
  "da",
  "duoc",
  "gi",
  "hay",
  "khi",
  "khong",
  "la",
  "lam",
  "mot",
  "nao",
  "nhieu",
  "nhu",
  "o",
  "phai",
  "sao",
  "sau",
  "the",
  "thi",
  "toi",
  "tren",
  "va",
  "voi",
]);

type IndexedChunk = {
  chunk: KnowledgeChunk;
  title: string;
  section: string;
  tags: string;
  keywords: string;
  text: string;
};

@Injectable()
export class KeywordKnowledgeRetriever extends KnowledgeRetriever {
  private index: IndexedChunk[] = [];

  buildIndex(chunks: readonly KnowledgeChunk[]) {
    this.index = chunks.map((chunk) => ({
      chunk: cloneChunk(chunk),
      title: normalizeKnowledgeText(chunk.title),
      section: normalizeKnowledgeText(chunk.section),
      tags: normalizeKnowledgeText(chunk.tags.join(" ")),
      keywords: normalizeKnowledgeText(chunk.keywords.join(" ")),
      text: normalizeKnowledgeText(chunk.text),
    }));
  }

  async search(
    input: KnowledgeSearchInput,
    limits: KnowledgeSearchLimits,
  ): Promise<KnowledgeSearchResult> {
    const query = normalizeKnowledgeText(input.query);
    const tokens = query
      .split(" ")
      .filter((token) => token.length >= 2 && !STOP_WORDS.has(token));
    if (!query || tokens.length === 0) return emptyResult(true);

    const categories = input.categories?.length
      ? new Set(input.categories)
      : undefined;
    const requestedLimit = input.limit ?? limits.maximumResults;
    const limit = Math.min(
      Math.max(Math.trunc(requestedLimit), 1),
      limits.maximumResults,
    );
    const minimumTokenMatches = Math.min(
      3,
      Math.max(1, Math.ceil(tokens.length / 2)),
    );
    const ranked = this.index
      .filter((entry) => !categories || categories.has(entry.chunk.category))
      .map((entry) => ({ entry, ...scoreEntry(entry, query, tokens) }))
      .filter(
        ({ score, phraseMatched, tokenMatches }) =>
          score >= MINIMUM_RELEVANCE_SCORE &&
          (phraseMatched || tokenMatches >= minimumTokenMatches),
      )
      .sort(
        (left, right) =>
          right.score - left.score ||
          left.entry.chunk.id.localeCompare(right.entry.chunk.id),
      );

    const matches: KnowledgeMatch[] = [];
    let contextChars = 0;
    for (const { entry, score } of ranked) {
      if (matches.length >= limit) break;
      const remaining = limits.maximumContextChars - contextChars;
      if (remaining <= 0) break;
      const text = truncateCodePoints(entry.chunk.text, remaining);
      if (!text) break;
      matches.push({
        id: entry.chunk.id,
        documentId: entry.chunk.documentId,
        title: entry.chunk.title,
        category: entry.chunk.category,
        section: entry.chunk.section,
        text,
        source: entry.chunk.source,
        score,
        ...(entry.chunk.version ? { version: entry.chunk.version } : {}),
        ...(entry.chunk.publicPath
          ? { publicPath: entry.chunk.publicPath }
          : {}),
      });
      contextChars += codePointLength(text);
    }

    return {
      available: true,
      queryMatched: matches.length > 0,
      matches,
      count: matches.length,
      contextChars,
      documentIds: [...new Set(matches.map((match) => match.documentId))],
    };
  }
}

export function normalizeKnowledgeText(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase()
    .replace(/đ/gu, "d")
    .replace(/[^a-z0-9]+/gu, " ")
    .trim()
    .replace(/\s+/gu, " ");
}

function scoreEntry(entry: IndexedChunk, query: string, tokens: string[]) {
  let score = 0;
  let tokenMatches = 0;
  const titlePhrase = phraseMatch(entry.title, query);
  const sectionPhrase = phraseMatch(entry.section, query);
  const tagsPhrase = phraseMatch(entry.tags, query);
  const keywordsPhrase = phraseMatch(entry.keywords, query);
  if (titlePhrase) score += 60;
  if (sectionPhrase) score += 50;
  if (tagsPhrase) score += 35;
  if (keywordsPhrase) score += 30;

  for (const token of tokens) {
    const inTitle = containsToken(entry.title, token);
    const inSection = containsToken(entry.section, token);
    const inTags = containsToken(entry.tags, token);
    const inKeywords = containsToken(entry.keywords, token);
    const bodyOccurrences = occurrences(entry.text, token);
    if (inTitle) score += 12;
    if (inSection) score += 10;
    if (inTags) score += 9;
    if (inKeywords) score += 8;
    score += Math.min(bodyOccurrences, 3) * 2;
    if (inTitle || inSection || inTags || inKeywords || bodyOccurrences > 0) {
      tokenMatches += 1;
    }
  }
  return {
    score,
    tokenMatches,
    phraseMatched: titlePhrase || sectionPhrase || tagsPhrase || keywordsPhrase,
  };
}

function phraseMatch(field: string, query: string) {
  return query.length >= 4 && field.includes(query);
}

function containsToken(value: string, token: string) {
  return ` ${value} `.includes(` ${token} `);
}

function occurrences(value: string, token: string) {
  return value.split(" ").filter((word) => word === token).length;
}

function emptyResult(available: boolean): KnowledgeSearchResult {
  return {
    available,
    queryMatched: false,
    matches: [],
    count: 0,
    contextChars: 0,
    documentIds: [],
  };
}

function cloneChunk(chunk: KnowledgeChunk): KnowledgeChunk {
  return { ...chunk, tags: [...chunk.tags], keywords: [...chunk.keywords] };
}

function truncateCodePoints(value: string, maximum: number) {
  const characters = Array.from(value);
  if (characters.length <= maximum) return value;
  if (maximum <= 1) return characters.slice(0, maximum).join("");
  return `${characters.slice(0, maximum - 1).join("")}…`;
}

function codePointLength(value: string) {
  return Array.from(value).length;
}
