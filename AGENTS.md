# AGENTS.md — Rules for anyone (human or AI) writing code here

FuelDesk is a **frontend-only demo ERP for a fuel station**. There is no server. All data lives in the browser (`localStorage`).

## 1. Read before you code
1. [PLAN.md](PLAN.md): scope, architecture, modules, workflows, business rules, phases
2. [DATA_MODEL.md](DATA_MODEL.md): every collection and field
3. [DESIGN.md](DESIGN.md): colors, type, layout, component specs
4. [PROGRESS.md](PROGRESS.md): what is done and what comes next

Pick the **next unchecked task** in PROGRESS.md unless you were told otherwise.

## 2. Stack (fixed, so don't add to it)
- Plain HTML + CSS + JavaScript using **ES modules**. No framework, no build step, no TypeScript.
- No npm dependencies at runtime. The only external resources are the Public Sans and Barlow Semi Condensed fonts from Google Fonts, with system-font fallbacks.
- Run it with any static server: `npx serve .` or VS Code "Live Server". ES modules do not load over `file://`.
- Storage goes **only** through `js/core/db.js`. Never call `localStorage` anywhere else.

## 3. Code rules
- **Small files.** Aim for ≤ 200 lines per file and ≤ 40 lines per function. Split when you go over.
- **Layers:** `components` (UI only, no data access) → `modules` (screens) → `services` (business logic, pure where possible) → `core/db` (storage).
  A component must never import `db`: pass records in as arguments (for example `fuelChip(product)`); `ref` selects in forms read from the source `app.js` registers with `setRefSource`. A service must never touch the DOM.
- **Reuse first.** Before you write UI, check `js/components/`. Master-data screens **must** use the resource engine (`defineResource` in `js/modules/shared/resource.js`) and not hand-written CRUD. Data-bound UI used by several screens lives in `js/modules/shared/`.
- **Pure calculations.** All formulas (meter sales, variance, ageing, WAC, tax) go in `js/services/calc.js` as pure functions with no side effects.
- **Formatting** only through `js/core/format.js` (`money()`, `qty()`, `date()`). Never format inline.
- **CSS files:** shared controls live in `components.css` and shared domain widgets in `widgets.css`; module styles go in `css/ops.css`, `css/hr.css` or `css/backoffice.css`. Positive numbers use `.pos`, and the POS page grid uses `.pos-layout`.
- **Styling:** use only the CSS variables from `css/tokens.css`. No hex colors in JS or component CSS. No inline styles, except for dynamic values such as a gauge's fill height; use the layout utilities in `css/base.css` (`gap-*`, `mt-*`, `w-*`, `text-right`…).
- **Naming:** files `kebab-case.js`; functions `camelCase`; constants `UPPER_SNAKE`; collections plural `camelCase` (`fuelReceipts`).
- **DOM:** build elements with the `h()` helper from `js/core/dom.js`. Use `innerHTML` only for trusted static SVG icons. Escape all user text.
- **No dead code**, no commented-out blocks, no `console.log` left behind.
- Comments explain *why*, not *what*. Each file starts with a one-line comment describing its purpose.
- Prefer `const`, early returns and named exports. Use no classes unless state really needs them.

## 4. Data rules
- Every record has `id`, `createdAt`, `updatedAt` (set by `db`).
- Money and quantities are numbers rounded through `round2()` / `round3()` in `calc.js`.
- Document numbers (`INV-0001`, `SH-0001`…) come from `db.nextNumber(prefix)`.
- Records dated on or before a **closed day** are read-only (`services/day-close.js#isLocked`).
- Every create, update or delete on a transactional collection writes an `auditLog` entry (handled inside `db`).
- When you change the shape of a collection, bump `SCHEMA_VERSION` in `db.js` and add a migration.

## 5. Adding a module (checklist)
1. Add the collection to DATA_MODEL.md and to `seed.js`.
2. Master data: create `js/modules/<name>/<name>.resource.js` with `defineResource({...})`.
   Custom screen: create `js/modules/<name>/<name>.page.js` exporting `render(el, params)`.
3. Register the route in `js/routes.js` (path, title, icon, roles).
4. Put any business logic in `js/services/`.
5. Update PROGRESS.md: tick the task and add a log line.

## 6. Definition of done
- Works in the latest Chrome, Edge and Firefox, in light and dark themes, at 1280px and 768px wide.
- No console errors. Data survives a page reload. "Reset demo data" still works.
- It follows DESIGN.md: tokens, spacing, empty states, loading and confirm dialogs. Colour only for exceptions; sentence case; no middot meta strings.
- Keyboard reachable, with visible focus and labelled inputs.
- PROGRESS.md is updated.

## 7. Don'ts
- Don't add libraries, bundlers or CSS frameworks.
- Don't create a second way to do something that already has a helper.
- Don't store derived totals that can be computed (exception: closed shift and day snapshots, which are frozen on purpose).
- Don't break the seed: the demo must look alive right after first load.
