import { useEffect, useState } from 'react';
import { api, fmtDateTime, hoursBetween } from '../api';

export default function ClockInOut({ user }) {
  const [shifts, setShifts] = useState([]);
  const [clients, setClients] = useState([]);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);
  const [taskText, setTaskText] = useState('');
  const [taskClient, setTaskClient] = useState('');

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
  }, []);

  const openShift = shifts.find((s) => !s.clock_out);

  async function clockIn() {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await api('/api/shifts/clock-in', { method: 'POST' });
      setInfo('Clocked in — your shift has started.');
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function clockOut() {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await api(`/api/shifts/${openShift.id}/clock-out`, { method: 'POST' });
      setInfo('Clocked out — your shift has been saved.');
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
    setInfo('');
    try {
      await api(`/api/shifts/${openShift.id}/tasks`, {
        method: 'POST',
        body: { description: taskText, client_id: taskClient || null },
      });
      setTaskText('');
      setTaskClient('');
      setInfo('Task logged for this shift.');
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h1>Clock In / Out</h1>
      {error && <p className="error">{error}</p>}
      {info && <p className="success">{info}</p>}

      <div className="card">
        {openShift ? (
          <div>
            <h2>You are clocked in</h2>
            <p>
              Started {fmtDateTime(openShift.clock_in)} · {user.name}
            </p>
            <button className="danger" onClick={clockOut} disabled={busy}>
              Clock out
            </button>
          </div>
        ) : (
          <div>
            <h2>You are clocked out</h2>
            <p className="muted">Press clock in when your shift starts.</p>
            <button onClick={clockIn} disabled={busy}>
              Clock in
            </button>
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
