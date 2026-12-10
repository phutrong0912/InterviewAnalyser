# Design System Master File — InterviewIQ (Red Noir)

> **LOGIC:** When building a specific page, first check `design-system/interviewiq/pages/[page-name].md`.
> If that file exists, its rules **override** this Master file.
> If not, strictly follow the rules below.

---

**Project:** InterviewIQ  
**Category:** AI Interview Coaching & Performance Analytics SaaS  
**Theme:** Red Noir (Dark-first with Warm Cream Light Mode; preference stored in `localStorage` under `iq-theme-v2`)  
**Design Dials (ui-ux-pro-max):** Motion 4/10 (Standard) | Density 6/10 (Standard)

---

## Global Rules

### Color Palette (Dark — Default)

| Role | Hex / Value | CSS Variable |
|------|-------------|--------------|
| Canvas Background | `#070506` | `--bg` |
| Surface | `#100A0C` | `--surface` |
| Elevated Surface | `#160E11` / `#1F1418` | `--surface-2` / `--surface-3` |
| Primary Brand Accent | `#C2144F` | `--accent` |
| Deep Brand | `#810B38` | `--accent-deep` |
| Accent Strong (Hover) | `#E0185C` | `--accent-strong` |
| Warm Beige Accent | `#DCC3AA` | `--accent-2` |
| Primary Text | `#F6EFE6` | `--text` |
| Secondary Text | `#DED2C5` | `--text-2` |
| Muted Text (WCAG AA) | `rgba(246, 239, 230, 0.72)` | `--text-3` |
| Border / Strong | `rgba(255, 255, 255, 0.09)` / `0.16` | `--border` / `--border-strong` |
| Success | `#4BBD79` | `--success` |
| Warning | `#E2A552` | `--warn` |
| Error / Destructive | `#EF6A5F` | `--error` |

### Color Palette (Light — `.light`)

| Role | Hex / Value | CSS Variable |
|------|-------------|--------------|
| Canvas Background | `#F4E9DC` | `--bg` |
| Surface | `#FDF8F1` | `--surface` |
| Primary Brand Accent | `#810B38` | `--accent` |
| Primary Text | `#3A0F18` | `--text` |
| Secondary Text | `#5D232C` | `--text-2` |
| Muted Text (WCAG AA) | `rgba(58, 15, 24, 0.76)` | `--text-3` |

### Typography

- **Display / Heading Font:** `Manrope` (`--font-display`, weights 700–800, tight tracking `-0.02em` to `-0.035em`, `text-wrap: balance`)
- **Body Font:** `Inter`, system-ui, sans-serif (base `14px`, line-height `1.55`)
- **Numeric Data:** Always apply `tabular-nums` on KPI counters, scores, timers, and table metrics.

### Layout & Navigation Patterns (`ui-ux-pro-max`)

- **Desktop Top Navigation**: Floating glassmorphic `.nav-pill` (`backdrop-filter: blur(18px)`), inline primary routes, signed-in user avatar pill, Settings, Theme toggle, and primary CTA (`New Analysis`).
- **Mobile Navigation**: Fixed glassmorphic `.bottom-nav` dock (`≤ 5` core destinations: Home, Analyze, Live, Coach, History) with `min-height: 48px` touch targets and `safe-area-inset-bottom` padding, plus slide-in drawer for secondary actions.
- **Auth Shell**: Split editorial layout on desktop (`LoginPage.jsx`) with Red Noir atmosphere, value highlights, accessible password visibility toggle, and inline alert states.
- **Dashboard (`HomePage.jsx`)**: Unified KPI overview + recent activity table combining both Video Analyses and Live Interview sessions, paired with a gradient `AreaChart` trend.

---

## Anti-Patterns (Do NOT Use)

- ❌ **Emojis as UI icons** — Always use `lucide-react` SVG icons with `aria-hidden` on decorative icons.
- ❌ **Missing `cursor: pointer`** — Every interactive button/card/chip must declare pointer cursor.
- ❌ **Low-contrast muted text** — Maintain WCAG AA 4.5:1 contrast in both Dark and Light modes.
- ❌ **Layout-shifting hovers** — Use `translateY(-1px/-2px)` and shadow/border transitions (150–280ms), never scale transforms that reflow siblings.
- ❌ **Invisible focus states** — Keep `*:focus-visible` 2px solid `--accent-strong` with `outline-offset: 2px`.
- ❌ **Content obscured by fixed mobile nav** — Main content reserves bottom clearance (`pb-24 lg:pb-20`).

---

## Pre-Delivery Checklist (`ui-ux-pro-max-skill`)

- [x] Consistent `lucide-react` SVG icons (no emoji icons)
- [x] `cursor-pointer` on all clickable elements
- [x] Smooth transitions (150–300ms) & `prefers-reduced-motion` respected
- [x] WCAG AA contrast on Dark & Light modes (`--text-3` upgraded to `.72` / `.76`)
- [x] Visible `:focus-visible` keyboard focus rings & skip-to-main-content link
- [x] Touch targets ≥ 40–48px on buttons, icon actions, drawer links, and mobile bottom dock
- [x] Responsive across 375px, 768px, 1024px, 1440px with no horizontal overflow
- [x] `npm run lint && npm run build` passes with 0 errors
