// matrix-adapter.js
// Bridges the matrix-* data files into the shape the rest of the app expects.
// After this runs, SOW_DATA exposes:
//   projectTypes[]      — from MATRIX_TACTICS, with baseFee/baseHours pulled from M/New row
//   departments[]       — grouped from MATRIX_ROLES (one entry per unique department)
//   variablesByType{}   — per-tactic numbered questions from MATRIX_TIER_RULES
//   rolesByDept{}       — departmentId -> [role rows] for staff seeding
//   rateLookup(role)    — single rate function replacing the rate-card matrix
//   tactic.matrixId     — preserved as numeric id; tactic.id is the string used by the UI
// The 6-category framework (H/M/L × New/Existing) is the primary key into MATRIX_HOURS.
// Project.tier (High/Medium/Low) + project.material (New/Existing) collapse to "X/Y".

(function () {
  const slug = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');

  const D = window.SOW_DATA = window.SOW_DATA || {};
  const TACTICS = window.MATRIX_TACTICS || [];
  const HOURS = window.MATRIX_HOURS || {};
  const ROLES = window.MATRIX_ROLES || [];
  const STAFF_MIX = window.MATRIX_STAFF_MIX || {};
  const TIER_RULES = window.MATRIX_TIER_RULES || {};
  const ASSUMPTIONS = window.MATRIX_ASSUMPTIONS || {};
  const CATEGORIES = window.MATRIX_CATEGORIES || [];

  // ── Helpers ─────────────────────────────────────────────────────────
  // Project (tier, material) → matrix category key like "H/New"
  window.projectCategory = function (project) {
    if (!project) return 'M/New';
    if (project.category && /^[HML]\/(New|Existing)$/.test(project.category)) return project.category;
    const letter = (project.tier || 'Medium')[0].toUpperCase();
    const mat = project.material === 'Existing' ? 'Existing' : 'New';
    return `${letter}/${mat}`;
  };

  // Lookup matrix hours/fee for a tactic at a category
  window.matrixLookup = function (tacticMatrixId, category) {
    const row = HOURS[tacticMatrixId];
    if (!row) return null;
    return row[category] || row['M/New'] || null;
  };

  // Rate lookup — consults the SOW template's Staff Rates per-title × per-card table.
  // Resolution order:
  //   1. MATRIX_TITLE_RATES.titles[<title>][<rateCardName>]
  //   2. MATRIX_TITLE_RATES.titles[<title>]['Fixed Fee']  (fallback to FF column)
  //   3. MATRIX_ROLES.find(title).fixedFeeRate  (matrix roles sheet)
  //   4. 185 (blended default from matrix README)
  //
  // Inputs are loose: callers pass either a pricing-model string ("T&M") or a
  // specific rate-card name ("AbbVie Inc."), and a role identifier (roleId number,
  // title string, or level number/string). Title is the canonical join key.
  window.rateFor = function (pricingModelOrCard, levelOrTitle) {
    const TR = (window.MATRIX_TITLE_RATES && window.MATRIX_TITLE_RATES.titles) || {};

    // Resolve "rate card name" — explicit card if recognized, else fall back to
    // Fixed Fee for everything (Fixed Fee, blank, or T&M without an explicit card).
    let cardName;
    const raw = String(pricingModelOrCard || '').trim();
    if (raw && TR[Object.keys(TR)[0]] && TR[Object.keys(TR)[0]].hasOwnProperty(raw)) {
      cardName = raw;
    } else if (/(t&m|^tm$|new business|new biz)/i.test(raw)) {
      cardName = 'New Business';
    } else {
      cardName = 'Fixed Fee';
    }

    // Resolve title from input. Accept role id (number), title string, or level.
    let title = null;
    if (typeof levelOrTitle === 'number') {
      const role = ROLES.find((r) => r.id === levelOrTitle);
      title = role?.title || null;
    } else if (levelOrTitle != null) {
      title = String(levelOrTitle);
    }
    if (!title) return 185;

    // 1) exact title match in title-rates
    const row = TR[title] || TR[title.trim()];
    if (row) {
      if (row[cardName] != null) return row[cardName];
      if (row['Fixed Fee'] != null) return row['Fixed Fee'];
    }
    // 2) fuzzy title match in MATRIX_ROLES (matrix file)
    const L = title.toLowerCase();
    const match = ROLES.find((r) => (r.title || '').toLowerCase() === L)
      || ROLES.find((r) => (r.title || '').toLowerCase().includes(L));
    if (match) return match.fixedFeeRate || 185;
    return 185;
  };

  // Fixed Fee baseline rate for a role — used to compute realization regardless
  // of the active rate card.
  window.ffRateFor = function (roleOrTitle) {
    return window.rateFor('Fixed Fee', roleOrTitle);
  };

  // ── Build SOW_DATA.projectTypes from MATRIX_TACTICS + MATRIX_HOURS ──
  // Each tactic gets a stable string id derived from its name so URLs/sample SOWs stay readable.
  const usedIds = new Set();
  const tacticById = {};
  const projectTypes = [];
  for (const t of TACTICS) {
    let id = slug(t.name);
    if (!id) continue;
    if (usedIds.has(id)) id = `${id}_${t.id}`;
    usedIds.add(id);
    const hMNew = window.matrixLookup(t.id, 'M/New') || window.matrixLookup(t.id, 'H/New') || { hours: 0, fee: 0 };
    const cat = t.projectType || 'Tactic';
    const entry = {
      id,
      matrixId: t.id,
      name: t.name,
      cat,
      projectType: cat,
      recommendedCategory: t.recommendedCategory,
      baseFee: Math.round(hMNew.fee || 0),
      baseOop: 0,
      baseHours: Math.round(hMNew.hours || 0),
      desc: t.description,
    };
    tacticById[id] = entry;
    projectTypes.push(entry);
  }
  D.projectTypes = projectTypes;
  D.tacticByMatrixId = TACTICS.reduce((m, t) => ((m[t.id] = t), m), {});

  // ── Build SOW_DATA.departments from MATRIX_ROLES, grouped by department ──
  const deptMap = new Map();
  for (const r of ROLES) {
    const name = r.department || 'Other';
    const did = slug(name);
    if (!deptMap.has(did)) {
      deptMap.set(did, { id: did, name, group: classifyGroup(name), levels: new Set(), roles: [] });
    }
    const d = deptMap.get(did);
    d.roles.push(r);
    if (r.level != null && r.level !== '') d.levels.add(String(r.level));
  }
  function classifyGroup(name) {
    // Source of truth: SOW template Staff Rates portfolio column.
    // Central = dept lives only in the "Ad Group" portfolio.
    // Core = dept appears in any color portfolio (Blue/Green/Red/Multicultural).
    const groups = window.MATRIX_DEPT_GROUPS;
    if (groups) {
      if (groups.central?.some((d) => d.toLowerCase() === String(name).toLowerCase())) return 'Central';
      if (groups.core?.some((d) => d.toLowerCase() === String(name).toLowerCase())) return 'Core';
    }
    // Fallback heuristic if data isn't loaded
    const n = String(name || '').toLowerCase();
    if (/studio|editorial|submission|uiux|ui\/ux|development|digital delivery|marketing automation|data engin|data science|quality assurance|video production|animation|production|operations|ad operations|search - ad|social - ad/.test(n)) return 'Central';
    return 'Core';
  }
  D.departments = [...deptMap.values()].map((d) => ({
    id: d.id,
    name: d.name,
    group: d.group,
    levels: [...d.levels].sort((a, b) => Number(b) - Number(a)),
    roles: d.roles,
  }));
  D.rolesByDept = Object.fromEntries(D.departments.map((d) => [d.id, d.roles]));

  // ── Parse the Assumptions sheet into per-tactic assumption + exclusion lists ──
  // Each row's `assumptions_exclusions` field is one text block with "> Assumes…"
  // and "> Excludes…" bullets mixed together. We split them so the bullet editor
  // in the project editor can show two clean lists. The same text repeats per L/M/H
  // tier for most tactics, so we just take the H row when present (richest scope).
  function splitAssumExcl(text) {
    if (!text) return { assumptions: [], exclusions: [] };
    const assumptions = [], exclusions = [];
    for (let line of String(text).split(/\r?\n/)) {
      line = line.replace(/^>\s*/, '').trim();
      if (!line) continue;
      // Header lines like "Assumptions / Exclusions:" are noise.
      if (/^assumptions?\s*\/?\s*exclusions?\s*:?$/i.test(line)) continue;
      if (/^assumes\b/i.test(line)) {
        assumptions.push(line.replace(/^assumes\s+/i, ''));
      } else if (/^excludes\b/i.test(line)) {
        exclusions.push(line.replace(/^excludes\s+/i, ''));
      } else {
        // Unprefixed bullets default to assumptions
        assumptions.push(line);
      }
    }
    return { assumptions, exclusions };
  }
  const assumByTactic = {};
  for (const [tid, rows] of Object.entries(ASSUMPTIONS || {})) {
    // Prefer the H-tier row (was T3) for the widest scope; fall back to first available.
    const pickRow = rows.find((r) => /^H\b/i.test(r.h_m_l_legacy_tier || '')) || rows[0];
    if (pickRow) assumByTactic[Number(tid)] = splitAssumExcl(pickRow.assumptions_exclusions);
  }

  // ── PROJECT_TEMPLATES compat: views.jsx looks this up for description/deliverables seed ──
  window.PROJECT_TEMPLATES = {};
  for (const t of TACTICS) {
    const id = Object.keys(tacticById).find((k) => tacticById[k].matrixId === t.id);
    if (!id) continue;
    const ae = assumByTactic[t.id] || { assumptions: [], exclusions: [] };
    window.PROJECT_TEMPLATES[id] = {
      matrixId: t.id,
      recommendedCategory: t.recommendedCategory,
      description: t.description || '',
      deliverables: t.deliverables || [],
      assumptions: ae.assumptions,
      exclusions: ae.exclusions,
    };
  }

  // ── Build SOW_DATA.variablesByType from MATRIX_TIER_RULES ──
  // Per-tactic, ordered list of variables. Each variable becomes a select with 3 options (L/M/H rules).
  D.variablesByType = {};
  for (const t of TACTICS) {
    const rules = TIER_RULES[t.id];
    const entry = tacticById[slug(t.name)] || tacticById[Object.keys(tacticById).find((k) => tacticById[k].matrixId === t.id)];
    if (!entry || !rules) continue;
    const list = Object.keys(rules)
      .sort((a, b) => Number(a) - Number(b))
      .map((vnum) => {
        const r = rules[vnum];
        // Strip placeholder values that signal "the matrix author hasn't filled this in yet"
        // ("(open question)", "TBD", "n/a", etc.). If everything is a placeholder the variable
        // becomes a free-text input so the user can answer in their own words.
        const isPlaceholder = (x) => {
          const s = String(x || '').trim().toLowerCase();
          return !s || s === '(open question)' || s === 'open question'
            || s === 'tbd' || s === 'n/a' || s === 'na' || s === '-' || s === '—';
        };
        const rawOpts = [r.L, r.M, r.H].filter((x) => !isPlaceholder(x));
        const seen = new Set();
        const opts = rawOpts.filter((x) => { const k = String(x); if (seen.has(k)) return false; seen.add(k); return true; });
        // Heuristic-pick generic dropdown options when the matrix didn't supply
        // tier rules — so the user never sees a free-text input. We sniff the
        // question text to choose the most natural set.
        const genericOptions = (function pickFallback() {
          const q = String(r.question || '').toLowerCase();
          if (/\b(yes\/?no|is |does |will |are |has |should )/.test(q) || q.endsWith('?')) {
            return ['Yes', 'No', 'N/A', 'TBD'];
          }
          if (/how many|number of|count|qty|quantity|frequency/.test(q)) {
            return ['1', '2–3', '4–5', '6+', 'TBD'];
          }
          if (/who/.test(q)) return ['Fingerpaint', 'Client', '3rd party', 'TBD'];
          return ['Standard', 'Custom', 'Complex', 'TBD'];
        })();
        return {
          id: 'v' + vnum,
          label: r.question || 'Variable ' + vnum,
          // Every variable is a dropdown — no free-text inputs (user requirement).
          // When the matrix doesn't supply specific options we fall back to a
          // generic set sniffed from the question wording.
          type: 'select',
          options: opts.length ? opts : genericOptions,
          // Optional: variables without matrix-driven tier weights are non-tiering.
          required: opts.length > 0,
          weights: opts.length ? { [r.L]: 'L', [r.M]: 'M', [r.H]: 'H' } : undefined,
        };
      });
    // Prepend a universal optional Qty variable to every tactic — this is a
    // multiplier hint the PM can set (e.g. "2 full banner sets" instead of 1).
    // It's optional so it doesn't block tiering, and renders as a small dropdown.
    list.unshift({
      id: 'vqty',
      label: 'Quantity (sets / units)',
      type: 'select',
      options: ['1', '2', '3', '4', '5+'],
      required: false,
    });
    D.variablesByType[entry.id] = list;
  }

  // ── Rate-card compatibility shim ─────────────────────────────────────
  // The setup screen lets the user pick a "rate card". We expose Fixed Fee and T&M as
  // synthetic cards. Both resolve through window.rateFor; the level→rate matrix is unused.
  D.rateCards = {
    'Fixed Fee': { default: 185, byLevel: {} },
    'T&M — Standard': { default: 225, byLevel: {} },
  };

  // ── Categories list for UI selectors ────────────────────────────────
  D.categoriesMatrix = CATEGORIES;
  D.categoryOptions = ['H/New', 'M/New', 'L/New', 'H/Existing', 'M/Existing', 'L/Existing'];

  // ── buildStaffFromTemplate replacement: use MATRIX_STAFF_MIX ────────
  // Given a project type entry and a tier letter (H/M/L), build staff{} and hours{} maps
  // keyed by department id, with role rows including roleId/title/level/hours/rate.
  window.buildStaffFromMatrix = function (tacticMatrixId, tierLetter, pricingModel) {
    const mix = STAFF_MIX[tacticMatrixId];
    if (!mix) return { staff: {}, hours: {} };
    const rows = mix[tierLetter] || mix['M'] || mix['L'] || mix['H'] || [];
    const staff = {};
    const hours = {};
    rows.forEach((row, i) => {
      const role = ROLES.find((r) => r.id === row.roleId);
      if (!role) return;
      const did = slug(role.department || 'Other');
      if (!staff[did]) staff[did] = [];
      const rate = pricingModel === 'Fixed Fee' || !pricingModel ? role.fixedFeeRate : role.newBusinessRate;
      staff[did].push({
        id: 'r_' + did + '_' + i + '_' + role.id,
        name: '',
        roleId: role.id,
        title: role.title,
        level: String(role.level || 'Senior'),
        hours: Math.round((row.hours || 0) * 10) / 10,
        rate: rate || role.fixedFeeRate || 185,
      });
      hours[did] = (hours[did] || 0) + (row.hours || 0);
    });
    return { staff, hours };
  };

  // Override buildStaffFromTemplate so legacy callers in views.jsx still work.
  // tpl here is { matrixId, recommendedCategory } shaped — we extract tier letter from cat.
  window.buildStaffFromTemplate = function (tpl) {
    if (!tpl) return { staff: {}, hours: {} };
    const matrixId = tpl.matrixId || (tpl.id && tacticById[tpl.id]?.matrixId);
    if (!matrixId) return { staff: {}, hours: {} };
    const cat = tpl.recommendedCategory || 'M/New';
    const tierLetter = cat[0];
    return window.buildStaffFromMatrix(matrixId, tierLetter, window.SOW_DATA?.sampleSow?.pricingModel || 'Fixed Fee');
  };

  // ── Matrix-aware suggestedPricing ───────────────────────────────────
  // Returns the "if you priced this from scratch at the rate card, what would
  // it cost?" baseline. Hours come from the matrix; fee is hours × rate card
  // (NOT the matrix's pre-computed total — we want consistent math everywhere).
  window.suggestedPricing = function (project, rateCard) {
    if (!project || !project.typeId) return null;
    const entry = tacticById[project.typeId];
    if (!entry) return null;
    const cat = window.projectCategory(project);
    const row = window.matrixLookup(entry.matrixId, cat);
    if (!row) return null;
    const cmpl = (project.complexity || []).reduce((m, id) => {
      const f = D.complexityFactors.find((f) => f.id === id);
      return m * (f?.mult || 1);
    }, 1);
    const hours = Math.round((row.hours || 0) * cmpl);
    // Suggested fee = hours × FF rate (proxy via blended baseline — proper math
    // happens in computeProjectTotals once the staff rows are populated).
    const fee = Math.round(((row.fee || 0) * cmpl) / 100) * 100;
    return {
      hours,
      fee,
      oop: 0,
      multiplier: cmpl,
      category: cat,
      breakdown: { matrixHours: row.hours, matrixFee: row.fee, cmpl },
    };
  };

  // ── Matrix-aware computeProjectTotals ───────────────────────────────
  // Single source of truth for project pricing math.
  //
  //   feeAtCard      = sum(hours × <rate from sow.rateCard>)
  //                     ← Used when pricing model is T&M (this is "what the
  //                       client is billed") and as the baseline T&M number for
  //                       realization on FF SOWs.
  //   feeAtFF        = sum(hours × <Fixed Fee rate>)
  //                     ← Always computed. This is the "std $'s" denominator
  //                       for T&M realization.
  //   ffFee          = explicit user override (when FF SOW has a negotiated
  //                       fixed price). If 0/null, default to feeAtFF.
  //
  // Realization (per the spec from the docx):
  //   Fixed Fee SOW:  effectiveFee / feeAtFF   (100% by default until override)
  //   T&M SOW:        feeAtCard / feeAtFF
  //
  // For backward compat we keep `realization` returning the FF-style metric.
  window.computeProjectTotals = function (project, rateCard) {
    const staff = project.staff || {};
    let totalHours = 0;
    let feeAtCard = 0;
    let feeAtFF = 0;
    let foundStaffRows = false;
    for (const did of Object.keys(staff)) {
      for (const r of staff[did] || []) {
        foundStaffRows = true;
        const h = r.hours || 0;
        totalHours += h;
        const cardRate = window.rateFor(rateCard, r.title || r.roleId);
        const ffRate   = window.ffRateFor(r.title || r.roleId);
        feeAtCard += h * (cardRate || 0);
        feeAtFF   += h * (ffRate   || 0);
      }
    }
    if (!foundStaffRows) {
      const hours = project.hours || {};
      for (const did of Object.keys(hours)) {
        totalHours += hours[did] || 0;
        feeAtCard += (hours[did] || 0) * 185;
        feeAtFF   += (hours[did] || 0) * 185;
      }
    }
    const oop = project.oop || 0;
    const ffFeeOverride = Number(project.ffFee) || 0;
    // Default FF fee = feeAtFF (so realization is 100% out of the box).
    const ffFee = ffFeeOverride > 0 ? ffFeeOverride : feeAtFF;
    const realization = feeAtFF > 0 ? ffFee / feeAtFF : 1;
    const tmRealization = feeAtFF > 0 ? feeAtCard / feeAtFF : 1;
    return { totalHours, feeAtCard, feeAtFF, oop, ffFee, realization, tmRealization };
  };

  // Department-blended rate helper (kept for any straggling references)
  window.deptBlendedRate = function (card, dept) {
    if (!dept) return 185;
    const useNB = /(t&m|tm|new business|new biz)/i.test(card || '');
    const rs = dept.roles || [];
    if (!rs.length) return 185;
    const sum = rs.reduce((s, r) => s + (useNB ? r.newBusinessRate : r.fixedFeeRate) || 0, 0);
    return Math.round(sum / rs.length) || 185;
  };
})();
