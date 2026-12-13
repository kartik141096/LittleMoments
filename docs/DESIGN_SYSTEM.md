# Design system

> **Current theme: Dark Glass (Apple Liquid Glass inspired, dark appearance) — adopted 1 Dec 2026.**
> Smoky translucent glass with luminous edges over a deep backdrop; system typeface (San Francisco / Roboto); capsule controls; iOS dark-mode blue accent `#0A84FF`; light text.
>
> - **Backdrop:** the child's latest memory photo (thumbnail), heavily blurred and dimmed under a dark gradient, so the glass frosts a real photo. Without photos, a calm deep gradient. Held in memory only, cleared on sign-out, never shown on signed-out screens (`stores/ambientStore.ts`, `components/Backdrop.tsx`).
> - Earlier iterations (light glass over colour orbs / vivid shapes) were removed at the user's request.
> - **Capability validation** (`apps/mobile/src/theme/glassMode.ts`, `GlassModeProvider.tsx`): each device is validated once at startup and the material chosen accordingly. Apple's Liquid Glass is only activated when the device is iOS **and** `isGlassEffectAPIAvailable()` **and** `isLiquidGlassAvailable()` all pass (each check isolated in try/catch). A render-time error boundary falls back to blur if the native view still fails.
>
>   | Mode | When | Material |
>   |---|---|---|
>   | `liquid` | iOS 26+, all checks pass | Native Liquid Glass (`expo-glass-effect`) |
>   | `blur` | Other iOS, and **Android 12+ (API 31+)** | Real live blur: iOS dark system materials; Android native RenderEffect blur (`expo-blur` `dimezisBlurViewSdk31Plus`, dark tint). Smoky veil, luminous rim, faint sheen |
>   | `fresh` | Android 11 and older / anything else | **Fresh Glass**: layered smoky gradient, luminous rim (bright top edge → faint bottom), faint sheen — no live blur |
>
>   Android blur wiring (`BackdropScope.tsx`): each screen renders its backdrop inside a `BlurTargetView`; glass in that screen blurs it (a blur surface must never be inside its own target). The focused screen registers its target so the floating tab bar (outside screens) can blur it too. Any Android glass without a target falls back to Fresh Glass.
>   | `solid` | Reduce Transparency is on | Opaque dark surfaces, no photo backdrop |
>
> - `Glass` component (`apps/mobile/src/components/Glass.tsx`) renders the chosen material.
> - Floating capsule tab bar with a tinted glass Capture button; tab screens reserve bottom space via `TabBarInsetContext`.
> - Token names below were kept so screens didn't need rewriting, but their values changed — see the role mapping at the top of `apps/mobile/src/theme/index.ts`. The palette and typography tables below describe the **original warm theme** and are superseded by the theme file.

Little Moments should feel like opening a beautifully bound journal — warm paper, quiet ink, generous margins. It is **child-centred, not childish**.

## Principles

1. **Content first.** Photos and words are the colour. Chrome stays quiet: ivory surfaces, charcoal ink, sage accents.
2. **One primary action per screen.** Everything else is secondary or tucked into a sheet.
3. **Typography carries emotion.** Serif for what the parent wrote (titles, stories, letters); sans-serif for interface.
4. **Soft, not cute.** Rounded corners, hairline borders, gentle shadows. No cartoons, no confetti, no saturated gradients.
5. **Calm motion.** 200–280 ms ease-out; fades and gentle lifts. Respect "Reduce Motion".
6. **Kind words.** Copy is warm and never guilt-inducing ("Add a little moment from today", never "You haven't posted in 7 days!").

## Colour tokens

| Token | Hex | Use |
|---|---|---|
| `ivory` | `#FAF7F2` | App background |
| `cream` | `#F5EFE6` | Raised surfaces, input fill, cards |
| `sand` | `#DCCDBB` | Hairline borders, dividers, placeholder blocks |
| `sage` | `#A8B8A0` | Soft accents, selected chips, progress tracks |
| `moss` | `#7E9278` | Primary actions, active tab, links |
| `mossDeep` | `#66795F` | Pressed primary, text on sage |
| `peach` | `#EAC6B5` | Warm highlights (milestones, letters), the Capture button halo |
| `ink` | `#343632` | Primary text |
| `inkSoft` | `#5E605B` | Secondary text |
| `mist` | `#888780` | Tertiary text, captions, icons at rest |
| `danger` | `#B5654F` | Destructive actions (muted terracotta, never alarm red) |
| `white` | `#FFFFFF` | Text on moss |

Contrast: `ink` on `ivory` ≈ 11.6:1; `inkSoft` on `ivory` ≈ 6.2:1; `white` on `moss` ≈ 3.6:1 → primary buttons use 17 pt semibold text (large text AA). `mist` is used only for non-essential captions ≥ 13 pt.

## Typography

- **Serif — Fraunces** (variable, soft optical sizes): memory titles, story body on detail, letters, greetings, empty-state headlines.
- **Sans — Inter**: all UI, labels, buttons, metadata.

| Style | Family | Size / line | Weight |
|---|---|---|---|
| `display` | Fraunces | 34 / 40 | 500 |
| `title1` | Fraunces | 26 / 32 | 500 |
| `title2` | Fraunces | 21 / 28 | 500 |
| `title3` | Inter | 17 / 24 | 600 |
| `body` | Inter | 16 / 24 | 400 |
| `story` | Fraunces | 18 / 29 | 400 |
| `callout` | Inter | 15 / 22 | 500 |
| `caption` | Inter | 13 / 18 | 500 |
| `overline` | Inter | 11 / 14, letter-spacing 1.2, uppercase | 600 |

Dynamic Type is respected (`allowFontScaling`), capped at 1.4× for layout-critical labels.

## Spacing, radii, elevation

- Spacing scale (pt): `4, 8, 12, 16, 20, 24, 32, 40, 56`. Screen gutter **20**.
- Radii: `sm 8` (chips), `md 14` (inputs, buttons), `lg 20` (cards, media), `xl 28` (sheets), `full`.
- Elevation: one soft shadow only — `ink` at 6% opacity, y 6, blur 18. Most surfaces use a hairline `sand` border instead of shadow.
- Touch targets ≥ 44 × 44 pt.

## Components

| Component | Notes |
|---|---|
| `Button` | variants `primary` (moss), `secondary` (cream + sand border), `ghost`, `danger`; sizes `md`/`lg`; loading state keeps width |
| `IconButton` | 44 pt round, optional label for a11y |
| `TextField` | label above, cream fill, focus ring moss, error text in `danger` below; `multiline` story variant uses serif |
| `SearchField` | pill, leading icon, clear button |
| `Sheet` | bottom sheet with grabber, `xl` radius, backdrop fade |
| `Dialog` / `ConfirmDialog` | centred, serif title, destructive confirmation names the thing being deleted |
| `Toast` | top, ivory on ink, auto-dismiss 3 s, `role=alert` |
| `MemoryCard` | cover media (4:5) or serif quote for text-only memories, date overline, title, two-line story, media count chip |
| `TimelineItem` | date rail on left (day number + weekday), card on right |
| `MediaThumb` | `expo-image` with blur-hash-like sand placeholder, video duration badge, audio waveform glyph |
| `AlbumCard` | stacked-paper look (Phase 4) |
| `TagChip` | selectable, `sm` radius, sage when selected |
| `FilterBar` | horizontally scrolling chips |
| `EmptyState` | soft line illustration (simple vector shapes only), serif headline, one gentle action |
| `LoadingState` | skeleton blocks in `cream`/`sand`, shimmer disabled under Reduce Motion |
| `ErrorState` | calm message + "Try again" |
| `UploadProgress` | thin sage track, per-file row with retry |
| `DateField` | native date picker in a sheet; shows "Today" / "Yesterday" / formatted date |
| `Avatar` | circle, initials fallback on peach |
| `ListRow` | settings rows with chevron |
| `BottomTabBar` | custom: 4 icons + raised round Capture button (moss with peach halo) |

## Iconography

`@expo/vector-icons` **Feather** set (thin, rounded strokes) at 22 pt, `mist` at rest, `moss` active.

## Copy guide

- Address the parent warmly; address the child by name: "Mila is 8 months old today."
- Dates: "Tuesday, 3 December 2026"; relative for recent ("Today", "Yesterday").
- Empty states invite, never scold: *"Your first little moment is waiting. Capture a photo, a sound, or a few words about today."*
- Singapore/British English spelling throughout ("colour", "personalise", "favourite").
