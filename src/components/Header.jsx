import React from 'react';

export default function Header({ runs, run, onRunChange, onSpotCheck }) {
  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <span className="brand">CiteBench</span>
        <div className="header-actions">
          <div className="select-wrap">
            <select aria-label="Benchmark run" value={run?.run_id ?? ''} onChange={(event) => onRunChange(event.target.value)} disabled={!runs.length}>
              {!runs.length && <option value="">No runs</option>}
              {[...runs].reverse().map((item) => <option key={item.run_id} value={item.run_id}>{item.label}</option>)}
            </select>
          </div>
          <button className="primary" type="button" onClick={onSpotCheck}><span aria-hidden="true">ϟ</span> Live Spot-Check</button>
          <a className="icon-button" href="https://github.com/VaisakhCodes/citebench" target="_blank" rel="noreferrer" aria-label="CiteBench on GitHub">
            <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="currentColor">
              <path d="M12 .75a11.25 11.25 0 0 0-3.56 21.92c.56.1.77-.24.77-.54v-2.1c-3.13.68-3.79-1.33-3.79-1.33-.51-1.3-1.25-1.65-1.25-1.65-1.02-.7.08-.69.08-.69 1.13.08 1.73 1.16 1.73 1.16 1 1.72 2.64 1.22 3.28.93.1-.73.39-1.22.71-1.5-2.5-.29-5.13-1.25-5.13-5.56 0-1.23.44-2.24 1.16-3.03-.12-.29-.5-1.43.11-2.98 0 0 .95-.3 3.09 1.16a10.78 10.78 0 0 1 5.63 0c2.15-1.46 3.09-1.16 3.09-1.16.61 1.55.23 2.69.12 2.98.72.79 1.15 1.8 1.15 3.03 0 4.32-2.63 5.27-5.14 5.55.4.35.76 1.03.76 2.08v3.11c0 .3.2.65.77.54A11.25 11.25 0 0 0 12 .75Z" />
            </svg>
          </a>
        </div>
      </div>
    </header>
  );
}
