import { useEffect, useState } from 'react';
import { api } from '../api';

// Admin Console — owner only.
// Manage staff accounts: list staff, add a new staff member, edit a
// staff member's name, hourly rate and role. Uses the /api/staff
// endpoints (GET list, POST create, PUT update). Payroll itself lives
// on the Payroll screen.
export default function Admin({ user }) {
  const [staff, setStaff] = useState([]);
  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    role: 'staff',
    hourly_rate: '',
  });
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({ name: '', hourly_rate: '', role: 'staff', password: '' });
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const isOwner = user.role === 'owner';

  async function load() {
    try {
      setStaff(await api('/api/staff'));
    } catch (e) {
      setError(e.message);
    }
  }

  useEffect(() => {
    if (isOwner) load();
  }, [isOwner]);

  if (!isOwner) {
    return (
      <div>
        <h1>Admin Console</h1>
        <p className="muted">Only the salon owner can open the admin console.</p>
      </div>
    );
  }

  async function addStaff(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    try {
      await api('/api/staff', {
        method: 'POST',
        body: {
          name: form.name,
          email: form.email,
          password: form.password,
          role: form.role,
          hourly_rate: form.hourly_rate === '' ? null : Number(form.hourly_rate),
        },
      });
      setForm({ name: '', email: '', password: '', role: 'staff', hourly_rate: '' });
      setInfo('Staff member added.');
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  function startEdit(s) {
    setEditingId(s.id);
    setEditForm({ name: s.name, hourly_rate: s.hourly_rate ?? '', role: s.role, password: '' });
    setError('');
    setInfo('');
  }

  async function saveEdit(e) {
    e.preventDefault();
    setError('');
    setInfo('');
    try {
      await api(`/api/staff/${editingId}`, {
        method: 'PUT',
        body: {
          name: editForm.name,
          hourly_rate: editForm.hourly_rate === '' ? null : Number(editForm.hourly_rate),
          role: editForm.role,
          ...(editForm.password ? { password: editForm.password } : {}),
        },
      });
      setEditingId(null);
      setInfo(editForm.password ? 'Staff member updated and password reset.' : 'Staff member updated.');
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h1>Admin Console</h1>
      <p className="muted">Owner only — manage staff accounts, roles and hourly rates.</p>
      {error && <p className="error">{error}</p>}
      {info && <p className="success">{info}</p>}

      <div className="card">
        <h2>Staff</h2>
        {staff.length === 0 ? (
          <p className="muted">No staff yet.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Email</th>
                <th>Role</th>
                <th>Rate</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {staff.map((s) => (
                <tr key={s.id}>
                  <td>{s.name}</td>
                  <td>{s.email}</td>
                  <td>{s.role}</td>
                  <td>
                    {s.hourly_rate == null
                      ? '—'
                      : `$${Number(s.hourly_rate).toFixed(2)}/hr`}
                  </td>
                  <td>
                    <button className="secondary" onClick={() => startEdit(s)}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {editingId && (
        <div className="card">
          <h2>Edit staff member</h2>
          <form onSubmit={saveEdit}>
            <label>
              Name
              <input
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                required
              />
            </label>
            <label>
              Hourly rate ($)
              <input
                type="number"
                min="0"
                step="0.01"
                value={editForm.hourly_rate}
                onChange={(e) => setEditForm({ ...editForm, hourly_rate: e.target.value })}
              />
            </label>
            <label>
              Role
              <select
                value={editForm.role}
                onChange={(e) => setEditForm({ ...editForm, role: e.target.value })}
              >
                <option value="staff">Staff</option>
                <option value="owner">Owner</option>
              </select>
            </label>
            <label>
              New password (optional, for a forgotten password)
              <input
                type="password"
                minLength={6}
                autoComplete="new-password"
                value={editForm.password}
                onChange={(e) => setEditForm({ ...editForm, password: e.target.value })}
                placeholder="Leave blank to keep the current password"
              />
            </label>
            <button type="submit">Save changes</button>{' '}
            <button type="button" className="secondary" onClick={() => setEditingId(null)}>
              Cancel
            </button>
          </form>
        </div>
      )}

      <div className="card">
        <h2>Add staff member</h2>
        <form onSubmit={addStaff}>
          <label>
            Name
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </label>
          <label>
            Email
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </label>
          <label>
            Password
            <input
              type="password"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              minLength={6}
              autoComplete="new-password"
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
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
            >
              <option value="staff">Staff</option>
              <option value="owner">Owner</option>
            </select>
          </label>
          <button type="submit">Add staff member</button>
        </form>
      </div>
    </div>
  );
}
