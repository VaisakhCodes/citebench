import React from 'react';

export const categories = {
  easy: 'Easy fact',
  'needs two pages': 'Two-page synthesis',
  'tricky wording': 'Tricky wording',
  trap: 'Trap refusal',
};

const localDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export default function CategoryHistory({ run, runs, onRunChange }) {
  const first = runs[0];
  const latest = runs.at(-1);
  const delta = latest.summary.accuracy_pct - first.summary.accuracy_pct;
  const difference = `${delta > 0 ? '+' : ''}${Number(delta.toFixed(1))} pp`;

  return (
    <div className="analysis-grid">
      <section className="panel analysis-panel" aria-labelledby="category-title">
        <div className="panel-heading"><h2 id="category-title">Category breakdown</h2><span className="subtle">Pass rate</span></div>
        <ul className="category-list">
          {Object.entries(categories).map(([type, label]) => {
            const result = run.summary.by_type?.[type];
            return (
              <li key={type} className="category-row">
                <span>{label}</span>
                <span className="number subtle category-count">{result ? `${result.passed}/${result.total}` : '—'}</span>
                <div className="track" aria-hidden="true"><span style={{ width: `${result?.accuracy_pct ?? 0}%` }} /></div>
                <strong className="number category-score">{result ? `${result.accuracy_pct}%` : '—'}</strong>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="panel analysis-panel" aria-labelledby="history-title">
        <div className="panel-heading">
          <h2 id="history-title">Run history</h2>
          {runs.length > 1 && <span className="delta number" aria-label={`${difference} from first to latest run`}>{difference}</span>}
        </div>
        <ol className="run-list">
          {runs.map((item, index) => (
            <li key={item.run_id}>
              <button type="button" className="run-card" onClick={() => onRunChange(item.run_id)} aria-pressed={item.run_id === run.run_id}>
                <span className="run-stage">{runs.length === 1 ? 'Only run' : index === 0 ? 'Before' : index === runs.length - 1 ? 'After' : `Run ${index + 1}`}</span>
                <span className="run-label">{item.label}</span>
                <span className="run-score number">{item.summary.accuracy_pct}%</span>
                <span className="run-meta"><span className="number">{item.summary.passed}/{item.summary.total}</span> passed · {localDate.format(new Date(item.timestamp))}</span>
                {item.config_note && <span className="run-config">{item.config_note}</span>}
              </button>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
