import { useEffect, useState } from 'react';
import { toast } from '../toast';
import { api, fmtDateTime, hoursBetween } from '../api';

export default function ClockInOut({ user }) {
  const [shifts, setShifts] = useState([]);
  const [clients, setClients] = useState([]);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [taskText, setTaskText] = useState('');
  const [taskClient, setTaskClient] = useState('');
  const [needCode, setNeedCode] = useState(true);
  const [code, setCode] = useState('');

  function load() {
    // The owner's GET /api/shifts returns everyone's shifts; this screen is
    // only about the signed-in person's own shifts.
    return Promise.all([api(`/api/shifts?user=${user.id}`), api('/api/clients')])
      .then(([s, c]) => {
        setShifts(s.filter((x) => x.user_id === user.id));
        setClients(c);
      })
      .catch((e) => setError(e.message));
  }

  useEffect(() => {
    load();
    api('/api/settings')
      .then((s) => setNeedCode(s.require_clock_code !== false))
      .catch(() => {});
  }, []);

  const openShift = shifts.find((s) => !s.clock_out);

  async function clockIn() {
    setError('');
    setBusy(true);
    try {
      await api('/api/shifts/clock-in', { method: 'POST', body: needCode ? { code } : {} });
      setCode('');
      toast('Clocked in — your shift has started.');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function clockOut() {
    setError('');
    setBusy(true);
    try {
      await api(`/api/shifts/${openShift.id}/clock-out`, {
        method: 'POST',
        body: needCode ? { code } : {},
      });
      setCode('');
      toast('Clocked out — your shift has been saved.');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function addTask(e) {
    e.preventDefault();
    setError('');
    try {
      await api(`/api/shifts/${openShift.id}/tasks`, {
        method: 'POST',
        body: { description: taskText, client_id: taskClient || null },
      });
      setTaskText('');
      setTaskClient('');
      toast('Task logged for this shift.');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h1>Clock In / Out</h1>
      {error && <p className="error">{error}</p>}

      <div className="card">
        {openShift ? (
          <div>
            <h2>You are clocked in</h2>
            <p>
              Started {fmtDateTime(openShift.clock_in)} · {user.name}
            </p>
            <ClockForm
              needCode={needCode}
              code={code}
              setCode={setCode}
              busy={busy}
              onSubmit={clockOut}
              label="Clock out"
              danger
            />
          </div>
        ) : (
          <div>
            <h2>You are clocked out</h2>
            <p className="muted">
              {needCode
                ? 'Enter the 6-digit code shown on the salon screen, then clock in.'
                : 'Press clock in when your shift starts.'}
            </p>
            <ClockForm needCode={needCode} code={code} setCode={setCode} busy={busy} onSubmit={clockIn} label="Clock in" />
          </div>
        )}
      </div>

      {openShift && (
        <div className="card">
          <h2>Log what you did this shift</h2>
          <form onSubmit={addTask}>
            <label>
              Task
              <input
                value={taskText}
                onChange={(e) => setTaskText(e.target.value)}
                placeholder="e.g. Silk press for Amara"
                required
              />
            </label>
            <label>
              Client (optional)
              <select value={taskClient} onChange={(e) => setTaskClient(e.target.value)}>
                <option value="">— No client —</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit">Add task</button>
          </form>
          {openShift.tasks?.length > 0 && (
            <>
              <h3>Logged this shift</h3>
              <ul className="list">
                {openShift.tasks.map((t) => (
                  <li key={t.id}>
                    {t.description}
                    {t.client_name ? <span className="muted"> · {t.client_name}</span> : ''}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}

      <div className="card">
        <h2>Your shifts</h2>
        {shifts.length === 0 ? (
          <p className="muted">No shifts yet — clock in to start your first one.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Clock in</th>
                <th>Clock out</th>
                <th>Hours</th>
              </tr>
            </thead>
            <tbody>
              {shifts.map((s) => (
                <tr key={s.id}>
                  <td>{fmtDateTime(s.clock_in)}</td>
                  <td>{s.clock_out ? fmtDateTime(s.clock_out) : 'Still clocked in'}</td>
                  <td>
                    {hoursBetween(s.clock_in, s.clock_out) === null
                      ? '—'
                      : hoursBetween(s.clock_in, s.clock_out).toFixed(2)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

// Code box + button. The code comes from the owner's Clock code screen at the
// salon and changes every 60 seconds.
function ClockForm({ needCode, code, setCode, busy, onSubmit, label, danger }) {
  return (
    <form
      className="clock-form"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      {needCode && (
        <label>
          Clock-in code
          <input
            className="code-input"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="[0-9]{6}"
            maxLength={6}
            placeholder="••••••"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            required
            aria-describedby="code-help"
          />
          <span id="code-help" className="hint">
            Shown on the salon's front-desk screen. It changes every minute and works once.
          </span>
        </label>
      )}
      <button type="submit" className={danger ? 'danger' : ''} disabled={busy || (needCode && code.length !== 6)}>
        {label}
      </button>
    </form>
  );
}
