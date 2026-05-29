# SOW Generator (v2)

Matrix-driven Statement of Work generator for Fingerpaint Marketing.
Pick a project type, answer a few questions, and get a priced + staffed
estimate that exports straight into the Fingerpaint SOW Excel template.

## Two ways to use it

### 1. Standalone HTML (no install)
`Fingerpaint-SOW-Generator.html` is a single self-contained file. Double-click
it — opens in any modern browser. No server, no install, no terminal.
Internet required on first open (loads React/Babel/SheetJS from CDNs);
cached after that.

### 2. Dev build (for editing)
```bash
git clone https://github.com/wetpaint-fp/SOW-Generator.git
cd SOW-Generator
python3 -m http.server 5180
# open http://localhost:5180
```

## Project layout

```
index.html                              App entry — React 18 via CDN
app/
  chrome.jsx                            Header + sidebar + Recent SOWs
  helpers.jsx                           Icons, money input, bullet editor
  tiering.jsx                           4-question tiering wizard, vars
  views.jsx                             Setup / Projects / Staff / Summary / PDF
  xlsx-export.jsx                       SheetJS-based Excel export
data/
  sow-data.js                           Sample SOW shell + clients/BUs
  matrix-adapter.js                     Bridges matrix-* into the app's data shape
  matrix-tactics.js                     68 tactics
  matrix-hours.js                       Hours + fee per tactic × category
  matrix-staff-mix.js                   Per-tactic role allocations
  matrix-roles.js                       73-role catalog
  matrix-tier-rules.js                  540 variable rules
  matrix-assumptions.js                 Per-tactic assumptions/exclusions
  matrix-categories.js                  6-category framework
  matrix-clients.js                     41 canonical clients + derived brands
  matrix-staff-names.js                 679 names from SOW template Staff Rates
  matrix-title-rates.js                 197 titles × 44 rate cards
  matrix-dept-groups.js                 Core/Central department split
styles/app.css                          All visual styles
assets/
  SOW_TEMPLATE.xlsx                     Excel template used for export
  fp-marketing-logo.svg                 Fingerpaint Marketing wordmark
  fpg-colors-and-type.css               Brand color + type tokens
  fpg-logo.jpg, fingerpaint-wordmark.jpg
Pricing_Allocation_Matrix.xlsx          Source of truth for the matrix-* files
2026-MASTER-Pricing-Norms_v5.xlsx       Latest pricing norms (descriptions + assumptions)
extract_matrix.py                       Regenerates data/matrix-*.js from the xlsxs
build_single_html.py                    Builds Fingerpaint-SOW-Generator.html
```

## Updating the pricing matrix

When pricing norms change:

```bash
# 1. Replace Pricing_Allocation_Matrix.xlsx and/or 2026-MASTER-Pricing-Norms_v5.xlsx
# 2. Regenerate the JS data files
python3 extract_matrix.py

# 3. (Optional) Rebuild the standalone HTML
python3 build_single_html.py
```

## Pricing math (single source of truth)

`computeProjectTotals(project, rateCard)` returns
`{ feeAtCard, feeAtFF, ffFee, totalHours, oop, realization, tmRealization }`.

- **Fixed Fee SOW**: client fee = `ffFee` (defaults to `feeAtFF` until override).
  Realization = `ffFee / feeAtFF`. 100% by default.
- **T&M SOW**: client billing = `feeAtCard` (hours × chosen rate card).
  Realization = `feeAtCard / feeAtFF` (chosen card vs FF baseline).
- **Per-role rate**: `rateFor(rateCard, title)` consults the 197 titles × 44 cards
  table extracted from the SOW template's Staff Rates sheet. Falls back to
  Fixed Fee column when the chosen card doesn't price a given title.

## Excel export

`exportSowXlsx(sow, projects)` patches a copy of `assets/SOW_TEMPLATE.xlsx`:

- **INPUT | SOW Summary**: client (E1), brand (E2), name (E3), duration (E4),
  submission (E5), meta line incl. MLR (D6/E6), rate card (E7), FTE (E8),
  categories (B12:B31).
- **INPUT | Tactical Plan**: per project starting row 22 — order (A), category (B),
  name (C), description+deliverables (D), assumptions+exclusions+variables (E),
  start/end (F/G), OOP (K), staff hours by resource (N..JX) with names in row 21.
- Template formulas in I/J/L (hours/fee/total), row 19/20 (rate/title VLOOKUPs)
  are preserved and resolve when Excel opens the file.

## Status (as of last commit)

✅ Shipped: chrome/sidebar polish, SOW setup with MLR + auto pricing model,
projects grid with realization, 3-step project wizard, hours×rate pricing
math, staff plan polish, summary, PDF preview, single-file build.

⏸️ Waiting on team:
- Brand-per-client list (Kasey Piper) — structure ready in `matrix-clients.js`
- AM + PM shared access — needs backend, deferred

⏳ Open work:
- Dynamic deliverable/assumption rewriting from variable answers
- Admin upload UI for rate card / client list / std pricing
