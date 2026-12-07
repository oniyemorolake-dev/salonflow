import { useEffect, useState } from 'react';
import { toast } from '../toast';
import { downloadCSV, printPayslip } from '../download';
import { api, fmtDate, hoursBetween, hoursSince, money, startOfMonth, startOfWeek } from '../api';

export default function Payroll({ user }) {
  const [periods, setPeriods] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [summary, setSummary] = useState(null);
  const [myShifts, setMyShifts] = useState([]);
  const [form, setForm] = useState({ start_date: '', end_date: '' });
  const [error, setError] = useState('');

  const isOwner = user.role === 'owner';

  useEffect(() => {
    if (isOwner) {
      api('/api/pay-periods')
        .then((p) => {
          setPeriods(p);
          if (p.length) setSelectedId(String(p[0].id));
        })
        .catch((e) => setError(e.message));
    } else {
      api('/api/shifts')
        .then(setMyShifts)
        .catch((e) => setError(e.message));
    }
  }, [isOwner]);

  useEffect(() => {
    if (isOwner && selectedId) {
      api(`/api/pay-periods/${selectedId}/summary`)
        .then(setSummary)
        .catch((e) => setError(e.message));
    }
  }, [isOwner, selectedId]);

  async function createPeriod(e) {
    e.preventDefault();
    setError('');
    try {
      const created = await api('/api/pay-periods', { method: 'POST', body: form });
      setForm({ start_date: '', end_date: '' });
      const p = await api('/api/pay-periods');
      setPeriods(p);
      setSelectedId(String(created.id));
      toast('Pay period created.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function approve() {
    setError('');
    if (!window.confirm('Approve payroll for this period? The hours and pay will be locked.')) return;
    try {
      const s = await api(`/api/pay-periods/${selectedId}/approve`, { method: 'POST' });
      setSummary(s);
      toast('Payroll approved. Figures for this period are now locked.');
      setPeriods(await api('/api/pay-periods'));
    } catch (err) {
      setError(err.message);
    }
  }

  async function closePeriod() {
    setError('');
    if (!window.confirm('Close this pay period? It becomes final and read-only.')) return;
    try {
      const s = await api(`/api/pay-periods/${selectedId}/close`, { method: 'POST' });
      setSummary(s);
      toast('Pay period closed.');
      setPeriods(await api('/api/pay-periods'));
    } catch (err) {
      setError(err.message);
    }
  }

  function periodLabel(p) {
    return p ? `${fmtDate(p.start_date)} – ${fmtDate(p.end_date)}` : '';
  }

  function exportCSV() {
    const p = periods.find((x) => String(x.id) === selectedId);
    downloadCSV(
      `payroll-${p.start_date}-to-${p.end_date}.csv`,
      [
        ['Staff', (e) => e.name],
        ['Period start', () => p.start_date],
        ['Period end', () => p.end_date],
        ['Status', () => p.status],
        ['Hourly rate', (e) => Number(e.hourly_rate).toFixed(2)],
        ['Hours', (e) => Number(e.total_hours).toFixed(2)],
        ['Gross pay', (e) => Number(e.gross_pay).toFixed(2)],
      ],
      summary.entries
    );
  }

  async function payslip(e) {
    const p = periods.find((x) => String(x.id) === selectedId);
    let salonName = 'SalonFlow';
    try {
      salonName = (await api('/api/settings')).salon_name;
    } catch {
      // use the default name
    }
    const opened = printPayslip({
      salonName,
      staffName: e.name,
      periodLabel: periodLabel(p),
      status: p.status,
      hours: e.total_hours,
      rate: e.hourly_rate,
      gross: e.gross_pay,
    });
    if (!opened) toast('Allow pop-ups to open the payslip', 'error');
  }

  // Staff view: their own hours and estimated pay (payroll itself is owner-only).
  if (!isOwner) {
    const done = myShifts.filter((s) => s.clock_out);
    const totalHours = done.reduce(
      (sum, s) => sum + (hoursBetween(s.clock_in, s.clock_out) || 0),
      0
    );
    const rate = Number(user.hourly_rate) || 0;
    const wk = hoursSince(myShifts, startOfWeek());
    const mo = hoursSince(myShifts, startOfMonth());
    return (
      <div>
        <h1>Payroll</h1>
        <p className="muted">
          Payroll is managed by the owner. Here is your own record so far.
        </p>
        {error && <p className="error">{error}</p>}
        <div className="row">
          <div className="card highlight">
            <div className="muted">Estimated pay this week</div>
            <div className="big">{money(wk * rate)}</div>
            <div className="muted small">{wk.toFixed(2)} h × {money(rate)}/hr</div>
          </div>
          <div className="card highlight">
            <div className="muted">Estimated pay this month</div>
            <div className="big">{money(mo * rate)}</div>
            <div className="muted small">{mo.toFixed(2)} h × {money(rate)}/hr</div>
          </div>
        </div>
        <p className="muted small">Estimates are gross pay before tax and deductions. Final pay is approved by the owner.</p>
        <div className="row">
          <div className="card">
            <div className="muted">Your hourly rate</div>
            <div className="big">${rate.toFixed(2)}</div>
          </div>
          <div className="card">
            <div className="muted">Completed shifts</div>
            <div className="big">{done.length}</div>
          </div>
          <div className="card">
            <div className="muted">Total hours worked</div>
            <div className="big">{totalHours.toFixed(2)}</div>
          </div>
          <div className="card">
            <div className="muted">Estimated gross pay</div>
            <div className="big">${(totalHours * rate).toFixed(2)}</div>
          </div>
        </div>
      </div>
    );
  }

  const period = periods.find((p) => String(p.id) === selectedId);

  return (
    <div>
      <h1>Payroll</h1>
      {error && <p className="error">{error}</p>}

      <div className="card">
        <h2>Pay periods</h2>
        <label>
          Period
          <select value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
            {periods.map((p) => (
              <option key={p.id} value={p.id}>
                {fmtDate(p.start_date)} to {fmtDate(p.end_date)} — {p.status}
              </option>
            ))}
          </select>
        </label>
        {period && (
          <p>
            Status:{' '}
            <span className={`badge ${period.status}`}>{period.status}</span>
          </p>
        )}
      </div>

      <div className="card">
        <div className="spread">
          <h2>Payroll summary</h2>
          {summary && summary.entries.length > 0 && (
            <button className="secondary small" onClick={exportCSV}>
              ⬇ Download CSV
            </button>
          )}
        </div>
        {!summary || summary.entries.length === 0 ? (
          <p className="muted">
            No completed shifts in this period yet — clock in and out first, then the hours
            and pay show up here.
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Staff</th>
                <th>Rate</th>
                <th>Hours</th>
                <th>Gross pay</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {summary.entries.map((e) => (
                <tr key={e.user_id}>
                  <td>{e.name}</td>
                  <td>{money(e.hourly_rate)}/hr</td>
                  <td>{Number(e.total_hours).toFixed(2)}</td>
                  <td>{money(e.gross_pay)}</td>
                  <td>
                    <button className="secondary small" onClick={() => payslip(e)}>
                      ⬇ Payslip
                    </button>
                  </td>
                </tr>
              ))}
              <tr className="total">
                <td>Total</td>
                <td></td>
                <td>{summary.entries.reduce((t, e) => t + Number(e.total_hours), 0).toFixed(2)}</td>
                <td>{money(summary.entries.reduce((t, e) => t + Number(e.gross_pay), 0))}</td>
                <td></td>
              </tr>
            </tbody>
          </table>
        )}
        <p className="muted small">
          Pay = hours worked × hourly rate. Only completed (clocked-out) shifts count.
          {period && period.status !== 'open' && ` This period is ${period.status}, so its figures are locked.`}
        </p>
        {period && period.status === 'open' && summary && summary.entries.length > 0 && (
          <p>
            <button onClick={approve}>Approve payroll</button>
          </p>
        )}
        {period && period.status === 'approved' && (
          <p>
            <button className="secondary" onClick={closePeriod}>
              Close pay period
            </button>
          </p>
        )}
      </div>

      <div className="card">
        <h2>Open a new pay period</h2>
        <form onSubmit={createPeriod}>
          <label>
            Start date
            <input
              type="date"
              value={form.start_date}
              onChange={(e) => setForm({ ...form, start_date: e.target.value })}
              required
            />
          </label>
          <label>
            End date
            <input
              type="date"
              value={form.end_date}
              onChange={(e) => setForm({ ...form, end_date: e.target.value })}
              required
            />
          </label>
          <button type="submit">Create period</button>
        </form>
      </div>
    </div>
  );
}
