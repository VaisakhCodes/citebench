import React, { useEffect, useRef, useState } from 'react';
import { categories } from './CategoryHistory.jsx';
import { PageChips, Verdict } from './ExamTable.jsx';

const presets = [['Easy Fact', 'easy'], ['Two-Page Synthesis', 'needs two pages'], ['Trap Refusal', 'trap']];
const initial = { question: '', type: 'easy', expected_answer: '', expected_pages: '' };

function parsePages(value) {
  const trimmed = value.trim();
  if (!trimmed) return [];
  if (!/^\d+(?:\s*,\s*\d+)*$/.test(trimmed)) return null;
  const pages = trimmed.split(',').map(Number);
  return pages.every((page) => Number.isSafeInteger(page) && page > 0) ? [...new Set(pages)] : null;
}

export default function SpotCheckDrawer({ questions, onClose }) {
  const dialog = useRef(null);
  const request = useRef(null);
  const [form, setForm] = useState(initial);
  const [phase, setPhase] = useState('idle');
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [presetType, setPresetType] = useState(null);
  const busy = phase === 'pending';

  useEffect(() => {
    const element = dialog.current;
    const previousFocus = document.activeElement;
    element.showModal();
    return () => {
      request.current?.abort();
      element.close();
      if (previousFocus instanceof HTMLElement) previousFocus.focus();
    };
  }, []);

  function applyPreset(question) {
    setForm({ ...question, expected_pages: question.expected_pages.join(', ') });
    setPresetType(question.type);
    setError('');
    setResult(null);
  }

  function update(event) {
    setForm({ ...form, [event.target.name]: event.target.value });
    setPresetType(null);
    setError('');
    setResult(null);
  }

  async function submit(event) {
    event.preventDefault();
    if (request.current) return;
    setError('');
    setResult(null);
    const expectedPages = parsePages(form.expected_pages);
    if (!expectedPages) {
      setError('Enter positive page numbers separated by commas.');
      event.currentTarget.elements.expected_pages.focus();
      return;
    }

    const question = form.question.trim();
    const expectedAnswer = form.expected_answer.trim();
    if (question.length < 5 || expectedAnswer.length < 3) {
      setError('Enter a question of at least 5 characters and an expected answer of at least 3 characters.');
      return;
    }

    const controller = new AbortController();
    request.current = controller;
    setPhase('pending');
    try {
      const response = await fetch('/api/spot-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ type: form.type, question, expected_answer: expectedAnswer, expected_pages: expectedPages }),
        signal: controller.signal,
      });
      if (response.status === 429) {
        const retryAfter = response.headers.get('Retry-After');
        const seconds = retryAfter && /^\d+$/.test(retryAfter) ? Number(retryAfter) : null;
        setError(seconds ? `Rate limit reached. Try again in ${seconds} seconds.` : 'Rate limit reached. Try again in a few minutes.');
        return;
      }
      const data = await response.json().catch(() => null);
      if (!response.ok || typeof data?.overall_passed !== 'boolean') {
        setError(response.status === 422 ? 'Check the question, answer, and page numbers and submit again.' : 'The live check is unavailable. Try again shortly.');
        return;
      }
      setResult(data);
    } catch {
      if (!controller.signal.aborted) setError('Could not reach the live check. Check your connection and try again.');
    } finally {
      request.current = null;
      if (!controller.signal.aborted) setPhase('idle');
    }
  }

  return (
    <dialog className="drawer" ref={dialog} aria-labelledby="spot-title" onCancel={(event) => {
      event.preventDefault();
      onClose();
    }} onClick={(event) => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <div className="drawer-content">
        <div className="drawer-heading">
          <div><h2 id="spot-title">Live Spot-Check</h2><p>Run one question against the DocuCite deployment.</p></div>
          <button className="icon-button" type="button" aria-label="Close live spot-check" onClick={onClose}>×</button>
        </div>
        <form onSubmit={submit} aria-busy={busy}>
          <fieldset disabled={busy}>
            <legend>Preset questions</legend>
            <div className="preset-list">
              {presets.map(([label, type]) => {
                const question = questions.find((item) => item.type === type);
                return <button className="secondary" key={type} type="button" disabled={!question} aria-pressed={presetType === type} onClick={() => applyPreset(question)}>{label}</button>;
              })}
            </div>
            <label>Question<textarea name="question" rows="3" minLength={5} maxLength={400} required value={form.question} onChange={update} /></label>
            <label>Question type<select name="type" value={form.type} onChange={update}>
              {Object.entries(categories).map(([type, label]) => <option key={type} value={type}>{label}</option>)}
            </select></label>
            <label>Expected answer<textarea name="expected_answer" rows="3" minLength={3} maxLength={600} required value={form.expected_answer} onChange={update} /></label>
            <label>Expected pages<input name="expected_pages" value={form.expected_pages} onChange={update} aria-describedby="page-help" />
              <span id="page-help" className="subtle">Separate pages with commas. Leave blank if no citation is expected.</span>
            </label>
            <button className="primary submit" type="submit">{busy ? 'Running evaluation…' : 'Run evaluation'}</button>
          </fieldset>
        </form>
        {busy && <p className="subtle" role="status">Waiting for DocuCite and the judge.</p>}
        {error && <p className="form-error" role="alert">{error}</p>}
        {result && (
          <section className="panel live-result" aria-labelledby="result-heading" aria-live="polite">
            <div className="panel-heading"><h3 id="result-heading">DocuCite live answer</h3><Verdict passed={result.overall_passed} /></div>
            <p className="answer-copy">{result.actual_answer || 'No answer returned.'}</p>
            <div className="result-meta">
              <div className="audit-pages"><span>Cited pages</span><PageChips pages={result.cited_pages} /></div>
              {result.latency_ms != null && <span className="number">{new Intl.NumberFormat('en-US').format(result.latency_ms)} ms</span>}
            </div>
            <h3>Judge verdict</h3><p>{result.judge_reason || 'No explanation returned.'}</p>
          </section>
        )}
      </div>
    </dialog>
  );
}
