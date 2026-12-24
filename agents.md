Stack

    frontend/ — React 19 + Vite 8 + TypeScript + TailwindCSS 3.4 (JIT) + Framer Motion + React Router v7
    backend/ — Express + TS. DO NOT modify for UI tasks.
    Dark mode: existing class strategy via ThemeContext (check tailwind.config.js darkMode).

Commands

    Build + typecheck: cd frontend && npm run build — run after every batch; ZERO TS errors required.
    Typecheck only: cd frontend && npx tsc --noEmit.
    Do not leave dev servers running; verify via build.

Non-negotiable rules

    Strict TS: no any/as any; catch blocks use unknown + instanceof Error.
    NEVER construct Tailwind classes dynamically (no bg-${color}-100). Static literals only — JIT purging deletes dynamic classes.
    UI-only refactor: do NOT touch data fetching, routing, auth, Supabase, upload/admin logic, or SEO markup (SEO.tsx, seoConfig.ts, JSON-LD, Breadcrumb.tsx, sitemap.xml, robots.txt, react-helmet-async usage).
    SAUCoverPageGenerator preview must stay print-safe: white bg, black text, A4, @media print intact; DOCX export must keep working unchanged.
    Icons only from src/components/icons.tsx (typed props, className override). No emojis as UI icons. New icons go there.
    Keep Vercel Analytics, react-hot-toast, IntersectionObserver cleanup patterns intact.
    Delete files you orphan (e.g. HeroParticles.tsx, DeveloperBadge.tsx after removal) — no dead code.

Design system (authoritative — see docs/ui-audit.md)
Tokens — CSS variables in index.css (:root light, .dark dark), mapped in tailwind.config.js as rgb(var(--x) / <alpha-value>):

surface-canvas #F8FAF8 / #0D140F · surface-card #FFFFFF / #141F17 ·border-subtle #E2E8E3 / #233327 · brand-primary #1B5E38 / #4ADE80 ·brand-secondary #8B5E14 / #FBBF24 · text-primary #111C13 / #F0FDF4 · text-muted #4B5E4F / #9BB0A0Replace ALL arbitrary bg-[#…]/text-[#…]/border-[#…] hexes with these tokens.
Typography

    Inter + Noto Sans Bengali, weights 400/500/600, Google Fonts with preconnect in index.html.
    fontFamily: Inter, 'Noto Sans Bengali', ui-sans-serif, system-ui, sans-serif
    Bangla body line-height ≥ 1.6 (leading-relaxed on body copy).
    font-bold/font-extrabold → font-semibold; body text font-normal.

Shape & elevation

    Only rounded-md (controls) and rounded-lg (cards/modals). Remove rounded-xl/2xl/3xl and rounded-full on rectangular buttons.
    Borders over shadows: 1px border-subtle; shadow-sm only on truly floating layers (sticky navbar, open dropdown, modal).
    Cards: flat, hover = hover:border-brand-primary/50 transition-colors duration-150. No hover translate, no gradient top bars, no bg-clip-text.

Motion

    No animate-ping/pulse/bounce loops. No canvas particles.
    ScrollReveal: respect useReducedMotion(); disabled below sm: screens.
    No whileHover y-shifts.

Accessibility

    Every interactive element: focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2.
    Mobile touch targets ≥ 44×44px. Icon-only buttons need aria-label.
    Replace hardcoded "→" with ArrowRightIcon (add to icons.tsx).
    Muted text = text-muted token only (replace text-gray-400/500).

## Regression Prevention (added 2026-11-04 — read before any change)

1. **Contributor lookups:** question/material records store the uploader's
   EMAIL. `/api/contributors` profiles carry BOTH `id` (UUID) and `email`.
   Always match **email → email** (before `backend/db/003`), or `uploader_id` → `id` (after it). Comparing email to UUID yields "Unknown"
   everywhere (bug fixed in 233b745 after a refactor broke it).
2. **Local debugging first step:** check `http://localhost:5000` responds
   "API is operational." AND `frontend/.env` has
   `VITE_API_URL=http://localhost:5000` BEFORE debugging "missing uploads"
   or "Unknown" — the UI fails silently when the backend is down.
3. **DeveloperBadge.tsx is intentional branding.** In `Layout.tsx` it renders
   ABOVE the Alumni Beta banner. Never remove it during UI cleanup (it
   happened once and had to be restored).
4. **Render free tier cold-starts the backend after idle:** the first API
   call can take up to ~60s. Not a bug. Retry once before investigating.
5. **README.md — "Notes for AI Coding Agents"** is the long version of these
   rules with root causes. Read it for full context.

## Free-tier rules (added 2026-12-24 — details in docs/FREE_TIER_GUIDE.md)

1. **Egress:** the live app has only 5 GB of Supabase egress a month and has gone over it before. Show
   question images only through `CdnImage`. Never write a script or test that downloads images in bulk.
   Test with a mock server or local images.
2. **Image sizes** in `src/lib/imageUrl.ts` and `frontend/vercel.json` must match.
3. **Question filters live in the URL only.** Never mirror them into state with reset effects.
4. **AI models come from env** (`AI_TEXT_MODELS`, `AI_VISION_MODELS`). Groq retires models often.
5. **New database features must work before their SQL is run.** SQL files go in `backend/db/`, add only.
6. **Text on `bg-brand-*` uses `text-on-brand`**, not `text-white` (unreadable in dark mode).
7. **Contributor matching** lives in `src/lib/contributors.ts`: `uploader_id` is an id, `uploaded_by` is
   an email that becomes private once `backend/db/003` is run. Never `select('*')` on `questions`; use
   `withQuestionColumns`.
8. Bump `VERSION` in `public/sw.js` when its caching changes.
