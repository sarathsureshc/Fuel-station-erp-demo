# DESIGN.md: FuelDesk design system, "Control room, ledger paper"

FuelDesk is equipment software for a small industrial site that also runs a cash business. The design borrows from industrial control screens (calm when normal, loud only when something is wrong) and from station paperwork (ruled tables, aligned figures, ruled totals). The full rationale and audit are in [UI_UX_PLAN.md](UI_UX_PLAN.md).

## 1. Principles
1. **Colour is information.** Normal is quiet. Red means act now and amber means check soon; teal marks links and selection.
2. **Rules, not boxes.** Use 1px lines and space. Panels are flat paper on a concrete page, with a 4px radius and no shadow. Only menus, drawers and dialogs float.
3. **Numbers are the content.** Tabular figures, right-aligned, condensed figure face for big numbers, ruled totals.
4. **Exceptions first.** A screen leads with what needs action, and each exception carries its next action.
5. **Two densities.** "Desk" density for tables (36px controls) and "Counter" density for POS and the time clock (≥ 52px targets, a keypad, a big total).
6. **Plain operator language.** Sentence case everywhere. No greetings, emoji, middot meta strings, uppercase eyebrows or arrows in buttons.

## 2. Colour tokens (`css/tokens.css`)
Palette: **Warm Stone** (light) and **Carbon Obsidian** (dark). The user chose these over the "concrete/asphalt/services blue" palette on 2026-12-07. Layout, type and UX rules stay as described here.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` / `--surface` | `#F7F7F5` / `#FFFFFF` | `#0B0C0E` / `#131417` | page / panels |
| `--surface-2/-3` | `#F0EFEA` / `#E6E5DF` | `#1B1D21` / `#24272C` | hover, tracks |
| `--border` / `--border-control` / `--border-strong` | `#E4E3DD` / `#D0CFC7` / `#94938B` | `#26282E` / `#34373F` / `#63666F` | dividers / buttons / inputs (≥ 3:1) |
| `--text` / `--text-muted` | `#141413` / `#6B6A65` | `#F4F4F5` / `#94969E` | |
| `--primary` | `#18181B` | `#FAFAFA` | primary buttons, focus ring |
| `--accent` | `#0F6B5E` (teal) | `#2DD4BF` | links, selection, active tab and nav marker |
| `--success` / `--warning` / `--danger` / `--info` | `#137538` / `#A54C08` / `#C81E1E` / `#0369A1` | `#4ADE80` / `#FBBF24` / `#F87171` / `#38BDF8` | status (light text shades darkened to pass AA on their tints) |
| `--sidebar-*` | tonal `#F0EFEA` | `#0F1013` | navigation rail |
| `--ink-*` | `#0E0F12` | `#0E0F12` | time-clock kiosk |

**Fuel grades:** Unleaded `#16A34A`, Premium `#DC2626`, Diesel `#CA8A04`, CNG `#0284C7` (brighter in dark mode). They are always shown next to a text label, and labels never sit on a fuel fill.

**Non-fuel series:** `--series-1…5` (ink, blue, teal, violet, orange).

**Status labels (`badge`)** come in four tones:
- neutral outline: default;
- `success`: ink text with a tick;
- `warning`: amber tint;
- `danger`: red tint.

`info`, `primary` and `accent` all render as a quiet grey fill.

**Attendance codes:** P is plain ink. LT and H get an amber tint, A a red tint. L is grey, and HOL, WO and NA are muted.

**Cash variance:** shown as a plain signed figure within `cashTolerance` (default 20, editable in Settings → General → Operations; read via `services/shift.js`). A "Short" or "Excess" label appears only beyond that.

## 3. Typography
| Role | Face | Sizes |
|---|---|---|
| Interface, tables, forms | **Public Sans** 400/500/600/700 | 12 / 13 / 14 / 16 |
| Figures, page titles, brand | **Barlow Semi Condensed** 500/600 (`--font-figure`, class `.fig`) | 20 / 26 / 30 (`--fs-fig`) / 40 (`--fs-hero`) |

Both faces load from Google Fonts with system fallbacks. Labels are sentence case, 12–13px/500, muted. Tabular numerals are on globally.

## 4. Spacing, radius, elevation
- **Spacing:** 4-point scale `--sp-1…8`.
- **Radius:** `--r-sm` 3px for badges, `--r-md` 4px for controls and panels, `--r-lg` 6px for dialogs and the sign-in panel. `--r-pill` is only for tank cylinders.
- **Shadow:** `--shadow-2` only, on menus, drawers, dialogs and toasts.

## 5. Layout
- **App shell:**
  - asphalt rail 232px, with collapsible groups that remember their state (`settings.navCollapsed`);
  - a solid 56px topbar showing the page title, shift status (amber when a shift waits for approval), search, time clock, theme and account menu.
- **Nav groups:** Today, Forecourt, Sales & stock, People, Me, Back office, System.
- **Figures** sit in one ruled strip (`.grid.kpis`): cells are separated by 1px rules whatever the wrap.
- **Breakpoints:**
  - `≥1280`: full layout.
  - `<1280`: icon rail.
  - `<1024`: single-column grids; the POS ticket stacks under the pumps, with a fixed ticket bar.
  - `<768`: drawer navigation, 2-column figures, tables scroll horizontally.
  - `<900`: the forecourt diagram is replaced by tank cylinders.

## 6. Components (`js/components/`)
| Component | Notes |
|---|---|
| `button` | variants primary / secondary / ghost / danger; 36px (32 small, 48 large); ≥ 44px on coarse pointers |
| `kpi({ label, value, delta, deltaLabel, hint, alarm, hero })` | no icons; delta is plain text that names what it compares with; red only when `alarm` |
| `badge`, `statusBadge` | 4 tones as above |
| `tabs`, `seg` | arrow-key navigation (roving tabindex) |
| `table` | ledger rules, sentence-case headers, keyboard-sortable headers, focusable clickable rows, ruled totals |
| `barChart`, `lineChart`, `donutChart` | SVG; every bar or line chart has a "Show table" toggle; `s()` is the shared SVG builder |
| `tankGauge` | horizontal cylinder, reorder mark, figures beside the fill, red only when below reorder level |
| `keypad`, `pinPad` | counter-density numeric entry |
| `stackBar` | proportional bar (customer ageing) |
| `avatar` | neutral initials ring (no hashed colours) |
| `emptyState`, `statList`, `stepper`, `timeBar`, `filterBar`, `docShell` | as before, restyled |

**CSS files:**
- `components.css`: controls, tables, overlays.
- `widgets.css`: tanks, charts, exceptions, keypads, calendars, POS tiles.
- `layout.css`: shell, sign-in, kiosk.
- Area files: `ops.css`, `hr.css`, `backoffice.css`.

## 7. Key screens
- **Sign in:** a paper panel on concrete with today's pump prices in the header. Users are a radio list with a one-line description of each role, next to a PIN pad.
- **Dashboard:**
  1. "Needs attention" list: a coloured edge plus a next-action button per exception.
  2. Figures strip: one hero figure and honest comparisons.
  3. **Forecourt diagram (signature):** tanks piped to dispensers, with level, reorder mark, cover and variance notes, plus the attendant and yesterday's litres per pump.
  4. Trends, the open shift and recent sales.
- **POS:**
  - Nozzles are grouped by dispenser.
  - The ticket has an amount/litres switch, an on-screen keypad, quick amounts, payment and a 40px total.
  - On phones a fixed bar shows what is selected and jumps to the ticket.
- **Tanks:** cylinder gauges plus a ruled table.
- **Customers:** limit-used bar, an ageing bar (older buckets amber/red) and statuses only when abnormal.
- **Shifts:** variance shown as a figure unless out of tolerance.
- **HR:** roster, register, leave calendar, staff sales and payroll keep their structure. Chips are calmer, today's column is marked in ink, and payslips are typeset as documents.
- **Time clock:** an ink kiosk with a 64px condensed clock and 64px keys.

## 8. Iconography
Lucide outline icons, 1.75px stroke, 16–18px, used next to text in navigation and buttons only. Never as decoration in panels or figures.

## 9. Accessibility
- **Contrast:** all text pairs ≥ 4.5:1 in both themes; input and checkbox borders ≥ 3:1. Status always has a text label.
- **Focus and keyboard:**
  - visible `:focus-visible` ring;
  - arrow keys in tabs and segmented controls;
  - Enter on table rows, and Enter or Space on sortable headers;
  - `Ctrl+K` opens search, `F2` jumps to the POS, `Esc` closes overlays.
- **Chart data:** charts offer a data table.
- **Motion:** `prefers-reduced-motion` disables animation.

## 10. Print
`print.css` hides the shell. Receipts use an 80mm layout; invoices, statements, payslips and reports use A4 with the station header and a printed-at footer.
