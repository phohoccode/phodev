# Product Gallery / ImageViewer Fix Result

Status: Partially completed

The gallery implementation and static verification are complete. Browser computed-layout inspection and real Zalo gesture QA were unavailable in this environment.

## Root Cause

- The `aspect-gallery` ratio was applied directly to `Swiper`, while the ZaUI `Swiper` wrapper and slide did not receive a resolved height. Descendant `h-full` elements therefore had no reliable height reference and could fall back to intrinsic content geometry.
- The raw image button did not reset all browser button chrome and wrapped fallback content as if it were previewable, so an empty-image product still exposed a zoom cursor and button target.
- `ProductImage` switched to its fallback internally on load failure, but the gallery had no failure callback to remove that URL from `ImageViewer` availability.
- The previous viewer index lookup was URL-based rather than ID-based, making it fragile when the viewer list was filtered or duplicate URLs existed.

## Previous Flow

```text
Swiper (aspect-gallery)
└── Swiper.Slide
    └── button (h-full, default button behavior)
        └── ProductImage / fallback
    └── ImageViewer (inside the gallery composition wrapper)
```

## Final Flow

```text
Product gallery card
├── aspect-ratio gallery frame
│   └── ZaUI Swiper (absolute inset, h-full)
│       └── Swiper.Slide (h-full)
│           ├── button (valid loaded image only)
│           │   └── ProductImage
│           └── visual fallback (no button)
└── ZaUI ImageViewer (sibling outside clipped gallery frame)
```

## ZaUI APIs Used

- `Swiper` with `Swiper.Slide`, `defaultActive`, `afterChange`, `dots` and the documented `goTo` ref API.
- `ImageViewer` with `images`, `activeIndex`, `visible` and `onClose`.
- Installed package: `zmp-ui@1.11.14`; implementation follows the installed typings and runtime CSS/API.

## Behavior Changes

- Valid images open the ZaUI viewer at the clicked image.
- Invalid or empty URLs are excluded from viewer data.
- Fallback content is visual-only and does not open the viewer.
- Failed images are removed from viewer availability and close the viewer if the failed image is currently open.
- Viewer index mapping uses stable image IDs after filtering, so `[A, invalid, B]` opens `B` at viewer index `1`.
- Swiper retains its documented `filterTaps` behavior, preventing a drag from becoming a click activation.
- Viewer is mounted as a page-level sibling outside the gallery frame and remains controlled by explicit open/close state; this removes layout coupling without relying on a z-index workaround.

## Button and Image Geometry

- The outer frame owns the `aspect-gallery` ratio and provides a resolved height.
- Swiper, its wrapper, each slide, the preview button and the image/fallback use the resolved full height.
- The preview button uses `block`, `h-full`, `w-full`, `appearance-none`, `border-0`, `bg-transparent`, `p-0` and an explicit focus ring.
- Product images use `block`, `max-w-full`, `h-full`, `w-full` and `object-contain`; fallback content uses the same geometry.
- No hardcoded gallery height, giant z-index or new gallery dependency was introduced.

## Files Modified

- `src/pages/products/detail.tsx`
- `src/components/marketplace/product-image.tsx`
- `ZAUI_ADOPTION_AUDIT.md`
- `PROJECT_CONTEXT_HANDOFF.md`

## Backend Changes

None.

## Verification

| Command | Result |
| --- | --- |
| `npm run typecheck` | Passed. |
| `npm run check:styles` | Passed previously; no SCSS was added. |
| `git diff --check` | Passed. |
| Browser computed layout / gesture QA | Not available in the coding environment; source/CSS audit identified the height-chain and state-mapping issues above. |

## Remaining QA

Manual verification remains for valid, invalid and fallback images, tap-versus-swipe behavior, viewer close, and the 320-430px viewport matrix in a browser simulator or real Zalo runtime.
