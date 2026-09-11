import { Injectable } from "@nestjs/common";
import type { KnowledgeChunk, KnowledgeDocument } from "./knowledge.types";

@Injectable()
export class KnowledgeChunker {
  chunk(
    documents: readonly KnowledgeDocument[],
    maximumCharacters: number,
  ): KnowledgeChunk[] {
    const maximum = Math.max(1, Math.trunc(maximumCharacters));
    return documents.flatMap((document) =>
      document.sections.flatMap((section) =>
        splitText(section.text, maximum).map((text, index) => ({
          id: `${document.id}:${section.id}:${index + 1}`,
          documentId: document.id,
          title: document.title,
          category: document.category,
          section: section.title,
          text,
          tags: [...document.tags],
          keywords: [...document.keywords, ...section.keywords],
          source: document.source,
          ...(document.version ? { version: document.version } : {}),
          ...(document.publicPath ? { publicPath: document.publicPath } : {}),
        })),
      ),
    );
  }
}

function splitText(text: string, maximum: number) {
  const paragraphs = text
    .split(/\n\s*\n/u)
    .map((paragraph) => paragraph.trim().replace(/\s+/gu, " "))
    .filter(Boolean);
  const pieces = paragraphs.flatMap((paragraph) =>
    codePointLength(paragraph) <= maximum
      ? [paragraph]
      : splitOversizedParagraph(paragraph, maximum),
  );
  return mergePieces(pieces, maximum);
}

function splitOversizedParagraph(paragraph: string, maximum: number) {
  const sentences = paragraph.split(/(?<=[.!?])\s+/u).filter(Boolean);
  return sentences.flatMap((sentence) => splitByCodePoint(sentence, maximum));
}

function splitByCodePoint(text: string, maximum: number) {
  const characters = Array.from(text);
  const pieces: string[] = [];
  for (let index = 0; index < characters.length; index += maximum) {
    const piece = characters
      .slice(index, index + maximum)
      .join("")
      .trim();
    if (piece) pieces.push(piece);
  }
  return pieces;
}

function mergePieces(pieces: readonly string[], maximum: number) {
  const chunks: string[] = [];
  let current = "";
  for (const piece of pieces) {
    const candidate = current ? `${current}\n\n${piece}` : piece;
    if (current && codePointLength(candidate) > maximum) {
      chunks.push(current);
      current = piece;
    } else {
      current = candidate;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

function codePointLength(value: string) {
  return Array.from(value).length;
}
