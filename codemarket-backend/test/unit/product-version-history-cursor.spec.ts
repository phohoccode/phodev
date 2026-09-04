import { BadRequestException } from '@nestjs/common';
import {
  decodeProductVersionHistoryCursor,
  encodeProductVersionHistoryCursor,
  productVersionHistoryCursorPage,
  productVersionHistoryCursorWhere,
} from '../../src/common/pagination/product-version-history-cursor';

describe('product version history cursor', () => {
  const productId = 'product-1';
  const at = (day: number) => new Date(`2026-09-${String(day).padStart(2, '0')}T00:00:00.000Z`);
  const row = (id: string, day: number) => ({
    id,
    publishedAt: at(day),
    createdAt: at(day),
  });

  it('continues after the exact anchor when a newer row is inserted', () => {
    const initialRows = [
      row('v10', 10),
      row('v9', 9),
      row('v8', 8),
      row('v7', 7),
      row('v6', 6),
      row('v5', 5),
    ];
    const first = productVersionHistoryCursorPage(productId, initialRows, 5);
    const cursor = decodeProductVersionHistoryCursor(
      first.nextCursor ?? undefined,
      productId,
    );

    expect(first.items.map((item) => item.id)).toEqual([
      'v10',
      'v9',
      'v8',
      'v7',
      'v6',
    ]);
    expect(productVersionHistoryCursorWhere(cursor)).toEqual({
      OR: [
        { publishedAt: { lt: at(6) } },
        { publishedAt: null },
        { publishedAt: at(6), createdAt: { lt: at(6) } },
        { publishedAt: at(6), createdAt: at(6), id: { lt: 'v6' } },
      ],
    });

    const insertedAfterFirstFetch = row('v11', 11);
    expect(insertedAfterFirstFetch.id).toBe('v11');
    expect(cursor).toMatchObject({ id: 'v6' });
    const rowsAfterInsert = [
      insertedAfterFirstFetch,
      ...initialRows,
      row('v4', 4),
    ];
    const secondFetch = rowsAfterInsert
      .filter((item) => item.publishedAt < (cursor?.publishedAt ?? at(0)))
      .slice(0, 2)
      .map((item) => item.id);
    expect(secondFetch).toEqual(['v5', 'v4']);
    expect(secondFetch).not.toContain('v6');
  });

  it('uses id as a tie-break when timestamps are equal', () => {
    const timestamp = at(6);
    const cursor = decodeProductVersionHistoryCursor(
      encodeProductVersionHistoryCursor(productId, {
        id: 'file-b',
        publishedAt: timestamp,
        createdAt: timestamp,
      }),
      productId,
    );

    expect(productVersionHistoryCursorWhere(cursor)).toEqual(
      expect.objectContaining({
        OR: expect.arrayContaining([
          { publishedAt: timestamp, createdAt: timestamp, id: { lt: 'file-b' } },
        ]),
      }),
    );
  });

  it('continues deterministically through legacy rows without publishedAt', () => {
    const createdAt = at(3);
    const cursor = decodeProductVersionHistoryCursor(
      encodeProductVersionHistoryCursor(productId, {
        id: 'legacy-b',
        publishedAt: null,
        createdAt,
      }),
      productId,
    );

    expect(productVersionHistoryCursorWhere(cursor)).toEqual({
      publishedAt: null,
      OR: [
        { createdAt: { lt: createdAt } },
        { createdAt, id: { lt: 'legacy-b' } },
      ],
    });
  });

  it('returns no continuation for a final or empty page', () => {
    expect(productVersionHistoryCursorPage(productId, [row('v1', 1)], 5)).toEqual({
      items: [row('v1', 1)],
      nextCursor: null,
      hasMore: false,
    });
    expect(productVersionHistoryCursorPage(productId, [], 5)).toEqual({
      items: [],
      nextCursor: null,
      hasMore: false,
    });
  });

  it.each([
    ['malformed', 'not-json'],
    ['empty', ''],
    [
      'wrong product',
      encodeProductVersionHistoryCursor('product-2', row('v1', 1)),
    ],
  ])('rejects a %s cursor', (_case, cursor) => {
    expect(() =>
      decodeProductVersionHistoryCursor(cursor, productId),
    ).toThrow(BadRequestException);
  });
});
