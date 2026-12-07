import { useEffect, useState } from 'react';
import { api, fmtDate, fmtTime, hoursBetween, money } from '../api';
import { downloadCSV } from '../download';
import { ShiftTable } from './Admin.jsx';

// Timesheets: staff see their own shifts; the owner sees everyone's and can
// filter by staff member and date range. Uses GET /api/shifts?user=&from=&to=.
export default function Timesheets({ user }) {
  const isOwner = user.role === 'owner';
  const [shifts, setShifts] = useState([]);
  const [staff, setStaff] = useState([]);
  const [filters, setFilters] = useState({ user: '', from: '', to: '' });
  const [error, setError] = useState('');
  const [editingId, setEditingId] = useState(null);

  async function load(f = filters) {
    setError('');
    const qs = new URLSearchParams(Object.entries(f).filter(([, v]) => v)).toString();
    try {
      setShifts(await api(`/api/shifts${qs ? `?${qs}` : ''}`));
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    load();
    if (isOwner) api('/api/staff').then(setStaff).catch((e) => setError(e.message));
  }, []);

  function apply(e) {
    e.preventDefault();
    load();
  }

  function reset() {
    const empty = { user: '', from: '', to: '' };
    setFilters(empty);
    load(empty);
  }

  const rates = new Map(staff.map((s) => [s.id, Number(s.hourly_rate) || 0]));
  const rateFor = (s) => (isOwner ? rates.get(s.user_id) || 0 : Number(user.hourly_rate) || 0);
  const done = shifts.filter((s) => s.clock_out);
  const totalHours = done.reduce((t, s) => t + hoursBetween(s.clock_in, s.clock_out), 0);
  const totalPay = done.reduce((t, s) => t + hoursBetween(s.clock_in, s.clock_out) * rateFor(s), 0);

  return (
    <div>
      <h1>Timesheets</h1>
      <p className="muted">
        {isOwner ? 'All staff shifts and the tasks logged in each.' : 'Your shifts and the tasks you logged.'}
      </p>
      {error && <p className="error">{error}</p>}

      <div className="card">
        <form onSubmit={apply} className="filters">
          {isOwner && (
            <label>
              Staff member
              <select value={filters.user} onChange={(e) => setFilters({ ...filters, user: e.target.value })}>
                <option value="">All staff</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label>
            From
            <input type="date" value={filters.from} onChange={(e) => setFilters({ ...filters, from: e.target.value })} />
          </label>
          <label>
            To
            <input type="date" value={filters.to} onChange={(e) => setFilters({ ...filters, to: e.target.value })} />
          </label>
          <div className="filter-buttons">
            <button type="submit">Apply</button>{' '}
            <button type="button" className="secondary" onClick={reset}>
              Clear
            </button>{' '}
            <button
              type="button"
              className="secondary"
              disabled={shifts.length === 0}
              onClick={() =>
                downloadCSV(
                  `timesheets${filters.from ? `-${filters.from}` : ''}${filters.to ? `-to-${filters.to}` : ''}.csv`,
                  [
                    ['Staff', (s) => s.staff_name],
                    ['Date', (s) => fmtDate(s.clock_in)],
                    ['Clock in', (s) => fmtTime(s.clock_in)],
                    ['Clock out', (s) => (s.clock_out ? fmtTime(s.clock_out) : 'Open')],
                    ['Hours', (s) => (s.clock_out ? hoursBetween(s.clock_in, s.clock_out).toFixed(2) : '')],
                    ['Est. pay', (s) => (s.clock_out ? (hoursBetween(s.clock_in, s.clock_out) * rateFor(s)).toFixed(2) : '')],
                    ['Tasks', (s) => (s.tasks || []).map((t) => t.description + (t.client_name ? ` (${t.client_name})` : '')).join('; ')],
                  ],
                  shifts
                )
              }
            >
              ⬇ Download CSV
            </button>
          </div>
        </form>
      </div>

      <div className="row">
        <div className="card">
          <div className="muted">Completed shifts</div>
          <div className="big">{done.length}</div>
        </div>
        <div className="card">
          <div className="muted">Total hours</div>
          <div className="big">{totalHours.toFixed(2)}</div>
        </div>
        <div className="card">
          <div className="muted">Estimated gross pay</div>
          <div className="big">{money(totalPay)}</div>
        </div>
      </div>

      <div className="card">
        {shifts.length === 0 ? (
          <p className="muted">No shifts found.</p>
        ) : isOwner ? (
          <>
            <p className="muted small">Use Edit to fix a forgotten clock-out or a wrong time.</p>
            <ShiftTable
              shifts={shifts}
              showStaff
              editingId={editingId}
              onEdit={setEditingId}
              onSaved={() => {
                setEditingId(null);
                load();
              }}
            />
          </>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {isOwner && <th>Staff</th>}
                  <th>Date</th>
                  <th>In</th>
                  <th>Out</th>
                  <th>Hours</th>
                  <th>Tasks</th>
                </tr>
              </thead>
              <tbody>
                {shifts.map((s) => (
                  <tr key={s.id}>
                    {isOwner && <td>{s.staff_name}</td>}
                    <td>{fmtDate(s.clock_in)}</td>
                    <td>{fmtTime(s.clock_in)}</td>
                    <td>{s.clock_out ? fmtTime(s.clock_out) : <span className="badge open">Open</span>}</td>
                    <td>{s.clock_out ? hoursBetween(s.clock_in, s.clock_out).toFixed(2) : '—'}</td>
                    <td>
                      {s.tasks?.length ? (
                        <ul className="mini-list">
                          {s.tasks.map((t) => (
                            <li key={t.id}>
                              {t.description}
                              {t.client_name ? ` (${t.client_name})` : ''}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <span className="muted">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
