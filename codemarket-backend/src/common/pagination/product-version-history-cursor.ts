import { BadRequestException } from '@nestjs/common';
import { Prisma } from '@prisma/client';

const CURSOR_VERSION = 1;
const INVALID_CURSOR_MESSAGE = 'Cursor lịch sử phiên bản không hợp lệ.';

type CursorPayload = {
  v: typeof CURSOR_VERSION;
  productId: string;
  publishedAt: string | null;
  createdAt: string;
  id: string;
};

export type ProductVersionCursor = {
  publishedAt: Date | null;
  createdAt: Date;
  id: string;
};

export type ProductVersionCursorRow = ProductVersionCursor;

export function encodeProductVersionHistoryCursor(
  productId: string,
  row: ProductVersionCursorRow,
) {
  const payload: CursorPayload = {
    v: CURSOR_VERSION,
    productId,
    publishedAt: row.publishedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    id: row.id,
  };
  return Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
}

export function decodeProductVersionHistoryCursor(
  value: string | undefined,
  expectedProductId: string,
): ProductVersionCursor | null {
  if (value === undefined) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(value, 'base64url').toString('utf8'),
    ) as Partial<CursorPayload>;
    if (
      payload.v !== CURSOR_VERSION ||
      payload.productId !== expectedProductId ||
      typeof payload.id !== 'string' ||
      payload.id.length === 0 ||
      typeof payload.createdAt !== 'string' ||
      (payload.publishedAt !== null &&
        typeof payload.publishedAt !== 'string')
    ) {
      throw new Error('Invalid cursor payload');
    }

    const createdAt = parseCursorDate(payload.createdAt);
    const publishedAt = payload.publishedAt
      ? parseCursorDate(payload.publishedAt)
      : null;
    return { publishedAt, createdAt, id: payload.id };
  } catch {
    throw new BadRequestException(INVALID_CURSOR_MESSAGE);
  }
}

export function productVersionHistoryCursorWhere(
  cursor: ProductVersionCursor | null,
): Prisma.ProductFileWhereInput | undefined {
  if (!cursor) return undefined;

  if (cursor.publishedAt === null) {
    return {
      publishedAt: null,
      OR: [
        { createdAt: { lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, id: { lt: cursor.id } },
      ],
    };
  }

  return {
    OR: [
      { publishedAt: { lt: cursor.publishedAt } },
      { publishedAt: null },
      {
        publishedAt: cursor.publishedAt,
        createdAt: { lt: cursor.createdAt },
      },
      {
        publishedAt: cursor.publishedAt,
        createdAt: cursor.createdAt,
        id: { lt: cursor.id },
      },
    ],
  };
}

export function productVersionHistoryCursorPage<
  T extends ProductVersionCursorRow,
>(productId: string, rows: T[], limit: number) {
  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, limit) : rows;
  const lastItem = items.at(-1);
  return {
    items,
    nextCursor:
      hasMore && lastItem
        ? encodeProductVersionHistoryCursor(productId, lastItem)
        : null,
    hasMore,
  };
}

function parseCursorDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime()) || date.toISOString() !== value) {
    throw new Error('Invalid cursor date');
  }
  return date;
}
