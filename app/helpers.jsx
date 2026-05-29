// Shared helpers and small UI primitives
const { useState, useEffect, useMemo, useRef, useCallback, Fragment } = React;
window.Fragment = Fragment;
window.useState = useState;
window.useEffect = useEffect;
window.useRef = useRef;
window.useMemo = useMemo;
window.useCallback = useCallback;

window.fmt = {
  money: (n) => '$' + Math.round(n || 0).toLocaleString('en-US'),
  money0: (n) => '$' + Math.round(n || 0).toLocaleString('en-US'),
  hrs: (n) => (Math.round((n || 0) * 10) / 10).toLocaleString('en-US'),
  pct: (n) => (Math.round((n || 0) * 1000) / 10).toFixed(1) + '%',
};

// Tiny icon set (inline monochrome SVG per design system)
window.Icon = function Icon({ name, size=16, color='currentColor' }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: color, strokeWidth: 1.75, strokeLinecap: 'round', strokeLinejoin: 'round' };
  const paths = {
    plus:       <><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></>,
    minus:      <line x1="5" y1="12" x2="19" y2="12"/>,
    x:          <><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></>,
    arrow_right:<><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></>,
    arrow_left: <><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></>,
    chevron_down:<polyline points="6 9 12 15 18 9"/>,
    chevron_right:<polyline points="9 6 15 12 9 18"/>,
    check:      <polyline points="20 6 9 17 4 12"/>,
    edit:       <><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.12 2.12 0 0 1 3 3L12 15l-4 1 1-4Z"/></>,
    trash:      <><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/></>,
    copy:       <><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></>,
    comment:    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2Z"/>,
    save:       <><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2Z"/><polyline points="17 21 17 13 7 13 7 21"/><polyline points="7 3 7 8 15 8"/></>,
    download:   <><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></>,
    user:       <><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></>,
    sparkle:    <><path d="M12 3v3M12 18v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M3 12h3M18 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/></>,
    search:     <><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></>,
    dollar:     <><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></>,
    users:      <><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></>,
    alert:      <><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></>,
    info:       <><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></>,
    file:       <><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></>,
    lock:       <><rect x="3" y="11" width="18" height="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></>,
  };
  return <svg {...common}>{paths[name] || null}</svg>;
};

// Role pill
window.Pill = function Pill({ children, tone='default' }) {
  return <span className={`pill pill-${tone}`}>{children}</span>;
};

// Small section header used throughout
window.Eyebrow = function Eyebrow({ children }) { return <div className="eyebrow">{children}</div>; };

// rateFor / deptBlendedRate / suggestedPricing / computeProjectTotals are
// defined in data/matrix-adapter.js so they can read MATRIX_ROLES + MATRIX_HOURS.

// Animated entry wrapper
window.FadeIn = function FadeIn({ children, delay=0 }) {
  const ref = useRef(null);
  useEffect(() => {
    if (!ref.current) return;
    const el = ref.current;
    el.style.opacity = 0; el.style.transform = 'translateY(6px)';
    requestAnimationFrame(() => {
      setTimeout(() => {
        el.style.transition = 'opacity 300ms ease-out, transform 300ms ease-out';
        el.style.opacity = 1; el.style.transform = 'translateY(0)';
      }, delay);
    });
  }, []);
  return <div ref={ref}>{children}</div>;
};

// Bullet list editor — click an item to edit; Enter to add new item
window.BulletEditor = function BulletEditor({ items, onChange, disabled }) {
  const list = items || [];
  const [draft, setDraft] = useState('');
  const upd = (i, v) => { const n = list.slice(); n[i] = v; onChange(n); };
  const del = (i) => { const n = list.slice(); n.splice(i, 1); onChange(n); };
  const add = () => { if (!draft.trim()) return; onChange([...list, draft.trim()]); setDraft(''); };
  return (
    <div className="bullet-editor">
      {list.length === 0 && <div className="bullet-empty muted small">No items yet — add one below.</div>}
      {list.map((it, i) => (
        <div key={i} className="bullet-row">
          <div className="bullet-dot">•</div>
          <textarea className="bullet-input" rows={1} disabled={disabled} value={it}
            onChange={e => upd(i, e.target.value)}
            onInput={e => { e.target.style.height='auto'; e.target.style.height=e.target.scrollHeight+'px'; }}
            ref={el => { if (el) { el.style.height='auto'; el.style.height=el.scrollHeight+'px'; } }}/>
          {!disabled && <button className="bullet-del" onClick={() => del(i)} title="Remove"><Icon name="x" size={12}/></button>}
        </div>
      ))}
      {!disabled && (
        <div className="bullet-add">
          <div className="bullet-dot">+</div>
          <input type="text" className="bullet-add-input" placeholder="Add an item…"
            value={draft} onChange={e => setDraft(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}/>
          <button className="bullet-add-btn" onClick={add} disabled={!draft.trim()}>Add</button>
        </div>
      )}
    </div>
  );
};

// Money input with $ prefix and comma formatting on blur
window.MoneyInput = function MoneyInput({ value, onChange, disabled, style, size='md' }) {
  const [focused, setFocused] = useState(false);
  const [raw, setRaw] = useState(String(value ?? 0));
  useEffect(() => { if (!focused) setRaw(String(value ?? 0)); }, [value, focused]);
  const display = focused ? raw : Math.round(value || 0).toLocaleString('en-US');
  return (
    <div className={`money-input ${size} ${disabled ? 'disabled' : ''}`} style={style}>
      <span className="money-input-prefix">$</span>
      <input type="text" inputMode="numeric"
        disabled={disabled}
        value={display}
        onFocus={() => { setFocused(true); setRaw(String(value ?? 0)); }}
        onBlur={() => setFocused(false)}
        onChange={e => {
          const clean = e.target.value.replace(/[^0-9.]/g, '');
          setRaw(clean);
          onChange(parseFloat(clean) || 0);
        }}/>
    </div>
  );
};

// buildStaffFromTemplate is now installed by data/matrix-adapter.js using
// MATRIX_STAFF_MIX. The legacy version below is kept as a fallback for
// PROJECT_TEMPLATES entries authored before the matrix existed.
window._legacyBuildStaffFromTemplate = function buildStaffFromTemplate(tpl) {
  const staff = {};
  const hours = {};
  if (!tpl) return { staff, hours };
  const D = window.SOW_DATA;
  if (Array.isArray(tpl.roles) && tpl.roles.length > 0) {
    tpl.roles.forEach((r, i) => {
      if (!r || !r.deptId || !r.hours) return;
      if (!staff[r.deptId]) staff[r.deptId] = [];
      staff[r.deptId].push({
        id: 'r_' + r.deptId + '_' + i + '_' + Math.floor(Math.random()*10000),
        name: '',
        level: r.level || 'Senior',
        title: r.title || r.level || '',
        hours: r.hours,
        rate: r.rate,
      });
      hours[r.deptId] = (hours[r.deptId] || 0) + r.hours;
    });
    return { staff, hours };
  }
  // Legacy fallback: dept -> total hrs map
  for (const [deptId, h] of Object.entries(tpl.hours || {})) {
    if (!h) continue;
    const dept = D?.departments?.find(d => d.id === deptId);
    if (!dept) continue;
    const lvl = dept.levels[Math.floor((dept.levels.length - 1) / 2)] || dept.levels[0] || 'Senior';
    staff[deptId] = [{ id: 'r_' + deptId + '_' + Math.floor(Math.random()*10000), name: '', level: lvl, hours: h }];
    hours[deptId] = h;
  }
  return { staff, hours };
};

