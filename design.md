# Design System — Cartage (`cartage.ai`) UI/UX Reference

> **Provenance:** Extracted directly from the live production HTML and stylesheets of `https://cartage.ai/` (*Wilson by Cartage*, v1) on 2026-11-28 as a public UI/UX reference. All CSS tokens, typography scales, layout ratios, shadows, radii, and motion curves below reflect observed source declarations. Cartage/Wilson brand names, logos, videos, and proprietary copy belong to their respective owners and are documented here strictly as structural and visual reference.

---

## 1. Visual Theme & Atmosphere

**Genre:** Modern-minimal editorial SaaS / humanized autonomous operations.  
**Mood:** Calm, tactile, high-craft, grounded, and quietly confident — never sci-fi, neon, or enterprise-cluttered.

Instead of dark-mode gradients or generic SaaS blue-purple cards, the interface pairs **warm espresso ink (`#25211c`)** and **warm stone-linen surfaces (`#f1efec`, `#e6e3de`)** against a **crisp white canvas (`#ffffff`)**. Vivid **Wilson Electric Blue (`#377dff` / `#1d73ed`)** and soft pastel operational pills appear sparingly as functional signals, while high-contrast dark espresso bands (`#25211c`) and ambient video stages anchor key emotional moments (Hero, Proof KPIs, Closing CTA, and Footer).

Key aesthetic pillars:
- **Regular-weight monumental typography:** Display headings rely on tight negative letter-spacing and large scale at weight `400` (`Suisse Intl`), never heavy `700/800` shouting.
- **Warm ink instead of pure black:** Every text color, border hairline, scrim, and box-shadow derives from warm espresso (`#25211c` / `rgba(37, 33, 28, ...)`), giving neutrals subtle editorial warmth.
- **Live operational realism over abstract art:** Feature cards embed realistic, animated miniature UI windows (tables, status pills, chat threads, wallet ledgers) anchored flush to the bottom of rounded linen cards.
- **Generous breathing room with deliberate rhythm shifts:** Wide vertical section spacing (`120px–200px`), sticky stacking cards, edge-masked logo marquees, and asymmetric splits prevent templated 3-card repetition.

---

## 2. Color Palette & Semantic Tokens

### Core Surfaces & Warm Neutrals

| Token | Value | Descriptive Name | Functional Role |
| :--- | :--- | :--- | :--- |
| `--surface` | `#ffffff` | Pure Canvas | Primary page background, dropdown panels, light UI mockups, inverted pill CTAs on dark |
| `--off-white` | `#f1efec` | Warm Linen | Sticky stack cards (`.scard`), testimonial card shell (`.qs`), neutral tags, mobile menu button, light footer |
| `--off-white-2` | `#e6e3de` | Warm Putty | Media loading fallback, skeleton bars (`.sa-skel`), secondary muted fill |
| `--ink` | `#25211c` | Warm Espresso Ink | Primary text, primary CTA fill (`.btn-ink`), dark hero/proof/close/footer backgrounds |
| `--ink-hover` | `#3d3831` | Roasted Espresso | Hover state for dark ink controls |
| `--ink-2` | `#666460` | Warm Slate | Secondary dark text, muted tag labels, carousel nav hover |
| `--ink-3` | `#6e6c69` | Warm Stone Muted | Lede subtitles, body descriptions, footer column headers, FAQ answers |
| `--line` | `#d3d3d2` | Soft Stone Rule | 1px horizontal dividers for FAQ items and footer base |
| `--dropzone-line` | `#b5b3b0` | Muted Pebble | Dashed borders and subtle secondary strokes |

### Opacity & Hairline Tokens (Espresso-Alpha)

| Token | Value | Functional Role |
| :--- | :--- | :--- |
| `--hairline` | `#25211c14` (`8%`) | Ultra-subtle hairline card/panel outlines |
| `--field-edge` | `#25211c24` (`14%`) | Input and table cell borders |
| `--outline-edge` | `#25211c47` (`28%`) | Secondary outline button border (`.btn-line`) |
| `--scrim` | `#25211c59` (`35%`) | Backdrop overlay scrim |

### Brand & Interactive Accents (Low Footprint: <= 5–10%)

| Token | Value | Descriptive Name | Functional Role |
| :--- | :--- | :--- | :--- |
| `--wilson-blue` | `#377dff` | Wilson Electric Blue | Keyboard focus ring, animated SVG data wires, video stage base fill |
| `--link` | `#1d73ed` | Cobalt Signal Blue | Inline links, `"See how →"` card links, small quote stats, link hovers |
| `--wilson-blue-deep` | `#0053ec` | Deep Signal Blue | High-contrast brand accent |
| `--wilson-blue-deep-on-ink` | `#6f9eff` | Luminous Signal Blue | Accessible blue accent on dark `#25211c` surfaces |
| `--wilson-blue-pale` | `#b9d4ff` | Sky Wash Blue | Dark-footer link hover, subtle highlight flashes (`--voice-wash`, `--nav-wash`) |

### Operational Status Pills, Dots & Spotlight Accents

Used inside embedded product UIs, status chips, and testimonial spotlight blocks:
- **Blue (`--tone-blue` / `--dot-blue`):** Pill `#bae3ff`, dot `#5aa9ff` / `#2a6ee0` (*Quote / In-progress*)
- **Green (`--tone-green` / `--dot-green`):** Pill `#bdf2a6`, dot `#7fd15c` / `#16883a` (*In transit / Verified*)
- **Yellow / Amber (`--tone-yellow` / `--dot-yellow`):** Pill `#ffd45c`, dot `#f2b53a` / `#d99a00` (*Ready / Pending*)
- **Peach / Cream:** `#ffdaa0` (`--tone-peach`), `#fff3d1` (`--tone-cream`)
- **Lilac:** `#ebdcff` (`--tone-lilac`), dot `#9b7be0`
- **Red / Alert:** Pill `#ffd0c9` (`--tone-red`), text `#8f2a2a` (`--tone-red-ink`), dot `#e5534b` / `#cc3d1a` (*At risk / Held*)
- **Testimonial Spotlight Accents (`--qs-c`):** `#73adff` (Sky Blue), `#eda420` (Amber Gold), `#e35826` (Signal Vermilion) — each colors both the oversized opening quote mark and the solid stat tile on that card.

### Canonical CSS `:root` Token Block

```css
:root {
  --ink: #25211c;
  --ink-hover: #3d3831;
  --ink-2: #666460;
  --ink-3: #6e6c69;
  --line: #d3d3d2;
  --dropzone-line: #b5b3b0;
  --off-white: #f1efec;
  --off-white-2: #e6e3de;
  --surface: #ffffff;
  --hairline: #25211c14;
  --field-edge: #25211c24;
  --outline-edge: #25211c47;
  --scrim: #25211c59;

  --wilson-blue-deep: #0053ec;
  --link: #1d73ed;
  --wilson-blue-deep-on-ink: #6f9eff;
  --wilson-blue: #377dff;
  --wilson-blue-pale: #b9d4ff;

  --shadow-hairline: 0 0 0 1px rgba(37, 33, 28, 0.08);
  --shadow-rest: 0 0 0 1px rgba(37, 33, 28, 0.07), 0 1px 2px rgba(37, 33, 28, 0.04);
  --shadow-float: 0 12px 32px rgba(37, 33, 28, 0.12), 0 2px 6px rgba(37, 33, 28, 0.06), 0 0 0 1px rgba(37, 33, 28, 0.05);
  --shadow-active: 0 24px 60px rgba(37, 33, 28, 0.14), 0 0 0 1px rgba(37, 33, 28, 0.05);
  --focus-ring: 0 0 0 2px #ffffff, 0 0 0 4px #377dff;

  --radius-pill: 999px;
  --radius-14: 14px;
  --radius-10: 10px;
  --radius-8: 8px;
  --radius-6: 6px;
  --radius-full: 50%;

  --font-sans: "Suisse Intl", system-ui, sans-serif;
  --font-mono: "Geist Mono", ui-monospace, monospace;
}
```

---

## 3. Typography Rules & Scale

### Font Pairing (2-Family System)
- **Primary Display & Body (`--font-sans`):** `"suisse"` / `"Suisse Intl"`, falling back to `system-ui, sans-serif`. Loaded strictly in weights **`400` (Regular)** and **`500` (Medium)** with `font-style: normal`.
- **Technical & Numerical Accent (`--font-mono`):** `"Geist Mono"`, falling back to `ui-monospace, monospace`. Always paired with `font-variant-numeric: tabular-nums` for live dollar counters, timestamps, rates, and telemetry.

### Typography Discipline
- **Zero bold display headings:** `h1`, `h2`, and `h3` display titles stay at `font-weight: 400`. Emphasis is achieved through monumental scale and tight negative tracking (`-0.04em` to `-0.055em`), never `700+` weight or italics.
- **Weight `500` is reserved** for small UI touchpoints: pill buttons, hero kickers, feature trio headings (`.trio h3`), marquee text, and oversized quote marks (`.qs-mark`).
- **Optical wrapping:** Headings and short paragraphs use `text-wrap: balance`; long-form quotes, captions, list items, and FAQ answers use `text-wrap: pretty`. Smooth font rendering (`-webkit-font-smoothing: antialiased`) is enabled globally on `.v1`.

### Landing Page Fluid Type Scale

| Role / Class | Desktop Size | Line Height | Weight | Letter Spacing | Mobile (`<= 640px`) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| Hero Display (`h1.h-xl`) | `clamp(56px, 6.8vw, 128px)` | `0.98` | `400` | `-0.05em` | `min(44px, 10.6vw)` / `48px`, LH `1.02`, LS `-0.04em` |
| Close Display (`.h-xl`) | `clamp(40px, 5.4vw, 72px)` (up to `104px`) | `0.98–1.0` | `400` | `-0.05em` to `-0.045em` | `32px`, LH `1.08`, LS `-0.035em` |
| Section Heading (`.h-l`) | `clamp(40px, 5.4vw, 72px)` | `1.0` | `400` | `-0.045em` | `32px`, LH `1.08`, LS `-0.035em` |
| Stack Card Title (`.scard h3`) | `clamp(52px, 4.4vw, 64px)` | `1.0` | `400` | `-0.04em` | `30px`, LH `1.05` |
| Medium Heading (`.h-m`) | `clamp(26px, 2.6vw, 34px)` | `1.1` | `400` | `-0.025em` | `22px`, LH `1.18`, LS `-0.02em` |
| Spotlight Quote (`.qs blockquote`) | `clamp(26px, 2.5vw, 40px)` | `1.22` | `400` | `-0.02em` | `22px`, LH `1.3` |
| Spotlight Stat (`.qs-n`) | `clamp(96px, 11vw, 184px)` | `0.9` | `400` | `-0.055em` | `76px` |
| Proof KPI Numeral (`.stats .n`) | `clamp(40px, 4.6vw, 64px)` | `1.0` | `400` | `-0.04em` | `36px` |
| Lede / Subtitle (`.lede`) | `clamp(18px, 1.5vw, 21px)` | `1.4` | `400` | `-0.01em` | `18px`, LH `1.45` |
| Feature Trio Title (`.trio h3`) | `21px` | `1.2` | `500` | `-0.015em` | `20px` |
| FAQ Summary (`.faq summary`) | `19px` | `1.3` | `400` | `-0.01em` | `17px` |
| Body Base (`.v1`) | `15px` | `1.5` | `400` | `0` | `16px` (`p`) |
| Nav / Header CTA | `15px` | `1` | `400` / `500` | `0` | `22px` drawer links |

### In-Product UI Scale (`--text-t-*` tokens)
- `display`: `400 66px/1 var(--font-sans)`
- `h1`: `400 44px/1.04 var(--font-sans)`
- `h2`: `400 36px/1.08 var(--font-sans)`
- `h3`: `400 22px/1.2 var(--font-sans)`
- `heading`: `500 15px/1.4 var(--font-sans)`
- `body`: `400 14px/1.45 var(--font-sans)`
- `secondary`: `400 13px/1.45 var(--font-sans)`
- `label` / `eyebrow`: `400 12px/1.3 var(--font-sans)`
- `meta`: `400 11px/1.3 var(--font-mono)`
- `stat`: `400 30px/1.1 var(--font-mono)`

---

## 4. Layout Principles, Containers & Grid System

### Container Strategy (`.wrap` & `.wide`)
- **Standard (`641px–1440px`):** `max-width: 1200px`, `margin: 0 auto`, `padding: 0 48px` (Hero/Close wide cards allow `1240px–1376px` with `32px` side padding).
- **Ultrawide (`>= 1441px`):** `max-width: none`, fluid horizontal gutters `padding: 0 clamp(80px, 7vw, 180px)` (`clamp(32px, 2.5vw, 60px)` for full-bleed stages).
- **Mobile (`<= 640px`):** `.wrap` uses `padding: 0 20px`; `.wide` uses `padding: 0 12px`, while full-width video stages bleed edge-to-edge (`padding: 0`, `border-radius: 0`).

### Spacing & Vertical Cadence
- **Base scale:** `4px, 6px, 8px, 12px, 14px, 20px, 24px, 36px, 48px`.
- **Section rhythm:** Major sections use `padding-top: clamp(120px, 14vw, 200px)` (collapsing to `88px` on mobile, with tightened `clamp(48px, 5vw, 72px)` top spacing between the Omnichannel Trio and Dark Proof Stage so paired visual sections flow together).
- **Measure discipline:** Headings are strictly constrained via `ch` units (`max-width: 11ch–18ch` for display headings, `30ch–38ch` for card copy, `56ch` for FAQ answers) to guarantee balanced line breaks without awkward widows.

### Responsive Breakpoints
- **`<= 960px` (Tablet / Small Laptop):** Desktop nav collapses into the CSS-checkbox mobile drawer (`.hdr-menu` + `.mnav`), 3-column `.trio` stacks to 1 column, 4-column `.stats` drops to 2x2, `.faq-grid` (5fr/7fr) stacks to 1 column, and `.qs-track` shows 2 cards.
- **`<= 640px` (Mobile):** Video stages go edge-to-edge (`border-radius: 0`), Dark Proof drops video to a clean `#25211c` block with hairline-divided KPI rows, spotlight testimonial cards reorder their stat block above the quote (`order: -1`), and stack cards clamp UI mockup height to `290px`.

---

## 5. Geometry, Elevation & Shadows

### Radius Hierarchy
- **Pill (`999px`):** All primary/secondary CTA buttons, header CTA, mobile icon menu trigger, operational status tags (`.sa-tag`), and `.trio-tick` icon badges.
- **Architectural Container (`24px` desktop / `18px` mobile):** Sticky stack cards (`.scard`), rounded video stages (`.stage`), spotlight quote cards (`.qs`), and the closing CTA card (`.close-card`).
- **Nested Panel (`14px`):** Floating navigation dropdown (`.navdrop-panel`) and inner colored stat block (`.qs-stat`).
- **UI Window & Item (`10px` / `8px` / `6px`):** Dropdown link hover pills (`10px`), bottom-docked product UI mockups (`10px 10px 0 0` or `12px 12px 0 0`), and micro app icons (`7px–9px`).

### Shadow & Depth Philosophy
- Surfaces stay predominantly **flat and layered via tonal contrast** (`#ffffff` vs `#f1efec` vs `#25211c`) or `1px` espresso hairlines (`rgba(37, 33, 28, 0.08)`).
- **Sticky Stack Cards** cast an upward shadow (`0 -1px 0 rgba(37,33,28,0.04), 0 -18px 40px -24px rgba(37,33,28,0.22)`) so each incoming card visibly slides over the previous one.
- **Floating Menus & Embedded Windows** use diffused multi-stop warm shadows (`--shadow-float` and `0 30px 70px -20px rgba(37,33,28,0.35)`), never harsh black drop shadows.

---

## 6. Component Specifications

### A. Sticky Adaptive Header (`72px` height)
- **Surface:** `position: sticky; top: 0; z-index: 50; background: rgba(255, 255, 255, 0.78); backdrop-filter: saturate(180%) blur(20px)`.
- **Adaptive Modes:**
  - `.hdr-on-video`: Transparent background, no backdrop blur, floating cleanly over the full-bleed hero video.
  - `.hdr-on-dark`: `rgba(37, 33, 28, 0.86)` background with `#ffffff` links and inverted white pill CTA.
- **Layout:** Left brand wordmark (`26px` height) -> `flex-grow: 1` spacer -> 3 concise nav links (`15px`, `gap: 28px`, with hover/focus dropdown panel `min-width: 200px`, `padding: 8px`, `border-radius: 14px`) -> single compact dark pill CTA (`height: 40px`, `padding: 0 20px`, `#25211c`).

### B. Pill Buttons & `.roll` Hover Microinteraction
- **Primary Dark Pill (`.btn-ink`):** `height: 52px; padding: 0 28px; border-radius: 999px; background: #25211c; color: #ffffff; font-size: 16px; font-weight: 500`.
- **Primary Inverted Light Pill (`.hero-ov-btn`, `.close-card .btn-ink`):** `#ffffff` fill with `#25211c` ink — used on dark/video backgrounds.
- **Secondary Outline Pill (`.btn-line`):** Transparent fill, `#25211c` text, `box-shadow: inset 0 0 0 1px rgba(37, 33, 28, 0.28)` (`rgba(255, 255, 255, 0.4)` on dark).
- **Signature Roll Hover (`.roll`):** Link label sits inside `overflow: hidden` with `text-shadow: 0 2.6em currentColor`. On `:hover` or `:focus-visible`, `.roll` shifts `transform: translateY(-2.6em)` over `0.4s cubic-bezier(0.2, 0.8, 0.2, 1)`, creating a crisp vertical slot-machine text swap without layout shift.

### C. Sticky Stacking Feature Cards (`#what-stack`, `.scard`)
- **Layout:** Centered section title + lede, followed by a `max-width: 880px` vertical stack of `4` sticky cards (`top: 96px, 112px, 128px, 144px` on desktop) that layer progressively during scroll.
- **Card Anatomy:** `#f1efec` surface, `border-radius: 24px`, `padding: 56px 48px 0`, centered header (`h3`, `max-width: 34ch` body in `#6e6c69`, cobalt `See how →` link), and a bottom-anchored `.sc-art` container (`width: 620px–720px` desktop) holding an animated product UI window clipped flush at the bottom edge (`border-radius: 10px 10px 0 0`).

### D. Video Stage & Scrim (`.hero-ov`, `#roles .stage`, `#proof .stage`)
- **Full-Bleed Hero (`.hero-ov`):** `margin-top: -72px`, `height: 100svh` (`min-height: 600px; max-height: 1000px`), looping background video covered by a compound dark veil (`linear-gradient(180deg, rgba(20,18,15,0.55), transparent 22%)` + centered radial vignette `rgba(20,18,15,0.62) -> 0.38`) with centered white text (`text-shadow: 0 2px 30px rgba(20,18,15,0.45)`).
- **Contained Rounded Stages (`.stage`):** `border-radius: 24px`, `height: min(92vh, 860px)`, `min-height: 620px`, `overflow: hidden`. Used both as clean visual showcase (`#roles`) and with dark vertical scrim + overlaid 4-column KPI grid (`#proof`).

### E. Logo Marquee (`.logos`, `.mq`)
- Single horizontal track (`gap: 80px`), `height: 28px` customer logos rendered in muted monochrome (`opacity: 0.55; filter: grayscale(1)`), clipped on left/right edges with `mask-image: linear-gradient(90deg, transparent, #000 12%, #000 88%, transparent)`, scrolling seamlessly at `60s linear infinite`.

### F. Spotlight Testimonial Carousel (`#voices`, `.qs`)
- **Scroll-Snap Track:** Horizontal `scroll-snap-type: x mandatory` track with hidden scrollbar and subtle text-arrow controls (`.vs-btn`).
- **Card Anatomy (`.qs`):** `min-height: 500px`, `padding: 14px`, `border-radius: 24px`, `#f1efec` outer shell, 2-column grid (`1.55fr / 1fr`, `gap: 14px`):
  - **Left (`.qs-main`):** Giant colored `“ ` mark (`clamp(120px, 11vw, 176px)`, weight `500`), editorial blockquote (`clamp(26px, 2.5vw, 40px)`), bottom-aligned author/role `figcaption`.
  - **Right (`.qs-stat`):** Inset solid color tile (`border-radius: 14px`, `background: var(--qs-c)`), bottom-aligned giant stat numeral (`clamp(96px, 11vw, 184px)`) and short descriptor.

### G. Asymmetric 5/7 FAQ Accordion (`#faq`)
- **Layout:** `grid-template-columns: minmax(0, 5fr) minmax(0, 7fr)`, `gap: 64px`.
- **Accordion Items (`.faq`):** Native `<details>` / `<summary>` elements separated by `1px solid #d3d3d2` top/bottom hairlines, `padding: 24px 0`, right-aligned `14px` CSS `+` icon (`::before`/`::after`) whose vertical bar rotates `90deg -> 0deg` on `[open]` over `0.2s`.

### H. Closing Conversion Band & 4-Zone Footer (`#close`, `.ftr-light.ftr-ink`)
- **Desktop Merge:** `.close-sec` and `footer` unite into a continuous `#25211c` espresso dark block (`padding: clamp(120px, 13vw, 190px) 0` for the CTA stage, `64px 0 56px` for the footer).
- **Footer Layout:** Brand mark (`40px` height) pushed left (`margin-right: auto`) + 3 compact link columns (`Product`, `Company`, `Legal`) with `12px` muted headers and `14px` links (`gap: 8px`), followed by a `1px` hairline-bordered base row (`Built by the team at [Logo]` left, social icon right).

---

## 7. Landing Page Macrostructure (Top-to-Bottom Blueprint)

1. **Sticky Adaptive Navbar (`72px`)** — Brand mark + 3 links (1 dropdown) + 1 pill CTA.
2. **Full-Bleed Ambient Video Hero (`100svh`)** — Kicker + 3-4 word `h1.h-xl` + 1-line `.lede` + 1 white pill CTA.
3. **Monochrome Logo Marquee** — Edge-faded grayscale customer trust strip (`60s` loop).
4. **Sticky Stacking Product Showcase (`4` cards)** — Centered heading/lede + `880px` vertical stack of `#f1efec` cards with live bottom-docked UI mockups.
5. **Omnichannel Video Stage + 3-Column Feature Trio** — Centered heading/lede + `24px`-rounded video stage + iconless `3`-column editorial takeaways.
6. **Dark Video Proof Band + Live Counter + 4-Up KPIs** — `24px`-rounded dark stage + left-aligned headline + tabular `Geist Mono` counter + `4`-column numeric proof grid.
7. **Spotlight Testimonial Carousel (`3+` slides)** — Oversized quote + solid-color stat block + secondary outline CTA (`Read the case studies →`).
8. **Asymmetric 5/7 FAQ Accordion (`8` items)** — Left heading + right native `<details>` list.
9. **Dark Espresso Closing Band + 4-Zone Footer** — Animated brand mark + closing statement + single white pill CTA + minimal 3-column dark footer.

---

## 8. Motion, Microinteractions & Accessibility

- **Staggered Hero Entrance (`.intro`):** `1.1s cubic-bezier(0.2, 0.7, 0.2, 1)` fading in from `translateY(14px)` with `0s`, `0.12s`, `0.24s`, `0.4s` delays.
- **Scroll Reveals (`.rv`):** `0.75s cubic-bezier(0.25, 1, 0.5, 1)` from `translateY(20px)` (`24px` on mobile).
- **CSS Scroll-Driven Zoom (`@supports (animation-timeline: view())`):** `.grow` / `.hero-demo .wt` smoothly scale from `scale(0.9)` (`border-radius: 40px`) to `scale(1)` (`border-radius: 24px`) across `entry 0 cover 45%`.
- **Live Telemetry Micro-Animations (`.sa-*`):** Pulsing `6px–7px` status dots (`st-pulse` `1.1s`), shimmering status text (`sa-shim` `2.2s`), flowing dashed SVG connectors (`sa-flow` `0.6s`), and subtle character animation (`wilsonSmirk` `3s`).
- **Reduced Motion Compliance:** Every keyframe and transition (`.mq-track`, `.roll`, `--st-blink`, `.faq-i`, `.trio-tick`, `.sa-*`, `.wm`) is explicitly disabled or snapped to instant state under `@media (prefers-reduced-motion: reduce)`.
- **Focus States:** Crisp double-ring `--focus-ring: 0 0 0 2px #ffffff, 0 0 0 4px #377dff`.

---

## 9. Copy & UX Voice Guardrails

- **Short declarative headings:** 3–8 words max (`Your last logistics hire.`, `The labor.`, `Wilson, answered.`).
- **Single-sentence ledes:** Plain, concrete operational language explaining *what* happens without buzzwords.
- **One primary CTA action:** Consistent `"Book a demo →"` across header, hero, and closing band; secondary navigation uses subtle `"See how →"` text links or a single `"Read the case studies →"` outline pill.
- **Anti-patterns to avoid:**
  - Do **not** add bold `700+` weights or italic emphasis inside headings.
  - Do **not** use generic cool grays (`#f8fafc` / `#000000`) or multi-stop gradient buttons.
  - Do **not** replace realistic bottom-docked product UI mockups with generic abstract blobs or stock illustrations.
  - Do **not** pack sticky stack cards or testimonials into uniform 3-column SaaS feature card grids.
