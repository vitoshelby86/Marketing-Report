---
name: bi-dashboard-ui
description: Locks the BI Dashboard layout, Emerald Forest visual system, chart/table conventions, and 100% real-data integrity rules (BC_Chung & BC_Sale) for Marketing Report OS. Use whenever creating, editing, or reviewing any report page, KPI card, chart, or API endpoint in this repository.
---

# BI Dashboard UI Standard — Marketing Report OS

This skill locks the approved visual architecture and data-integrity contract for `e:\marketing-report-os`. All UI and reporting changes MUST conform to these rules.

## 1. Data Integrity Contract (Non-Negotiable)

- **Single Source of Truth**: All numbers MUST come exclusively from Google Sheet `1LtTZD65CJfu_heFvZtVn7JtL7DRa1Vd6Giche0hhI3M` via tabs `BC_Chung` (ads metrics) and `BC_Sale` (Poscake orders).
- **Zero Fake/Estimated Metrics**:
  - Never invent, estimate, or multiply constants for missing columns (e.g., no synthetic `views`, `views_6s`, `profile_visits`, `watch_time`, `hour`, `customers * 0.92`, or `cancelled/returned * aov`).
  - If a dimension or column has no real data in `BC_Chung` / `BC_Sale` (e.g., `gender`, `age`, `device`, order `hour`), hide the tab or display an honest empty-state notice.
- **CSV & Attribution Rules** (`src/lib/csv.ts`, `src/lib/engine.ts`):
  - Duplicate CSV headers (such as `Ad Id` and `Ad ID` in `BC_Sale`) must preserve the first valid non-error value rather than overwriting with empty/error cells.
  - Filter out Google Sheets error tokens (`#N/A`, `#ERROR!`, `#VALUE!`, `#REF!`, `#DIV/0!`, `#NAME?`).
  - Default workspace is `Tất cả` and default date range is `all` (`Tối đa`) so all live data is visible on load.

## 2. Visual System (Emerald Forest Theme)

Defined in `src/app/globals.css` and `src/components/format.ts`:

- **Core Tokens**:
  - Primary Brand: `--brand: #0e7a48`, `--brand-d: #095c35`, `--brand-soft: #e6f5ed`, `--brand-mint: #a7f3d0`
  - Surfaces: `--bg: #f3f6f4`, `--card: #ffffff`, `--line: #e2e8e4`
  - Text: `--text: #111827`, `--muted: #64748b`, `font-variant-numeric: tabular-nums` on all numeric KPIs and tables
  - Status: `--good: #059669`, `--bad: #dc2626`
- **Sidebar** (`src/components/Sidebar.tsx`):
  - Deep forest gradient (`#052216` → `#0a3121` → `#051d13`), width `246px`.
  - Active nav item uses translucent emerald pill (`rgba(22, 163, 74, 0.45)` → `0.16`) without side-bar border stripes.
  - Footer displays live sheet status (`Dữ liệu hôm nay · Live Sheet · BC_Chung + BC_Sale`).
- **Craft Floor Compliance**:
  - Never use `border-left: 3px/4px` or `border-top: 3px` accent stripes on rounded cards (`.card`, `.ekpi`, `.t1`). Use full 1px borders or subtle background tints.
  - Use consistent `12px–14px` border-radius on cards and `8px–10px` on controls/pills.

## 3. Locked Executive Overview Layout (`/tong-quan`)

Defined in `src/components/Overview.tsx` and `src/app/globals.css`:

1. **Header & Channel Bar**:
   - Topbar with breadcrumb (`›`), active workspace/platform pill, and `↻ Đồng bộ dữ liệu` action button.
   - Page title + quick range segmented pills (`7 ngày`, `30 ngày`, `Tháng này`, `Tối đa`) + filter card (`Kỳ báo cáo`).
   - `.channel-bar` with platform pills (`Facebook Ads`, `TikTok Ads`, `YouTube Ads`), workspace selector, and comparison period selector.
2. **Row 1 — 8-Card KPI Strip (`.kpis-exec`)**:
   - 4-column desktop grid (`2-col` tablet/mobile).
   - Each `.ekpi` card contains: pastel rounded SVG icon badge, label, status dot (if target exists), bold `tabular-nums` value, data-source/target note, thin progress bar (`.pbar`), and delta/period footer.
3. **Row 2 — 3-Column Analytics Row (`.exec-row2`: `1.85fr 1fr 1.1fr`)**:
   - Left: `Diễn biến hiệu suất theo ngày` (`AreaChart` with interactive metric tabs: `Doanh số`, `Đơn hàng`, `Ngân sách Ads`, `AOV`, `ROAS`).
   - Middle: `Cơ cấu khách & nguồn đơn` (horizontal progress bars for new/returning customers & ad-attributed/non-ad orders + `.mint-box` summary).
   - Right: `Tổng hợp chỉ số 2 sheet` (reconciliation mini-table + `.callout-warn` / `.callout-ok` real attribution status).
4. **Row 3 — 4-Card Breakdown Row (`.exec-row3`: `repeat(4, minmax(0, 1fr))`)**:
   - 3 `MiniDonutCard`s (`Tỉ trọng chi phí Ads theo Page`, `Tỉ trọng doanh thu theo Page`, `Đơn hàng theo Page`) + `Top 5 sản phẩm bán chạy` compact table linking to `/san-pham`.
5. **Row 4 — Bottom Summary Row (`.exec-row4`: `1.45fr 1fr`)**:
   - Left: `Hiệu suất theo Page` full sortable `DataTable` with `Tổng` footer.
   - Right: `Nhận định từ dữ liệu thực tế` 3-column diagnostic card (`Điểm tích cực`, `Cần lưu ý`, `Đề xuất`) computed from live numbers + `.ai-cta` button linking to `/theo-camp`.
6. **Deep-Dive Section (`#t3`)**:
   - `Breakdown` component with real-data-only tabs (`Tài khoản QC`, `Vùng miền`, `Loại sản phẩm`, `Page`, `Hình thức chạy`, `Media`, `Mã sản phẩm`, `Mã media`, `Nguồn đơn`, `Camp`).

## 4. Chart & Table Conventions

- **Chart Palette (`PALETTE`)**: `['#0e7a48', '#10b981', '#0284c7', '#d97706', '#7c3aed', '#0d9488', '#64748b', '#84cc16']`.
- Primary bars/lines use `#0e7a48`; comparison/secondary bars use `#bbf7d0` / `#6ee7b7`.
- Tables use sticky `#f8faf9` headers, `#f6fbf8` row hover, `#e6f5ed` best-value highlight (`.best`), and `#f1f5f3` sticky `<tfoot>` total row.

## 5. Verification Checklist Before Any Commit

1. Run `E:\marketing-report-os\.agent\skills\impeccable\scripts\impeccable.cmd detect --json --changed` → must return `[]`.
2. Run `npm run build` → must exit `0` with all routes compiled.
3. Verify `/api/companies` and `/api/report/*` return live `BC_Chung` & `BC_Sale` totals with zero mocked values.
