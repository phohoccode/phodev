# R2 migration notes

CodeMarket now uploads new images and source files to Cloudflare R2 when `UPLOAD_DRIVER=r2`.

## Buckets

- Public images: `R2_IMAGES_BUCKET` (`codemarket-images`)
- Private source files: `R2_FILES_BUCKET` (`codemarket-files`)

## Existing local files

Local files were detected under:

- `codemarket-backend/uploads/images`
- `codemarket-backend/uploads/files`

Keep the current local fallback until old rows are migrated. New uploads store:

- `storageDriver = r2`
- `bucket`
- `storageKey`
- public image `url`

## Manual migration outline

1. Read old `product_images.path` and `product_files.path`.
2. Upload images to `R2_IMAGES_BUCKET` with keys like `products/images/{productId}/{uuid}.{ext}`.
3. Upload source files to `R2_FILES_BUCKET` with keys like `products/files/{productId}/{uuid}.{ext}`.
4. Update database rows with `storageDriver`, `bucket`, `storageKey`, and public image `url`.
5. Verify downloads still go through `/api/downloads/files/:productFileId`.

Do not expose permanent URLs for source files from `codemarket-files`.
