// Tiering — guided questions ONLY (user doesn't manually pick)
const { useState: uS2, useEffect: uE2 } = React;

// CSS-only hover/focus tooltip with no delay. Use anywhere we need an info-icon hint.
window.CssTooltip = function CssTooltip({ text }) {
  return (
    <span className="tooltip-wrap" tabIndex={0} role="img" aria-label={text}>
      <Icon name="info" size={13}/>
      <span className="tooltip-bubble">{text}</span>
    </span>
  );
};

const TIER_QUESTIONS = [
  { id: 'extent', q: 'What extent of content is changing?',
    explainer: 'Content changes = both copy changes (text, claims, references) and art/design changes (layout, imagery, graphics). Consider the total scope of change across both. If this is a brand-new tactic with no prior version, select “>50%.”',
    a: [{ l: '>50% of content/imagery changes', w: 'high' }, { l: '<50% of content/imagery changes', w: 'low' }] },
  { id: 'derivative', q: 'Is it a core or derivative tactic?',
    explainer: 'Core asset = the original, approved piece of work (full strategic development and creative execution). Derivative = a tactic that builds on or adapts an existing core asset. If no approved core asset exists, select “Core — no existing asset to derive from.”',
    a: [{ l: 'Core — no existing asset to derive from', w: 'high', mat: 'New' }, { l: 'Derivative — builds on existing core asset', w: 'low', mat: 'Existing' }] },
  { id: 'newContent', q: 'New content and/or imagery?',
    explainer: 'New content/imagery = content or imagery that does not exist in the core asset or any previously approved materials — it needs to be created, sourced, or commissioned. Editing or reformatting existing imagery counts as existing, not new.',
    a: [{ l: 'Yes — requires new content/imagery', w: 'high' }, { l: 'No — use existing content/imagery', w: 'low' }] },
  { id: 'template', q: 'Does/can the tactic use a template?',
    explainer: 'A template is a pre-approved, reusable layout/design framework. If a template doesn’t exist today but the tactic type could benefit from one, select “Template does not exist, but could be used” — this helps us identify where to invest in template creation.',
    a: [{ l: 'Yes — template exists and will be used', w: 'low' }, { l: 'Yes — template does not exist, but could be used', w: 'med' }, { l: 'No template exists and it’s not needed', w: 'high' }] },
];

function computeTierFromAnswers(answers) {
  let score = 0, weight = 0;
  for (const q of TIER_QUESTIONS) {
    const a = answers[q.id];
    if (!a) continue;
    if (a.w === 'low') { score += 1; weight += 1; }
    else if (a.w === 'med') { score += 2; weight += 1; }
    else if (a.w === 'high') { score += 3; weight += 1; }
  }
  const avg = weight ? score / weight : 2;
  const tier = avg < 1.6 ? 'Low' : avg > 2.3 ? 'High' : 'Medium';
  const mat = answers.derivative?.mat || 'New';
  return { tier, material: mat, answered: Object.keys(answers).length };
}

window.TieringQuestions = function({ answers, setAnswers, tier, material, hideResult }) {
  const D = window.SOW_DATA;
  const current = computeTierFromAnswers(answers);
  return (
    <div>
      {TIER_QUESTIONS.map((q, i) => {
        const answered = !!answers[q.id];
        const currentIdx = answered ? q.a.findIndex(a => a.l === answers[q.id].l) : -1;
        return (
          <div key={q.id} className="guided-q tight">
            <div className="guided-q-q">
              <span className={`num ${answered ? 'done' : ''}`}>{i+1}</span>
              <span style={{flex: 1}}>{q.q} <span className="req" title="Required">*</span></span>
              {q.explainer && <CssTooltip text={q.explainer}/>}
            </div>
            <select className="fp-select guided-select" value={currentIdx}
              onChange={(e) => setAnswers({...answers, [q.id]: q.a[parseInt(e.target.value)]})}>
              <option value={-1}>Select an answer…</option>
              {q.a.map((ans, j) => <option key={j} value={j}>{ans.l}</option>)}
            </select>
          </div>
        );
      })}
    </div>
  );
};

// Project-variable form
window.VariableField = function({ v, value, onChange }) {
  if (v.type === 'bool') {
    return (
      <div className="guided-a-row">
        {['Yes','No'].map(opt => {
          const val = opt === 'Yes';
          return <button key={opt} className={`guided-a ${value === val ? 'selected' : ''}`}
            onClick={() => onChange(val)}>{opt}</button>;
        })}
      </div>
    );
  }
  if (v.type === 'select') {
    return <select className="fp-select" value={value || ''} onChange={e => onChange(e.target.value)} required>
      <option value="">Select…</option>
      {v.options.map(o => <option key={o} value={o}>{o}</option>)}
    </select>;
  }
  if (v.type === 'text') {
    // Render text as radio chips for required selection
    const opts = v.options || ['Yes','No','TBD'];
    return (
      <div className="guided-a-row">
        {opts.map(opt => (
          <button key={opt} type="button" className={`guided-a ${value === opt ? 'selected' : ''}`}
            onClick={() => onChange(opt)}>{opt}</button>
        ))}
      </div>
    );
  }
  if (v.type === 'open') {
    // Free-text response — the matrix has no canonical L/M/H rules for this question yet.
    return <input type="text" className="fp-input" placeholder="Type your answer…"
      value={value ?? ''} onChange={e => onChange(e.target.value)}/>;
  }
  return <input type="number" className="fp-input" value={value ?? ''} min={v.min} max={v.max}
    onChange={e => onChange(parseInt(e.target.value) || 0)}/>;
};

// Complexity factors (multi-select)
window.ComplexityPicker = function({ selected, onChange }) {
  const F = window.SOW_DATA.complexityFactors;
  return (
    <div style={{display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8}}>
      {F.map(f => {
        const sel = selected.includes(f.id);
        const handleClick = () => {
          if (f.id === 'none') {
            onChange(sel ? [] : ['none']);
          } else {
            const base = selected.filter(x => x !== 'none');
            onChange(sel ? base.filter(x => x !== f.id) : [...base, f.id]);
          }
        };
        return (
          <div key={f.id} onClick={handleClick}
               style={{border: `1px solid ${sel ? 'var(--fpg-gray)' : 'var(--fpg-gray-100)'}`, borderRadius: 6, padding: 14,
                 background: sel ? 'var(--fpg-cotton)' : '#fff', cursor: 'pointer'}}>
            <div className="flex between gap-2">
              <div>
                <div style={{fontWeight: 700, fontSize: 14}}>{f.label}</div>
                <div className="muted small mt-1">{f.desc}</div>
              </div>
              {f.mult > 1 && <div className="pill pill-orange" style={{alignSelf: 'flex-start'}}>+{Math.round((f.mult-1)*100)}%</div>}
            </div>
          </div>
        );
      })}
    </div>
  );
};

window.computeTierFromAnswers = computeTierFromAnswers;
window.TIER_QUESTIONS = TIER_QUESTIONS;
