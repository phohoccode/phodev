# Dispute Private Image Render Debug Result

Status: Partially completed

The new Network evidence proves that the representative secure attachment
request returns valid image bytes. The frontend now follows that Blob through
validation, MIME normalization, native image decoding, and a stable ZaUI
ImageViewer source. Runtime pixel rendering is still unverified because the
browser runtime is unavailable in this environment.

## New Evidence

- Secure attachment request: PASS for the representative image.
- Chrome Network Preview: PASS; image is visible at approximately 1254 x 1254.
- Network Content-Type: `image/png`.
- Response is not a JSON error.
- Backend/R2 is therefore likely healthy for this representative attachment.
- Browser automation could not collect the frontend runtime values because it
  returned `No browser is available`.

## Root Cause Assessment

The frontend API path is a native-fetch client. `disputesApi.attachment()` calls
`apiClient.requestBlob()`, which checks HTTP status and calls `response.blob()`
exactly once, returning a `Blob` directly. There is no Axios response wrapper,
double Blob conversion, or generic JSON parser on this path.

The known UI defect was that `Dispute Detail` sent image attachments through
the document download flow. The previous blank viewer observation also
confirmed that ZaUI's shell mounted, but without frontend runtime diagnostics
it did not prove whether the remaining failure was Blob metadata, object URL
origin/lifetime, image decode, index mapping, or CSS.

The code now guards those frontend failure modes. A definitive runtime root
cause still requires the opt-in diagnostics from a working simulator/device.

## Response Type Diagnostics

| Value | Result |
| --- | --- |
| API client | `requestBlob()` returns `Promise<Blob>`. |
| Conversion | `response.blob()` is called once. |
| HTTP status | Runtime status not exposed by the current API return type; non-2xx responses throw before returning. |
| Network Content-Type | `image/png` from the supplied DevTools evidence. |
| Final Blob type/size | Not collected at runtime; code validates both and logs them only when `VITE_DEBUG_ATTACHMENT_IMAGE=true`. |

## Fixed Lifecycle

```text
Xem ảnh
  -> authenticated secure Blob request
  -> validate Blob and non-zero size
  -> validate attachment metadata MIME
  -> restore trusted image MIME if WebView returns empty/generic Blob MIME
  -> create object URL
  -> record creator/document origin in opt-in DEV diagnostics
  -> native image preload and natural-dimension validation
  -> cache URL by attachment ID
  -> build ImageViewer from valid loaded { src, alt } entries only
  -> map selected attachment ID to the actual filtered viewer index
  -> open ZaUI ImageViewer
  -> keep cached URLs alive through close/reopen
  -> revoke cached URLs only on route unmount/change
```

## Blob URL Diagnostics

- Image object URLs are created and owned by
  `useSecureAttachmentPreview`; `DisputeDetailContent` only composes the hook
  with the conversation and viewer components.
- DEV diagnostics compare `window.location.origin` with the Blob URL origin and
  report only whether they match; the full private URL is never logged.
- The observed `blob:http://localhost:2998/...` versus browser shell
  `localhost:2999` mismatch cannot be classified without inspecting the actual
  app iframe/document context. It may be a simulator shell distinction, but it
  must be verified in the app frame before being dismissed.
- Native preload records `load`/`error`, `naturalWidth`, and `naturalHeight`.
- No URL is revoked after successful preload until the detail route unmounts.

## ZaUI Integration

- Installed package: `zmp-ui@1.11.14`.
- Runtime API uses `images: { src, alt }[]`, `activeIndex`, `visible`, and
  `onClose`.
- PDFs and unsupported MIME types never enter `ImageViewer`.
- `viewerImages` contains only non-empty URLs that passed native decoding.
- `activeIndex` is derived from the loaded viewer array by attachment ID.
- `ImageViewer` is opened only after the selected image has loaded, avoiding a
  blank initial overlay caused by an unresolved source.

## Object URL Ownership

- Image owner: `useSecureAttachmentPreview`.
- Document owner: `useSecureDocumentDownload`.
- Cache: `Map<attachmentId, objectUrl>` in `useRef`.
- Pending image requests are deduplicated by attachment ID and aborted on route
  cleanup/change.
- Pending document requests are also aborted on route cleanup/change.
- Failed temporary image URLs are revoked immediately.
- Cached image URLs remain alive through viewer close and selected-index changes.
- PDF URLs remain tracked and are revoked on route cleanup; no arbitrary timer
  controls document URL lifetime.

## Per-Attachment State

- Idle: no image request and no error is shown.
- Loading: only the tapped image button shows loading.
- Ready: the selected image opens the viewer and successful stale error state is
  cleared for that attachment.
- Error: only the attachment whose request/preload failed receives the retryable
  `Không thể hiển thị ảnh. Vui lòng thử lại.` message.

## Formats

| Format | Result |
| --- | --- |
| PNG | Not runtime verified; representative Network Preview is PNG and passed. |
| JPEG | Not runtime verified. |
| WEBP | Not runtime verified. |
| PDF | Remains in the authenticated document download flow, outside ImageViewer. |

## Security

- Private R2 remains private.
- The authenticated CodeMarket endpoint and backend authorization checks remain
  unchanged.
- `storageKey`, bucket details, and private R2 URLs are not exposed to the Mini
  App.
- No public/signed URL workaround, base64 conversion, or replacement gallery
  library was introduced.

## Refactor Scope

Before: `src/pages/disputes/detail.tsx` was 730 lines and owned dispute data
loading, MIME detection, Blob normalization, image preloading, object URL
cache/cleanup, ImageViewer mapping, PDF downloads, Snackbar feedback, and
attachment card markup.

After: `src/pages/disputes/detail.tsx` is 174 lines and owns dispute loading,
page-level states, attachment flattening, and composition. Secure image
preview, document download, attachment cards, conversation rendering, and the
ZaUI ImageViewer adapter now live in focused modules under
`src/components/post-purchase/`.

Files changed:

- `index.html`
- `.env.example`
- `src/pages/disputes/detail.tsx`
- `src/services/post-purchase/api.ts`
- `src/components/post-purchase/attachment-preview.ts`
- `src/components/post-purchase/dispute-attachment-card.tsx`
- `src/components/post-purchase/dispute-conversation.tsx`
- `src/components/post-purchase/index.ts`
- `src/components/post-purchase/secure-image-viewer.tsx`
- `src/components/post-purchase/use-secure-attachment-preview.ts`
- `src/components/post-purchase/use-secure-document-download.ts`
- `DISPUTE_ATTACHMENT_IMAGEVIEWER_AUDIT.md`

## Backend Changes

None. The existing endpoint already streams the authorized stored object with
the stored MIME type, non-empty content length, private/no-store caching, and
image inline disposition.

## Tests and Verification

| Check | Result |
| --- | --- |
| `npm run typecheck` | Passed. |
| `npm run check:styles` | Passed; no app-owned SCSS/Sass under `src`. |
| `npm run build` | Passed with temporary `VITE_API_BASE_URL=https://example.com`; existing large-chunk warning remains. |
| `git diff --check` | Passed. |
| Browser simulator QA | Blocked by `No browser is available`. |
| Real Zalo QA | Not performed. |
| Production deploy | Not run. |

## Remaining Runtime Verification

Set `VITE_DEBUG_ATTACHMENT_IMAGE=true` in the local development environment,
open the dispute detail in the actual app frame, and record the safe diagnostics
for PNG, JPEG, and WEBP: Blob type/size, object URL origin match, native preload,
natural dimensions, viewer index, and visible pixels. Also test previous/next,
zoom/pan, close/reopen, route cleanup, and 320-430px widths. The status should
not be marked Completed until the image pixels and natural dimensions are
confirmed in ZaUI on the target runtime.
