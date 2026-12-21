import React from 'react';

const failures = [
  ['wrong_page', 'Wrong page'],
  ['wrong_fact', 'Wrong fact'],
  ['missed_refusal', 'Missed refusal'],
  ['hallucinated_extra', 'Hallucinated extra'],
];

const integer = new Intl.NumberFormat('en-US');
const percent = (value) => value == null ? '—' : `${value}%`;

export default function Scoreboard({ run }) {
  const stats = run.summary;
  const traps = stats.by_type?.trap;
  const failureCounts = failures.map(([key, label]) => ({ key, label, count: stats.failures?.[key] ?? 0 }));
  const failureTotal = failureCounts.reduce((total, item) => total + item.count, 0);
  const metrics = [
    { label: 'Overall score', value: percent(stats.accuracy_pct), detail: `${stats.passed} / ${stats.total} passed`, icon: '◎', tone: 'amber' },
    { label: 'Page citation match', value: percent(stats.page_exact_pct), detail: 'Exact page-set match', icon: '▤' },
    { label: 'Trap refusal accuracy', value: percent(traps?.accuracy_pct), detail: traps ? `${traps.passed} / ${traps.total} traps passed` : 'No traps in this run', icon: '◇', tone: traps?.accuracy_pct === 100 ? 'green' : '' },
    { label: 'Average latency', value: stats.avg_latency_ms == null ? '—' : integer.format(stats.avg_latency_ms), unit: stats.avg_latency_ms == null ? '' : 'ms', detail: 'Mean response time', icon: '◷' },
  ];

  return (
    <div className="scoreboard">
      <div className="metrics">
        {metrics.map(({ label, value, unit, detail, icon, tone }) => (
          <article className="panel metric" key={label}>
            <div className="metric-label">{label}<span className="metric-icon" aria-hidden="true">{icon}</span></div>
            <div className={`metric-value number ${tone ?? ''}`}>{value}{unit && <small>{unit}</small>}</div>
            <div className={label === 'Overall score' || traps && label === 'Trap refusal accuracy' ? 'metric-detail number' : 'metric-detail'}>{detail}</div>
          </article>
        ))}
      </div>
      <div className="panel taxonomy">
        <div className="taxonomy-heading">
          <h2>Failure taxonomy</h2>
          <span className="subtle"><span className="number">{failureTotal}</span> failures</span>
        </div>
        <div className="taxonomy-bar" aria-hidden="true">
          {failureCounts.filter(({ count }) => count).map(({ key, count }) => (
            <span key={key} className={key} style={{ flex: count }} />
          ))}
        </div>
        <ul className="taxonomy-legend">
          {failureCounts.map(({ key, label, count }) => (
            <li key={key}><i className={key} aria-hidden="true" />{label}<strong className="number">{count}</strong></li>
          ))}
        </ul>
      </div>
    </div>
  );
}
