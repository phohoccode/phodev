import { R2StorageDriver } from "../../src/storage/drivers/r2-storage.driver";
import {
  normalizeProductSourceExtension,
  parseProductSourceExpectedSize,
  PRODUCT_SOURCE_UPLOAD_METADATA,
} from "../../src/storage/product-source-upload-contract";

const UPLOAD_ID = "00000000-0000-4000-8000-000000000000.zip";
const CONTEXT = "product:product-1";

const configValues: Record<string, string> = {
  R2_ENDPOINT: "https://example.r2.cloudflarestorage.com",
  R2_ACCESS_KEY_ID: "test-access-key",
  R2_SECRET_ACCESS_KEY: "test-secret-key",
  R2_FILES_BUCKET: "private-files",
};

function createDriver() {
  return new R2StorageDriver({
    get: jest.fn((key: string) => configValues[key]),
  } as never);
}

function verificationOptions(uploadId = UPLOAD_ID) {
  return {
    uploadId,
    context: CONTEXT,
    keyPrefix: "products/source-uploads",
    allowedExts: [".zip", ".rar"],
    allowedMimeTypes: ["application/zip", "application/octet-stream"],
    maxSizeBytes: 1024,
  };
}

function encoded(value: string) {
  return Buffer.from(value).toString("base64");
}

function attachHeadResult(
  driver: R2StorageDriver,
  overrides: {
    metadata?: Record<string, string>;
    replaceMetadata?: boolean;
    contentLength?: number;
    contentType?: string;
  } = {},
) {
  const validMetadata = {
    [PRODUCT_SOURCE_UPLOAD_METADATA.uploadId]: UPLOAD_ID,
    [PRODUCT_SOURCE_UPLOAD_METADATA.originalName]: encoded("results.zip"),
    [PRODUCT_SOURCE_UPLOAD_METADATA.expectedSize]: "20",
    [PRODUCT_SOURCE_UPLOAD_METADATA.uploadContext]: encoded(CONTEXT),
  };
  const metadata = overrides.replaceMetadata
    ? (overrides.metadata ?? {})
    : { ...validMetadata, ...overrides.metadata };
  const send = jest.fn().mockResolvedValue({
    Metadata: metadata,
    ContentLength: overrides.contentLength ?? 20,
    ContentType: overrides.contentType ?? "application/zip",
  });
  const warn = jest.fn();
  Object.assign(driver as object, {
    client: { send },
    logger: { warn },
  });
  return { send, warn };
}

describe("R2 product source direct upload contract", () => {
  it("returns signed metadata headers instead of hoisting metadata into the URL", async () => {
    const session = await createDriver().createPrivateUploadSession({
      fileName: "results.zip",
      fileSize: 20,
      mimeType: "application/zip",
      context: CONTEXT,
      keyPrefix: "products/source-uploads",
      allowedExts: [".zip", ".rar"],
      allowedMimeTypes: ["application/zip"],
      maxSizeBytes: 1024,
    });
    const url = new URL(session.uploadUrl);
    const metadataHeaderNames = Object.keys(session.headers).filter((name) =>
      name.startsWith("x-amz-meta-"),
    );

    expect(metadataHeaderNames).toEqual([
      "x-amz-meta-uploadid",
      "x-amz-meta-originalname",
      "x-amz-meta-expectedsize",
      "x-amz-meta-uploadcontext",
    ]);
    expect(session.headers["x-amz-meta-uploadid"]).toBe(session.uploadId);
    expect(
      [...url.searchParams.keys()].filter((name) =>
        name.toLowerCase().startsWith("x-amz-meta-"),
      ),
    ).toEqual([]);
    const signedHeaders =
      url.searchParams.get("X-Amz-SignedHeaders")?.split(";") ?? [];
    expect(signedHeaders).toEqual(expect.arrayContaining(metadataHeaderNames));
  });

  it.each([
    [".zip", ".zip"],
    ["zip", ".zip"],
    [".ZIP", ".zip"],
    ["ZIP", ".zip"],
  ])("normalizes product extensions from %s to %s", (value, expected) => {
    expect(normalizeProductSourceExtension(value)).toBe(expected);
  });

  it.each([
    [20_971_520, 20_971_520],
    ["20971520", 20_971_520],
  ])("parses valid expected size %p", (value, expected) => {
    expect(parseProductSourceExpectedSize(value)).toBe(expected);
  });

  it.each(["20mb", "20971520abc", "", -1, 0, Number.NaN, Infinity])(
    "does not yield a positive safe expected size for %p",
    (value) => {
      const parsed = parseProductSourceExpectedSize(value);
      expect(Number.isSafeInteger(parsed) && parsed > 0).toBe(false);
    },
  );

  it("accepts an uppercase original extension after canonical normalization", async () => {
    const driver = createDriver();
    attachHeadResult(driver, {
      metadata: {
        [PRODUCT_SOURCE_UPLOAD_METADATA.originalName]: encoded("RESULTS.ZIP"),
      },
    });

    await expect(
      driver.verifyPrivateUpload(verificationOptions()),
    ).resolves.toMatchObject({
      originalName: "RESULTS.ZIP",
      ext: ".zip",
      size: 20,
    });
  });

  it("reproduces the observed empty R2 metadata mismatch with exact fields", async () => {
    const driver = createDriver();
    const { warn } = attachHeadResult(driver, {
      metadata: {},
      replaceMetadata: true,
    });

    await expect(
      driver.verifyPrivateUpload(verificationOptions()),
    ).rejects.toThrow();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        mismatches: [
          "uploadId",
          "context",
          "originalName",
          "extension",
          "expectedSize.invalid",
          "size",
        ],
        expectedSizeType: "undefined",
        expectedSizeSafeInteger: false,
        metadataKeys: [],
      }),
    );
  });

  it.each([
    [
      "uploadId",
      { [PRODUCT_SOURCE_UPLOAD_METADATA.uploadId]: `${UPLOAD_ID}.tampered` },
      "uploadId",
    ],
    [
      "context",
      {
        [PRODUCT_SOURCE_UPLOAD_METADATA.uploadContext]: encoded(
          "product:other-product",
        ),
      },
      "context",
    ],
    [
      "original name",
      { [PRODUCT_SOURCE_UPLOAD_METADATA.originalName]: "" },
      "originalName",
    ],
    [
      "extension",
      {
        [PRODUCT_SOURCE_UPLOAD_METADATA.originalName]: encoded("results.rar"),
      },
      "extension",
    ],
    [
      "expected size format",
      { [PRODUCT_SOURCE_UPLOAD_METADATA.expectedSize]: "20mb" },
      "expectedSize.invalid",
    ],
  ])(
    "rejects a mismatched %s and reports its field",
    async (_, metadata, field) => {
      const driver = createDriver();
      const { warn } = attachHeadResult(driver, { metadata });

      await expect(
        driver.verifyPrivateUpload(verificationOptions()),
      ).rejects.toThrow();
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({
          event: "product_source_finalize_mismatch",
          mismatches: expect.arrayContaining([field]),
        }),
      );
    },
  );

  it.each(["0", "-1"])(
    "rejects non-positive expected-size metadata %p",
    async (expectedSize) => {
      const driver = createDriver();
      const { warn } = attachHeadResult(driver, {
        metadata: {
          [PRODUCT_SOURCE_UPLOAD_METADATA.expectedSize]: expectedSize,
        },
      });

      await expect(
        driver.verifyPrivateUpload(verificationOptions()),
      ).rejects.toThrow();
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({
          mismatches: expect.arrayContaining(["expectedSize.nonPositive"]),
        }),
      );
    },
  );

  it("rejects a byte-size mismatch and reports expected versus actual", async () => {
    const driver = createDriver();
    const { warn } = attachHeadResult(driver, { contentLength: 21 });

    await expect(
      driver.verifyPrivateUpload(verificationOptions()),
    ).rejects.toThrow();
    expect(warn).toHaveBeenCalledWith(
      expect.objectContaining({
        mismatches: expect.arrayContaining(["size"]),
        size: { expected: 20, actual: 21, difference: 1 },
      }),
    );
  });
});
