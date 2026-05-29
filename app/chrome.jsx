// Chrome + Sidebar
const { useState: uS1, useEffect: uE1, useMemo: uM1 } = React;

// Editable status pill in the chrome bar
window.StatusPill = function StatusPill({ status, onChange }) {
  const OPTIONS = ['In progress', 'In review', 'With client'];
  const [open, setOpen] = uS1(false);
  const tone = /progress/i.test(status) ? 'progress' : /review/i.test(status) ? 'review' : /client/i.test(status) ? 'client' : 'progress';
  return (
    <div className={`status-pill-wrap ${open ? 'open' : ''}`}>
      <button className={`status-pill status-${tone}`} onClick={() => setOpen(v => !v)}>
        {status} <Icon name="chevron_down" size={10}/>
      </button>
      {open && (
        <div className="status-menu" onMouseLeave={() => setOpen(false)}>
          {OPTIONS.map(o => (
            <button key={o} className={o === status ? 'active' : ''}
              onClick={() => { onChange && onChange(o); setOpen(false); }}>
              {o}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

window.Chrome = function Chrome({ bu, setBu, role, setRole, sow }) {
  return (
    <header className="chrome">
      <div className="chrome-logo">
        <img src="assets/fp-marketing-logo.svg" alt="Fingerpaint Marketing"/>
      </div>
      <div className="chrome-sow">
        <span className="sow-label">SOW Generator</span>
        <span className="sow-divider"/>
        <span className="sow-title">{sow.name || 'Untitled SOW'}</span>
        <div style={{flex: 1}}/>
        <button className="chrome-new-sow" onClick={() => window.resetSow && window.resetSow()}
          title="Start a new SOW — clears the current client, brand, projects and staffing.">
          + New SOW
        </button>
      </div>
    </header>
  );
};

// Role-gated helper
window.canEdit = (role, what) => {
  // Account: full edit through approval workflow
  // PM: scoping + staffing + summary; cannot edit AM setup lock
  // Dept Lead: comment-only; cannot edit
  // Finance: can edit rate card fields; cannot edit scope
  // Admin: edits everything incl dictionary data
  const matrix = {
    Account:   { setup: true, scope: true, staffing: true, pricing: true, workflow: true, comment: true },
    PM:        { setup: true, scope: true, staffing: true, pricing: true, workflow: true, comment: true },
    'Dept Lead':{ setup: false, scope: false, staffing: false, pricing: false, workflow: false, comment: true },
    Finance:   { setup: false, scope: false, staffing: false, pricing: true, workflow: true, comment: true },
    Admin:     { setup: true, scope: true, staffing: true, pricing: true, workflow: true, comment: true },
  };
  return matrix[role]?.[what] || false;
};

window.Sidebar = function Sidebar({ sow, phase, setPhase, projects, role, recents, onPickSow, onDeleteSow }) {
  const phases = [
    { id: 'setup', n: 'SOW Setup' },
    { id: 'projects', n: 'Projects & Pricing' },
    { id: 'staffing', n: 'Staff Plan' },
    { id: 'summary', n: 'Summary & Review' },
  ];
  const goTo = (id) => {
    setPhase(id);
    requestAnimationFrame(() => {
      const el = document.querySelector('.content');
      if (el) el.scrollTo({ top: 0, behavior: 'auto' });
      window.scrollTo({ top: 0, behavior: 'auto' });
    });
  };
  const [adminOpen, setAdminOpen] = React.useState(true);
  const currentPhase = phases.find(p => p.id === phase);

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <div className="eyebrow" style={{fontSize: 10, color:'var(--fpg-orange-700)'}}>STATEMENT OF WORK</div>
        <div className="sow-name">{sow.name}</div>
        <div className="sow-meta">
          {sow.client}<br/>
          <strong>{sow.brand}</strong><br/>
          {sow.duration}
        </div>
      </div>

      <div className="sidebar-section">
        <div className="sidebar-section-title">SOW Administration</div>
        <div className="sidebar-section-body">
          {phases.map(p => (
            <button key={p.id} className={`side-item ${phase === p.id ? 'active' : ''}`} onClick={() => goTo(p.id)}>
              <span className="dot"/>
              {p.n}
            </button>
          ))}
        </div>
      </div>

      <SidebarTotals sow={sow} projects={projects}/>
      <RecentSowsSection sow={sow} recents={recents || []} onPick={onPickSow} onDelete={onDeleteSow}/>
    </aside>
  );
};

// Recent SOWs — past SOWs saved to history, click to load.
// Always renders the section (even with 0 other SOWs) and includes the currently
// active SOW marked "Active" so the list never disappears when a recent SOW is
// re-opened.
const RecentSowsSection = function ({ sow, recents, onPick, onDelete }) {
  const [collapsed, setCollapsed] = React.useState(false);
  const fmtUpdated = (ts) => {
    if (!ts) return '';
    const d = new Date(ts);
    const diffMs = Date.now() - ts;
    const mins = Math.round(diffMs / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.round(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.round(hrs / 24);
    if (days < 7) return `${days}d ago`;
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  };
  // Active SOW first, then the rest of the history.
  const activeEntry = sow && (sow.client || sow.name || sow.brand) ? {
    id: sow.id, name: sow.name, client: sow.client, brand: sow.brand,
    updated: Date.now(), active: true,
  } : null;
  const all = [activeEntry, ...(recents || [])].filter(Boolean);
  const total = all.length;
  return (
    <div className="sidebar-recents">
      <button className="recents-head" onClick={() => setCollapsed(v => !v)}>
        <span className="sidebar-section-title" style={{padding: 0}}>YOUR SOWS · {total}</span>
        <Icon name={collapsed ? 'chevron_right' : 'chevron_down'} size={12}/>
      </button>
      {!collapsed && (
        <div className="recents-list">
          {all.length === 0 && (
            <div className="recents-empty">No SOWs yet — start by filling in Setup.</div>
          )}
          {all.map(r => (
            <div key={r.id} className={`recent-item ${r.active ? 'active' : ''}`}
              onClick={() => !r.active && onPick && onPick(r.id)} title={r.name || 'Untitled SOW'}>
              <div className="recent-meta">
                <div className="recent-name">
                  {r.name || 'Untitled SOW'}
                  {r.active && <span className="recent-active-pill">Active</span>}
                </div>
                <div className="recent-sub">
                  <span>{r.client || '—'}{r.brand ? ` · ${r.brand}` : ''}</span>
                  {!r.active && <span className="recent-updated">{fmtUpdated(r.updated)}</span>}
                </div>
              </div>
              {!r.active && onDelete && (
                <button className="recent-del" title="Delete from recents"
                  onClick={(e) => { e.stopPropagation(); onDelete(r.id); }}>
                  <Icon name="x" size={11}/>
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

// Compact totals that live in the sidebar
const SidebarTotals = function({ projects, sow }) {
  const tFee = projects.reduce((s, p) => s + (p.ffFee || 0), 0);
  const tOop = projects.reduce((s, p) => s + (p.oop || 0), 0);
  const tHrs = projects.reduce((s, p) => s + Object.values(p.hours||{}).reduce((a,b)=>a+b,0), 0);
  const isFF = sow.pricingModel === 'Fixed Fee';
  const fte = tHrs / (sow.fteHours || 1750);
  return (
    <div className="sidebar-totals">
      <div className="sidebar-section-title">Totals</div>
      <div className="sidebar-totals-grid">
        <div className="st-row">
          <div className="st-lbl">Fee</div>
          <div className="st-val">{fmt.money0(tFee)}</div>
        </div>
        <div className="st-row">
          <div className="st-lbl">OOPs</div>
          <div className="st-val">{fmt.money0(tOop)}</div>
        </div>
        <div className="st-row primary">
          <div className="st-lbl">Total</div>
          <div className="st-val">{fmt.money0(tFee + tOop)}</div>
        </div>
        {!isFF && (
          <div className="st-row">
            <div className="st-lbl">Hrs · FTE</div>
            <div className="st-val">{fmt.hrs(tHrs)} <span className="muted">· {fte.toFixed(2)}</span></div>
          </div>
        )}
      </div>
      <div className="sidebar-totals-tags">
        <div><span className="tg-l">Fee model</span><span className="tg-v">{isFF ? 'Fixed Fee' : 'T&M'}</span></div>
        <div><span className="tg-l">Rate card</span><span className="tg-v">{sow.rateCard}</span></div>
      </div>
    </div>
  );
};

// Totals strip at top of content
window.TotalsBar = function({ projects, sow }) {
  const tFee = projects.reduce((s, p) => s + (p.ffFee || 0), 0);
  const tOop = projects.reduce((s, p) => s + (p.oop || 0), 0);
  const tHrs = projects.reduce((s, p) => s + Object.values(p.hours||{}).reduce((a,b)=>a+b,0), 0);
  const isFF = sow.pricingModel === 'Fixed Fee';
  const fte = tHrs / (sow.fteHours || 1750);
  return (
    <div className="totals-bar">
      <div className="totals-bar-cell">
        <div className="lbl">Fee</div>
        <div className="val">{fmt.money0(tFee)}</div>
      </div>
      <div className="totals-bar-cell">
        <div className="lbl">OOPs</div>
        <div className="val">{fmt.money0(tOop)}</div>
      </div>
      <div className="totals-bar-cell primary">
        <div className="lbl">Total</div>
        <div className="val">{fmt.money0(tFee + tOop)}</div>
      </div>
      {!isFF && (
        <div className="totals-bar-cell">
          <div className="lbl">Hours · FTE</div>
          <div className="val">{fmt.hrs(tHrs)} <span className="sub">· {fte.toFixed(2)}</span></div>
        </div>
      )}
      <div className="totals-bar-tag">
        <div><span className="lbl-inline">Fee model</span> {isFF ? 'Fixed Fee' : 'T&M'}</div>
        <div><span className="lbl-inline">Rate card</span> {sow.rateCard}</div>
      </div>
    </div>
  );
};

// Realization meter — works for both FF and T&M SOWs.
//   Fixed Fee: ffFee / sum(hours × FF rate)    100% by default until override
//   T&M:       sum(hours × cardRate) / sum(hours × FF rate)
window.RealizationMeter = function({ projects, rateCard, isFF }) {
  let displayed = 0;
  let atFF = 0;
  for (const p of (projects || [])) {
    const t = computeProjectTotals(p, rateCard);
    displayed += isFF ? (t.ffFee || 0) : (t.feeAtCard || 0);
    atFF += (t.feeAtFF || 0);
  }
  const realization = atFF > 0 ? displayed / atFF : 1;
  const pct = realization * 100;
  const tone = pct >= 92 && pct <= 100 ? '' : (pct < 85 ? 'bad' : 'warn');
  const width = Math.min(120, pct) / 120 * 100;
  const targetLeft = 95 / 120 * 100;
  const formula = isFF
    ? 'Realization = Client fee ÷ (hours × Fixed Fee rate card).  Default 100% until you override the fee.'
    : 'Realization = (hours × chosen rate card) ÷ (hours × Fixed Fee rate card).';
  return (
    <div className="realization">
      <div className="flex between">
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <Eyebrow>Realization</Eyebrow>
          <CssTooltip text={formula}/>
        </span>
        <strong className="small" style={{color: tone === 'bad' ? '#C44242' : tone === 'warn' ? '#B6851E' : '#2C5A2C'}}>
          {pct.toFixed(1)}% {pct >= 92 && pct <= 100 ? '· On target' : pct < 85 ? '· Below target' : '· Review'}
        </strong>
      </div>
      <div className="realization-bar">
        <div className={`realization-fill ${tone}`} style={{width: width + '%'}}/>
        <div className="realization-target" style={{left: targetLeft + '%'}} title="95% target"/>
      </div>
      <div className="realization-nums">
        <div>{isFF ? 'Client fee' : 'At chosen card'} <strong>{fmt.money0(displayed)}</strong></div>
        <div>Target <strong>95%</strong></div>
        {/* On T&M the boss wants only the realization % — drop the FF $ figure */}
        {isFF && <div>At FF rate card <strong>{fmt.money0(atFF)}</strong></div>}
      </div>
    </div>
  );
};
