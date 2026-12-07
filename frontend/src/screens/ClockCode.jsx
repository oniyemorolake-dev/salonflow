import { useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { toast } from '../toast';

// Owner screen: the rotating 6-digit clock-in code. Put it on a tablet or
// screen at the front desk (Full screen). Staff type it to clock in or out,
// so nobody can clock in for a friend from home.
export default function ClockCode({ user }) {
  const [data, setData] = useState(null); // { code, expires_in, period }
  const [left, setLeft] = useState(0);
  const [enabled, setEnabled] = useState(true);
  const [error, setError] = useState('');
  const boxRef = useRef(null);
  const expiresAt = useRef(0);

  async function load() {
    try {
      const d = await api('/api/clock-code');
      expiresAt.current = Date.now() + d.expires_in * 1000;
      setData(d);
      setError('');
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    if (user.role !== 'owner') return;
    load();
    api('/api/settings')
      .then((s) => setEnabled(s.require_clock_code !== false))
      .catch(() => {});
    const t = setInterval(() => {
      const secs = Math.max(0, Math.ceil((expiresAt.current - Date.now()) / 1000));
      setLeft(secs);
      if (secs === 0) load();
    }, 500);
    return () => clearInterval(t);
  }, []);

  if (user.role !== 'owner') {
    return (
      <div>
        <h1>Clock code</h1>
        <p className="muted">Only the salon owner can show the clock-in code.</p>
      </div>
    );
  }

  async function regenerate() {
    if (!window.confirm('Make a new code now? The current code stops working immediately.')) return;
    try {
      const d = await api('/api/clock-code/regenerate', { method: 'POST' });
      expiresAt.current = Date.now() + d.expires_in * 1000;
      setData(d);
      toast('New clock-in code made. The old one no longer works.');
    } catch (e) {
      setError(e.message);
    }
  }

  function fullScreen() {
    const el = boxRef.current;
    if (document.fullscreenElement) document.exitFullscreen();
    else el?.requestFullscreen?.().catch(() => toast('Full screen is not available here', 'error'));
  }

  const period = data?.period || 60;
  const pct = data ? (left / period) * 100 : 0;
  const code = data?.code || '------';

  return (
    <div>
      <h1>Clock code</h1>
      {!enabled && (
        <p className="note">
          The clock-in code is switched off, so staff can clock in without it. Turn it on in Admin → Salon
          settings.
        </p>
      )}
      {error && <p className="error">{error}</p>}
      <div className="card code-card" ref={boxRef}>
        <div className="muted code-title">Clock-in code</div>
        <div className="code-digits" aria-live="polite" aria-label={`Code ${code.split('').join(' ')}`}>
          <span>{code.slice(0, 3)}</span>
          <span>{code.slice(3)}</span>
        </div>
        <div className="code-bar" aria-hidden="true">
          <div className={`code-bar-fill ${left <= 10 ? 'low' : ''}`} style={{ width: `${pct}%` }} />
        </div>
        <div className="muted">New code in {left}s</div>
        <p className="code-help">Type this code on the Clock In / Out screen to start or end your shift.</p>
        <div className="row tight code-actions">
          <button onClick={fullScreen}>⛶ Full screen</button>
          <button className="secondary" onClick={regenerate}>
            New code now
          </button>
        </div>
      </div>
      <div className="card">
        <h2>How it works</h2>
        <ul className="list">
          <li>The code changes every 60 seconds. Staff must be at the salon to see it.</li>
          <li>Each code works once per person, so the same code can't clock someone in and then out.</li>
          <li>Five wrong codes lock that person out for 5 minutes.</li>
          <li>If a code was shared, press New code now. Every earlier code stops working at once.</li>
          <li>Tip: leave this screen open in Full screen on a tablet at the front desk.</li>
        </ul>
      </div>
    </div>
  );
}
