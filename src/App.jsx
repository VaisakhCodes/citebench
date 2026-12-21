import React, { useEffect, useState } from 'react';
import questions from '../data/evals.json';
import runs from '../data/eval-history.json';
import Header from './components/Header.jsx';
import Scoreboard from './components/Scoreboard.jsx';
import CategoryHistory from './components/CategoryHistory.jsx';
import ExamTable from './components/ExamTable.jsx';
import SpotCheckDrawer from './components/SpotCheckDrawer.jsx';

const bundled = { questions, runs, target_url: 'https://docucite-rag-kappa.vercel.app' };

export default function App() {
  const [overview, setOverview] = useState(bundled);
  const [runId, setRunId] = useState(null);
  const [spotCheckOpen, setSpotCheckOpen] = useState(false);

  useEffect(() => {
    const request = new AbortController();
    async function refresh() {
      try {
        const response = await fetch('/api/overview', { signal: request.signal });
        if (!response.ok) return;
        const data = await response.json();
        if (Array.isArray(data.questions) && Array.isArray(data.runs)) setOverview(data);
      } catch {
        // The bundled snapshot is already displayed.
      }
    }
    refresh();
    return () => request.abort();
  }, []);

  const history = [...overview.runs].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  const run = history.find((item) => item.run_id === runId) ?? history.at(-1);
  const target = overview.target_url || bundled.target_url;

  return (
    <>
      <a className="skip-link" href="#main">Skip to benchmark</a>
      <Header runs={history} run={run} onRunChange={setRunId} onSpotCheck={() => setSpotCheckOpen(true)} />
      <main id="main" className="wrap app-frame" tabIndex={-1}>
        <section className="hero" data-enter aria-labelledby="benchmark-title">
          <div className="intro">
            <div>
              <h1 id="benchmark-title">RAG Evaluation Observatory</h1>
              <p>How DocuCite answers questions, cites pages, and refuses unsupported requests.</p>
            </div>
            <a className="target-link" href={target} target="_blank" rel="noreferrer">
              <span className="target-dot" aria-hidden="true" /> DocuCite deployment <span aria-hidden="true">↗</span>
            </a>
          </div>
          {run && <Scoreboard run={run} />}
        </section>
        {run ? (
          <>
            <CategoryHistory run={run} runs={history} onRunChange={setRunId} />
            <ExamTable key={run.run_id} results={run.results} />
          </>
        ) : <p className="empty">No benchmark runs are available.</p>}
      </main>
      <footer className="wrap site-footer">
        <span>CiteBench</span>
        <span><span className="number">{overview.questions.length}</span> questions in the benchmark</span>
      </footer>
      {spotCheckOpen && <SpotCheckDrawer questions={overview.questions} onClose={() => setSpotCheckOpen(false)} />}
    </>
  );
}
