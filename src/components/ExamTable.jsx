import React, { Fragment, useState } from 'react';
import { categories } from './CategoryHistory.jsx';
import { failureLabels } from './Scoreboard.jsx';

const filters = [
  ['All', () => true],
  ['Passed', (row) => row.overall_passed],
  ['Failed', (row) => !row.overall_passed],
  ['Traps', (row) => row.type === 'trap'],
  ['Two-Page', (row) => row.type === 'needs two pages'],
];

const formatLatency = new Intl.NumberFormat('en-US');

export function PageChips({ pages, empty = 'None' }) {
  return pages?.length ? (
    <span className="page-chips">
      {pages.map((page, index) => <span className="page-chip number" key={`${page}-${index}`}>[p. {page}]</span>)}
    </span>
  ) : <span className="subtle">{empty}</span>;
}

export function Verdict({ passed, failure }) {
  if (passed) return <span className="badge pass">Pass</span>;
  if (!failureLabels[failure]) return <span className="badge fail">Fail</span>;
  return <span className={`badge ${failure}`}><span className="sr-only">Fail — </span>{failureLabels[failure]}</span>;
}

function Audit({ row }) {
  return (
    <div className="audit">
      <div>
        <h3>Expected answer</h3>
        <p>{row.expected_answer}</p>
        <div className="audit-pages"><span>Expected pages</span><PageChips pages={row.expected_pages} /></div>
      </div>
      <div>
        <h3>DocuCite live answer</h3>
        <p>{row.actual_answer || 'No answer returned.'}</p>
        <div className="audit-pages"><span>Cited pages</span><PageChips pages={row.cited_pages} /></div>
      </div>
      <div className="audit-verdict">
        <h3>Judge verdict</h3>
        <p>{row.judge_reason || 'No explanation recorded.'}</p>
      </div>
    </div>
  );
}

export default function ExamTable({ results = [] }) {
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState(null);
  const matchesFilter = filters.find(([label]) => label === filter)[1];
  const search = query.trim().toLowerCase();
  const visible = results.filter((row) => matchesFilter(row)
    && [row.id, row.question, categories[row.type]].some((text) => text?.toLowerCase().includes(search)));

  return (
    <section className="exam" aria-labelledby="exam-title">
      <div className="exam-heading">
        <h2 id="exam-title">Exam results</h2>
        <span className="subtle" aria-live="polite"><span className="number">{visible.length} / {results.length}</span> questions</span>
      </div>
      <div className="panel table-panel">
        <div className="table-tools">
          <div className="filters" role="group" aria-label="Result filters">
            {filters.map(([label]) => (
              <button type="button" key={label} aria-pressed={filter === label} onClick={() => setFilter(label)}>{label}</button>
            ))}
          </div>
          <label className="search"><span className="search-icon" aria-hidden="true" /><span className="sr-only">Search questions</span>
            <input type="search" placeholder="Search questions" value={query} onChange={(event) => setQuery(event.target.value)} />
          </label>
        </div>
        <table>
          <thead><tr><th scope="col">ID</th><th scope="col">Question</th><th scope="col">Category</th><th scope="col">Verdict</th><th scope="col">Latency</th></tr></thead>
          <tbody>
            {visible.map((row) => {
              const isOpen = expanded === row.id;
              const auditId = `audit-${row.id}`;
              const toggle = () => setExpanded(isOpen ? null : row.id);
              return (
                <Fragment key={row.id}>
                  <tr className="result-row" data-open={isOpen} onClick={(event) => {
                    if (!event.target.closest('button')) toggle();
                  }}>
                    <td className="number subtle row-id">{row.id}</td>
                    <td className="row-question">
                      <button type="button" aria-expanded={isOpen} aria-controls={isOpen ? auditId : undefined} onClick={toggle}>
                        <span className="chevron" aria-hidden="true" />{row.question}
                      </button>
                    </td>
                    <td className="row-category">{categories[row.type] ?? row.type}</td>
                    <td className="row-verdict"><Verdict passed={row.overall_passed} failure={row.failure_category} /></td>
                    <td className="number row-latency">{row.latency_ms == null ? '—' : `${formatLatency.format(row.latency_ms)} ms`}</td>
                  </tr>
                  {isOpen && <tr id={auditId} className="audit-row"><td colSpan={5}><Audit row={row} /></td></tr>}
                </Fragment>
              );
            })}
            {!visible.length && <tr className="empty-row"><td colSpan={5}>No questions match the current filters.</td></tr>}
          </tbody>
        </table>
      </div>
    </section>
  );
}
