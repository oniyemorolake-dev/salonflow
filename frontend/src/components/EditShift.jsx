import { useState } from 'react';
import { api } from '../api';
import { toast } from '../toast';

// ISO timestamp -> value for <input type="datetime-local"> in local time.
function toLocalInput(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

// Owner-only inline editor for a shift's clock-in / clock-out times.
export default function EditShift({ shift, onSaved, onCancel }) {
  const [clockIn, setClockIn] = useState(toLocalInput(shift.clock_in));
  const [clockOut, setClockOut] = useState(toLocalInput(shift.clock_out));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const hours =
    clockIn && clockOut ? ((new Date(clockOut) - new Date(clockIn)) / 3600000).toFixed(2) : null;

  async function save(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api(`/api/shifts/${shift.id}`, {
        method: 'PUT',
        body: {
          clock_in: new Date(clockIn).toISOString(),
          ...(clockOut ? { clock_out: new Date(clockOut).toISOString() } : {}),
        },
      });
      toast(`Shift updated for ${shift.staff_name || 'staff member'}`);
      onSaved();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="edit-shift" onSubmit={save}>
      <label>
        Clock in
        <input type="datetime-local" value={clockIn} onChange={(e) => setClockIn(e.target.value)} required />
      </label>
      <label>
        Clock out
        <input
          type="datetime-local"
          value={clockOut}
          onChange={(e) => setClockOut(e.target.value)}
          required={Boolean(shift.clock_out)}
        />
      </label>
      <div className="edit-shift-foot">
        <span className="muted small">
          {hours !== null && (Number(hours) > 0 ? `${hours} hours` : 'Clock-out must be after clock-in')}
        </span>
        <span>
          <button type="submit" className="small" disabled={busy}>
            Save
          </button>{' '}
          <button type="button" className="secondary small" onClick={onCancel}>
            Cancel
          </button>
        </span>
      </div>
      {error && <p className="error small">{error}</p>}
    </form>
  );
}
