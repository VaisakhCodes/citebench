import React from 'react';
import { FailureTaxonomy } from './Scoreboard.jsx';

export const categories = {
  easy: 'Easy fact',
  'needs two pages': 'Two-page synthesis',
  'tricky wording': 'Tricky wording',
  trap: 'Trap refusal',
};

const runDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

function answerAccuracy({ results }) {
  if (!results?.length || results.some((row) => typeof row.answer_passed !== 'boolean')) return null;
  return 100 * results.filter((row) => row.answer_passed).length / results.length;
}

function Change({ label, before, after, latency = false }) {
  if (!Number.isFinite(before) || !Number.isFinite(after)) return null;
  const format = (value) => latency ? `${(value / 1000).toFixed(1)}s` : `${Number(value.toFixed(1))}%`;
  const relative = latency && before > 0;
  const difference = relative ? 100 * (after - before) / before : after - before;
  const delta = Number(difference.toFixed(1));
  const unit = relative ? '%' : latency ? ' ms' : ' pp';
  const improved = latency ? delta < 0 : delta > 0;
  const tone = delta === 0 ? 'subtle' : improved ? 'improved' : 'declined';

  return (
    <div>
      <dt>{label}</dt>
      <dd className="number">{format(before)} → {format(after)}</dd>
      <dd className={tone}>{delta === 0 ? 'Unchanged' : <span className="number">{delta > 0 ? '+' : ''}{delta}{unit}</span>}</dd>
    </div>
  );
}

export default function CategoryHistory({ run, runs, onRunChange }) {
  const first = runs[0];
  const comparing = first.run_id !== run.run_id;

  return (
    <div className="analysis-grid">
      <div className="breakdowns">
        <section className="panel categories" aria-labelledby="category-title">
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
        <FailureTaxonomy failures={run.summary.failures} />
      </div>
      <section className="panel history" aria-labelledby="history-title">
        <div className="panel-heading">
          <h2 id="history-title">Run history</h2>
          <span className="subtle">{comparing ? 'First run → Selected run' : 'First run selected'}</span>
        </div>
        {comparing && (
          <dl className="comparison" aria-live="polite">
            <Change label="Pass rate" before={first.summary.accuracy_pct} after={run.summary.accuracy_pct} />
            <Change label="Answer accuracy" before={answerAccuracy(first)} after={answerAccuracy(run)} />
            <Change label="Avg. latency" before={first.summary.avg_latency_ms} after={run.summary.avg_latency_ms} latency />
          </dl>
        )}
        <ol className="run-list">
          {runs.map((item, index) => {
            const score = item.summary.accuracy_pct;
            const regression = index > 0 && (score < first.summary.accuracy_pct || score < runs[index - 1].summary.accuracy_pct);
            return (
              <li key={item.run_id}>
                <button type="button" className="run-card" onClick={() => onRunChange(item.run_id)} aria-pressed={item.run_id === run.run_id}>
                  <span className="run-info">
                    <span className="run-label">{item.label}{regression && <span className="badge fail">Regression</span>}</span>
                    {item.config_note && <span className="run-config number">{item.config_note}</span>}
                  </span>
                  <span className="run-stats">
                    <strong className="run-score number">{score}%</strong>
                    <span className="run-meta">{runDate.format(new Date(item.timestamp))}</span>
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
      </section>
    </div>
  );
}
