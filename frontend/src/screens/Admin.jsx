import { useEffect, useMemo, useState } from 'react';
import { api, fmtDate, fmtDateTime, fmtTime, hoursBetween, money, timeAgo } from '../api';
import { toast } from '../toast';
import { downloadCSV, printPayslip } from '../download';
import Avatar from '../components/Avatar.jsx';
import EditShift from '../components/EditShift.jsx';

// Admin Console (owner only): Staff, Activity log, Salon settings.
export default function Admin({ user }) {
  const [tab, setTab] = useState('staff');
  const [detailId, setDetailId] = useState(null);

  if (user.role !== 'owner') {
    return (
      <div>
        <h1>Admin Console</h1>
        <p className="muted">Only the salon owner can open the admin console.</p>
      </div>
    );
  }

  return (
    <div>
      <h1>Admin Console</h1>
      <div className="tabs" role="tablist">
        {[
          ['staff', 'Staff'],
          ['activity', 'Activity log'],
          ['settings', 'Salon settings'],
        ].map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? 'active' : ''}
            onClick={() => {
              setTab(id);
              setDetailId(null);
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'staff' &&
        (detailId ? (
          <StaffDetail id={detailId} me={user} onBack={() => setDetailId(null)} />
        ) : (
          <StaffTab me={user} onOpen={setDetailId} />
        ))}
      {tab === 'activity' && <ActivityTab />}
      {tab === 'settings' && <SettingsTab />}
    </div>
  );
}

// ------------------------------------------------------------------ Staff list
const EMPTY_NEW = { name: '', email: '', password: '', role: 'staff', hourly_rate: '' };

function statusOf(s) {
  if (!s.active) return { key: 'off', label: 'Deactivated' };
  if (s.clocked_in_since) return { key: 'on', label: `On shift since ${fmtTime(s.clocked_in_since)}` };
  return { key: 'idle', label: 'Active' };
}

function StaffTab({ me, onOpen }) {
  const [staff, setStaff] = useState([]);
  const [q, setQ] = useState('');
  const [role, setRole] = useState('all');
  const [status, setStatus] = useState('active');
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState(EMPTY_NEW);
  const [editing, setEditing] = useState(null);
  const [error, setError] = useState('');

  async function load() {
    try {
      setStaff(await api('/api/staff'));
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    load();
  }, []);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return staff.filter(
      (s) =>
        (!needle || s.name.toLowerCase().includes(needle) || s.email.toLowerCase().includes(needle)) &&
        (role === 'all' || s.role === role) &&
        (status === 'all' || (status === 'active' ? s.active : !s.active))
    );
  }, [staff, q, role, status]);

  const onShift = staff.filter((s) => s.active && s.clocked_in_since);

  async function addStaff(e) {
    e.preventDefault();
    setError('');
    try {
      const created = await api('/api/staff', {
        method: 'POST',
        body: { ...form, hourly_rate: form.hourly_rate === '' ? null : Number(form.hourly_rate) },
      });
      setForm(EMPTY_NEW);
      setShowAdd(false);
      toast(`${created.name} added`);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      {error && <p className="error">{error}</p>}

      <div className="row">
        <div className="card">
          <div className="muted">Active staff</div>
          <div className="big">{staff.filter((s) => s.active).length}</div>
        </div>
        <div className="card">
          <div className="muted">On shift now</div>
          <div className="big">{onShift.length}</div>
          <div className="avatar-row">
            {onShift.map((s) => (
              <span key={s.id} title={`${s.name}, since ${fmtTime(s.clocked_in_since)}`}>
                <Avatar name={s.name} size={28} status="on" />
              </span>
            ))}
          </div>
        </div>
        <div className="card">
          <div className="muted">Deactivated</div>
          <div className="big">{staff.filter((s) => !s.active).length}</div>
        </div>
      </div>

      <div className="card">
        <div className="toolbar">
          <input
            className="grow"
            type="search"
            placeholder="Search by name or email"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label="Search staff"
          />
          <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role">
            <option value="all">All roles</option>
            <option value="staff">Staff</option>
            <option value="owner">Owners</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="active">Active</option>
            <option value="inactive">Deactivated</option>
            <option value="all">Everyone</option>
          </select>
          <button
            className="secondary"
            onClick={() =>
              downloadCSV(
                'salonflow-staff.csv',
                [
                  ['Name', (s) => s.name],
                  ['Email', (s) => s.email],
                  ['Role', (s) => s.role],
                  ['Hourly rate', (s) => s.hourly_rate ?? ''],
                  ['Status', (s) => statusOf(s).label],
                  ['Last login', (s) => (s.last_login_at ? new Date(s.last_login_at).toLocaleString() : '')],
                  ['Last shift', (s) => (s.last_shift ? new Date(s.last_shift).toLocaleString() : '')],
                ],
                shown
              )
            }
          >
            ⬇ Download CSV
          </button>
          <button onClick={() => setShowAdd(!showAdd)}>{showAdd ? 'Close' : '+ Add staff'}</button>
        </div>

        {showAdd && (
          <form className="add-panel" onSubmit={addStaff}>
            <h3>New staff member</h3>
            <div className="grid-2">
              <label>
                Name
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </label>
              <label>
                Email
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
              </label>
              <label>
                Temporary password
                <input
                  type="password"
                  minLength={6}
                  autoComplete="new-password"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required
                />
              </label>
              <label>
                Hourly rate ($)
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.hourly_rate}
                  onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })}
                />
              </label>
              <label>
                Role
                <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  <option value="staff">Staff</option>
                  <option value="owner">Owner (full access)</option>
                </select>
              </label>
            </div>
            <button type="submit">Add staff member</button>
          </form>
        )}

        {shown.length === 0 ? (
          <p className="muted">No staff match these filters.</p>
        ) : (
          <div className="table-wrap">
            <table className="staff-table">
              <thead>
                <tr>
                  <th>Staff member</th>
                  <th>Role</th>
                  <th>Rate</th>
                  <th>Status</th>
                  <th>Last login</th>
                  <th>Last shift</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => {
                  const st = statusOf(s);
                  return (
                    <tr key={s.id} className={s.active ? '' : 'inactive'}>
                      <td>
                        <button className="person" onClick={() => onOpen(s.id)}>
                          <Avatar name={s.name} status={st.key} />
                          <span>
                            <strong>{s.name}</strong>
                            {s.id === me.id && <span className="muted small"> (you)</span>}
                            <br />
                            <span className="muted small">{s.email}</span>
                          </span>
                        </button>
                      </td>
                      <td>
                        <span className={`badge role-${s.role}`}>{s.role}</span>
                      </td>
                      <td>{s.hourly_rate == null ? '—' : `${money(s.hourly_rate)}/hr`}</td>
                      <td>
                        <span className={`status ${st.key}`}>{st.label}</span>
                      </td>
                      <td title={s.last_login_at ? fmtDateTime(s.last_login_at) : ''}>{timeAgo(s.last_login_at)}</td>
                      <td title={s.last_shift ? fmtDateTime(s.last_shift) : ''}>{timeAgo(s.last_shift)}</td>
                      <td className="nowrap">
                        <button className="secondary small" onClick={() => onOpen(s.id)}>
                          View
                        </button>{' '}
                        <button className="secondary small" onClick={() => setEditing(s)}>
                          Edit
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <EditStaff
          staff={editing}
          me={me}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Edit staff (modal)
function EditStaff({ staff, me, onClose, onSaved }) {
  const [form, setForm] = useState({
    name: staff.name,
    hourly_rate: staff.hourly_rate ?? '',
    role: staff.role,
    password: '',
  });
  const [error, setError] = useState('');
  const isMe = staff.id === me.id;

  async function save(e) {
    e.preventDefault();
    setError('');
    if (form.role !== staff.role) {
      const msg =
        form.role === 'owner'
          ? `Make ${staff.name} an owner? Owners can see all payroll, change rates and manage staff.`
          : `Change ${staff.name} from owner to staff? They will lose access to payroll and Admin.`;
      if (!window.confirm(msg)) return;
    }
    try {
      await api(`/api/staff/${staff.id}`, {
        method: 'PUT',
        body: {
          name: form.name,
          hourly_rate: form.hourly_rate === '' ? null : Number(form.hourly_rate),
          role: form.role,
          ...(form.password ? { password: form.password } : {}),
        },
      });
      toast(form.password ? `${form.name} updated and password reset` : `${form.name} updated`);
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  async function toggleActive() {
    const deactivating = staff.active;
    const msg = deactivating
      ? `Deactivate ${staff.name}? They will be signed out and cannot log in. Their shifts and payroll history are kept.`
      : `Reactivate ${staff.name}? They will be able to log in again.`;
    if (!window.confirm(msg)) return;
    try {
      await api(`/api/staff/${staff.id}`, { method: 'PUT', body: { active: !staff.active } });
      toast(deactivating ? `${staff.name} deactivated` : `${staff.name} reactivated`);
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal card" role="dialog" aria-label={`Edit ${staff.name}`} onClick={(e) => e.stopPropagation()}>
        <div className="spread">
          <h2>Edit {staff.name}</h2>
          <button className="link-btn dark" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        {error && <p className="error">{error}</p>}
        <form onSubmit={save}>
          <label>
            Name
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </label>
          <div className="grid-2">
            <label>
              Hourly rate ($)
              <input
                type="number"
                min="0"
                step="0.01"
                value={form.hourly_rate}
                onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })}
              />
            </label>
            <label>
              Role
              <select value={form.role} disabled={isMe} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="staff">Staff</option>
                <option value="owner">Owner</option>
              </select>
            </label>
          </div>
          <label>
            New password <span className="muted small">(optional, for a forgotten password)</span>
            <input
              type="password"
              minLength={6}
              autoComplete="new-password"
              placeholder="Leave blank to keep the current password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
            />
          </label>
          <div className="spread">
            <button type="submit">Save changes</button>
            {!isMe && (
              <button type="button" className={staff.active ? 'danger-outline' : 'secondary'} onClick={toggleActive}>
                {staff.active ? 'Deactivate' : 'Reactivate'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Staff detail page
function StaffDetail({ id, me, onBack }) {
  const [data, setData] = useState(null);
  const [shifts, setShifts] = useState([]);
  const [settings, setSettings] = useState(null);
  const [editingShift, setEditingShift] = useState(null);
  const [editingStaff, setEditingStaff] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    try {
      const [d, s, st] = await Promise.all([
        api(`/api/staff/${id}`),
        api(`/api/shifts?user=${id}`),
        api('/api/settings'),
      ]);
      setData(d);
      setShifts(s);
      setSettings(st);
    } catch (e) {
      setError(e.message);
    }
  }
  useEffect(() => {
    load();
  }, [id]);

  if (error) return <p className="error">{error}</p>;
  if (!data) return <p className="muted">Loading…</p>;

  const { staff, payroll } = data;
  const open = shifts.find((s) => !s.clock_out);
  const done = shifts.filter((s) => s.clock_out);
  const totalHours = done.reduce((t, s) => t + hoursBetween(s.clock_in, s.clock_out), 0);
  const taskCount = shifts.reduce((t, s) => t + (s.tasks?.length || 0), 0);
  const status = !staff.active ? 'off' : open ? 'on' : 'idle';

  return (
    <div>
      <button className="link-btn dark back" onClick={onBack}>
        ← All staff
      </button>
      <div className="card profile-head">
        <Avatar name={staff.name} size={64} status={status} />
        <div className="grow">
          <h2>{staff.name}</h2>
          <div className="muted">
            {staff.email} · <span className={`badge role-${staff.role}`}>{staff.role}</span> ·{' '}
            {staff.hourly_rate == null ? 'No rate set' : `${money(staff.hourly_rate)}/hr`}
          </div>
          <div className="small">
            <span className={`status ${status}`}>
              {!staff.active ? 'Deactivated' : open ? `On shift since ${fmtTime(open.clock_in)}` : 'Not on shift'}
            </span>{' '}
            · Last login {timeAgo(staff.last_login_at).toLowerCase()}
          </div>
        </div>
        <div className="head-actions">
          <button className="secondary" onClick={() => setEditingStaff(true)}>
            Edit
          </button>
          <button
            className="secondary"
            onClick={() =>
              downloadCSV(
                `timesheet-${staff.name.replace(/\s+/g, '-').toLowerCase()}.csv`,
                [
                  ['Date', (s) => fmtDate(s.clock_in)],
                  ['Clock in', (s) => fmtTime(s.clock_in)],
                  ['Clock out', (s) => (s.clock_out ? fmtTime(s.clock_out) : 'Open')],
                  ['Hours', (s) => (s.clock_out ? hoursBetween(s.clock_in, s.clock_out).toFixed(2) : '')],
                  ['Tasks', (s) => (s.tasks || []).map((t) => t.description + (t.client_name ? ` (${t.client_name})` : '')).join('; ')],
                ],
                shifts
              )
            }
          >
            ⬇ Timesheet CSV
          </button>
        </div>
      </div>

      <div className="row">
        <div className="card">
          <div className="muted">Completed shifts</div>
          <div className="big">{done.length}</div>
        </div>
        <div className="card">
          <div className="muted">Hours (all shown shifts)</div>
          <div className="big">{totalHours.toFixed(2)}</div>
        </div>
        <div className="card">
          <div className="muted">Tasks logged</div>
          <div className="big">{taskCount}</div>
        </div>
      </div>

      <div className="card">
        <h2>Shifts</h2>
        <p className="muted small">Fix a forgotten clock-out or wrong time with Edit. Shifts in approved pay periods are locked.</p>
        {shifts.length === 0 ? (
          <p className="muted">No shifts yet.</p>
        ) : (
          <ShiftTable
            shifts={shifts}
            editingId={editingShift}
            onEdit={setEditingShift}
            onSaved={() => {
              setEditingShift(null);
              load();
            }}
          />
        )}
      </div>

      <div className="card">
        <h2>Payroll history</h2>
        {payroll.length === 0 ? (
          <p className="muted">No payroll yet. Entries appear once a pay period summary is run.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Period</th>
                <th>Status</th>
                <th>Hours</th>
                <th>Gross pay</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {payroll.map((p) => (
                <tr key={p.id}>
                  <td>
                    {fmtDate(p.start_date)} – {fmtDate(p.end_date)}
                  </td>
                  <td>
                    <span className={`badge ${p.status}`}>{p.status}</span>
                  </td>
                  <td>{Number(p.total_hours).toFixed(2)}</td>
                  <td>{money(p.gross_pay)}</td>
                  <td>
                    <button
                      className="secondary small"
                      onClick={() =>
                        printPayslip({
                          salonName: settings?.salon_name || 'SalonFlow',
                          staffName: staff.name,
                          periodLabel: `${fmtDate(p.start_date)} – ${fmtDate(p.end_date)}`,
                          status: p.status,
                          hours: p.total_hours,
                          rate: staff.hourly_rate,
                          gross: p.gross_pay,
                        }) || toast('Allow pop-ups to open the payslip', 'error')
                      }
                    >
                      ⬇ Payslip
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editingStaff && (
        <EditStaff
          staff={staff}
          me={me}
          onClose={() => setEditingStaff(false)}
          onSaved={() => {
            setEditingStaff(false);
            load();
          }}
        />
      )}
    </div>
  );
}

// Shift rows with an inline editor (shared by the staff detail page).
export function ShiftTable({ shifts, editingId, onEdit, onSaved, showStaff = false }) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            {showStaff && <th>Staff</th>}
            <th>Date</th>
            <th>In</th>
            <th>Out</th>
            <th>Hours</th>
            <th>Tasks</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {shifts.map((s) =>
            editingId === s.id ? (
              <tr key={s.id} className="editing">
                <td colSpan={showStaff ? 7 : 6}>
                  <EditShift shift={s} onSaved={onSaved} onCancel={() => onEdit(null)} />
                </td>
              </tr>
            ) : (
              <tr key={s.id}>
                {showStaff && <td>{s.staff_name}</td>}
                <td>{fmtDate(s.clock_in)}</td>
                <td>{fmtTime(s.clock_in)}</td>
                <td>{s.clock_out ? fmtTime(s.clock_out) : <span className="badge open">On shift</span>}</td>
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
                <td>
                  <button className="secondary small" onClick={() => onEdit(s.id)}>
                    Edit
                  </button>
                </td>
              </tr>
            )
          )}
        </tbody>
      </table>
    </div>
  );
}

// ------------------------------------------------------------------ Activity log
function ActivityTab() {
  const [rows, setRows] = useState([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/activity?limit=500').then(setRows).catch((e) => setError(e.message));
  }, []);

  const needle = q.trim().toLowerCase();
  const shown = rows.filter(
    (r) => !needle || `${r.action} ${r.details} ${r.user_name}`.toLowerCase().includes(needle)
  );

  return (
    <div className="card">
      {error && <p className="error">{error}</p>}
      <div className="toolbar">
        <input
          className="grow"
          type="search"
          placeholder="Search activity (e.g. payroll, Morolake)"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Search activity"
        />
        <button
          className="secondary"
          onClick={() =>
            downloadCSV(
              'salonflow-activity.csv',
              [
                ['When', (r) => new Date(r.created_at).toLocaleString()],
                ['Who', (r) => r.user_name || ''],
                ['Action', (r) => r.action],
                ['Details', (r) => r.details || ''],
              ],
              shown
            )
          }
        >
          ⬇ Download CSV
        </button>
      </div>
      {shown.length === 0 ? (
        <p className="muted">No activity yet. Changes to staff, shifts, payroll, clients and settings appear here.</p>
      ) : (
        <ul className="activity">
          {shown.map((r) => (
            <li key={r.id}>
              <Avatar name={r.user_name || '?'} size={30} />
              <div className="grow">
                <div>
                  <strong>{r.user_name || 'Someone'}</strong> {r.action.toLowerCase()}
                </div>
                {r.details && <div className="muted small">{r.details}</div>}
              </div>
              <span className="muted small nowrap" title={fmtDateTime(r.created_at)}>
                {timeAgo(r.created_at)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Salon settings
const ZONES = [
  'America/Edmonton',
  'America/Vancouver',
  'America/Regina',
  'America/Winnipeg',
  'America/Toronto',
  'America/Halifax',
  'America/St_Johns',
  'Europe/London',
];

function SettingsTab() {
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api('/api/settings').then(setForm).catch((e) => setError(e.message));
  }, []);

  async function save(e) {
    e.preventDefault();
    setError('');
    try {
      const saved = await api('/api/settings', {
        method: 'PUT',
        body: {
          ...form,
          loyalty_points_per_visit: Number(form.loyalty_points_per_visit),
          rebook_weeks: Number(form.rebook_weeks),
        },
      });
      setForm(saved);
      window.dispatchEvent(new CustomEvent('salonflow:settings', { detail: saved }));
      toast('Salon settings saved');
    } catch (err) {
      setError(err.message);
    }
  }

  if (!form) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;
  const zones = ZONES.includes(form.timezone) ? ZONES : [form.timezone, ...ZONES];

  return (
    <div className="card narrow">
      {error && <p className="error">{error}</p>}
      <form onSubmit={save}>
        <label>
          Salon name
          <input value={form.salon_name} onChange={(e) => setForm({ ...form, salon_name: e.target.value })} required />
        </label>
        <label>
          Time zone
          <select value={form.timezone} onChange={(e) => setForm({ ...form, timezone: e.target.value })}>
            {zones.map((z) => (
              <option key={z} value={z}>
                {z.replace('_', ' ')}
              </option>
            ))}
          </select>
          <span className="hint">Decides which pay-period day a shift belongs to.</span>
        </label>
        <div className="grid-2">
          <label>
            Loyalty points per visit
            <input
              type="number"
              min="0"
              max="1000"
              step="1"
              value={form.loyalty_points_per_visit}
              onChange={(e) => setForm({ ...form, loyalty_points_per_visit: e.target.value })}
              required
            />
          </label>
          <label>
            Rebooking reminder after
            <select value={form.rebook_weeks} onChange={(e) => setForm({ ...form, rebook_weeks: e.target.value })}>
              <option value={0}>Off</option>
              {[1, 2, 3, 4, 5, 6, 8, 10, 12].map((w) => (
                <option key={w} value={w}>
                  {w} week{w > 1 ? 's' : ''}
                </option>
              ))}
            </select>
            <span className="hint">A reminder is created automatically when a visit is saved.</span>
          </label>
        </div>
        <label className="checkbox setting-toggle">
          <input
            type="checkbox"
            checked={form.require_clock_code !== false}
            onChange={(e) => setForm({ ...form, require_clock_code: e.target.checked })}
          />
          Require the rotating clock-in code to clock in and out
        </label>
        <span className="hint">
          Staff must type the code shown on the Clock code screen at the salon. This stops clocking in for
          someone else from home.
        </span>
        <button type="submit">Save settings</button>
      </form>
    </div>
  );
}
