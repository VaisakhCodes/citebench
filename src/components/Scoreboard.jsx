import React from 'react';

export const failureLabels = {
  wrong_page: 'Wrong page',
  wrong_fact: 'Wrong fact',
  missed_refusal: 'Missed refusal',
  hallucinated_extra: 'Hallucinated extra',
};

const integer = new Intl.NumberFormat('en-US');
const percent = (value) => value == null ? '—' : `${value}%`;

export function FailureTaxonomy({ failures = {} }) {
  const counts = Object.entries(failureLabels).map(([key, label]) => ({ key, label, count: failures[key] ?? 0 }));
  const total = counts.reduce((sum, item) => sum + item.count, 0);

  return (
    <section className="panel taxonomy" aria-labelledby="taxonomy-title">
      <div className="panel-heading">
        <h2 id="taxonomy-title">Failure taxonomy</h2>
        <span className="subtle"><span className="number">{total}</span> {total === 1 ? 'failure' : 'failures'}</span>
      </div>
      <div className="taxonomy-bar" aria-hidden="true">
        {counts.filter(({ count }) => count).map(({ key, count }) => (
          <span key={key} className={key} style={{ flex: count }} />
        ))}
      </div>
      <ul className="taxonomy-legend">
        {counts.map(({ key, label, count }) => (
          <li key={key}><i className={key} aria-hidden="true" />{label}<strong className="number">{count}</strong></li>
        ))}
      </ul>
    </section>
  );
}

function Metric({ label, value, detail, rows, field, unit }) {
  const latency = field === 'latency_ms';
  const max = latency ? Math.max(1, ...rows.map((row) => row.latency_ms ?? 0)) : 1;
  return (
    <dl className="panel metric">
      <dt className="metric-label">{label}</dt>
      <dd className="metric-value number">{value}{unit && <small>{unit}</small>}</dd>
      <dd className="metric-detail">{detail}</dd>
      <dd className="marks" aria-hidden="true">
        {rows.map((row) => latency ? (
          <span key={row.id} className="time-mark" style={{ height: `${100 * row.latency_ms / max}%` }} />
        ) : (
          <span key={row.id} className={row[field] ? 'correct' : 'incorrect'} />
        ))}
      </dd>
    </dl>
  );
}

export default function Scoreboard({ run }) {
  const { summary, results = [] } = run;
  const traps = summary.by_type?.trap;
  const ms = summary.avg_latency_ms;
  const exact = results.filter((row) => row.page_exact_match).length;

  return (
    <div className="metrics">
      <Metric label="Overall score" value={percent(summary.accuracy_pct)}
        detail={<><span className="number">{summary.passed}/{summary.total}</span> passed</>}
        rows={results} field="overall_passed" />
      <Metric label="Page citation match" value={percent(summary.page_exact_pct)}
        detail={<><span className="number">{exact}/{results.length}</span> exact matches</>}
        rows={results} field="page_exact_match" />
      <Metric label="Trap refusal accuracy" value={percent(traps?.accuracy_pct)}
        detail={traps ? <><span className="number">{traps.passed}/{traps.total}</span> traps refused</> : 'No traps in this run'}
        rows={results.filter((row) => row.type === 'trap')} field="overall_passed" />
      <Metric label="Average latency" value={ms == null ? '—' : integer.format(ms)} unit={ms == null ? '' : 'ms'}
        detail="Per question" rows={results} field="latency_ms" />
    </div>
  );
}
