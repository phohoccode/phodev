# Product source direct upload

Product source archives use a private, short-lived presigned PUT flow:

1. The authenticated seller requests an upload session from the API.
2. The browser PUTs the bytes directly to the private R2 bucket.
3. The API HEAD-verifies the object and persists the `ProductFile` in a short
   database transaction.

The API controls the bucket and object key. `uploadId` is opaque to the client,
and a signed `If-None-Match: *` header prevents an upload URL from overwriting a
completed immutable source object. Unfinalized objects remain unreferenced below
`products/source-uploads/`; the existing orphan audit applies its configured
grace period before they are eligible for cleanup.

## Required R2 CORS policy

Configure the private files bucket in Cloudflare, using only the real frontend
origins for each environment. This is infrastructure configuration and is not
applied automatically by the application.

```json
[
  {
    "AllowedOrigins": [
      "http://localhost:3000",
      "http://127.0.0.1:3000",
      "https://phodev.xyz",
      "https://www.phodev.xyz"
    ],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": [
      "Content-Type",
      "If-None-Match",
      "x-amz-meta-uploadid",
      "x-amz-meta-originalname",
      "x-amz-meta-expectedsize",
      "x-amz-meta-uploadcontext"
    ],
    "MaxAgeSeconds": 3600
  }
]
```

Do not use `AllowedOrigins: ["*"]`. Add or replace origins to match
`ALLOWED_ORIGINS`/the deployed frontend domains. The bucket remains private;
CORS only permits a browser to use an already-authorized presigned URL.
The four `x-amz-meta-*` headers are signed by the API and must be sent by the
browser so R2 persists the finalize-verification metadata on the object.

## Expected network shape

Creating a product:

```text
POST /api/seller/product-source/upload-session  (small JSON)
PUT  <presigned R2 URL>                          (archive bytes)
POST /api/seller/products                       (metadata/images only)
```

Creating a version:

```text
POST /api/seller/products/:id/source/upload-session  (small JSON)
PUT  <presigned R2 URL>                               (archive bytes)
POST /api/seller/products/:id/versions/finalize      (small JSON)
```

The legacy multipart source endpoints remain available for compatibility, but
the web frontend does not use them.
