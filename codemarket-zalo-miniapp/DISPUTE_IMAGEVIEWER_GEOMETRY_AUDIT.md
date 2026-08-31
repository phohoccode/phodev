# Dispute ImageViewer Fullscreen Geometry Audit

## Result

Status: Partially completed

The private image Blob flow and CSP fix remain unchanged. The geometry issue
was caused by the dispute `ImageViewer` being rendered inside the animated ZMP
route/page hierarchy while ZaUI `zmp-ui@1.11.14` renders its image container as
an absolutely positioned `100vw` x `100vh` element. The mask is fixed, but the
image container is not, so the route/grid/scroll containing block could limit
or offset the image canvas.

## Fix

`SecureImageViewer` now portals the documented ZaUI `ImageViewer` to
`document.body`. This gives the absolute ZaUI image container the initial
containing block and keeps it independent from:

- `AnimationRoutes` route transitions and grid layout
- the scrollable route item and `Page`
- `.safe-area-main` padding and `sm:max-w-mini`
- the fixed header and bottom navigation layout

No custom height, `!important`, `object-cover`, body scroll lock, or internal
ZaUI CSS override was added. ZaUI remains responsible for its documented
`100vh`, centered `scale-down`, navigation, zoom, and close behavior.

## Source Audit

- Installed version: `zmp-ui@1.11.14`.
- `ImageViewer` renders inline and has no portal/container prop.
- `.zaui-mask` is `position: fixed` with full width/height.
- `.zaui-image-viewer-container` is `position: absolute` with `100vw` and
  `100vh`.
- `.zaui-image-viewer-images` and `.zaui-image-container` use `width: 100%`
  and `height: 100%`.
- `.zaui-image` uses `object-fit: scale-down` and centered positioning.
- Product Detail keeps its existing viewer integration because its viewer was
  already mounted outside the clipped gallery frame and no shared regression
  was identified.

## Verification

- `npm ls zmp-ui`: passed; `zmp-ui@1.11.14`.
- `npm run typecheck`: passed.
- `npm run check:styles`: passed.
- Production `npm run build` with a safe HTTPS API placeholder: passed.
- `git diff --check`: passed.
- Browser geometry measurements and real Zalo device QA: unavailable in this
  environment because no browser runtime is available.

Runtime follow-up should confirm that the body-mounted `.zaui-image-viewer`,
mask, container, images, and image-container cover the intended app viewport,
while the actual image remains aspect-ratio-preserving and centered for
landscape and portrait attachments.
