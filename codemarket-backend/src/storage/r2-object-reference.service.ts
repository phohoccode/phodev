import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { normalizeDisputeAttachmentMetadata } from '../disputes/attachments/dispute-attachment.metadata';
import { PrismaService } from '../prisma/prisma.service';
import type { StorageBucketKind } from './storage.interface';
import { StorageService } from './storage.service';

export type R2ObjectReference = {
  logicalBucket: StorageBucketKind;
  key: string;
};

const JSON_REFERENCE_PAGE_SIZE = 500;

@Injectable()
export class R2ObjectReferenceService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly storageService: StorageService,
  ) {}

  async isReferenced(reference: R2ObjectReference) {
    const matches = await this.checkReferences([reference]);
    return matches.has(this.identity(reference));
  }

  async checkReferences(references: readonly R2ObjectReference[]) {
    const unique = new Map(
      references
        .filter((reference) => reference.key.trim())
        .map((reference) => [this.identity(reference), reference]),
    );
    const matches = new Set<string>();
    const publicKeys = this.keysFor(unique.values(), 'PUBLIC_IMAGES');
    const privateKeys = this.keysFor(unique.values(), 'PRIVATE_FILES');

    if (publicKeys.length) {
      await this.checkPublicReferences(publicKeys, matches);
    }
    if (privateKeys.length) {
      await this.checkPrivateReferences(privateKeys, matches);
    }
    return matches;
  }

  identity(reference: R2ObjectReference) {
    return `${reference.logicalBucket}\u0000${reference.key}`;
  }

  private async checkPublicReferences(keys: string[], matches: Set<string>) {
    const bucket = this.storageService.resolveBucket('PUBLIC_IMAGES');
    const urls = this.publicUrls(keys);
    const [productImages, sellers, users, categories, products, messages] =
      await Promise.all([
        this.prisma.productImage.findMany({
          where: {
            OR: [
              { storageKey: { in: keys } },
              { storageDriver: 'r2', path: { in: keys } },
              ...(urls.length ? [{ url: { in: urls } }] : []),
            ],
          },
          select: {
            bucket: true,
            storageKey: true,
            storageDriver: true,
            path: true,
            url: true,
          },
        }),
        this.prisma.sellerProfile.findMany({
          where: {
            OR: [
              { avatarStorageKey: { in: keys } },
              ...(urls.length ? [{ avatarUrl: { in: urls } }] : []),
            ],
          },
          select: {
            avatarBucket: true,
            avatarStorageKey: true,
            avatarUrl: true,
          },
        }),
        this.prisma.user.findMany({
          where: urls.length ? { avatarUrl: { in: urls } } : { id: '__none__' },
          select: { avatarUrl: true },
        }),
        this.prisma.category.findMany({
          where: urls.length ? { iconUrl: { in: urls } } : { id: '__none__' },
          select: { iconUrl: true },
        }),
        this.prisma.product.findMany({
          where: urls.length ? { demoUrl: { in: urls } } : { id: '__none__' },
          select: { demoUrl: true },
        }),
        this.prisma.message.findMany({
          where: {
            AND: [
              {
                OR: [
                  { imageKey: { in: keys } },
                  ...(urls.length ? [{ imageUrl: { in: urls } }] : []),
                ],
              },
              {
                OR: [
                  { isRevoked: false },
                  { conversation: { reports: { some: {} } } },
                ],
              },
            ],
          },
          select: {
            imageBucket: true,
            imageKey: true,
            imageUrl: true,
          },
        }),
      ]);

    for (const image of productImages) {
      this.markKey(matches, 'PUBLIC_IMAGES', image.bucket ?? bucket, image.storageKey);
      if (image.storageDriver === 'r2') {
        this.markKey(matches, 'PUBLIC_IMAGES', image.bucket ?? bucket, image.path);
      }
      this.markTrustedUrl(matches, image.url);
    }
    for (const seller of sellers) {
      this.markKey(
        matches,
        'PUBLIC_IMAGES',
        seller.avatarBucket ?? bucket,
        seller.avatarStorageKey,
      );
      this.markTrustedUrl(matches, seller.avatarUrl);
    }
    for (const item of [...users, ...categories, ...products]) {
      this.markTrustedUrl(
        matches,
        'avatarUrl' in item
          ? item.avatarUrl
          : 'iconUrl' in item
            ? item.iconUrl
            : item.demoUrl,
      );
    }
    for (const message of messages) {
      this.markKey(
        matches,
        'PUBLIC_IMAGES',
        message.imageBucket ?? bucket,
        message.imageKey,
      );
      this.markTrustedUrl(matches, message.imageUrl);
    }

    if (keys.some((key) => key.startsWith('chat/'))) {
      await this.scanRetainedChatMetadata(new Set(keys), matches);
    }
  }

  private async checkPrivateReferences(keys: string[], matches: Set<string>) {
    const bucket = this.storageService.resolveBucket('PRIVATE_FILES');
    if (keys.some((key) => key.startsWith('payouts/'))) {
      const proofs = await this.prisma.payoutPaymentProof.findMany({
        where: { storageKey: { in: keys } }, select: { storageKey: true },
      });
      for (const proof of proofs) this.markKey(matches, 'PRIVATE_FILES', bucket, proof.storageKey);
    }
    const files = await this.prisma.productFile.findMany({
      where: {
        deletedAt: null,
        AND: [
          {
            OR: [{ version: { not: null } }, { isActive: true }],
          },
          {
            OR: [
              { storageKey: { in: keys } },
              { storageDriver: 'r2', path: { in: keys } },
            ],
          },
        ],
      },
      select: {
        bucket: true,
        storageKey: true,
        storageDriver: true,
        path: true,
      },
    });
    for (const file of files) {
      this.markKey(
        matches,
        'PRIVATE_FILES',
        file.bucket ?? bucket,
        file.storageKey,
      );
      if (file.storageDriver === 'r2') {
        this.markKey(matches, 'PRIVATE_FILES', file.bucket ?? bucket, file.path);
      }
    }

    if (keys.some((key) => key.startsWith('disputes/'))) {
      await this.scanDisputeAttachments(new Set(keys), matches);
    }
  }

  private async scanRetainedChatMetadata(
    keys: Set<string>,
    matches: Set<string>,
  ) {
    let cursor: string | undefined;
    do {
      const page = await this.prisma.message.findMany({
        where: {
          OR: [
            { isRevoked: false },
            { conversation: { reports: { some: {} } } },
          ],
        },
        orderBy: { id: 'asc' },
        take: JSON_REFERENCE_PAGE_SIZE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: { id: true, imageMeta: true },
      });
      for (const message of page) {
        for (const image of this.chatImageMetadata(message.imageMeta)) {
          if (image.key && keys.has(image.key)) {
            this.markKey(
              matches,
              'PUBLIC_IMAGES',
              image.bucket ?? this.storageService.resolveBucket('PUBLIC_IMAGES'),
              image.key,
            );
          }
          this.markTrustedUrl(matches, image.url);
        }
      }
      cursor = page.length === JSON_REFERENCE_PAGE_SIZE
        ? page[page.length - 1].id
        : undefined;
    } while (cursor);
  }

  private async scanDisputeAttachments(
    keys: Set<string>,
    matches: Set<string>,
  ) {
    let cursor: string | undefined;
    do {
      const page = await this.prisma.disputeComment.findMany({
        orderBy: { id: 'asc' },
        take: JSON_REFERENCE_PAGE_SIZE,
        ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
        select: { id: true, attachments: true },
      });
      for (const comment of page) {
        for (const attachment of normalizeDisputeAttachmentMetadata(
          comment.attachments,
        )) {
          if (keys.has(attachment.storageKey)) {
            this.markKey(
              matches,
              'PRIVATE_FILES',
              this.storageService.resolveBucket('PRIVATE_FILES'),
              attachment.storageKey,
            );
          }
        }
      }
      cursor = page.length === JSON_REFERENCE_PAGE_SIZE
        ? page[page.length - 1].id
        : undefined;
    } while (cursor);
  }

  private keysFor(
    references: IterableIterator<R2ObjectReference>,
    kind: StorageBucketKind,
  ) {
    return Array.from(references)
      .filter((reference) => reference.logicalBucket === kind)
      .map((reference) => reference.key);
  }

  private markKey(
    matches: Set<string>,
    logicalBucket: StorageBucketKind,
    physicalBucket: string | null | undefined,
    key: string | null | undefined,
  ) {
    if (
      key &&
      physicalBucket === this.storageService.resolveBucket(logicalBucket)
    ) {
      matches.add(this.identity({ logicalBucket, key }));
    }
  }

  private markTrustedUrl(matches: Set<string>, value: string | null | undefined) {
    const key = this.keyFromTrustedPublicUrl(value);
    if (key) matches.add(this.identity({ logicalBucket: 'PUBLIC_IMAGES', key }));
  }

  private publicUrls(keys: string[]) {
    const base = this.configService
      .get<string>('R2_PUBLIC_IMAGES_URL')
      ?.replace(/\/+$/, '');
    return base ? keys.map((key) => `${base}/${key}`) : [];
  }

  private keyFromTrustedPublicUrl(value: string | null | undefined) {
    const configuredBase = this.configService.get<string>('R2_PUBLIC_IMAGES_URL');
    if (!value || !configuredBase) return null;
    try {
      const base = new URL(configuredBase);
      const candidate = new URL(value);
      const basePath = `${base.pathname.replace(/\/+$/, '')}/`;
      if (
        candidate.origin !== base.origin ||
        !candidate.pathname.startsWith(basePath)
      ) return null;
      const encodedKey = candidate.pathname.slice(basePath.length);
      return encodedKey ? decodeURIComponent(encodedKey) : null;
    } catch {
      return null;
    }
  }

  private chatImageMetadata(value: unknown) {
    if (!Array.isArray(value)) return [];
    return value.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const record = item as Record<string, unknown>;
      return [{
        bucket: typeof record.bucket === 'string' ? record.bucket : undefined,
        key: typeof record.key === 'string' ? record.key : undefined,
        url: typeof record.url === 'string' ? record.url : undefined,
      }];
    });
  }
}
