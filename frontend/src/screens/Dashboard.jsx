import { useEffect, useState } from 'react';
import { toast } from '../toast';
import Avatar from '../components/Avatar.jsx';
import { api, fmtDate, fmtDateTime, fmtTime, hoursBetween, hoursSince, localDate, money, startOfMonth, startOfWeek } from '../api';

const DAYS = 14; // Hours Worked / Estimated Pay cover the last two weeks.

export default function Dashboard({ user, go }) {
  const [shifts, setShifts] = useState([]);
  const [reminders, setReminders] = useState([]);
  const [owner, setOwner] = useState(null); // { staff, period, summary }
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const isOwner = user.role === 'owner';
  const [needCode, setNeedCode] = useState(true);
  useEffect(() => {
    api('/api/settings')
      .then((s) => setNeedCode(s.require_clock_code !== false))
      .catch(() => {});
  }, []);

  async function load() {
    try {
      const since = startOfMonth();
      const twoWeeks = new Date();
      twoWeeks.setDate(twoWeeks.getDate() - (DAYS - 1));
      if (twoWeeks < since) since.setTime(twoWeeks.getTime());
      const [s, r] = await Promise.all([
        api(`/api/shifts?from=${localDate(since)}${isOwner ? `&user=${user.id}` : ''}`),
        api('/api/reminders'),
      ]);
      setShifts(s);
      setReminders(r);
      if (isOwner) {
        const [staff, periods] = await Promise.all([api('/api/staff'), api('/api/pay-periods')]);
        const period = periods.find((p) => p.status === 'open') || null;
        const summary = period ? await api(`/api/pay-periods/${period.id}/summary`) : null;
        setOwner({ staff, period, summary });
      }
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const openShift = shifts.find((s) => !s.clock_out);
  const today = localDate();
  const todaysTasks = shifts
    .filter((s) => localDate(new Date(s.clock_in)) === today)
    .flatMap((s) => s.tasks || []);
  const rate = Number(user.hourly_rate) || 0;
  const weekHours = hoursSince(shifts, startOfWeek());
  const monthHours = hoursSince(shifts, startOfMonth());

  async function toggleClock() {
    // With the clock-in code switched on, the code is entered on the Clock In / Out screen.
    if (needCode) return go('clock');
    setError('');
    setBusy(true);
    try {
      if (openShift) {
        await api(`/api/shifts/${openShift.id}/clock-out`, { method: 'POST' });
        toast('Clocked out. Your shift has been saved.');
      } else {
        await api('/api/shifts/clock-in', { method: 'POST' });
        toast('Clocked in. Your shift has started.');
      }
      await load();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function markDone(id) {
    try {
      await api(`/api/reminders/${id}`, { method: 'PUT', body: { status: 'done' } });
      setReminders((r) => r.filter((x) => x.id !== id));
    } catch (e) {
      setError(e.message);
    }
  }

  const totals = owner?.summary?.entries.reduce(
    (t, e) => ({ hours: t.hours + Number(e.total_hours), pay: t.pay + Number(e.gross_pay) }),
    { hours: 0, pay: 0 }
  );

  return (
    <div>
      <h1>Hi, {user.name.split(' ')[0]}</h1>
      {error && <p className="error">{error}</p>}

      <div className="row">
        <div className="card">
          <div className="muted">My Tasks (today)</div>
          <div className="big">{todaysTasks.length}</div>
          {todaysTasks.length > 0 ? (
            <ul className="mini-list">
              {todaysTasks.slice(-3).map((t) => (
                <li key={t.id}>
                  {t.description}
                  {t.client_name ? ` (${t.client_name})` : ''}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">
              {openShift ? 'Log tasks on the Clock In / Out screen.' : 'Clock in to log tasks.'}
            </p>
          )}
        </div>
        <div className="card">
          <div className="muted">Hours Worked</div>
          <div className="big">{weekHours.toFixed(2)}</div>
          <p className="muted small">
            This week · {monthHours.toFixed(2)} h this month
            <br />
            {openShift ? `Clocked in since ${fmtTime(openShift.clock_in)}` : 'Clocked out'}
          </p>
        </div>
        <div className="card">
          <div className="muted">Estimated Pay</div>
          <div className="pay-split">
            <div>
              <div className="big">{money(weekHours * rate)}</div>
              <div className="muted small">This week</div>
            </div>
            <div>
              <div className="big">{money(monthHours * rate)}</div>
              <div className="muted small">This month</div>
            </div>
          </div>
          <p className="muted small">
            {rate ? `${money(rate)}/hr × completed hours. Estimate before tax.` : 'No hourly rate set'}
          </p>
        </div>
      </div>

      <div className="card">
        <h2>Quick actions</h2>
        <div className="row tight">
          <button onClick={toggleClock} disabled={busy} className={openShift ? 'danger' : ''}>
            {openShift ? 'Clock Out' : 'Clock In'}
          </button>
          <button className="secondary" onClick={() => go('timesheets')}>
            View Timesheets
          </button>
          <button className="secondary" onClick={() => go('clients')}>
            Client Records
          </button>
          <button className="secondary" onClick={() => go('profile')}>
            My Profile
          </button>
          {isOwner && (
            <button className="secondary" onClick={() => go('admin')}>
              Admin console
            </button>
          )}
        </div>
      </div>

      {isOwner && owner && (
        <div className="card">
          <h2>Staff &amp; payroll</h2>
          <div className="row">
            <div className="stat">
              <div className="muted">Active staff</div>
              <div className="big">{owner.staff.filter((s) => s.active).length}</div>
            </div>
            <div className="stat">
              <div className="muted">Open pay period</div>
              <div className="mid">
                {owner.period
                  ? `${fmtDate(owner.period.start_date)} – ${fmtDate(owner.period.end_date)}`
                  : 'None open'}
              </div>
            </div>
            <div className="stat">
              <div className="muted">Hours so far</div>
              <div className="big">{totals ? totals.hours.toFixed(2) : '0.00'}</div>
            </div>
            <div className="stat">
              <div className="muted">Gross pay so far</div>
              <div className="big">{money(totals?.pay)}</div>
            </div>
          </div>
          <div className="on-shift">
            <span className="muted">On shift now:</span>{' '}
            {owner.staff.filter((s) => s.active && s.clocked_in_since).length === 0 ? (
              <span className="muted">nobody</span>
            ) : (
              owner.staff
                .filter((s) => s.active && s.clocked_in_since)
                .map((s) => (
                  <span key={s.id} className="chip">
                    <Avatar name={s.name} size={22} status="on" /> {s.name.split(' ')[0]} · since{' '}
                    {fmtTime(s.clocked_in_since)}
                  </span>
                ))
            )}
          </div>
          <div className="row tight">
            <button onClick={() => go('payroll')}>Manage payroll</button>
            <button className="secondary" onClick={() => go('admin')}>
              Manage staff
            </button>
            <button className="secondary" onClick={() => go('timesheets')}>
              All timesheets
            </button>
          </div>
        </div>
      )}

      <div className="card">
        <h2>Rebooking reminders</h2>
        {reminders.length === 0 ? (
          <p className="muted">No clients due for rebooking.</p>
        ) : (
          <ul className="list">
            {reminders.map((r) => (
              <li key={r.id} className="spread">
                <span>
                  <strong>{r.client_name}</strong>, due {fmtDate(r.due_date)}
                </span>
                <button className="secondary small" onClick={() => markDone(r.id)}>
                  Mark done
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {shifts.length > 0 && (
        <div className="card">
          <h2>My recent shifts</h2>
          <ul className="list">
            {shifts.slice(0, 5).map((s) => (
              <li key={s.id}>
                {fmtDateTime(s.clock_in)}
                {s.clock_out
                  ? ` to ${fmtTime(s.clock_out)} · ${hoursBetween(s.clock_in, s.clock_out).toFixed(2)} h`
                  : ' (still clocked in)'}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
