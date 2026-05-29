// Views: Setup, Projects grid + editor, Staffing, Summary, Workflow

const TplBadge = ({ edited }) =>
<span className={`tpl-badge ${edited ? 'edited' : ''}`}>
    {edited ? 'Edited' : 'Standard'}
  </span>;


const PROJ_MODES = { wizard: 'Wizard', single: 'Single page', convo: 'Conversational' };

// Suggest staff names for a given role title/department from the SOW template's
// Staff Rates sheet. Matches in this priority:
//   1. Exact title match (most specific — real people with that title)
//   2. Same department (broader — anyone in the dept)
//   3. Empty fallback (the browser will filter the full list by what's typed)
// Returns at most 30 suggestions to keep the dropdown manageable.
function staffNameSuggestions(title, deptName) {
  const all = window.MATRIX_STAFF_NAMES || [];
  if (!all.length) return [];
  const t = String(title || '').trim().toLowerCase();
  const d = String(deptName || '').trim().toLowerCase();
  const byTitle = t ? all.filter((p) => p.title && p.title.toLowerCase() === t) : [];
  const seen = new Set(byTitle.map((p) => p.name));
  const byDept = d ? all.filter((p) => p.department && p.department.toLowerCase().includes(d) && !seen.has(p.name)) : [];
  return [...byTitle, ...byDept].slice(0, 30);
}

// ======================================================================
// Combo dropdowns for Client + Brand
// Both are <select> with the canonical list and an "Other (custom)" option
// that reveals a free-text input — so users can pick from the known list
// or add a brand-new client/brand without ever leaving the setup screen.
// ======================================================================
const OTHER = '__other__';

function ComboSelect({ value, options, disabled, onChange, placeholder, addLabel }) {
  // Custom value = anything not in the canonical list (and non-empty).
  const isCustom = !!value && !options.includes(value);
  const [mode, setMode] = uS2(isCustom ? OTHER : (value || ''));
  uE2(() => { setMode(isCustom ? OTHER : (value || '')); }, [value, options.length]);

  const pick = (e) => {
    const v = e.target.value;
    setMode(v);
    if (v === OTHER) onChange(''); // clear so user can type the new value
    else onChange(v);
  };
  return (
    <>
      <select className="fp-select" disabled={disabled} value={mode} onChange={pick}>
        <option value="">{placeholder || 'Select…'}</option>
        {options.map((o) => <option key={o} value={o}>{o}</option>)}
        <option value={OTHER}>{addLabel || '+ Add new…'}</option>
      </select>
      {mode === OTHER && (
        <input className="fp-input" disabled={disabled}
          style={{ marginTop: 8 }} placeholder="Enter a new value"
          value={value || ''} onChange={(e) => onChange(e.target.value)} autoFocus />
      )}
    </>
  );
}

function ClientSelect({ value, disabled, onChange }) {
  // Canonical client list from the SOW template (Client_Names range).
  // "+ Add new client" was broken so it's intentionally not surfaced for now —
  // the dropdown is strictly the 41 canonical client names. New clients should
  // be added at the source (SOW template's Client_Names range) and re-extracted.
  const options = (window.MATRIX_CLIENTS || []).slice().sort((a, b) => a.localeCompare(b));
  return (
    <select className="fp-select" disabled={disabled} value={value || ''}
      onChange={(e) => onChange(e.target.value)}>
      <option value="">Select client…</option>
      {options.map((o) => <option key={o} value={o}>{o}</option>)}
    </select>
  );
}

function BrandSelect({ value, client, disabled, onChange }) {
  // Brands cascade off the selected client. Sources, in order:
  //   1. MATRIX_CLIENT_BRANDS[client] — brands derived from the SOW template's
  //      "client - brand" suffix pattern (e.g., "Mallinckrodt LLC" -> Inomax, Terlivaz).
  //   2. localStorage `sow.clientBrands` — { client -> [brand,...] }, grown by the
  //      "+ Add new brand" flow so user-added brands persist per-client across SOWs.
  const matrixBrands = (window.MATRIX_CLIENT_BRANDS || {})[client] || [];
  const stored = (() => {
    try { return JSON.parse(localStorage.getItem('sow.clientBrands') || '{}'); } catch { return {}; }
  })();
  const userBrands = stored[client] || [];
  const options = [...new Set([...matrixBrands, ...userBrands])].sort((a, b) => a.localeCompare(b));

  const [addingNew, setAddingNew] = uS2(false);
  const [draft, setDraft] = uS2('');
  uE2(() => { if (!client) { setAddingNew(false); setDraft(''); } }, [client]);

  const commit = (v) => {
    onChange(v);
    if (v && client && !options.includes(v)) {
      const next = { ...stored, [client]: [...new Set([v, ...(stored[client] || [])])].slice(0, 50) };
      try { localStorage.setItem('sow.clientBrands', JSON.stringify(next)); } catch {}
    }
  };

  if (!client) {
    return <select className="fp-select" disabled value="">
      <option>Select a client first…</option>
    </select>;
  }

  return (
    <div>
      {/* Brand chips — one click to pick. Selected chip is filled and shows an X to clear. */}
      {options.length > 0 && (
        <div className="brand-chips">
          {options.map((b) => {
            const isSelected = value === b;
            return (
              <span key={b} className={`brand-chip ${isSelected ? 'selected' : ''}`}>
                <button type="button" className="brand-chip-label"
                  disabled={disabled}
                  onClick={() => commit(isSelected ? '' : b)}
                  title={isSelected ? 'Click to clear selection' : 'Pick this brand'}>
                  {b}
                </button>
                {isSelected && !disabled && (
                  <button type="button" className="brand-chip-x" title="Remove selection"
                    onClick={() => commit('')}>
                    <Icon name="x" size={10}/>
                  </button>
                )}
              </span>
            );
          })}
          {!addingNew && !disabled && (
            <button type="button" className="brand-chip add" onClick={() => { setAddingNew(true); setDraft(''); }}>
              <Icon name="plus" size={10}/> Add brand
            </button>
          )}
        </div>
      )}

      {/* No preset brands for this client — show an inline "Add brand" prompt */}
      {options.length === 0 && !addingNew && !disabled && (
        <div className="brand-empty">
          <span className="muted small">No brands saved for this client yet.</span>
          <button type="button" className="brand-chip add" onClick={() => { setAddingNew(true); setDraft(''); }}>
            <Icon name="plus" size={10}/> Add the first brand
          </button>
        </div>
      )}

      {/* "Add new brand" reveal — text input + Save */}
      {addingNew && !disabled && (
        <div className="brand-add-row">
          <input className="fp-input" placeholder="Brand / indication name" autoFocus
            value={draft} onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && draft.trim()) { commit(draft.trim()); setAddingNew(false); setDraft(''); } }} />
          <button type="button" className="btn btn-primary btn-sm" disabled={!draft.trim()}
            onClick={() => { commit(draft.trim()); setAddingNew(false); setDraft(''); }}>Save</button>
          <button type="button" className="btn btn-ghost btn-sm"
            onClick={() => { setAddingNew(false); setDraft(''); }}>Cancel</button>
        </div>
      )}

    </div>
  );
}

// ======================================================================
// SETUP — now holds engagement type / rate card / FTE hours / dates
// ======================================================================
// Compute billable hours/year from SOW dates: 8 hrs × weekdays excluding US federal holidays
const US_HOLIDAYS_PER_YEAR = 11;
function computeFteHoursFromDates(startDate, endDate) {
  if (!startDate || !endDate) return 1750;
  const s = new Date(startDate + 'T00:00');
  const e = new Date(endDate + 'T00:00');
  if (isNaN(s) || isNaN(e) || e < s) return 1750;
  let weekdays = 0;
  const d = new Date(s);
  while (d <= e) {
    const dow = d.getDay();
    if (dow !== 0 && dow !== 6) weekdays++;
    d.setDate(d.getDate() + 1);
  }
  const days = Math.round((e - s) / 86400000) + 1;
  const holidays = Math.round(US_HOLIDAYS_PER_YEAR * (days / 365));
  const billable = Math.max(0, weekdays - holidays);
  return billable * 8;
}

window.SetupView = function SetupView({ sow, updateSow, role, setPhase }) {
  const D = window.SOW_DATA;
  const canEditSetup = window.canEdit(role, 'setup');
  const computedFte = computeFteHoursFromDates(sow.startDate, sow.endDate);
  React.useEffect(() => {
    if (sow.fteHours !== computedFte) updateSow({ fteHours: computedFte });
    // eslint-disable-next-line
  }, [computedFte]);
  const aorAcct = sow.aorAcctPct == null ? 18 : sow.aorAcctPct;
  const aorStrat = sow.aorStratPct == null ? 10 : sow.aorStratPct;
  return (
    <div>
      <div className="card mb-4">
        <div className="setup-section-head">
          <h2 className="setup-section-title">Engagement details</h2>
          <p className="setup-section-sub">Who the SOW is for and when it runs.</p>
        </div>
        <div className="mt-3" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div>
            <div className="field-label">Client</div>
            <ClientSelect value={sow.client || ''} disabled={!canEditSetup}
              onChange={(v) => {
                // Switching the client clears any brand from the previous client
                // (orphan brands look broken in the chip list) and seeds the rate
                // card default to the new client's column (user can override below).
                const stillValidBrand = (window.MATRIX_CLIENT_BRANDS || {})[v]?.includes(sow.brand);
                const patch = { client: v };
                if (!stillValidBrand) patch.brand = '';
                // Default rateCard to the client when the user hasn't explicitly
                // chosen one yet (or had it locked to the prior client's name).
                const usingDefaultCard = !sow.rateCard || sow.rateCard === sow.client || sow.rateCard === 'Fixed Fee';
                if (usingDefaultCard) {
                  patch.rateCard = v || 'PORTFOLIO (Individual)';
                  // Per-client rate card columns are negotiated T&M rates by default.
                  // The explicit "Fixed Fee" column is the only FF baseline; everything
                  // else is T&M. User can still override the pricing model below.
                  patch.pricingModel = 'T&M';
                }
                updateSow(patch);
              }} />
          </div>
          <div>
            <div className="field-label">Brand / Indication</div>
            <BrandSelect value={sow.brand || ''} client={sow.client || ''} disabled={!canEditSetup}
              onChange={(v) => updateSow({ brand: v })} />
          </div>
          <div>
            <div className="field-label">SOW name</div>
            <input className="fp-input" disabled={!canEditSetup} value={sow.name}
            onChange={(e) => updateSow({ name: e.target.value })} />
          </div>
          <div>
            <div className="field-label">MLR / Submission body</div>
            <input className="fp-input" disabled={!canEditSetup} value={sow.mlr || ''}
              placeholder="e.g. PRC, CAC, MAC"
              onChange={(e) => updateSow({ mlr: e.target.value })} />
          </div>
          <div>
            <div className="field-label">Start date</div>
            <input type="date" className="fp-input" disabled={!canEditSetup}
            value={sow.startDate || ''} onChange={(e) => updateSow({ startDate: e.target.value })} />
          </div>
          <div>
            <div className="field-label">End date</div>
            <input type="date" className="fp-input" disabled={!canEditSetup}
            value={sow.endDate || ''} onChange={(e) => updateSow({ endDate: e.target.value })} />
          </div>
          <div style={{ gridColumn: '1 / -1' }}>
            <div className="field-label">Engagement type</div>
            <div className="flex gap-2" style={{ marginTop: 2 }}>
              {['Project', 'AOR'].map((m) =>
              <button key={m} disabled={!canEditSetup}
              className={`guided-a ${sow.engagementType === m ? 'selected' : ''}`}
              onClick={() => updateSow({ engagementType: m })}>{m}</button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="card mb-4">
        <div className="setup-section-head">
          <h2 className="setup-section-title">Fee model</h2>
          <p className="setup-section-sub">How the client is charged, and which internal rate card to use.</p>
        </div>
        <div className="mt-3" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
          <div>
            <div className="field-label">Pricing model</div>
            <div className="flex gap-2" style={{ marginTop: 2 }}>
              {['T&M', 'Fixed Fee'].map((m) =>
              <button key={m} disabled={!canEditSetup}
              className={`guided-a ${sow.pricingModel === m ? 'selected' : ''}`}
              onClick={() => updateSow({ pricingModel: m })}>{m}</button>
              )}
            </div>
            <div className="muted small mt-2">
              {sow.pricingModel === 'Fixed Fee' ?
              'Client pays an agreed price; realization is tracked internally.' :
              'Client is billed actual hours × the chosen rate card.'}
            </div>
          </div>
          <div>
            <div className="field-label">
              Rate card (internal)
              {sow.client && sow.rateCard !== sow.client && (
                <button className="rate-card-reset" title="Reset to the client's rate card"
                  onClick={() => updateSow({ rateCard: sow.client })}>
                  Reset to {sow.client}
                </button>
              )}
            </div>
            <select className="fp-select" disabled={!canEditSetup && !window.canEdit(role, 'pricing')}
              value={sow.rateCard || ''} onChange={(e) => {
                const v = e.target.value;
                const patch = { rateCard: v };
                // "Fixed Fee" is the only FF baseline column; anything else is T&M.
                if (v === 'Fixed Fee') patch.pricingModel = 'Fixed Fee';
                else if (v) patch.pricingModel = 'T&M';
                updateSow(patch);
              }}>
              <option value="">Select rate card…</option>
              <option value="Fixed Fee">Fixed Fee (FF baseline)</option>
              <option value="PORTFOLIO (Individual)">PORTFOLIO (Individual)</option>
              {(window.MATRIX_CLIENTS || []).map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
            <div className="muted small mt-1">
              Defaults to the client's column; pick a different card if a deal calls for it.
            </div>
          </div>
        </div>
      </div>

      {sow.engagementType === 'AOR' &&
      <div className="card mb-4">
          <div className="setup-section-head">
            <h2 className="setup-section-title">AOR management</h2>
            <p className="setup-section-sub">Auto-added to the SOW as a percentage of fee. Edit the percentages if the engagement requires.</p>
          </div>
          <div className="mt-3" style={{ display: 'grid', gridTemplateColumns: '1fr 140px', gap: 16, alignItems: 'end', rowGap: 14 }}>
            <div>
              <div className="field-label">Account Mgmt & PM Oversight</div>
              <div className="muted small">Standard default · 18% of fee</div>
            </div>
            <div>
              <div className="field-label">% of fee</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input type="number" className="fp-input" disabled={!canEditSetup}
              value={aorAcct} step="0.5" min="0"
              onChange={(e) => updateSow({ aorAcctPct: parseFloat(e.target.value) || 0 })} />
                <span className="muted small">%</span>
              </div>
            </div>

            <div>
              <div className="field-label">Strategic & Creative Consultation</div>
              <div className="muted small">Standard default · 10% of fee</div>
            </div>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <input type="number" className="fp-input" disabled={!canEditSetup}
              value={aorStrat} step="0.5" min="0"
              onChange={(e) => updateSow({ aorStratPct: parseFloat(e.target.value) || 0 })} />
                <span className="muted small">%</span>
              </div>
            </div>
          </div>
        </div>
      }

      <div className="card mb-4">
        <div className="setup-section-head">
          <h2 className="setup-section-title">Capacity assumption</h2>
          <p className="setup-section-sub">Used to translate hours into FTEs on the staffing plan.</p>
        </div>
        <div className="mt-3" style={{ maxWidth: 360 }}>
          <div className="field-label">FTE hours per year</div>
          <input type="number" className="fp-input" readOnly disabled
          value={computedFte} />
          <div className="muted small mt-1">
            Calculated from SOW duration · 8 hrs × billable weekdays (excludes weekends &amp; US federal holidays).
          </div>
        </div>
      </div>

      <div className="card mb-4">
        <div className="setup-section-head">
          <h2 className="setup-section-title">Project categories</h2>
          <p className="setup-section-sub">Categories group projects on the client-facing PDF and internal rollups.</p>
        </div>
        <CategoriesEditor value={sow.categories || D.defaultCategories} disabled={!canEditSetup}
        onChange={(cats) => updateSow({ categories: cats })} />
      </div>

      <div className="flex mt-4" style={{ justifyContent: 'flex-end' }}>
        <button className="btn btn-primary" disabled={!sow.client || !sow.name}
          onClick={() => setPhase && setPhase('projects')}
          title={(!sow.client || !sow.name) ? 'Add a client and SOW name before continuing.' : ''}>
          Save &amp; continue to Projects <Icon name="arrow_right" size={14}/>
        </button>
      </div>
    </div>);

};

// Categories editor — chip list with quick-pick suggestions.
// Categories are user-defined groupings used for SOW rollups (B12:B31 in the
// exported template). The suggestion list below is a generic pharma starter
// set; users can also type their own.
const COMMON_CATEGORIES = [
  'HCP', 'Patient', 'Caregiver', 'Brand Stewardship',
  'Strategy', 'Production', 'Digital', 'Print', 'Multichannel',
  'Medical', 'Management', 'Unbranded',
];
const CategoriesEditor = ({ value, onChange, disabled }) => {
  const cats = value || [];
  const [draftIdx, setDraftIdx] = uS2(-1); // chip index to autofocus next render
  const draftRef = React.useRef(null);
  uE2(() => {
    if (draftIdx >= 0 && draftRef.current) {
      draftRef.current.focus();
      draftRef.current.select();
      setDraftIdx(-1);
    }
  }, [draftIdx]);

  const upd = (i, v) => { const n = cats.slice(); n[i] = v; onChange(n); };
  const del = (i) => { const n = cats.slice(); n.splice(i, 1); onChange(n); };
  const addNamed = (name) => {
    if (cats.includes(name)) return; // skip dupes
    onChange([...cats, name]);
  };
  const addCustom = () => {
    onChange([...cats, 'New category']);
    setDraftIdx(cats.length); // focus the just-added chip
  };

  const remaining = COMMON_CATEGORIES.filter((c) => !cats.includes(c));

  return (
    <div>
      {!disabled && remaining.length > 0 && (
        <div className="cat-suggestions">
          <span className="cat-suggestions-label">SUGGESTED</span>
          {remaining.map((c) => (
            <button key={c} className="cat-suggestion" onClick={() => addNamed(c)}>
              <Icon name="plus" size={10}/> {c}
            </button>
          ))}
        </div>
      )}
      <div className="cat-editor-list">
        {cats.map((c, i) => (
          <div key={i} className="cat-chip">
            <input disabled={disabled} value={c} size={Math.max(4, c.length)}
              ref={i === draftIdx ? draftRef : null}
              onChange={(e) => upd(i, e.target.value)} />
            {!disabled && <button className="del" onClick={() => del(i)} title="Remove"><Icon name="x" size={10}/></button>}
          </div>
        ))}
        {!disabled && (
          <button className="cat-add" onClick={addCustom}>
            <Icon name="plus" size={10}/> Custom category
          </button>
        )}
      </div>
    </div>
  );
};

// ======================================================================
// PROJECTS GRID — category-grouped with subtotals
// ======================================================================
window.ProjectsView = function ProjectsView({ projects, activeProject, setActiveProject, updateProjects, sow, tierMode, role, setPhase }) {
  const [editorOpen, setEditorOpen] = uS2(!!activeProject);
  uE2(() => {if (activeProject) setEditorOpen(true);}, [activeProject]);

  const active = projects.find((p) => p.id === activeProject);
  const update = (np) => updateProjects(projects.map((p) => p.id === np.id ? np : p));

  // Auto-populate new project from type template (Std_Pricing standards)
  // Map the matrix's "H/New" style category string to {tier, material} so the
  // existing UI continues to work without rewrites. Falls back to Medium/New.
  const categoryToTierMaterial = (cat) => {
    const m = /^([HML])\/(New|Existing)$/.exec(String(cat || ''));
    if (!m) return { tier: 'Medium', material: 'New' };
    const tier = m[1] === 'H' ? 'High' : m[1] === 'L' ? 'Low' : 'Medium';
    return { tier, material: m[2] };
  };

  const buildFromTemplate = (typeId) => {
    const t = window.SOW_DATA.projectTypes.find((x) => x.id === typeId);
    const tpl = window.PROJECT_TEMPLATES?.[typeId] || {};
    const vars = (window.SOW_DATA.variablesByType?.[typeId] || []).reduce((acc, v) => {
      acc[v.id] = v.default !== undefined ? v.default : v.type === 'bool' ? false : v.type === 'select' ? v.options?.[0] : '';
      return acc;
    }, {});
    // Prefer rich roles list (from STD_PROJECT_STAFFING); fall back to dept→hours map
    const { staff, hours } = window.buildStaffFromTemplate ? window.buildStaffFromTemplate(tpl) : { staff: {}, hours: {} };
    return {
      description: tpl.description || t?.desc || '',
      deliverables: tpl.deliverables || [],
      assumptions: tpl.assumptions || [],
      exclusions: tpl.exclusions || [],
      variables: vars,
      ffFee: t?.baseFee || 0,
      oop: t?.baseOop || 0,
      hours,
      staff,
      edited: { description: false, deliverables: false, assumptions: false, exclusions: false, variables: false, hours: false, staff: false }
    };
  };

  const addProject = () => {
    const id = 'p' + Date.now();
    // No default tactic — the user must pick one from the picker. The empty-state
    // card in SectionInputDetails ("Choose a project type to begin") becomes the
    // call to action. This prevents projects from silently carrying the first
    // alphabetical tactic's description/deliverables when the user forgot to pick.
    const nu = {
      id, name: 'Untitled project', typeId: '',
      category: sow.categories?.[0] || 'HCP',
      tier: 'Medium', material: 'New', tierAnswers: {},
      complexity: [], staff: {}, hours: {},
      description: '', deliverables: [], assumptions: [], exclusions: [],
      variables: {}, ffFee: 0, oop: 0,
      edited: {},
    };
    updateProjects([...projects, nu]);
    setActiveProject(id);
    setEditorOpen(true);
    requestAnimationFrame(() => {
      setTimeout(() => {
        document.getElementById('project-editor-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    });
  };

  // Duplicate an existing project. Clones every field, regenerates the id and
  // role-row ids (React keys), and slots the copy in immediately after the source.
  const duplicateProject = (pid, e) => {
    e?.stopPropagation();
    const src = projects.find((p) => p.id === pid);
    if (!src) return;
    const newId = 'p' + Date.now();
    const cloneStaff = {};
    for (const [did, roles] of Object.entries(src.staff || {})) {
      cloneStaff[did] = (roles || []).map((r, i) => ({ ...r, id: 'r_' + did + '_' + i + '_' + Math.floor(Math.random() * 1e6) }));
    }
    const copy = {
      ...src, id: newId,
      name: (src.name || 'Untitled project') + ' (copy)',
      staff: cloneStaff,
    };
    const idx = projects.findIndex((p) => p.id === pid);
    const next = projects.slice();
    next.splice(idx + 1, 0, copy);
    updateProjects(next);
    setActiveProject(newId);
  };
  const editProject = (pid) => {
    setActiveProject(pid);
    setEditorOpen(true);
    requestAnimationFrame(() => {
      setTimeout(() => {
        document.getElementById('project-editor-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 50);
    });
  };
  const scrollToTop = () => {
    document.querySelector('.content')?.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deleteProject = (id, e) => {
    e?.stopPropagation();
    if (!window.confirm('Delete this project?')) return;
    const next = projects.filter((p) => p.id !== id);
    updateProjects(next);
    if (activeProject === id) {setActiveProject(next[0]?.id || null);setEditorOpen(false);}
  };

  // Group projects by category, preserving discovery order. User-defined SOW
  // categories come first; any extra categories present on projects (notably
  // 'Management' from AOR auto-projects) are appended so they still render.
  const seenCat = new Set();
  const cats = [];
  for (const c of (sow.categories || [])) if (c && !seenCat.has(c)) { seenCat.add(c); cats.push(c); }
  for (const p of projects) if (p.category && !seenCat.has(p.category)) { seenCat.add(p.category); cats.push(p.category); }
  const byCat = {};
  for (const c of cats) byCat[c] = [];
  for (const p of projects) {
    if (!byCat[p.category]) byCat[p.category] = [];
    byCat[p.category].push(p);
  }

  const isFF = sow.pricingModel === 'Fixed Fee';
  // Per-project totals via the central pricing helper. Single source of truth.
  const pTotalsById = {};
  for (const p of projects) {
    pTotalsById[p.id] = window.computeProjectTotals?.(p, sow.rateCard) || { feeAtCard: 0, feeAtFF: 0, ffFee: 0, oop: 0, totalHours: 0 };
  }
  const projectFee = (p) => {
    if (p.aorAuto) return p.ffFee || 0;
    return isFF ? (pTotalsById[p.id]?.ffFee || 0) : (pTotalsById[p.id]?.feeAtCard || 0);
  };
  const projectRealiz = (p) => {
    if (p.aorAuto) return null;
    const t = pTotalsById[p.id];
    if (!t || t.feeAtFF === 0) return null;
    return isFF ? t.realization : t.tmRealization;
  };
  const gtFee = projects.reduce((s, p) => s + projectFee(p), 0);
  const gtOop = projects.reduce((s, p) => s + (p.oop || 0), 0);
  const gtHrs = projects.reduce((s, p) => s + (pTotalsById[p.id]?.totalHours || 0), 0);
  const gtFF = projects.reduce((s, p) => s + (pTotalsById[p.id]?.feeAtFF || 0), 0);
  const gtFeeExclAor = projects.reduce((s, p) => p.aorAuto ? s : s + projectFee(p), 0);
  const gtRealiz = gtFF > 0 ? gtFeeExclAor / gtFF : 1;
  const [catsCollapsed, setCatsCollapsed] = uS2({});
  const allCollapsed = cats.every((c) => catsCollapsed[c] || !byCat[c]?.length);
  const toggleAll = () => {
    if (allCollapsed) setCatsCollapsed({});else
    setCatsCollapsed(Object.fromEntries(cats.map((c) => [c, true])));
  };
  const toggleCat = (c) => setCatsCollapsed((s) => ({ ...s, [c]: !s[c] }));

  return (
    <div>
      {/* Grid */}
      <div className={`projects-grid ${isFF ? 'ff' : ''} ${allCollapsed ? 'collapsed' : ''}`}>
        <div className="projects-grid-header">
          <div></div>
          <div>Project</div>
          {!isFF && <div className="num">Hours</div>}
          <div className="num">Fee</div>
          <div className="num">OOPs</div>
          <div className="num">Total</div>
          <div className="num">Realiz.</div>
          <div className="row-actions-head">
            <button className="grid-collapse-btn" onClick={toggleAll}
            title={allCollapsed ? 'Expand all' : 'Collapse all'}>
              <Icon name={allCollapsed ? 'plus' : 'minus'} size={12} />
            </button>
          </div>
        </div>

        {cats.map((cat) => {
          const list = byCat[cat] || [];
          if (list.length === 0) return null;
          const cFee = list.reduce((s, p) => s + projectFee(p), 0);
          const cOop = list.reduce((s, p) => s + (p.oop || 0), 0);
          const cHrs = list.reduce((s, p) => s + (pTotalsById[p.id]?.totalHours || 0), 0);
          const collapsed = !!catsCollapsed[cat];
          return (
            <div key={cat} className={`cat-group ${collapsed ? 'collapsed' : ''}`}>
              <div className="cat-header" onClick={() => toggleCat(cat)}>
                <div className="cat-chev"><Icon name={collapsed ? 'chevron_right' : 'chevron_down'} size={14} /></div>
                <div className="cat-name-cell">
                  <span className="cat-name">{cat}</span>
                  <span className="cat-count">{list.length} project{list.length !== 1 ? 's' : ''}</span>
                </div>
                {!isFF && <div className="num">{fmt.hrs(cHrs)}</div>}
                <div className="num">{fmt.money0(cFee)}</div>
                <div className="num">{fmt.money0(cOop)}</div>
                <div className="num">{fmt.money0(cFee + cOop)}</div>
                <div></div>
                <div></div>
              </div>
              {!collapsed && list.map((p, idx) => {
                const ptype = window.SOW_DATA.projectTypes.find((t) => t.id === p.typeId);
                const totals = pTotalsById[p.id] || {};
                const hrs = totals.totalHours || 0;
                const fee = projectFee(p);
                const isActive = p.id === activeProject;
                const canScope = window.canEdit(role, 'scope');
                const realiz = projectRealiz(p);
                const realizColor = realiz == null ? 'var(--fg-muted)'
                  : realiz >= 0.92 && realiz <= 1.0 ? '#2C5A2C'
                  : realiz < 0.85 ? '#C44242' : '#B6851E';
                // Project is a "draft" when something required is missing.
                // We don't block save — the PM can move on and come back — but
                // we badge the row so they can see what still needs attention.
                const isDraft = !p.aorAuto && (
                  !p.typeId ||
                  !(p.complexity || []).length ||
                  Object.keys(p.staff || {}).length === 0 ||
                  Object.keys(p.tierAnswers || {}).length === 0
                );
                return (
                  <div key={p.id} className={`proj-row ${isActive ? 'active' : ''} ${p.aorAuto ? 'aor-auto' : ''}`}
                  onClick={() => editProject(p.id)}>
                    <div className="idx">{idx + 1}</div>
                    <div className="pname">
                      <strong>
                        {p.name}
                        {isDraft && <span className="draft-pill" title="Required fields missing — pricing may be incomplete">Draft</span>}
                      </strong>
                      {!p.typeId && !p.aorAuto && (
                        <div className="pdesc"><span style={{ color: 'var(--fpg-orange)', fontStyle: 'italic' }}>⚠ No project type picked yet</span></div>
                      )}
                      {p.aorAuto && (
                        <div className="pdesc"><span style={{ color: 'var(--fpg-purple, #6E3FBF)' }}>AOR auto · {p.aorPct}% of fee</span></div>
                      )}
                    </div>
                    {!isFF && <div className="num">{fmt.hrs(hrs)}</div>}
                    <div className="num primary">{fmt.money0(fee)}</div>
                    <div className="num">{fmt.money0(p.oop)}</div>
                    <div className="num total">{fmt.money0(fee + (p.oop || 0))}</div>
                    <div className="num" style={{ color: realizColor, fontWeight: 600 }}>
                      {realiz == null ? '—' : (realiz * 100).toFixed(0) + '%'}
                    </div>
                    <div className="row-actions" onClick={(e) => e.stopPropagation()}>
                      <button className="row-action" title="Edit"
                      onClick={(e) => {e.stopPropagation();editProject(p.id);}}>
                        <Icon name="edit" size={13} />
                      </button>
                      {canScope && !p.aorAuto &&
                      <button className="row-action" title="Duplicate project"
                      onClick={(e) => duplicateProject(p.id, e)}>
                          <Icon name="copy" size={13} />
                        </button>
                      }
                      {canScope && !p.aorAuto &&
                      <button className="row-action danger" title="Delete"
                      onClick={(e) => deleteProject(p.id, e)}>
                          <Icon name="trash" size={13} />
                        </button>
                      }
                    </div>
                  </div>);

              })}
            </div>);

        })}

        <div className="grand-total-row">
          <div className="label" style={{ gridColumn: `1 / span 2` }}>Grand total · {projects.length} project{projects.length !== 1 ? 's' : ''}</div>
          {!isFF && <div className="num">{fmt.hrs(gtHrs)}</div>}
          <div className="num">{fmt.money0(gtFee)}</div>
          <div className="num">{fmt.money0(gtOop)}</div>
          <div className="num total">{fmt.money0(gtFee + gtOop)}</div>
          <div className="num">{gtFF > 0 ? (gtRealiz * 100).toFixed(0) + '%' : '—'}</div>
          <div></div>
        </div>
      </div>

      <div className="flex gap-2 mt-4" style={{ flexWrap: 'wrap' }}>
        <button className="btn btn-secondary" onClick={addProject} disabled={!window.canEdit(role, 'scope')}>
          <Icon name="plus" size={14} /> Add project
        </button>
        <div className="grow" />
        {setPhase && (
          <>
            <button className="btn btn-ghost" onClick={() => setPhase('staffing')}>
              <Icon name="users" size={14} /> Staff plan <Icon name="arrow_right" size={12}/>
            </button>
            <button className="btn btn-ghost" onClick={() => setPhase('summary')}>
              <Icon name="file" size={14} /> Summary &amp; review <Icon name="arrow_right" size={12}/>
            </button>
          </>
        )}
      </div>
      <div id="project-editor-anchor"></div>

      {/* Project editor — slides in below */}
      {active && editorOpen &&
      <div className="project-editor-wrap">
          <div className="project-editor-breadcrumb">
            <a onClick={() => setEditorOpen(false)}>← All projects</a>
            <span className="muted">/</span>
            <strong>{active.name}</strong>
          </div>
          <ProjectEditor project={active} updateProject={update}
        rateCard={sow.rateCard} sow={sow}
        tierMode={tierMode} role={role}
        onDone={() => setEditorOpen(false)}
        scrollToTop={scrollToTop} />
          <div className="flex mt-4" style={{ justifyContent: 'center' }}>
            <button className="btn btn-ghost" onClick={scrollToTop}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><line x1="12" y1="19" x2="12" y2="5" /><polyline points="5 12 12 5 19 12" /></svg>
              Back to top
            </button>
          </div>
        </div>
      }
    </div>);

};

// ======================================================================
// PROJECT EDITOR — 2-step wizard: Scope → Review & adjust
// ======================================================================
window.ProjectEditor = function ProjectEditor({ project, updateProject, rateCard, sow, role, onDone, scrollToTop }) {
  // Persist the wizard step across project clicks — if you're reviewing Step 2
  // of project A and click project B in the grid, you stay on Step 2 for B.
  const [wizStep, setWizStep] = uS2(0);
  const D = window.SOW_DATA;
  const ptype = D.projectTypes.find((t) => t.id === project.typeId);
  const vars = D.variablesByType[project.typeId] || [];
  const totals = computeProjectTotals(project, rateCard);
  const canScope = window.canEdit(role, 'scope');
  const canStaff = window.canEdit(role, 'staffing');
  const canPrice = window.canEdit(role, 'pricing');

  const up = (patch) => updateProject({ ...project, ...patch });
  const upVar = (k, v) => up({ variables: { ...project.variables, [k]: v }, edited: { ...(project.edited || {}), variables: true } });
  const upEdited = (k, patch) => up({ ...patch, edited: { ...(project.edited || {}), [k]: true } });

  // Build staff{} from template hours map (dept -> hours) using a sensible default level
  const buildStaffFromTemplateHours = (hoursMap) => {
    const out = {};
    for (const [deptId, h] of Object.entries(hoursMap || {})) {
      if (!h) continue;
      const dept = D.departments.find((d) => d.id === deptId);
      if (!dept) continue;
      const lvl = dept.levels[Math.floor((dept.levels.length - 1) / 2)] || dept.levels[0] || 'Senior';
      out[deptId] = [{ id: 'r' + deptId + '_' + Date.now(), name: '', level: lvl, hours: h }];
    }
    return out;
  };

  // When project type changes: repopulate unedited fields from new template
  const onTypeChange = (newTypeId) => {
    const t = window.SOW_DATA.projectTypes.find((x) => x.id === newTypeId);
    const tpl = window.PROJECT_TEMPLATES?.[newTypeId] || {};
    const edited = project.edited || {};
    const vars = (window.SOW_DATA.variablesByType?.[newTypeId] || []).reduce((acc, v) => {
      acc[v.id] = v.default !== undefined ? v.default : v.type === 'bool' ? false : v.type === 'select' ? v.options?.[0] : '';
      return acc;
    }, {});
    const { staff: tplStaff, hours: tplHours } = window.buildStaffFromTemplate ? window.buildStaffFromTemplate(tpl) : { staff: {}, hours: {} };
    const patch = { typeId: newTypeId };
    if (!edited.description) patch.description = tpl.description || t?.desc || '';
    if (!edited.deliverables) patch.deliverables = tpl.deliverables || [];
    if (!edited.assumptions) patch.assumptions = tpl.assumptions || [];
    if (!edited.exclusions) patch.exclusions = tpl.exclusions || [];
    if (!edited.variables) patch.variables = vars;
    if (!edited.hours) patch.hours = tplHours;
    // Staffing — regenerate from template if not user-edited
    if (!edited.staff) patch.staff = tplStaff;
    if (!edited.pricing) {patch.ffFee = t?.baseFee || 0;patch.oop = t?.baseOop || 0;}
    // Auto-default tier/material from the new tactic's recommended_category, unless
    // the user already answered tiering questions (in which case we leave them alone).
    if (!project.tierAnswers || Object.keys(project.tierAnswers).length === 0) {
      const m = /^([HML])\/(New|Existing)$/.exec(String(tpl.recommendedCategory || ''));
      if (m) {
        patch.tier = m[1] === 'H' ? 'High' : m[1] === 'L' ? 'Low' : 'Medium';
        patch.material = m[2];
      }
    }
    up(patch);
  };

  // Is field still matching the template? (to show "standard" vs "edited" badge)
  const isEdited = (k) => !!(project.edited && project.edited[k]);

  // ---- Step 1: Input Project Details — 2-column layout ----
  const SectionInputDetails = () => {
    const answers = project.tierAnswers || {};
    const setAnswers = (a) => {
      const computed = window.computeTierFromAnswers(a);
      up({ tierAnswers: a, tier: computed.tier, material: computed.material });
    };
    const suggested = window.suggestedPricing ? window.suggestedPricing(project, rateCard) : null;
    // Group project types by category for the left list
    const groupedTypes = (() => {
      const groups = {};
      D.projectTypes.forEach((p) => {
        const g = p.cat || 'Other';
        if (!groups[g]) groups[g] = [];
        groups[g].push(p);
      });
      return groups;
    })();
    const [search, setSearch] = uS2('');
    const filteredTypes = (types) => !search ? types : types.filter((t) => t.name.toLowerCase().includes(search.toLowerCase()));
    return (
      <>
        <div className="card mb-4">
          <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: 16 }}>
            <div>
              <div className="field-label">Project name</div>
              <input className="fp-input" disabled={!canScope} value={project.name}
              onChange={(e) => up({ name: e.target.value })} />
            </div>
            <div>
              <div className="field-label">Category</div>
              <select className="fp-select" disabled={!canScope} value={project.category}
              onChange={(e) => up({ category: e.target.value })}>
                {(sow.categories || D.defaultCategories).map((c) => <option key={c}>{c}</option>)}
              </select>
            </div>
          </div>
        </div>

        <div className="input-details-grid">
          {/* LEFT: project type list */}
          <div className="card">
            <Eyebrow>Project type</Eyebrow>
            <div className="muted small mt-1 mb-3">Pick from the standard price list</div>
            <div className="type-search mb-2">
              <Icon name="search" size={14} />
              <input className="fp-input" placeholder="Search types…"
              value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <div className="type-list">
              {Object.entries(groupedTypes).map(([cat, types]) => {
                const tt = filteredTypes(types);
                if (tt.length === 0) return null;
                return (
                  <div key={cat} className="type-cat">
                    <div className="type-cat-head">{cat}</div>
                    {tt.map((p) => (
                      <button key={p.id} className={`type-item ${project.typeId === p.id ? 'active' : ''}`}
                        disabled={!canScope}
                        onClick={() => onTypeChange(p.id)}>
                        <span className="type-item-name">{p.name}</span>
                      </button>
                    ))}
                  </div>);

              })}
            </div>
          </div>

          {/* RIGHT: tiering, variables, complexity */}
          <div className="input-details-right">
            {!project.typeId ?
            <div className="card" style={{ textAlign: 'center', padding: 48, color: 'var(--fpg-gray-500, #666)' }}>
                <Icon name="arrow_left" size={28} />
                <div className="mt-3" style={{ fontSize: 14 }}>Choose a project type to begin</div>
              </div> :

            <>
            <div className="card mb-3">
              <Eyebrow>Project tiering</Eyebrow>
              <div className="muted small mt-1 mb-3">Drives staffing depth & rate mix</div>
              <TieringQuestions answers={answers} setAnswers={setAnswers}
                tier={project.tier} material={project.material} hideResult />
            </div>
            {vars.length > 0 &&
              <div className="card mb-3">
                <Eyebrow>Project variables</Eyebrow>
                <div className="muted small mt-1 mb-3">
                  Specific to this project type.
                  <span className="muted" style={{ marginLeft: 8 }}>
                    <span className="req">*</span> required
                    &nbsp;·&nbsp;
                    <span className="opt">opt</span> optional
                  </span>
                </div>
                <div className="vars-grid">
                  {vars.map((v) => {
                    // v.required = true when matrix supplied real tier rules.
                    // Variables that fell back to generic options are flagged optional.
                    const req = v.required !== false;
                    return (
                      <div key={v.id}>
                        <div className="field-label">
                          {v.label}{' '}
                          {req
                            ? <span className="req" title="Required — drives pricing tier">*</span>
                            : <span className="opt" title="Optional — does not change pricing">opt</span>}
                        </div>
                        <VariableField v={v} value={project.variables?.[v.id]} onChange={(val) => upVar(v.id, val)} />
                      </div>
                    );
                  })}
                </div>
              </div>
              }
            <div className="card mb-3">
              <Eyebrow>Complexity factors <span className="req" title="Required">*</span></Eyebrow>
              <div className="muted small mt-1 mb-3">Universal multipliers applied to any project. Pick at least one (or "None" if none apply).</div>
              <ComplexityPicker selected={project.complexity || []} onChange={(v) => canScope && up({ complexity: v })} />
              {(project.complexity || []).length === 0 && (
                <div className="complexity-required-hint">
                  <Icon name="alert" size={12}/> Select at least one factor — "None" is a valid answer.
                </div>
              )}
            </div>
            </>
            }
          </div>
        </div>

        {/* Bottom summary: tier + estimated totals — only after answers exist */}
        {project.typeId && (() => {
          const allVarsAnswered = vars.every((v) => {
            const val = project.variables?.[v.id];
            return val !== undefined && val !== null && val !== '';
          });
          const tierAnswered = window.TIER_QUESTIONS && Object.keys(answers).length >= window.TIER_QUESTIONS.length;
          if (!allVarsAnswered || !tierAnswered) {
            return (
              <div className="input-details-summary muted small mb-4" style={{ textAlign: 'center', display: 'block', padding: '14px 20px' }}>
                Answer the tiering questions and project variables to see suggested fee, hours, and tier.
              </div>);

          }
          return (
            <div className="input-details-summary mb-4">
              <div className="ids-cell">
                <div className="ids-label">Tier</div>
                <div className="ids-val">{project.tier || '—'}</div>
                <div className="muted small">{project.material || '—'} material</div>
              </div>
              <div className="ids-cell">
                <div className="ids-label">Fee at rate card</div>
                <div className="ids-val">{suggested ? fmt.money0(suggested.fee) : '—'}</div>
                <div className="muted small">includes {suggested ? suggested.multiplier.toFixed(2) : '1.00'}× multiplier</div>
              </div>
              <div className="ids-cell">
                <div className="ids-label">Suggested hours</div>
                <div className="ids-val">{suggested ? fmt.hrs(suggested.hours) : '—'}</div>
                <div className="muted small">includes {suggested ? suggested.multiplier.toFixed(2) : '1.00'}× multiplier</div>
              </div>
              <div className="ids-cell" style={{ maxWidth: 240 }}>
                <div className="ids-label">Why</div>
                <div className="muted small" style={{ lineHeight: 1.4 }}>Base × tier ({project.tier}) × complexity × variables — review on the next step.</div>
              </div>
            </div>);

        })()}
      </>);

  };

  // Staffing is inlined directly inside SectionReview (see below) — defining it
  // as a separate fn component here causes React to remount the subtree on every
  // render and steal focus from the role name inputs.


  // ---- Step 2: Review & adjust — generated outputs side-by-side ----
  const SectionReview = () => {
    const anyScopeEdited = ['description', 'deliverables', 'assumptions', 'exclusions'].some((k) => isEdited(k));
    const suggested = window.suggestedPricing ? window.suggestedPricing(project, rateCard) : null;
    const drift = suggested ? Math.abs(((project.ffFee || 0) - suggested.fee) / Math.max(1, suggested.fee)) : 0;
    // Only show the suggestion banner for FF SOWs where the user-set ffFee drifts
    // from the baseline. For T&M, the white-bar number (hours × card) IS the bill
    // — there's no separate "suggestion" to apply.
    const showSuggestion = sow.pricingModel === 'Fixed Fee' && suggested && drift > 0.05 && canPrice;
    return (
      <>
        {/* Pricing — the headline */}
        {showSuggestion &&
        <div className="suggestion-banner">
            <div className="sb-body">
              <div className="sb-label">Suggested pricing <span className="muted">· from tier × complexity × variables</span></div>
              <div className="sb-amounts">
                Fee <strong>{fmt.money0(suggested.fee)}</strong>
                <span className="muted"> · {suggested.hours} hrs · {suggested.multiplier.toFixed(2)}× base</span>
              </div>
            </div>
            <button className="btn btn-secondary btn-sm"
          onClick={() => up({ ffFee: suggested.fee, oop: suggested.oop })}>
              Apply suggestion
            </button>
          </div>
        }
        <div className="card card-accent mb-4">
          <div className="flex between" style={{ alignItems: 'baseline' }}>
            <Eyebrow>Pricing {sow.pricingModel === 'Fixed Fee' ? '(Fixed Fee)' : '(Time & Materials)'}</Eyebrow>
            <div className="muted small">Generated from your answers · override if needed</div>
          </div>
          {sow.pricingModel === 'Fixed Fee' ?
          <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr 1fr', gap: 16 }}>
                <div>
                  <div className="field-label">Fee (client-facing)</div>
                  <MoneyInput value={project.ffFee || 0} disabled={!canPrice}
                onChange={(v) => up({ ffFee: v })} style={{ width: '100%' }} />
                  <div className="muted small" style={{ marginTop: 4 }}>Suggested at rate card: {fmt.money0(totals.feeAtCard)}</div>
                </div>
                <div>
                  <div className="field-label">OOPs</div>
                  <MoneyInput value={project.oop || 0} disabled={!canPrice}
                onChange={(v) => up({ oop: v })} style={{ width: '100%' }} />
                </div>
                <div>
                  <div className="field-label">Total project cost</div>
                  <div style={{ fontFamily: 'Georgia', fontSize: 24 }}>{fmt.money0((project.ffFee || 0) + (project.oop || 0))}</div>
                  <div className="muted small">Fee + OOPs</div>
                </div>
                <div>
                  <div className="field-label">Realization</div>
                  <div style={{ fontFamily: 'Georgia', fontSize: 24, color: totals.realization >= 0.95 ? '#2C5A2C' : totals.realization >= 0.93 ? '#B6851E' : '#C44242' }}>
                    {(totals.realization * 100).toFixed(1)}%
                  </div>
                  <div className="muted small">Target ≥ 95%</div>
                </div>
              </div>
            </> :

          <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 16 }}>
                <div>
                  <div className="field-label">Fee</div>
                  <div style={{ fontFamily: 'Georgia', fontSize: 24 }}>{fmt.money0(totals.feeAtCard)}</div>
                  <div className="muted small">Hours × {rateCard} rates (NTE)</div>
                </div>
                <div>
                  <div className="field-label">OOPs</div>
                  <MoneyInput value={project.oop || 0} disabled={!canPrice}
                onChange={(v) => up({ oop: v })} style={{ width: '100%' }} />
                </div>
                <div>
                  <div className="field-label">Total project cost</div>
                  <div style={{ fontFamily: 'Georgia', fontSize: 24 }}>{fmt.money0(totals.feeAtCard + (project.oop || 0))}</div>
                  <div className="muted small">Fee + OOPs</div>
                </div>
              </div>
            </>
          }
        </div>

        {/* Staffing — inlined (not `<SectionStaffing/>`) so React doesn't remount
            the subtree on every render and steal focus from the role name inputs. */}
        <div className="mb-4">
          <div className="muted small mb-2">Roles and hours below — adjust as needed for this project.</div>
          <StaffingSection project={project} update={updateProject}
            rateCard={rateCard} canEdit={canStaff} fteHours={sow.fteHours}
            isFF={sow.pricingModel === 'Fixed Fee'} />
        </div>

      </>);

  };

  // ---- Step 3: Client-facing scope (description, deliverables, assumptions, exclusions) ----
  const SectionScope = () => {
    const anyScopeEdited = ['description', 'deliverables', 'assumptions', 'exclusions'].some((k) => isEdited(k));
    // Variable answers as a quick reference panel — reminds the user that values
    // like "6 sizes" should be reflected in the deliverables below. We surface
    // the answers inline so a reviewer can cross-check against the bullets.
    const varDefs = window.SOW_DATA?.variablesByType?.[project.typeId] || [];
    const varAnswers = project.variables || {};
    const answeredVars = varDefs
      .map((v) => ({ label: v.label, value: varAnswers[v.id] }))
      .filter((x) => x.value !== '' && x.value !== null && x.value !== undefined);
    return (
      <>
        {answeredVars.length > 0 && (
          <div className="card mb-3 scope-vars-recap">
            <Eyebrow>Your variable answers</Eyebrow>
            <div className="muted small mt-1 mb-3">
              The bullets below were auto-generated from the matrix template. If a number
              here differs from a bullet (e.g. 6 sizes vs. "4 sizes"), edit the bullet.
            </div>
            <div className="vars-recap-grid">
              {answeredVars.map((a, i) => (
                <div key={i} className="vars-recap-cell">
                  <div className="vars-recap-label">{a.label}</div>
                  <div className="vars-recap-value">{String(a.value)}</div>
                </div>
              ))}
            </div>
          </div>
        )}
        <div className="card mb-4">
          <div className="flex between" style={{ alignItems: 'baseline' }}>
            <Eyebrow>Client-facing scope</Eyebrow>
            <TplBadge edited={anyScopeEdited} />
          </div>
          <div className="muted small mt-1 mb-4">What the client sees in the PDF. Auto-populated from the std template — edit to customize.</div>
          <div>
            <div className="field-label">Description</div>
            <textarea className="fp-textarea" rows={3} disabled={!canScope} value={project.description || ''}
              onChange={(e) => upEdited('description', { description: e.target.value })} />
          </div>
          {['deliverables', 'assumptions', 'exclusions'].map((k) =>
            <div key={k} className="mt-4">
              <div className="field-label" style={{ textTransform: 'capitalize' }}>{k}</div>
              <BulletEditor items={project[k] || []} disabled={!canScope}
                onChange={(next) => upEdited(k, { [k]: next })} />
            </div>
          )}
        </div>
      </>);
  };

  // ---- 2-step wizard: Input Project Details → Review & adjust ----
  const steps = [
    { t: 'Input Project Details', sub: 'Project type, variables, complexity & tier', el: SectionInputDetails() },
    { t: 'Pricing & Staffing',    sub: 'Fee, OOPs and the role mix',                 el: SectionReview() },
    { t: 'Scope & Deliverables',  sub: 'What goes in the client PDF',                el: SectionScope() },
  ];

  return (
    <div>
      <div className="stepper">
        {steps.map((s, i) =>
        <button key={i} className={`stepper-step ${wizStep === i ? 'active' : wizStep > i ? 'done' : ''}`}
        onClick={() => setWizStep(i)}>
            <span className="num">{i + 1}</span>
            <span className="txt">
              <span className="step-title">{s.t}</span>
              <span className="step-sub muted small">{s.sub}</span>
            </span>
          </button>
        )}
      </div>
      {steps[wizStep].el}
      <div className="flex gap-2 mt-4">
        <div className="grow" />
        {wizStep < steps.length - 1 ?
        <button className="btn btn-primary" onClick={() => {
          setWizStep((s) => s + 1);
          requestAnimationFrame(() => {
            setTimeout(() => {
              document.getElementById('project-editor-anchor')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }, 50);
          });
        }}>
            {wizStep === 0 ? 'Next: Pricing & Staffing' : 'Next: Scope & Deliverables'} <Icon name="arrow_right" size={14} />
          </button> :

        <button className="btn btn-primary" onClick={onDone}><Icon name="check" size={14} /> Project done</button>
        }
      </div>
    </div>);

};

// ======================================================================
// STAFFING SECTION (per-project) — multi-role per dept with names
// ======================================================================
window.StaffingSection = function ({ project, update, rateCard, canEdit, fteHours, isFF }) {
  const D = window.SOW_DATA;
  const staff = project.staff || {};

  const upStaff = (newStaff) => {
    // recompute project.hours from staff
    const hours = {};
    for (const deptId of Object.keys(newStaff)) {
      const roles = newStaff[deptId] || [];
      hours[deptId] = roles.reduce((s, r) => s + (r.hours || 0), 0);
    }
    update({ ...project, staff: newStaff, hours, edited: { ...(project.edited || {}), staff: true } });
  };

  const addRole = (deptId, level) => {
    const dept = D.departments.find((d) => d.id === deptId);
    const defaultLevel = level || dept?.levels?.[0] || 'Senior';
    const roles = staff[deptId] || [];
    upStaff({ ...staff, [deptId]: [...roles, { id: 'r' + Date.now() + Math.random(), name: '', level: defaultLevel, hours: 0 }] });
  };
  const updateRole = (deptId, rid, patch) => {
    const roles = (staff[deptId] || []).map((r) => r.id === rid ? { ...r, ...patch } : r);
    upStaff({ ...staff, [deptId]: roles });
  };
  const deleteRole = (deptId, rid) => {
    const role = (staff[deptId] || []).find((r) => r.id === rid);
    const label = role?.title || role?.name || 'this role';
    if (!window.confirm(`Remove ${label} from this project?`)) return;
    const roles = (staff[deptId] || []).filter((r) => r.id !== rid);
    if (roles.length === 0) {
      const next = { ...staff }; delete next[deptId]; upStaff(next);
    } else upStaff({ ...staff, [deptId]: roles });
  };
  const addDept = (deptId) => {
    if (staff[deptId]) return;
    addRole(deptId);
  };

  // Migration: re-seed staff{} from template if project has none and user hasn't edited staff.
  // Handles older sample projects that were persisted before template-seeding was wired in,
  // and any project whose type was changed before buildStaffFromTemplate ran.
  React.useEffect(() => {
    const userEditedStaff = !!(project.edited && project.edited.staff);
    if (Object.keys(staff).length > 0 || userEditedStaff) return;
    const tpl = window.PROJECT_TEMPLATES?.[project.typeId];
    if (window.buildStaffFromTemplate && tpl && Array.isArray(tpl.roles) && tpl.roles.length > 0) {
      const { staff: seededStaff, hours: seededHours } = window.buildStaffFromTemplate(tpl);
      update({ ...project, staff: seededStaff, hours: seededHours });
      return;
    }
    // Legacy fallback: dept→hours map with no template
    if (Object.keys(project.hours || {}).length > 0) {
      const seed = {};
      for (const [deptId, h] of Object.entries(project.hours)) {
        const dept = D.departments.find((d) => d.id === deptId);
        const lvl = dept?.levels?.[Math.floor((dept.levels.length - 1) / 2)] || 'Senior';
        seed[deptId] = [{ id: 'r' + deptId, name: '', level: lvl, hours: h }];
      }
      upStaff(seed);
    }
  }, [project.id]);

  // Group by Core / Central then alphabetical
  const depts = Object.keys(staff).map((id) => D.departments.find((d) => d.id === id)).filter(Boolean);
  const core = depts.filter((d) => d.group === 'Core').sort((a, b) => a.name.localeCompare(b.name));
  const central = depts.filter((d) => d.group === 'Central').sort((a, b) => a.name.localeCompare(b.name));

  // Per-dept collapse state, plus master collapse-all.
  const [deptsCollapsed, setDeptsCollapsed] = uS2({});
  const toggleDept = (id) => setDeptsCollapsed((s) => ({ ...s, [id]: !s[id] }));

  // Titles available for a department. Sourced from BOTH the matrix's Roles sheet
  // (which has "TBD - X" placeholders) AND the SOW template's Staff Rates sheet
  // (which has real titles "X"). Deduplicated by normalized title (TBD stripped),
  // preferring the clean version so picking a real person's name → title swap
  // can actually find a matching option in the dropdown.
  const normalizeTitle = (s) => String(s || '').replace(/^TBD\s*-\s*/i, '').trim();
  const titlesForDept = (deptName) => {
    const dl = String(deptName || '').toLowerCase();
    const all = [];
    for (const r of (window.MATRIX_ROLES || [])) {
      if (String(r.department || '').toLowerCase() === dl && r.title) {
        all.push({ id: r.id, title: r.title, level: String(r.level || ''), fixedFeeRate: r.fixedFeeRate });
      }
    }
    for (const p of (window.MATRIX_STAFF_NAMES || [])) {
      if (String(p.department || '').toLowerCase() === dl && p.title && p.name !== p.title) {
        all.push({ id: null, title: p.title, level: String(p.level || ''), fixedFeeRate: 0 });
      }
    }
    // Dedupe by normalized title, preferring the version WITHOUT "TBD - " prefix.
    const byNorm = new Map();
    for (const r of all) {
      const k = normalizeTitle(r.title);
      const existing = byNorm.get(k);
      // Prefer non-TBD label, OR the entry that has a matrix role id.
      if (!existing
          || (/^tbd/i.test(existing.title) && !/^tbd/i.test(r.title))
          || (existing.id == null && r.id != null)) {
        byNorm.set(k, r);
      }
    }
    return [...byNorm.values()].sort((a, b) => Number(b.level) - Number(a.level));
  };

  const renderDept = (dept) => {
    const roles = staff[dept.id] || [];
    const collapsed = !!deptsCollapsed[dept.id];
    const deptHrs = roles.reduce((s, r) => s + (r.hours || 0), 0);
    const deptFee = roles.reduce((s, r) => s + (r.hours || 0) * (window.rateFor(rateCard, r.title || r.roleId) || 0), 0);
    const deptOptions = titlesForDept(dept.name);
    return (
      <div key={dept.id} className={`staff-dept dept-group-${(dept.group || '').toLowerCase()} ${collapsed ? 'collapsed' : ''}`}>
      <div className="staff-dept-head" onClick={() => toggleDept(dept.id)}>
        <div className="dept-name-cell">
          <Icon name={collapsed ? 'chevron_right' : 'chevron_down'} size={14}/>
          <div>
            <div className="dept-name">{dept.name}</div>
            <div className="meta">{roles.length} role{roles.length !== 1 ? 's' : ''}</div>
          </div>
        </div>
        <div className="num">{fmt.hrs(deptHrs)} <span className="muted small">hrs</span></div>
        <div className="val">{fmt.money0(deptFee)}</div>
        <div></div>
      </div>
        {!collapsed && (
          <>
            <div className="staff-roles">
              {roles.map((r) => {
                const rate = window.rateFor(rateCard, r.title || r.roleId) || 0;
                return (
                  <div key={r.id} className="staff-role">
                    <div className="role-title-select">
                      <select value={r.title || ''} disabled={!canEdit}
                        onChange={(e) => {
                          const chosen = deptOptions.find((o) => o.title === e.target.value);
                          updateRole(dept.id, r.id, {
                            title: e.target.value,
                            level: chosen?.level || r.level || '',
                            roleId: chosen?.id || r.roleId,
                          });
                        }}>
                        <option value="">Select role…</option>
                        {deptOptions.map((o) => <option key={o.title} value={o.title}>{o.title}</option>)}
                      </select>
                    </div>
                    <div className="role-name-input">
                      <input type="text" disabled={!canEdit} placeholder="Assign name (optional)"
                      list={`names-${r.id}`}
                      value={r.name || ''}
                      onChange={(e) => {
                        const typed = e.target.value;
                        // If the typed value matches a canonical staff name, find
                        // the matching dept dropdown option by NORMALIZED title
                        // (strip "TBD - " prefix) so we can swap title/level/roleId
                        // even when the matrix uses "TBD - X" and Staff Rates uses "X".
                        const all = window.MATRIX_STAFF_NAMES || [];
                        const match = all.find((p) => p.name === typed);
                        const matchKey = match ? normalizeTitle(match.title) : '';
                        const deptOpt = matchKey
                          ? deptOptions.find((o) => normalizeTitle(o.title) === matchKey)
                          : null;
                        if (deptOpt && deptOpt.title !== r.title) {
                          updateRole(dept.id, r.id, {
                            name: typed,
                            title: deptOpt.title,
                            level: deptOpt.level || r.level || '',
                            roleId: deptOpt.id || r.roleId,
                          });
                        } else {
                          updateRole(dept.id, r.id, { name: typed });
                        }
                      }} />
                      <datalist id={`names-${r.id}`}>
                        {staffNameSuggestions(r.title, dept.name).map((n) => (
                          <option key={n.name} value={n.name}>{n.title || ''}</option>
                        ))}
                      </datalist>
                    </div>
                    <input type="number" className="hour-input" disabled={!canEdit}
                      value={r.hours || 0}
                      onChange={(e) => updateRole(dept.id, r.id, { hours: parseFloat(e.target.value) || 0 })} />
                    <div className="rate-cell">{fmt.money0(rate)}<span className="muted small">/hr</span></div>
                    <div className="extended">{fmt.money0(rate * (r.hours || 0))}</div>
                    <button className="delete-btn" disabled={!canEdit} onClick={() => deleteRole(dept.id, r.id)} title="Remove role">
                      <Icon name="x" size={14} />
                    </button>
                  </div>);
              })}
            </div>
            <div className="staff-dept-actions">
              <button onClick={() => addRole(dept.id)} disabled={!canEdit}>
                <Icon name="plus" size={12} /> Add role in {dept.name}
              </button>
              <button onClick={() => {
                if (window.confirm(`Remove ${dept.name} and all its ${roles.length} role${roles.length !== 1 ? 's' : ''} from this project?`)) {
                  upStaff(Object.fromEntries(Object.entries(staff).filter(([k]) => k !== dept.id)));
                }
              }} disabled={!canEdit}>
                <Icon name="trash" size={12} /> Remove dept
              </button>
            </div>
          </>
        )}
      </div>);

  };

  const available = D.departments.filter((d) => !staff[d.id]);

  // Totals — use the central pricing helper so the number matches the rest of the app.
  const projTotals = window.computeProjectTotals?.(project, rateCard) || { totalHours: 0, feeAtCard: 0 };
  const totalHrs = projTotals.totalHours;
  const totalFee = projTotals.feeAtCard;

  const collapseAll = () => setDeptsCollapsed(Object.fromEntries([...core, ...central].map((d) => [d.id, true])));
  const expandAll   = () => setDeptsCollapsed({});
  const allCollapsed = [...core, ...central].every((d) => deptsCollapsed[d.id]);

  return (
    <div className="card mb-4">
      <div className="flex between" style={{ alignItems: 'baseline' }}>
        <Eyebrow>Staffing</Eyebrow>
        <div className="staff-totals-strip">
          <span><strong>{fmt.hrs(totalHrs)}</strong> hrs</span>
          <span>·</span>
          <span><strong>{fmt.money0(totalFee)}</strong> fee</span>
          <span>·</span>
          <span><strong>{fmt.money0(totalFee + (project.oop || 0))}</strong> total</span>
          <button className="staff-collapse-btn" onClick={allCollapsed ? expandAll : collapseAll}
            title={allCollapsed ? 'Expand all' : 'Collapse all'}>
            <Icon name={allCollapsed ? 'plus' : 'minus'} size={12}/>
          </button>
        </div>
      </div>

      {core.length > 0 &&
      <>
          <div className="dept-group-header dept-group-header-core">CORE</div>
          {core.map(renderDept)}
        </>
      }
      {central.length > 0 &&
      <>
          <div className="dept-group-header dept-group-header-central">CENTRAL</div>
          {central.map(renderDept)}
        </>
      }

      <div className="mt-4">
        <select className="fp-select" disabled={!canEdit} style={{ maxWidth: 280 }}
        onChange={(e) => {if (e.target.value) {addDept(e.target.value);e.target.value = '';}}}>
          <option value="">+ Add department…</option>
          <optgroup label="Core">
            {available.filter((d) => d.group === 'Core').sort((a, b) => a.name.localeCompare(b.name)).map((d) =>
            <option key={d.id} value={d.id}>{d.name}</option>)}
          </optgroup>
          <optgroup label="Central">
            {available.filter((d) => d.group === 'Central').sort((a, b) => a.name.localeCompare(b.name)).map((d) =>
            <option key={d.id} value={d.id}>{d.name}</option>)}
          </optgroup>
        </select>
      </div>
    </div>);

};

// ======================================================================
// STAFFING VIEW (aggregated across SOW)
// ======================================================================
window.StaffingView = function StaffingView({ projects, rateCard, sow, role, setPhase }) {
  const D = window.SOW_DATA;
  const isFF = sow.pricingModel === 'Fixed Fee';
  // Aggregate roles across projects: key = dept|title|level, accumulate hrs + assigned names.
  // We key on title so distinct roles at the same level (e.g., "Account Director" vs
  // "Brand Lead" both at L35) get their own rows in the aggregated view.
  const agg = {};
  for (const p of projects) {
    const staff = p.staff || {};
    for (const [deptId, roles] of Object.entries(staff)) {
      for (const r of roles) {
        const title = r.title || '';
        const k = `${deptId}|${title}|${r.level}`;
        if (!agg[k]) agg[k] = { deptId, title, level: r.level, hours: 0, names: new Set() };
        agg[k].hours += r.hours || 0;
        if (r.name) agg[k].names.add(r.name);
      }
    }
    // fallback to hours map if no staff
    if (Object.keys(staff).length === 0) {
      for (const [deptId, h] of Object.entries(p.hours || {})) {
        const k = `${deptId}||Mixed`;
        if (!agg[k]) agg[k] = { deptId, title: '', level: 'Mixed', hours: 0, names: new Set() };
        agg[k].hours += h;
      }
    }
  }

  // Group by dept, then by group (Core/Central), alphabetical
  const rows = Object.values(agg);
  const byDept = {};
  for (const r of rows) {
    const dept = D.departments.find((d) => d.id === r.deptId);
    if (!dept) continue;
    if (!byDept[r.deptId]) byDept[r.deptId] = { dept, roles: [] };
    byDept[r.deptId].roles.push(r);
  }
  const depts = Object.values(byDept);
  const core = depts.filter((d) => d.dept.group === 'Core').sort((a, b) => a.dept.name.localeCompare(b.dept.name));
  const central = depts.filter((d) => d.dept.group === 'Central').sort((a, b) => a.dept.name.localeCompare(b.dept.name));

  const totalHrs = rows.reduce((s, r) => s + r.hours, 0);
  // Aggregate fee at chosen rate card; if title doesn't resolve, falls back through rateFor.
  const totalFee = rows.reduce((s, r) => s + r.hours * (window.rateFor(rateCard, r.title || r.level) || 0), 0);
  const totalFte = sow.fteHours > 0 ? totalHrs / sow.fteHours : 0;

  const renderGroup = (label, arr) =>
  <>
      <div className={`dept-group-header dept-group-header-${label.toLowerCase()}`}>{label}</div>
      {arr.map(({ dept, roles }) => {
      const deptHrs = roles.reduce((s, r) => s + r.hours, 0);
      const deptFee = roles.reduce((s, r) => s + r.hours * (window.rateFor(rateCard, r.title || r.level) || 0), 0);
      return (
        <div key={dept.id} className={`staff-dept condensed dept-group-${(dept.group || '').toLowerCase()}`}>
            <div className="staff-dept-head plan">
              <div className="dept-name-cell">
                <div>
                  <div className="dept-name">{dept.name}</div>
                  <div className="meta">{roles.length} role{roles.length !== 1 ? 's' : ''} · {(deptHrs / Math.max(1, sow.fteHours)).toFixed(2)} FTE</div>
                </div>
              </div>
              <div className="num">{fmt.hrs(deptHrs)} <span className="muted small">hrs</span></div>
              <div className="num muted">{(deptHrs / Math.max(1, totalHrs) * 100).toFixed(1)}%</div>
              <div className="val">{fmt.money0(deptFee)}</div>
              <div></div>
            </div>
            <div className="staff-roles">
              {roles.sort((a, b) => b.hours - a.hours).map((r) => {
                const rate = window.rateFor(rateCard, r.title || r.level) || 0;
                return (
                <div key={`${r.title}|${r.level}`} className="staff-role plan">
                  <div className="role-title-cell">{r.title || 'Untitled role'}</div>
                  <div className="muted small role-assignee">
                    {r.names.size === 0 ? <span style={{ fontStyle: 'italic' }}>Unassigned</span> :
                      [...r.names].join(', ')}
                  </div>
                  <div className="num">{fmt.hrs(r.hours)}</div>
                  <div className="num muted small">{(r.hours / Math.max(1, totalHrs) * 100).toFixed(1)}%</div>
                  <div className="extended">{fmt.money0(rate * r.hours)}</div>
                  <div></div>
                </div>);
              })}
            </div>
          </div>);

    })}
    </>;


  return (
    <div>
      <div className="staff-section-header">
        <div>
          <h3>Staffing plan</h3>
          <div className="sub">AGGREGATED ACROSS ALL PROJECTS · {sow.pricingModel.toUpperCase()}</div>
        </div>
        <div className="metrics">
          <div><span className="muted">Hours </span><span className="metric-val">{fmt.hrs(totalHrs)}</span></div>
          <div title={`Total hours ÷ ${sow.fteHours} FTE-hrs (from SOW duration)`}><span className="muted">FTE </span><span className="metric-val">{totalFte.toFixed(2)}</span></div>
          <div><span className="muted">{isFF ? 'At FF rate card' : 'At chosen card'} </span><span className="metric-val">{fmt.money0(totalFee)}</span></div>
        </div>
      </div>

      {setPhase && (
        <div className="flex mt-2 mb-3" style={{ gap: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setPhase('projects')}>
            <Icon name="arrow_left" size={12}/> Back to projects
          </button>
          <div className="grow"/>
          <button className="btn btn-ghost btn-sm" onClick={() => setPhase('summary')}>
            Summary &amp; review <Icon name="arrow_right" size={12}/>
          </button>
        </div>
      )}

      {core.length > 0 && renderGroup('CORE', core)}
      {central.length > 0 && renderGroup('CENTRAL', central)}

      {setPhase && (
        <div className="flex mt-4" style={{ gap: 8 }}>
          <button className="btn btn-ghost btn-sm" onClick={() => setPhase('projects')}>
            <Icon name="arrow_left" size={12}/> Back to projects
          </button>
          <div className="grow"/>
          <button className="btn btn-primary btn-sm" onClick={() => setPhase('summary')}>
            Summary &amp; review <Icon name="arrow_right" size={12}/>
          </button>
        </div>
      )}
    </div>);

};

// ======================================================================
// SUMMARY & REVIEW
// ======================================================================
window.SummaryView = function SummaryView({ sow, projects, rateCard, role, updateSow, updateProjects, setActiveProject, setPhase }) {
  const isFF = sow.pricingModel === 'Fixed Fee';
  const D = window.SOW_DATA;
  // All hooks must be declared before any conditional return (Rules of Hooks).
  const [mode, setMode] = uS2('internal');
  const [saved, setSaved] = uS2(false);
  if (mode === 'client') {
    return <ClientPreview sow={sow} projects={projects} rateCard={rateCard} onBack={() => setMode('internal')} />;
  }

  // Group rows: categories with projects beneath each. Merge user-defined SOW
  // categories with any categories present on projects (notably 'Management' from
  // AOR auto-projects) so nothing silently disappears from the summary.
  const seenSummaryCat = new Set();
  const cats = [];
  for (const c of (sow.categories || [])) if (c && !seenSummaryCat.has(c)) { seenSummaryCat.add(c); cats.push(c); }
  for (const p of projects) if (p.category && !seenSummaryCat.has(p.category)) { seenSummaryCat.add(p.category); cats.push(p.category); }
  const byCat = {};
  for (const c of cats) byCat[c] = [];
  for (const p of projects) {
    if (!byCat[p.category]) byCat[p.category] = [];
    byCat[p.category].push(p);
  }

  // Per-project totals via the central pricing helper — single source of truth.
  const pTotalsById = {};
  for (const p of projects) {
    pTotalsById[p.id] = window.computeProjectTotals?.(p, rateCard) || { feeAtCard: 0, feeAtFF: 0, ffFee: 0, oop: 0, totalHours: 0 };
  }
  const projectFee = (p) => {
    // AOR auto-projects are priced as a % of the user-project scope and don't
    // have staff hours of their own. Always surface their explicit ffFee value
    // regardless of pricing model — feeAtCard would be 0 (no hours).
    if (p.aorAuto) return p.ffFee || 0;
    return isFF ? (pTotalsById[p.id]?.ffFee || 0) : (pTotalsById[p.id]?.feeAtCard || 0);
  };
  const projectRealiz = (p) => {
    // AOR projects don't have hours so realization is meaningless — show '—'.
    if (p.aorAuto) return null;
    const t = pTotalsById[p.id];
    if (!t || t.feeAtFF === 0) return null;
    return isFF ? t.realization : t.tmRealization;
  };
  const gtFee = projects.reduce((s, p) => s + projectFee(p), 0);
  const gtOop = projects.reduce((s, p) => s + (p.oop || 0), 0);
  const gtHrs = projects.reduce((s, p) => s + (pTotalsById[p.id]?.totalHours || 0), 0);
  const gtFF  = projects.reduce((s, p) => s + (pTotalsById[p.id]?.feeAtFF || 0), 0);
  // SOW-level realization compares the displayed fee total against the FF baseline.
  // For FF SOWs that's the same as project-level (ffFee / feeAtFF).
  // For T&M that's (sum feeAtCard, excluding AOR fees) / (sum feeAtFF).
  // We exclude AOR ffFee from the realization numerator because there's no
  // matching feeAtFF for those projects — they'd skew the ratio.
  const gtFeeExclAor = projects.reduce((s, p) => p.aorAuto ? s : s + projectFee(p), 0);
  const gtRealiz = gtFF > 0 ? gtFeeExclAor / gtFF : 1;

  // Edit button on a row jumps to that project's editor (which keeps the user's
  // current wizard step — see ProjectEditor — so the doc's "edit should go to
  // top of #1" is satisfied by clicking from the projects grid).
  const editProject = (pid) => {
    setActiveProject && setActiveProject(pid);
    setPhase && setPhase('projects');
  };

  // Save progress = explicitly mirror current state to history (it normally
  // auto-saves via the App useEffect, but the button gives a clear ack).
  const handleSave = () => {
    // Trigger the App's effect by mutating sow no-op, or rely on the existing
    // auto-save (already mirrored to localStorage on every change). We just
    // give the user a visual confirmation.
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  return (
    <div>
      <div className="card mb-4" style={{ background: 'var(--fpg-gray)', color: '#fff', borderColor: 'var(--fpg-gray)' }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: 24, alignItems: 'center' }}>
          <img src="assets/fp-marketing-logo.svg" alt="Fingerpaint Marketing" style={{ height: 44, width: 'auto' }} />
          <div>
            <div style={{ fontFamily: 'Georgia', fontSize: 28, lineHeight: 1.1 }}>{sow.name || 'Untitled SOW'}</div>
            <div className="small" style={{ opacity: 0.75, marginTop: 4 }}>{sow.client || '—'}{sow.brand ? ` — ${sow.brand}` : ''}{sow.duration ? ` · ${sow.duration}` : ''}</div>
          </div>
        </div>
      </div>

      <div className="mb-5">
        <RealizationMeter projects={projects} rateCard={rateCard} isFF={isFF} />
      </div>

      <div className="flex between mb-3" style={{ alignItems: 'baseline' }}>
        <h2 style={{ margin: 0, fontFamily: 'Georgia', fontSize: 22, fontWeight: 400 }}>Rolled up by category</h2>
        <button className="btn btn-ghost btn-sm" disabled={!window.canEdit(role, 'setup')}
        onClick={() => {setPhase && setPhase('setup');}}>
          <Icon name="edit" size={12} /> Edit categories
        </button>
      </div>

      {/* Category breakdown rendered like the Projects & Pricing grid for visual continuity. */}
      <div className={`projects-grid ${isFF ? 'ff' : ''}`}>
        <div className="projects-grid-header">
          <div></div>
          <div>Category / Project</div>
          {!isFF && <div className="num">Hours</div>}
          <div className="num">Fee</div>
          <div className="num">OOPs</div>
          <div className="num">Total</div>
          <div className="num">Realiz.</div>
          <div></div>
        </div>
        {cats.map((cat) => {
          const list = byCat[cat] || [];
          if (list.length === 0) return null;
          const cFee = list.reduce((s, p) => s + projectFee(p), 0);
          const cOop = list.reduce((s, p) => s + (p.oop || 0), 0);
          const cHrs = list.reduce((s, p) => s + (pTotalsById[p.id]?.totalHours || 0), 0);
          const cFF  = list.reduce((s, p) => s + (pTotalsById[p.id]?.feeAtFF || 0), 0);
          const cRealiz = cFF > 0 ? cFee / cFF : 0;
          return (
            <div key={cat} className="cat-group">
              <div className="cat-header" style={{ cursor: 'default' }}>
                <div className="cat-chev"></div>
                <div className="cat-name-cell">
                  <span className="cat-name">{cat}</span>
                  <span className="cat-count">{list.length} project{list.length !== 1 ? 's' : ''}</span>
                </div>
                {!isFF && <div className="num">{fmt.hrs(cHrs)}</div>}
                <div className="num">{fmt.money0(cFee)}</div>
                <div className="num">{fmt.money0(cOop)}</div>
                <div className="num">{fmt.money0(cFee + cOop)}</div>
                <div className="num">{cFF > 0 ? (cRealiz * 100).toFixed(0) + '%' : '—'}</div>
                <div></div>
              </div>
              {list.map((p, i) => {
                const fee = projectFee(p);
                const hrs = pTotalsById[p.id]?.totalHours || 0;
                const realiz = projectRealiz(p);
                const realizColor = realiz == null ? 'var(--fg-muted)'
                  : realiz >= 0.92 && realiz <= 1.0 ? '#2C5A2C'
                  : realiz < 0.85 ? '#C44242' : '#B6851E';
                return (
                  <div key={p.id} className={`proj-row ${p.aorAuto ? 'aor-auto' : ''}`}>
                    <div className="idx">{i + 1}</div>
                    <div className="pname"><strong>{p.name}</strong></div>
                    {!isFF && <div className="num">{fmt.hrs(hrs)}</div>}
                    <div className="num primary">{fmt.money0(fee)}</div>
                    <div className="num">{fmt.money0(p.oop)}</div>
                    <div className="num total">{fmt.money0(fee + (p.oop || 0))}</div>
                    <div className="num" style={{ color: realizColor, fontWeight: 600 }}>
                      {realiz == null ? '—' : (realiz * 100).toFixed(0) + '%'}
                    </div>
                    <div className="row-actions">
                      <button className="row-action" title="Edit" disabled={!window.canEdit(role, 'scope')}
                        onClick={() => editProject(p.id)}>
                        <Icon name="edit" size={13} />
                      </button>
                      {!p.aorAuto && (
                        <button className="row-action danger" title="Delete" disabled={!window.canEdit(role, 'scope')}
                          onClick={() => {
                            if (!window.confirm(`Delete project "${p.name}"?`)) return;
                            updateProjects && updateProjects(projects.filter((x) => x.id !== p.id));
                          }}>
                          <Icon name="trash" size={13} />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
        <div className="grand-total-row">
          <div className="label" style={{ gridColumn: '1 / span 2' }}>GRAND TOTAL · {projects.length} project{projects.length !== 1 ? 's' : ''}</div>
          {!isFF && <div className="num">{fmt.hrs(gtHrs)}</div>}
          <div className="num">{fmt.money0(gtFee)}</div>
          <div className="num">{fmt.money0(gtOop)}</div>
          <div className="num total">{fmt.money0(gtFee + gtOop)}</div>
          <div className="num">{gtFF > 0 ? (gtRealiz * 100).toFixed(0) + '%' : '—'}</div>
          <div></div>
        </div>
      </div>

      <div className="mt-6 flex gap-2">
        <button className="btn btn-secondary" onClick={handleSave}>
          <Icon name={saved ? 'check' : 'save'} size={14} /> {saved ? 'Saved' : 'Save progress'}
        </button>
        <button className="btn btn-secondary" onClick={() => setMode('client')}><Icon name="file" size={14} /> Preview client PDF</button>
        <button className="btn btn-secondary" onClick={() => window.exportSowXlsx && window.exportSowXlsx(sow, projects)}><Icon name="download" size={14} /> Download Excel</button>
        <div className="grow" />
      </div>
    </div>);

};

// ======================================================================
// CLIENT PREVIEW — what the PDF attachment looks like
// ======================================================================
window.ClientPreview = function ClientPreview({ sow, projects, rateCard, onBack }) {
  const D = window.SOW_DATA;
  const isFF = sow.pricingModel === 'Fixed Fee';
  // Merge user-defined categories with project-derived ones so AOR Management
  // rows aren't dropped silently from the client PDF.
  const seenCat = new Set();
  const cats = [];
  for (const c of (sow.categories || [])) if (c && !seenCat.has(c)) { seenCat.add(c); cats.push(c); }
  for (const p of projects) if (p.category && !seenCat.has(p.category)) { seenCat.add(p.category); cats.push(p.category); }
  const byCat = {};
  for (const c of cats) byCat[c] = [];
  for (const p of projects) {
    if (!byCat[p.category]) byCat[p.category] = [];
    byCat[p.category].push(p);
  }
  // Use the central pricing helper so totals match Summary/PDF/Excel.
  const projFee = (p) => {
    if (p.aorAuto) return p.ffFee || 0;
    const t = window.computeProjectTotals?.(p, rateCard) || {};
    return isFF ? (t.ffFee || 0) : (t.feeAtCard || 0);
  };
  const gtFee = projects.reduce((s, p) => s + projFee(p), 0);
  const gtOop = projects.reduce((s, p) => s + (p.oop || 0), 0);
  const gtTotal = gtFee + gtOop;

  return (
    <div>
      <div className="preview-toolbar">
        <button className="btn btn-ghost btn-sm" onClick={onBack}>
          <Icon name="arrow_left" size={12} /> Back to internal summary
        </button>
        <div className="muted small" style={{ flex: 1, textAlign: 'center' }}>
          Client-facing PDF preview · This is what's attached to the client email
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => {
          // Set document.title to drive the browser's suggested PDF filename.
          // We restore after printing so the tab title isn't permanently changed.
          const orig = document.title;
          const safe = (sow.name || 'SOW').replace(/[^A-Za-z0-9 _.-]+/g, ' ').trim();
          const date = (sow.submissionDate || new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })).replace(/[,]/g, '');
          document.title = `${safe} - ${date}`;
          window.print();
          // The print dialog blocks synchronously in Safari; restore after a tick.
          setTimeout(() => { document.title = orig; }, 1000);
        }}><Icon name="download" size={12} /> Print / Save as PDF</button>
      </div>

      <div className="pdf-page">
        {/* Cover */}
        <div className="pdf-cover">
          {/* The FPM wordmark is white-on-transparent so it needs a dark backdrop
              to be legible on the white printed page. */}
          <div className="pdf-logo-band">
            <img src="assets/fp-marketing-logo.svg" alt="Fingerpaint Marketing" className="pdf-logo" />
          </div>
          <div className="pdf-eyebrow">Statement of Work</div>
          <h1 className="pdf-title">{sow.name}</h1>
          <div className="pdf-subtitle">{sow.client} · {sow.brand}</div>
          <dl className="pdf-meta">
            <div><dt>Duration</dt><dd>{sow.duration}</dd></div>
            <div><dt>Prepared</dt><dd>{sow.submissionDate}</dd></div>
          </dl>
          <div className="pdf-total-box">
            <div className="pdf-total-grid">
              <div className="pdf-total-col">
                <div className="pdf-total-label">Fee</div>
                <div className="pdf-total-sub">{fmt.money0(gtFee)}</div>
              </div>
              <div className="pdf-total-col">
                <div className="pdf-total-label">OOP</div>
                <div className="pdf-total-sub">{fmt.money0(gtOop)}</div>
              </div>
              <div className="pdf-total-col primary">
                <div className="pdf-total-label">Total Budget</div>
                <div className="pdf-total-amount">{fmt.money0(gtTotal)}</div>
              </div>
            </div>
          </div>
        </div>

        {/* Rollup */}
        <div className="pdf-section">
          <h2 className="pdf-h2">Scope summary</h2>
          <table className="pdf-table">
            <thead>
              <tr>
                <th>Category / Project</th>
                <th className="num">Fee</th>
                <th className="num">OOPs</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {cats.map((cat) => {
                const list = byCat[cat] || [];
                if (list.length === 0) return null;
                const cFee = list.reduce((s, p) => s + projFee(p), 0);
                const cOop = list.reduce((s, p) => s + (p.oop || 0), 0);
                return (
                  <Fragment key={cat}>
                    <tr className="cat-row">
                      <td>{cat}</td>
                      <td className="num">{fmt.money0(cFee)}</td>
                      <td className="num">{fmt.money0(cOop)}</td>
                      <td className="num">{fmt.money0(cFee + cOop)}</td>
                    </tr>
                    {list.map((p) => {
                      const pFee = projFee(p);
                      return (
                        <tr key={p.id}>
                          <td className="indent">{p.name}</td>
                          <td className="num">{fmt.money0(pFee)}</td>
                          <td className="num">{fmt.money0(p.oop)}</td>
                          <td className="num">{fmt.money0(pFee + (p.oop || 0))}</td>
                        </tr>
                      );
                    })}
                  </Fragment>);

              })}
              <tr className="grand">
                <td>Grand total</td>
                <td className="num">{fmt.money0(gtFee)}</td>
                <td className="num">{fmt.money0(gtOop)}</td>
                <td className="num">{fmt.money0(gtTotal)}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Per-project detail */}
        <div className="pdf-section">
          <h2 className="pdf-h2">Project detail</h2>
          {cats.map((cat) => {
            const list = byCat[cat] || [];
            if (list.length === 0) return null;
            return (
              <div key={cat} className="pdf-cat-block">
                <div className="pdf-cat-header">{cat}</div>
                {list.map((p, i) => {
                  const ptype = D.projectTypes.find((t) => t.id === p.typeId);
                  const pFee = projFee(p);
                  return (
                    <div key={p.id} className="pdf-project">
                      <div className="pdf-project-head">
                        <div>
                          <h3 className="pdf-project-title">{p.name}</h3>
                        </div>
                        <div className="pdf-project-price">
                          <div className="amount">{fmt.money0(pFee + (p.oop || 0))}</div>
                          <div className="sub">{fmt.money0(pFee)} fee · {fmt.money0(p.oop)} OOPs</div>
                        </div>
                      </div>
                      {p.description &&
                      <div className="pdf-body-block">
                          <div className="pdf-body-label">Description</div>
                          <p>{p.description}</p>
                        </div>
                      }
                      {p.deliverables?.length > 0 &&
                      <div className="pdf-body-block">
                          <div className="pdf-body-label">Deliverables</div>
                          <ul>{p.deliverables.map((d, i) => <li key={i}>{d}</li>)}</ul>
                        </div>
                      }
                      {p.assumptions?.length > 0 &&
                      <div className="pdf-body-block">
                          <div className="pdf-body-label">Assumptions</div>
                          <ul>{p.assumptions.map((d, i) => <li key={i}>{d}</li>)}</ul>
                        </div>
                      }
                      {p.exclusions?.length > 0 &&
                      <div className="pdf-body-block">
                          <div className="pdf-body-label">Exclusions</div>
                          <ul>{p.exclusions.map((d, i) => <li key={i}>{d}</li>)}</ul>
                        </div>
                      }
                    </div>);

                })}
              </div>);

          })}
        </div>

        {/* Terms */}
        <div className="pdf-section">
          <h2 className="pdf-h2">Terms</h2>
          <div className="pdf-terms">
            <p><strong>Pricing model.</strong> {isFF ? 'This SOW is priced on a fixed-fee basis. Fees listed are the total amount payable for the scope described; actual hours are tracked internally for capacity and realization management.' : 'This SOW is priced on a time-and-materials basis. Fees reflect estimated hours at the agreed rate card; actual hours will be billed monthly against retainer.'}</p>
            <p><strong>Out-of-pocket expenses.</strong> OOPs reflect anticipated third-party costs (licensing, production, media, research). Actual OOPs will be billed as incurred with receipts and will not exceed the amounts shown by more than 10% without prior written approval.</p>
            <p><strong>Change control.</strong> Any change in scope, timeline, or deliverables requires a written change order approved by both parties before work begins.</p>
            <p><strong>Duration.</strong> Work under this SOW covers {sow.duration}. Unbilled hours on fixed-fee projects do not roll over.</p>
          </div>
        </div>

        <div className="pdf-footer">
          Fingerpaint Group · {sow.id} · {sow.submissionDate} · Page 1
        </div>
      </div>
    </div>);

};

// ======================================================================
// WORKFLOW
// ======================================================================
window.WorkflowView = function WorkflowView({ role }) {
  const reviewers = [
  { stage: 1, who: 'Sarah Kim', role: 'Art Dept Lead', status: 'approved', comments: 2 },
  { stage: 1, who: 'Marcus Lee', role: 'Copy Dept Lead', status: 'changes', comments: 4 },
  { stage: 1, who: 'Priya Shah', role: 'Strategy Dept Lead', status: 'pending', comments: 0 },
  { stage: 1, who: "Tom O'Brien", role: 'Tech Dept Lead', status: 'approved', comments: 1 },
  { stage: 2, who: 'Jamie Roberts', role: 'Finance', status: 'waiting', comments: 0 }];

  const statusPill = (s) => {
    const m = { approved: ['pill-green', 'Approved'], changes: ['pill-orange', 'Changes requested'], pending: ['pill-gray', 'Pending'], waiting: ['pill-gray', 'Waiting on stage 1'] };
    return <span className={`pill ${m[s][0]}`}>{m[s][1]}</span>;
  };
  return (
    <div>
      <div className="card mb-4">
        <Eyebrow>Approval workflow · Hybrid</Eyebrow>
        <div className="muted small mt-1">Dept leads review in parallel. When all dept approvals are in, routes sequentially to Finance.</div>
      </div>
      {[1, 2].map((stage) =>
      <div key={stage} className="mb-4">
          <div className="flex between mb-2">
            <h3 style={{ margin: 0, fontSize: 14, letterSpacing: '0.08em' }}>Stage {stage} · {stage === 1 ? 'Dept Leads (parallel)' : 'Finance (sequential)'}</h3>
            <button className="btn btn-ghost btn-sm" disabled={!window.canEdit(role, 'workflow')}><Icon name="plus" size={12} /> Add reviewer</button>
          </div>
          <table className="fp-table">
            <thead><tr><th>Reviewer</th><th>Role</th><th>Status</th><th className="num">Comments</th><th></th></tr></thead>
            <tbody>
              {reviewers.filter((r) => r.stage === stage).map((r) =>
            <tr key={r.who}>
                  <td><strong>{r.who}</strong></td>
                  <td>{r.role}</td>
                  <td>{statusPill(r.status)}</td>
                  <td className="num">{r.comments || '—'}</td>
                  <td><button className="btn btn-ghost btn-sm">View</button></td>
                </tr>
            )}
            </tbody>
          </table>
        </div>
      )}
    </div>);

};