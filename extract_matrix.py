"""Extract Pricing_Allocation_Matrix.xlsx + SOW_TEMPLATE.xlsx into JS data files
for the SOW Generator app.

Run from this folder:    python3 extract_matrix.py

Requires:                openpyxl   (pip3 install openpyxl)

Reads:
    ./Pricing_Allocation_Matrix.xlsx   — matrix source of truth
    ./assets/SOW_TEMPLATE.xlsx         — for Client_Names + Staff Rates names

Writes into ./data/:
    matrix-categories.js
    matrix-tactics.js
    matrix-hours.js
    matrix-roles.js
    matrix-staff-mix.js
    matrix-tier-rules.js
    matrix-assumptions.js
    matrix-clients.js
    matrix-staff-names.js
"""
import json
import re
import warnings
from pathlib import Path
from openpyxl import load_workbook

warnings.filterwarnings('ignore')

ROOT = Path(__file__).resolve().parent
XLSX = ROOT / 'Pricing_Allocation_Matrix.xlsx'
PRICING_NORMS = ROOT / '2026-MASTER-Pricing-Norms_v5.xlsx'  # latest source (optional)
TEMPLATE = ROOT / 'assets' / 'SOW_TEMPLATE.xlsx'
OUT = ROOT / 'data'
OUT.mkdir(exist_ok=True)

wb = load_workbook(XLSX, data_only=True)

# Latest pricing-norms source. When present, its Project Variables tab is the
# authoritative source for Project Description + Deliverables, and Base Tactical
# Plan is the source for Assumptions / Exclusions.
norms_wb = load_workbook(PRICING_NORMS, data_only=True) if PRICING_NORMS.exists() else None
norms_desc_by_key = {}      # (project_type, project_name) -> "description + deliverables"
norms_assum_by_key = {}     # (project_type, project_name) -> "Assumptions / Exclusions:..."
if norms_wb is not None:
    pv = norms_wb['Project Variables']
    for rr in range(6, pv.max_row + 1):
        pt = pv.cell(row=rr, column=1).value
        nm = pv.cell(row=rr, column=2).value
        d  = pv.cell(row=rr, column=4).value
        if pt and nm:
            norms_desc_by_key[(str(pt).strip(), str(nm).strip())] = (d or '').strip()
    bp = norms_wb['Base Tactical Plan']
    for rr in range(6, bp.max_row + 1):
        pt = bp.cell(row=rr, column=1).value
        nm = bp.cell(row=rr, column=2).value
        d  = bp.cell(row=rr, column=4).value
        if pt and nm and d:
            norms_assum_by_key[(str(pt).strip(), str(nm).strip())] = str(d).strip()
    print(f'[norms] Loaded {PRICING_NORMS.name}: {len(norms_desc_by_key)} desc, {len(norms_assum_by_key)} assum')


def rows(sheet):
    """Yield rows as dicts using the first non-blank row as header."""
    ws = wb[sheet]
    header = None
    for r in ws.iter_rows(values_only=True):
        if header is None:
            if any(c is not None and str(c).strip() for c in r):
                header = [str(c).strip() if c is not None else '' for c in r]
            continue
        if all(c is None for c in r):
            continue
        yield {h: v for h, v in zip(header, r) if h}


def parse_bullets(text):
    if not text:
        return []
    out = []
    for line in str(text).splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith('>'):
            line = line[1:].strip()
        out.append(line)
    return out


def parse_variables(text):
    """Parse '1. Question (Tier 1: ... | Tier 2: ... | Tier 3: ...)' lines."""
    if not text:
        return []
    s = str(text).strip()
    items = []
    parts = re.split(r'(?m)^(\d+)\.\s+', s)
    i = 1
    while i + 1 < len(parts):
        num = parts[i]
        body = parts[i + 1].strip()
        m = re.search(
            r'\((?:Tier 1|T1):\s*(.+?)(?:\s*\|\s*(?:Tier 2|T2):\s*(.+?))?(?:\s*\|\s*(?:Tier 3|T3):\s*(.+?))?\)\s*$',
            body)
        question = body
        t1 = t2 = t3 = None
        if m:
            question = body[:m.start()].strip().rstrip(':').rstrip('?')
            t1, t2, t3 = m.group(1), m.group(2), m.group(3)
        items.append({
            'num': int(num),
            'question': question.rstrip('.').strip(),
            't1': t1, 't2': t2, 't3': t3,
        })
        i += 2
    return items


def write_js(path, varname, value, comment=''):
    body = json.dumps(value, ensure_ascii=False, indent=2)
    header = '// Auto-generated from Pricing_Allocation_Matrix.xlsx — do not edit by hand.\n'
    if comment:
        header += f'// {comment}\n'
    path.write_text(f'{header}window.{varname} = {body};\n')


# ── 1. Categories ─────────────────────────────────────────────────────
categories = []
for row in rows('Categories'):
    cat = row.get('Category')
    if cat and re.match(r'^[HML]/(New|Existing)$', str(cat).strip()):
        categories.append({
            'id': str(cat).strip(),
            'level': row.get('H/M/L'),
            'material': row.get('New/Existing'),
            'definition': row.get('Definition'),
            'existingScale': row.get('Existing scale (vs. New)'),
        })
write_js(OUT / 'matrix-categories.js', 'MATRIX_CATEGORIES', categories,
         'The 6-category framework: H/M/L × New/Existing.')


# ── 2. Tactics ────────────────────────────────────────────────────────
# When the latest pricing-norms file is present, prefer its combined
# "Description and Deliverables" column (D) on the Project Variables tab.
def split_desc_deliv(combined):
    """Split the 'description ... Deliverables: > bullets' block from Project Variables."""
    if not combined: return ('', [])
    m = re.search(r'(?im)^\s*Deliverables\s*:\s*$', combined)
    if not m:
        return (combined.strip(), [])
    desc = combined[:m.start()].strip()
    deliv = parse_bullets(combined[m.end():])
    return (desc, deliv)

tactics = []
norms_used = norms_missing = 0
for row in rows('Tactics'):
    tid = row.get('tactic_id')
    name = (row.get('project_name') or '').strip()
    pt = (row.get('project_type') or '').strip()
    if tid is None or not name: continue
    desc = (row.get('description') or '').strip()
    deliv = parse_bullets(row.get('deliverables'))
    # If the latest file has this tactic, use its content as source of truth.
    norms_text = norms_desc_by_key.get((pt, name))
    if norms_text:
        n_desc, n_deliv = split_desc_deliv(norms_text)
        if n_desc: desc = n_desc
        if n_deliv: deliv = n_deliv
        norms_used += 1
    elif norms_wb is not None:
        norms_missing += 1
    tactics.append({
        'id': int(tid),
        'projectType': pt,
        'name': name,
        'recommendedCategory': (row.get('recommended_category') or '').strip() or None,
        'description': desc,
        'deliverables': deliv,
        'variables': parse_variables(row.get('variables_text')),
    })
if norms_wb is not None:
    print(f'[norms] Tactics: used norms desc/deliv for {norms_used}, fallback for {norms_missing}')
write_js(OUT / 'matrix-tactics.js', 'MATRIX_TACTICS', tactics,
         f'{len(tactics)} tactics from the Tactics sheet.')


# ── 3. Hours estimates ────────────────────────────────────────────────
hours_estimate = {}
for row in rows('Hours_Estimate'):
    tid = row.get('tactic_id')
    cat = row.get('category')
    if tid is None or not cat:
        continue
    hours_estimate.setdefault(int(tid), {})[str(cat).strip()] = {
        'hours': row.get('total_hours') or 0,
        'fee': row.get('total_blended_fee') or 0,
        'baselineHours': row.get('baseline_hours_NEW') or 0,
        'scaling': row.get('scaling') or 1,
    }
write_js(OUT / 'matrix-hours.js', 'MATRIX_HOURS', hours_estimate,
         'tactic_id → { "H/New": {hours, fee, baselineHours, scaling}, … }')


# ── 4. Roles ──────────────────────────────────────────────────────────
roles = []
for row in rows('Roles'):
    rid = row.get('role_id')
    title = (row.get('role_title') or '').strip()
    if rid is None or not title:
        continue
    roles.append({
        'id': int(rid),
        'title': title,
        'department': (row.get('department') or '').strip(),
        'level': row.get('level'),
        'fixedFeeRate': row.get('fixed_fee_rate') or 0,
        'newBusinessRate': row.get('new_business_rate') or 0,
    })
write_js(OUT / 'matrix-roles.js', 'MATRIX_ROLES', roles,
         f'{len(roles)} roles with fixed_fee and new_business rates.')


# ── 5. Staff mix ──────────────────────────────────────────────────────
staff_mix = {}
for row in rows('Staff_Mix'):
    tid = row.get('tactic_id')
    lvl = row.get('h_m_l')
    rid = row.get('role_id')
    hours = row.get('baseline_hours') or 0
    if tid is None or not lvl or rid is None or not hours:
        continue
    staff_mix.setdefault(int(tid), {}).setdefault(str(lvl), []).append({
        'roleId': int(rid),
        'hours': hours,
        'pct': row.get('hours_pct') or 0,
    })
write_js(OUT / 'matrix-staff-mix.js', 'MATRIX_STAFF_MIX', staff_mix,
         'tactic_id → { H: [{roleId, hours, pct}, …], M: […], L: […] }')


# ── 6. Tier rules ─────────────────────────────────────────────────────
tier_rules = {}
for row in rows('Tier_Rules'):
    tid = row.get('tactic_id')
    vnum = row.get('variable_num')
    if tid is None or vnum is None:
        continue
    tier_rules.setdefault(int(tid), {})[int(vnum)] = {
        'question': row.get('variable_question'),
        'L': row.get('rule_for_L (was T1)'),
        'M': row.get('rule_for_M (was T2)'),
        'H': row.get('rule_for_H (was T3)'),
    }
write_js(OUT / 'matrix-tier-rules.js', 'MATRIX_TIER_RULES', tier_rules,
         'tactic_id → { variable_num: {question, L, M, H} }')


# ── 7. Assumptions ────────────────────────────────────────────────────
# Build the tier-row list first from Pricing_Allocation_Matrix's Assumptions sheet
# (which has rows per tactic × L/M/H tier with variable_values etc.).
# Then, where the latest norms file has fresher Assumptions/Exclusions text on the
# Base Tactical Plan tab, overwrite the assumptions_exclusions field across all of
# that tactic's rows so every tier uses the latest content.
assumptions = {}
ws_a = wb['Assumptions']
header = None
for r in ws_a.iter_rows(values_only=True):
    if header is None:
        if any(c is not None and str(c).strip() for c in r):
            header = [str(c).strip() if c is not None else '' for c in r]
        continue
    if all(c is None for c in r):
        continue
    row = {h: v for h, v in zip(header, r) if h}
    tid = row.get('tactic_id')
    if tid is None:
        continue
    assumptions.setdefault(int(tid), []).append(row)

if norms_wb is not None and norms_assum_by_key:
    overrides = 0
    seeded = 0
    for tid, rows_for_tid in assumptions.items():
        if not rows_for_tid: continue
        # All rows for the tactic share project_type + project_name
        pt = (rows_for_tid[0].get('project_type') or '').strip()
        nm = (rows_for_tid[0].get('project_name') or '').strip()
        n_text = norms_assum_by_key.get((pt, nm))
        if not n_text: continue
        # Skip if already identical (no-op)
        existing = (rows_for_tid[0].get('assumptions_exclusions') or '').strip()
        if re.sub(r'\s+', ' ', existing) == re.sub(r'\s+', ' ', n_text):
            continue
        for row_obj in rows_for_tid:
            row_obj['assumptions_exclusions'] = n_text
        if existing: overrides += 1
        else: seeded += 1
    # And add tactic IDs that have norms content but no existing rows
    tid_lookup = {(t['projectType'], t['name']): t['id'] for t in tactics}
    for (pt, nm), n_text in norms_assum_by_key.items():
        tid = tid_lookup.get((pt, nm))
        if tid is not None and tid not in assumptions:
            assumptions[tid] = [{
                'tactic_id': tid, 'project_type': pt, 'project_name': nm,
                'h_m_l_legacy_tier': 'H (was T3)', 'assumptions_exclusions': n_text,
                'variables_values': '',
            }]
            seeded += 1
    print(f'[norms] Assumptions: overrode {overrides} tactics with fresher text, seeded {seeded} new')

write_js(OUT / 'matrix-assumptions.js', 'MATRIX_ASSUMPTIONS', assumptions,
         f'tactic_id → list of assumption rows. Headers: {header}')


# ── 8. Clients + Brands (from SOW template) ───────────────────────────
if TEMPLATE.exists():
    tpl_wb = load_workbook(TEMPLATE, data_only=True)
    dn = tpl_wb.defined_names['Client_Names']
    raw_clients = []
    seen = set()
    for (sheet_name, ref) in dn.destinations:
        for row in tpl_wb[sheet_name][ref]:
            for cell in row:
                if cell.value is None:
                    continue
                s = str(cell.value).strip()
                if not s or s in ('CLIENT', 'NAME', 'TITLE'):
                    continue
                if s in seen:
                    continue
                seen.add(s)
                raw_clients.append(s)

    NOISE = {'2026', '2025', '2024', 'Media', 'Multicultural', 'Global'}
    client_brands = {}
    for entry in raw_clients:
        clean = re.sub(r'\s*\([^)]+\)\s*$', '', entry).strip()
        if ' - ' in clean:
            left, right = clean.rsplit(' - ', 1)
            left, right = left.strip(), right.strip()
            client_brands.setdefault(left, set())
            if right not in NOISE:
                client_brands[left].add(right)
        else:
            client_brands.setdefault(clean, set())
    out_brands = {c: sorted(b) for c, b in sorted(client_brands.items())}

    (OUT / 'matrix-clients.js').write_text(
        '// Auto-generated from Pricing template Client_Names range.\n'
        '// MATRIX_CLIENTS = canonical client list.\n'
        '// MATRIX_CLIENT_BRANDS = client -> [brand,...] derived from "client - brand" suffixes.\n'
        'window.MATRIX_CLIENTS = ' + json.dumps(sorted(out_brands.keys()), indent=2, ensure_ascii=False) + ';\n'
        'window.MATRIX_CLIENT_BRANDS = ' + json.dumps(out_brands, indent=2, ensure_ascii=False) + ';\n'
    )

    # ── 9. Staff Names (from SOW template Staff Rates sheet) ─────────
    sr = tpl_wb['Staff Rates']
    records = []
    seen = set()
    for r in range(2, sr.max_row + 1):
        name = sr.cell(row=r, column=1).value
        if name is None:
            continue
        name = str(name).strip()
        if not name or name == 'NAME' or name in seen:
            continue
        seen.add(name)
        title = sr.cell(row=r, column=2).value
        level = sr.cell(row=r, column=3).value
        dept = sr.cell(row=r, column=4).value
        records.append({
            'name': name,
            'title': str(title).strip() if title else '',
            'level': str(level).strip() if level not in (None, '') else '',
            'department': str(dept).strip().split('\n')[0] if dept else '',
        })
    write_js(OUT / 'matrix-staff-names.js', 'MATRIX_STAFF_NAMES', records,
             f'{len(records)} names from Staff Rates A:D.')

print('Done. Output files:')
for p in sorted(OUT.glob('matrix-*.js')):
    print(f'  {p.relative_to(ROOT)}  ({p.stat().st_size:,} bytes)')
