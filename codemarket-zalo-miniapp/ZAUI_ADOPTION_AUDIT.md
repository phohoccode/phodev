# Zalo Mini App ZaUI Adoption Audit Result

Status: Partially completed

The implementation and static verification are complete. Browser viewport interaction and real Zalo device QA remain manual gates.

## ZaUI Version

- Installed: `zmp-ui@1.11.14` (verified with `npm ls zmp-ui` and the lockfile).
- Official documentation: Zalo-hosted docs at `https://mini.zalo.me/zmp-docs/v2.12.0/zaui/`, documentation version `1.11.0`.
- Decision: Keep the installed version. The documented snapshot is patch-level adjacent and the migration uses the installed package typings/API; no upgrade was needed.

## Official Components Audited

- Foundation: colors, corner radius, typography, icons, spacing, level specification and shadow guidance reviewed through the ZaUI foundation pages. Existing app tokens remain as focused composition tokens and ZaUI CSS remains the primitive source.
- Layout: `App`, `Page`, `Header`, `BottomNavigation` and `Tabs`.
- Data display: `Avatar`, `Calendar`, `ImageViewer`, `List`, `Progress`, `Spinner`, `Swiper` and `Text`.
- Form: `Button`, `Input`, `Select`, `Picker`, `DatePicker`, `Switch`, `Checkbox`, `Radio` and `Slider`.
- Overlay: `Modal`, `Sheet` and `Snackbar`.

Primary official references: `/zaui/button/`, `/zaui/input/`, `/zaui/input-field/Select/`, `/zaui/input-field/Picker/`, `/zaui/data-display/Avatar/`, `/zaui/data-display/List/`, `/zaui/data-display/Swiper/`, `/zaui/data-display/ImageViewer/`, `/zaui/modal/`, `/zaui/sheet/`, `/zaui/Snackbar/`, `/zaui/tabs/`, `/zaui/navigation/header/`, `/zaui/navigation/bottom-navigation/`, `/zaui/container/App/` and `/zaui/container/Page/`.

## Custom -> ZaUI Matrix

| Current component or usage | Usage | ZaUI equivalent | Decision | Reason | Risk / result |
| --- | ---: | --- | --- | --- | --- |
| App shell | 1 | `App` + `SnackbarProvider` + `ZMPRouter` | Wrap | Root orchestration is app-specific; primitives remain ZaUI. | Low; existing provider order preserved. |
| Page wrappers | All routes | `Page` | Replace/keep | Pages already use the official page primitive. | Low; safe-area composition remains Tailwind. |
| Mobile header | 1 shared | `Header` | Wrap | Route title/back behavior is app-specific. | Low; no duplicate native chrome configured. |
| Bottom navigation | 1 shared | `BottomNavigation` | Replace/keep | Existing implementation already uses documented active key, items, links and fixed mode. | Low; cart badge and route matching preserved. |
| Category/filter chips | Home/products | `Tabs` | Keep custom composition | These are filter buttons, not content tabs; ZaUI semantics would be incorrect. | Low; `Button` semantics retained. |
| Search bar | 2 routes | `Input.Search` | Replace | ZaUI owns search icon, clear behavior and Enter/search interaction. | Low; controlled value and URL handlers preserved. |
| Native review/dispute textarea | 2 fields | `Input.TextArea` | Replace | Official labeled, controlled textarea with max length and disabled/error support. | Low; handlers and validation preserved. |
| Native dispute select | 1 field | `Select` + `Select.Option` | Replace | Official mobile selection sheet, controlled value and selected label rendering. | Medium; controlled value verified by installed implementation/type contract. |
| Profile/seller avatar | 3 usages | `Avatar` | Wrap | ZaUI handles avatar presentation; wrapper preloads to retain image-error fallback. | Low; fallback and dimensions preserved. |
| Product gallery | 1 route | `Swiper` + `ImageViewer` | Replace/compose | Inline browsing and fullscreen viewing have separate documented semantics. | Medium; active index reset and thumbnail navigation preserved. |
| Profile navigation rows | 4 actions + 1 static row | `List` + `List.Item` | Compose | ZaUI supplies the list-row structure; native buttons remain nested for keyboard/touch action semantics because `List.Item` is presentational. | Low; section grouping and actions preserved. |
| Loading spinner | Shared state | `Spinner` | Keep | Already uses ZaUI for indeterminate loading. | Low. |
| Snackbar/toast | Root provider | `SnackbarProvider` | Keep | No custom toast engine exists; provider is at shared root. | Low. |
| Confirmation overlay | Shared `ConfirmModal` | `Modal` | Add thin wrapper | ZaUI owns the overlay, dismissal and button semantics; the wrapper standardizes copy, danger styling and async loading. | Low; no custom portal or dialog engine. |
| Sheet/dialog | No action menu or custom dialog | `Sheet` | No migration | Current sort/reason selection uses the installed `Select` sheet behavior; no standalone action-sheet flow exists. | No unnecessary overlay introduced. |
| Product/card compositions | Marketplace and orders | None direct | Keep custom | Domain-specific information hierarchy and actions. | Low; internal primitives use ZaUI. |
| Product image fallback | Marketplace/order media | None direct | Keep custom | Domain image failure behavior, not an avatar. | Low. |
| Status/empty/error/skeleton states | Shared feedback | None suitable direct equivalent | Keep custom | Domain messaging and skeleton composition; error retry uses ZaUI `Button`, loading uses ZaUI `Spinner`. | Low. |

## Components Replaced or Composed

### Search bar

- Before: custom wrapper around `Input` with a separate search icon and manually handled Enter/clear behavior.
- After: `Input.Search` with controlled `value`, `onChange`, `onSearch` and `allowClear`.
- Affected routes: Home and Products.
- Behavior preserved: live query state, Enter submission, clear action and URL query updates.

### Post-purchase form controls

- Before: native `textarea` and `select` styled with Tailwind.
- After: `Input.TextArea` and `Select`/`Select.Option` using the installed `zmp-ui@1.11.14` API.
- Affected route: Order detail.
- Behavior preserved: controlled text, max lengths, reason values, validation, attachment flow and submit mutations.

### Product media

- Before: one manually selected image with thumbnail buttons.
- After: ZaUI `Swiper` for inline touch browsing and `ImageViewer` for fullscreen viewing, with stable aspect-ratio geometry, valid-image filtering and existing thumbnails retained as composition.
- Affected route: Product detail.
- Behavior preserved: image order, active index, thumbnail selection, fallback image, close behavior and product-route reset; fallback and failed images are not previewable.

### Avatar

- Before: custom rounded image/initial implementations.
- After: ZaUI `Avatar`, wrapped only to preload the image and retain the existing fallback when the remote URL fails.
- Affected routes: Profile, seller detail and product detail seller metadata.

## Components Intentionally Kept Custom

- `ProductCard`, cart item layout, order/refund/dispute cards and checkout summary: domain-specific compositions.
- `ProductImage`: product image fallback and loading behavior; it is not an avatar.
- `StatusBadge`: domain status semantics not represented by a matching ZaUI primitive.
- `EmptyState` and `ErrorState`: shared domain feedback; ZaUI `Button`, `Text`, `Icon` and `Spinner` are used inside them.
- Skeleton variants in `LoadingState`: ZaUI has `Spinner`, but replacing content skeletons with a spinner would reduce loading UX.
- `FallbackAvatar`: thin ZaUI wrapper required because installed `Avatar` has no image-error callback.
- Profile action rows: composed with `List`/`List.Item`, with native buttons nested inside to retain actual button semantics because installed `List.Item` is presentational.
- Native file input: retained only as the hidden browser file picker; its visible trigger is ZaUI `Button` because the installed package has no upload primitive.

## Components Removed

- `ProfileAvatar` duplicate custom avatar implementation was consolidated into `FallbackAvatar` backed by ZaUI `Avatar`.
- No custom modal, toast, sheet, carousel library or icon dependency was found to remove.

## Dependencies

- Added: none.
- Removed: none; no third-party UI dependency was used solely by a replaced primitive.

## ZaUI / Tailwind Boundary

- ZaUI: primitive controls, states, input behavior, selection interaction, avatar presentation, navigation, loading, iconography and image interaction.
- Tailwind: page composition, safe-area/layout spacing, responsive grids, card composition, wrapping and domain-specific visuals.
- Custom domain components: marketplace and post-purchase information hierarchy plus secure file behavior.

## Regression QA

| Feature | Result |
| --- | --- |
| Auth and account linking | Static/type compatibility preserved; interactive Zalo QA not performed. |
| Marketplace/search/category | Static/type compatibility passed; interactive browser QA not performed. |
| Cart reactive updates | Unchanged; static verification passed. |
| Checkout/payment | Unchanged; static verification passed; real PayOS QA not performed. |
| Orders/reviews/refunds/disputes | Form handlers and API calls preserved; static verification passed. |
| Image viewer/gallery | ZaUI API/type integration passed; device gesture QA not performed. |
| Modal/sheet/snackbar | Existing Snackbar provider preserved; no active Modal/Sheet flow was changed. |

## Responsive QA

Static responsive classes remain mobile-first and preserve the prior 320-430px fixes. The following viewport matrix still requires manual browser/device inspection: `320x568`, `360x640`, `375x667`, `390x844`, `393x852`, `414x896`, `430x932`.

## Real Zalo QA

Not performed. The browser simulator was unavailable in the coding environment, and no real iPhone/Zalo runtime was connected.

## Backend Changes

None. No NestJS, Prisma, API, payment, auth, refund/dispute rule or storage code was modified.

## Verification

| Command | Result |
| --- | --- |
| `npm ls zmp-ui` | Passed; `1.11.14`. |
| `npm run typecheck` | Passed. |
| `npm run check:styles` | Passed; no app-owned SCSS/Sass under `src`. |
| `VITE_MINI_APP_ENV=production VITE_API_BASE_URL=https://api.example.com/api npm run build` | Passed; existing large-chunk warning only. |
| `git diff --check` | Passed. |

## Remaining Custom UI Debt

- Manual interactive QA for all listed routes and viewport matrix.
- Real Zalo iOS/Android verification for `Input.Search`, `Select`, `Swiper`, `ImageViewer`, safe areas and BottomNavigation.
- `app-config.json` confirms the app action bar is hidden, so the shared ZaUI `Header` does not duplicate native title/back chrome.
- Any future generic primitive must follow the permanent ZaUI Usage Rule in `PROJECT_CONTEXT_HANDOFF.md`.
