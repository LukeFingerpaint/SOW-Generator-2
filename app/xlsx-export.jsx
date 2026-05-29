// XLSX export — loads assets/SOW_TEMPLATE.xlsx and patches:
//   INPUT | SOW Summary   — client/brand/SOW name, duration, submission date,
//                           rate card (E7), FTE hours (E8), categories (B12:B31)
//   INPUT | Tactical Plan — per-project rows starting at row 22:
//                           A=tactic id, B=category, C=project name,
//                           D=description+deliverables, E=assumptions+exclusions,
//                           K=OOP. Hours per resource go in N..JX,
//                           with the resource name written into row 21 of its column.
// Formulas in I/J/L (hours/fee/total) and rows 19/20 (rate/title VLOOKUPs)
// resolve automatically once cell values are populated.

(function () {
  const SHEET_SUMMARY = 'INPUT | SOW Summary';
  const SHEET_TACTICAL = 'INPUT | Tactical Plan '; // trailing space is real
  const STAFF_FIRST_COL_IDX = 14; // N
  const STAFF_LAST_COL_IDX = 284; // JX
  const PROJECT_FIRST_ROW = 22;
  const HEADER_ROW = 21;
  const DEFAULT_RATE_CARD = 'PORTFOLIO (Individual)';

  // Encode 1-based column index to A1 letters (1->A, 27->AA, 14->N, 284->JX).
  function colLetter(n) {
    let s = '';
    while (n > 0) {
      const r = (n - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  }

  function setCell(sheet, ref, value) {
    if (value === null || value === undefined) return;
    const isNum = typeof value === 'number' && isFinite(value);
    const existing = sheet[ref] || {};
    sheet[ref] = isNum
      ? { ...existing, t: 'n', v: value }
      : { ...existing, t: 's', v: String(value) };
    delete sheet[ref].f;
    delete sheet[ref].w;
  }

  // Extend the sheet's !ref to include a cell we just wrote — otherwise SheetJS
  // serializes the cell but Excel won't see it inside the worksheet range.
  function ensureRange(sheet, ref) {
    if (!sheet || typeof XLSX === 'undefined') return;
    const cell = XLSX.utils.decode_cell(ref);
    const range = sheet['!ref'] ? XLSX.utils.decode_range(sheet['!ref']) : { s: cell, e: cell };
    if (cell.r < range.s.r) range.s.r = cell.r;
    if (cell.c < range.s.c) range.s.c = cell.c;
    if (cell.r > range.e.r) range.e.r = cell.r;
    if (cell.c > range.e.c) range.e.c = cell.c;
    sheet['!ref'] = XLSX.utils.encode_range(range);
  }

  function setAt(sheet, ref, value) {
    setCell(sheet, ref, value);
    ensureRange(sheet, ref);
  }

  function bulletList(arr) {
    if (!arr || !arr.length) return '';
    return arr.map((s) => '•  ' + s).join('\n');
  }

  // Set a row's height in points on a SheetJS worksheet. Estimates from total
  // character length so long content gets enough space to display without
  // the reviewer manually resizing rows.
  function setRowHeight(sheet, rowIdx /* 1-based */, contentLengthChars) {
    if (!sheet) return;
    // ~85 chars per visible line at typical column widths; 15pt per line.
    const minPt = 60;
    const maxPt = 480;
    const estLines = Math.max(3, Math.ceil(contentLengthChars / 85) + 2);
    const pt = Math.min(maxPt, Math.max(minPt, estLines * 15));
    if (!sheet['!rows']) sheet['!rows'] = [];
    sheet['!rows'][rowIdx - 1] = { hpt: pt };
  }

  // Pull the matrix's per-tier reference variable_values block for this tactic.
  // Provides "what counts as L/M/H for each variable" — useful reviewer context.
  function matrixVariableReference(project) {
    const matrixId = window.SOW_DATA?.projectTypes?.find((t) => t.id === project.typeId)?.matrixId;
    if (!matrixId) return '';
    const rows = (window.MATRIX_ASSUMPTIONS || {})[matrixId];
    if (!rows || !rows.length) return '';
    // Pick the row matching this project's tier letter (H/M/L), fall back to first.
    const tierLetter = (project.tier || 'Medium')[0].toUpperCase();
    const row = rows.find((r) => String(r.h_m_l_legacy_tier || '').toUpperCase().startsWith(tierLetter)) || rows[0];
    return (row?.variables_values || '').trim();
  }

  // Pretty label for a variable answer:
  // "Number of audiences" → "3 audiences"  ; "Is HTML build included?" → "Yes"
  function formatVariables(project) {
    const vars = project.variables || {};
    const ids = Object.keys(vars);
    if (!ids.length) return [];
    const D = window.SOW_DATA;
    const defs = (D?.variablesByType?.[project.typeId] || []);
    const defById = Object.fromEntries(defs.map((d) => [d.id, d]));
    const out = [];
    for (const id of ids) {
      const v = vars[id];
      if (v === '' || v === null || v === undefined) continue;
      const def = defById[id];
      const label = def?.label || id;
      const val = typeof v === 'boolean' ? (v ? 'Yes' : 'No') : String(v);
      out.push(`${label}: ${val}`);
    }
    return out;
  }

  // Project tactic name (the matrix project type the project was derived from)
  function tacticName(project) {
    const t = (window.SOW_DATA?.projectTypes || []).find((x) => x.id === project.typeId);
    return t?.name || '';
  }

  // Complexity factor labels (e.g. "Rushed timeline", "Heavy med/legal/reg")
  function complexityLabels(project) {
    const list = project.complexity || [];
    if (!list.length) return [];
    const factors = window.SOW_DATA?.complexityFactors || [];
    return list
      .map((id) => factors.find((f) => f.id === id))
      .filter(Boolean)
      .filter((f) => f.id !== 'none')
      .map((f) => f.label);
  }

  function categoryString(project) {
    const tier = project.tier || '';
    const mat = project.material || '';
    if (tier && mat) return `${tier[0]}/${mat}`;
    return tier || mat || '';
  }

  // Build a one-line SOW meta string for E6 of the Summary tab.
  // e.g. "Engagement: AOR · Pricing: Fixed Fee · AM: Maya Ortiz · PM: James Chen"
  function sowMetaLine(sow) {
    const parts = [];
    if (sow.engagementType) parts.push(`Engagement: ${sow.engagementType}`);
    if (sow.pricingModel) parts.push(`Pricing: ${sow.pricingModel}`);
    if (sow.mlr) parts.push(`MLR: ${sow.mlr}`);
    if (sow.engagementType === 'AOR') {
      if (sow.aorAcctPct != null) parts.push(`AOR Acct: ${sow.aorAcctPct}%`);
      if (sow.aorStratPct != null) parts.push(`AOR Strat: ${sow.aorStratPct}%`);
    }
    if (sow.owner?.am) parts.push(`AM: ${sow.owner.am}`);
    if (sow.owner?.pm) parts.push(`PM: ${sow.owner.pm}`);
    if (sow.status) parts.push(`Status: ${sow.status}`);
    return parts.join(' · ');
  }

  // Resource identifier we write into row 21 — assigned name if present, else role title.
  // Matches against the template's `Names` named range (Staff Rates!A:A) to resolve
  // rate/title formulas; unknown values show "[rate]"/"[title]" but don't break the sheet.
  function resourceName(role) {
    return (role.name && role.name.trim()) || role.title || role.level || 'TBD';
  }

  // Format an ISO date string (YYYY-MM-DD) into the same human-readable shape the app uses
  // elsewhere (e.g. "Jun 1, 2026"). Returns '' for empty/invalid input so Excel cells stay blank.
  function formatDate(iso) {
    if (!iso) return '';
    const d = new Date(iso + 'T00:00');
    if (isNaN(d)) return '';
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  }

  async function exportXlsx(sow, projects) {
    if (typeof XLSX === 'undefined') {
      alert('Excel export library failed to load. Please refresh and try again.');
      return;
    }

    // Template source priority:
    //  1. window.__SOW_TEMPLATE_B64  — set by the single-file build (no fetch needed).
    //  2. fetch('assets/SOW_TEMPLATE.xlsx') — for the dev/server build.
    let tplBuf;
    if (typeof window.__SOW_TEMPLATE_B64 === 'string' && window.__SOW_TEMPLATE_B64.length) {
      const bin = atob(window.__SOW_TEMPLATE_B64);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      tplBuf = u8.buffer;
    } else {
      const tplResp = await fetch('assets/SOW_TEMPLATE.xlsx');
      if (!tplResp.ok) throw new Error('Could not load SOW template');
      tplBuf = await tplResp.arrayBuffer();
    }
    const wb = XLSX.read(tplBuf, {
      type: 'array', cellStyles: true, cellFormula: true, cellNF: true, bookVBA: true,
    });

    // ── SOW Summary ────────────────────────────────────────────────────
    const sum = wb.Sheets[SHEET_SUMMARY];
    if (sum) {
      // Build a duration string from start/end so the cell stays accurate even if
      // sow.duration wasn't updated by the form (e.g. dates patched programmatically).
      const startStr = formatDate(sow.startDate);
      const endStr = formatDate(sow.endDate);
      const duration = (startStr && endStr) ? `${startStr} – ${endStr}` : (sow.duration || '');

      setAt(sum, 'E1', sow.client || '');
      setAt(sum, 'E2', sow.brand || '');
      setAt(sum, 'E3', sow.name || '');
      setAt(sum, 'E4', duration);
      setAt(sum, 'E5', sow.submissionDate || '');
      // Row 6 is a blank spacer in the template — repurpose it for SOW-level meta
      // that the template doesn't otherwise have a home for (engagement type,
      // pricing model, owner names, status, AOR percentages).
      const meta = sowMetaLine(sow);
      if (meta) {
        setAt(sum, 'D6', 'SOW Details:');
        setAt(sum, 'E6', meta);
      }
      setAt(sum, 'E7', sow.rateCard || DEFAULT_RATE_CARD);
      setAt(sum, 'E8', Number(sow.fteHours) || 1750);

      // Categories — B12:B31. Formulas in C:F handle the SUMIF rollups.
      const cats = (sow.categories || []).slice(0, 20);
      for (let i = 0; i < 20; i++) {
        setAt(sum, `B${12 + i}`, cats[i] || '');
      }
    }

    // ── Tactical Plan ──────────────────────────────────────────────────
    const tact = wb.Sheets[SHEET_TACTICAL];
    if (!tact) {
      console.warn('Template missing "INPUT | Tactical Plan " sheet');
    } else {
      // Assign each unique resource (across all projects) to one column starting at N.
      const resourceCol = {}; // resourceName -> col index (1-based)
      let nextCol = STAFF_FIRST_COL_IDX;

      const claimCol = (name) => {
        if (!name) return null;
        if (resourceCol[name] != null) return resourceCol[name];
        if (nextCol > STAFF_LAST_COL_IDX) {
          console.warn('Out of staff plan columns — extra resources will be skipped:', name);
          return null;
        }
        const col = nextCol++;
        resourceCol[name] = col;
        // Row 21 holds the resource name; rows 19/20 (rate/title) resolve from it via VLOOKUP.
        setAt(tact, `${colLetter(col)}${HEADER_ROW}`, name);
        return col;
      };

      const list = projects || [];

      list.forEach((p, idx) => {
        const row = PROJECT_FIRST_ROW + idx;

        setAt(tact, `A${row}`, idx + 1);
        setAt(tact, `B${row}`, p.category || '');
        setAt(tact, `C${row}`, p.name || '');

        // F = Start date, G = End date. Projects don't carry their own dates yet, so
        // inherit the SOW-level start/end. If a project later gets its own dates,
        // these reads pick them up automatically.
        setAt(tact, `F${row}`, formatDate(p.startDate || sow.startDate));
        setAt(tact, `G${row}`, formatDate(p.endDate || sow.endDate));

        // ─ D: Project Description & Deliverables ────────────────────────
        // Header line: tactic name + tier · then full description · then deliverables.
        const tname = tacticName(p);
        const catStr = categoryString(p);
        const headerLine = [
          tname ? `PROJECT TYPE:  ${tname}` : '',
          catStr ? `TIER:  ${catStr}` : '',
          p.material ? `MATERIAL:  ${p.material}` : '',
        ].filter(Boolean).join('     ');

        const deliverablesCount = (p.deliverables || []).length;
        const descSections = [
          headerLine,
          headerLine ? '────────────────────────────────────────' : '',
          'DESCRIPTION',
          p.description || '(No description provided.)',
          deliverablesCount
            ? `DELIVERABLES  (${deliverablesCount})\n` + bulletList(p.deliverables)
            : 'DELIVERABLES\n(None specified for this project.)',
        ].filter(Boolean);
        const descBlock = descSections.join('\n\n').trim();
        setAt(tact, `D${row}`, descBlock);

        // ─ E: Assumptions / Exclusions ──────────────────────────────────
        // Project-level assumptions + exclusions, then pricing parameters
        // (complexity factors + the variable answers driving the tier),
        // then the matrix's reference "what L/M/H means here" block.
        const complList = complexityLabels(p);
        const varList = formatVariables(p);
        const varRef = matrixVariableReference(p);

        const sections = [];
        const aCount = (p.assumptions || []).length;
        const eCount = (p.exclusions || []).length;
        if (aCount) sections.push(`ASSUMPTIONS  (${aCount})\n` + bulletList(p.assumptions));
        if (eCount) sections.push(`EXCLUSIONS  (${eCount})\n` + bulletList(p.exclusions));
        if (complList.length) sections.push('COMPLEXITY FACTORS\n' + bulletList(complList));
        if (varList.length)   sections.push('PROJECT VARIABLES  (your answers)\n' + bulletList(varList));
        if (varRef)           sections.push(`MATRIX REFERENCE — typical ${catStr || 'tier'} values\n${varRef}`);

        const assumBlock = sections.length
          ? sections.join('\n\n────────────────────────────────────────\n\n').trim()
          : '(No assumptions, exclusions, or parameters captured.)';
        setAt(tact, `E${row}`, assumBlock);

        // Auto-size the project row so wrapped content shows without
        // manual resizing. Sized off whichever block is longer.
        setRowHeight(tact, row, Math.max(descBlock.length, assumBlock.length));

        setAt(tact, `K${row}`, Number(p.oop || 0));

        // Staff hours per resource (aggregated across departments on this project).
        const staff = p.staff || {};
        const hoursByResource = {};
        for (const did of Object.keys(staff)) {
          for (const r of staff[did] || []) {
            const nm = resourceName(r);
            const h = Number(r.hours || 0);
            if (!h) continue;
            hoursByResource[nm] = (hoursByResource[nm] || 0) + h;
          }
        }
        for (const [name, hrs] of Object.entries(hoursByResource)) {
          const col = claimCol(name);
          if (col == null) continue;
          setAt(tact, `${colLetter(col)}${row}`, hrs);
        }
      });
    }

    // ── Write + download ────────────────────────────────────────────────
    const out = XLSX.write(wb, {
      bookType: 'xlsx', type: 'array', cellStyles: true, compression: true,
    });
    const safeName = (sow.name || 'SOW').replace(/[^A-Za-z0-9._-]+/g, '_');
    const blob = new Blob([out], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeName}.xlsx`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => {
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    }, 100);
  }

  window.exportSowXlsx = exportXlsx;
})();
