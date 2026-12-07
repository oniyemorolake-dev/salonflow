import { useEffect, useState } from 'react';
import { toast } from '../toast';
import { downloadCSV } from '../download';
import { api, fmtDate } from '../api';

const EMPTY_FORM = { name: '', phone: '', hair_type: '', allergies: '', preferences: '' };

export default function Clients() {
  const [clients, setClients] = useState([]);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState(null);
  const [visits, setVisits] = useState([]);
  const [loyalty, setLoyalty] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [visitForm, setVisitForm] = useState({ services: '', notes: '' });
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [pointsInput, setPointsInput] = useState('');
  const [error, setError] = useState('');

  function loadList(q) {
    api('/api/clients' + (q ? `?q=${encodeURIComponent(q)}` : ''))
      .then(setClients)
      .catch((e) => setError(e.message));
  }

  useEffect(() => {
    loadList('');
  }, []);

  function search(e) {
    e.preventDefault();
    loadList(query);
  }

  async function select(client) {
    setSelected(client);
    setEditing(false);
    setError('');
    try {
      const [v, l] = await Promise.all([
        api(`/api/clients/${client.id}/visits`),
        api(`/api/clients/${client.id}/loyalty`),
      ]);
      setVisits(v);
      setLoyalty(l);
      setPointsInput(String(l.points));
    } catch (e) {
      setError(e.message);
    }
  }

  async function addClient(e) {
    e.preventDefault();
    setError('');
    try {
      const created = await api('/api/clients', { method: 'POST', body: form });
      setForm(EMPTY_FORM);
      toast(`Client ${created.name} added.`);
      loadList(query);
    } catch (err) {
      setError(err.message);
    }
  }

  function startEdit() {
    setEditForm({
      name: selected.name || '',
      phone: selected.phone || '',
      hair_type: selected.hair_type || '',
      allergies: selected.allergies || '',
      preferences: selected.preferences || '',
    });
    setEditing(true);
  }

  async function saveEdit(e) {
    e.preventDefault();
    setError('');
    try {
      const updated = await api(`/api/clients/${selected.id}`, { method: 'PUT', body: editForm });
      setSelected(updated);
      setEditing(false);
      toast('Client details updated.');
      loadList(query);
    } catch (err) {
      setError(err.message);
    }
  }

  async function savePoints(e) {
    e.preventDefault();
    setError('');
    try {
      const l = await api(`/api/clients/${selected.id}/loyalty`, {
        method: 'PUT',
        body: { points: Number(pointsInput) },
      });
      setLoyalty(l);
      toast('Loyalty points updated.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function addVisit(e) {
    e.preventDefault();
    setError('');
    try {
      const v = await api(`/api/clients/${selected.id}/visits`, { method: 'POST', body: visitForm });
      setVisitForm({ services: '', notes: '' });
      toast(`Visit saved. ${selected.name} earned ${v.points_earned ?? 10} loyalty points.`);
      select(selected);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div>
      <h1>Clients</h1>
      {error && <p className="error">{error}</p>}

      <div className="card">
        <form onSubmit={search}>
          <label>
            Search by name or phone
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="e.g. Amara"
            />
          </label>
          <button type="submit">Search</button>{' '}
          <button
            type="button"
            className="secondary"
            onClick={() => {
              setQuery('');
              loadList('');
            }}
          >
            Show all
          </button>
        </form>
      </div>

      <div className="card">
        <div className="spread">
          <h2>All clients ({clients.length})</h2>
          <button
            className="secondary small"
            onClick={() =>
              downloadCSV(
                'salonflow-clients.csv',
                [
                  ['Name', (c) => c.name],
                  ['Phone', (c) => c.phone || ''],
                  ['Hair type', (c) => c.hair_type || ''],
                  ['Allergies', (c) => c.allergies || ''],
                  ['Preferences', (c) => c.preferences || ''],
                ],
                clients
              )
            }
          >
            ⬇ Download CSV
          </button>
        </div>
        {clients.length === 0 ? (
          <p className="muted">No clients found.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Phone</th>
                <th>Hair type</th>
              </tr>
            </thead>
            <tbody>
              {clients.map((c) => (
                <tr
                  key={c.id}
                  className="clickable"
                  onClick={() => select(c)}
                  style={selected && selected.id === c.id ? { background: '#ede7f6' } : {}}
                >
                  <td>{c.name}</td>
                  <td>{c.phone || '—'}</td>
                  <td>{c.hair_type || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="muted">Tap a client to see their visits and loyalty.</p>
      </div>

      {selected && (
        <div className="card">
          <div className="spread">
            <h2>{selected.name}</h2>
            {!editing && (
              <button className="secondary small" onClick={startEdit}>
                Edit details
              </button>
            )}
          </div>
          {editing ? (
            <form onSubmit={saveEdit}>
              {[
                ['name', 'Name'],
                ['phone', 'Phone'],
                ['hair_type', 'Hair type'],
                ['allergies', 'Allergies'],
                ['preferences', 'Preferences'],
              ].map(([key, label]) => (
                <label key={key}>
                  {label}
                  <input
                    value={editForm[key]}
                    onChange={(e) => setEditForm({ ...editForm, [key]: e.target.value })}
                    required={key === 'name'}
                  />
                </label>
              ))}
              <button type="submit">Save changes</button>{' '}
              <button type="button" className="secondary" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </form>
          ) : (
            <dl className="details">
              <dt>Phone</dt>
              <dd>{selected.phone || '—'}</dd>
              <dt>Hair type</dt>
              <dd>{selected.hair_type || '—'}</dd>
              <dt>Allergies</dt>
              <dd>{selected.allergies || '—'}</dd>
              <dt>Preferences</dt>
              <dd>{selected.preferences || '—'}</dd>
            </dl>
          )}
          {loyalty && (
            <div className="loyalty">
              <div>
                <div className="muted small">Loyalty points</div>
                <div className="big">{loyalty.points}</div>
              </div>
              <div>
                <div className="muted small">Visits</div>
                <div className="big">{loyalty.visit_count}</div>
              </div>
              <form onSubmit={savePoints} className="inline-form">
                <label>
                  Adjust points
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={pointsInput}
                    onChange={(e) => setPointsInput(e.target.value)}
                  />
                </label>
                <button type="submit" className="secondary small">
                  Save
                </button>
              </form>
            </div>
          )}
          <h3>Visit history</h3>
          {visits.length === 0 ? (
            <p className="muted">No visits recorded yet.</p>
          ) : (
            <ul className="list">
              {visits.map((v) => (
                <li key={v.id}>
                  <strong>{fmtDate(v.date)}</strong> — {v.services || 'No service noted'}
                  {v.notes ? ` · ${v.notes}` : ''} <span className="muted">({v.staff_name})</span>
                </li>
              ))}
            </ul>
          )}
          <h3>Add a visit</h3>
          <form onSubmit={addVisit}>
            <label>
              Services
              <input
                value={visitForm.services}
                onChange={(e) => setVisitForm({ ...visitForm, services: e.target.value })}
                placeholder="e.g. Knotless braids"
                required
              />
            </label>
            <label>
              Stylist notes
              <input
                value={visitForm.notes}
                onChange={(e) => setVisitForm({ ...visitForm, notes: e.target.value })}
                placeholder="e.g. Medium length, client loved it"
              />
            </label>
            <button type="submit">Save visit</button>
          </form>
        </div>
      )}

      <div className="card">
        <h2>Add a new client</h2>
        <form onSubmit={addClient}>
          <label>
            Name
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              required
            />
          </label>
          <label>
            Phone
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
            />
          </label>
          <label>
            Hair type
            <input
              value={form.hair_type}
              onChange={(e) => setForm({ ...form, hair_type: e.target.value })}
              placeholder="e.g. 4C coils"
            />
          </label>
          <label>
            Allergies
            <input
              value={form.allergies}
              onChange={(e) => setForm({ ...form, allergies: e.target.value })}
              placeholder="e.g. Sensitive scalp"
            />
          </label>
          <label>
            Preferences
            <input
              value={form.preferences}
              onChange={(e) => setForm({ ...form, preferences: e.target.value })}
              placeholder="e.g. Prefers Saturday mornings"
            />
          </label>
          <button type="submit">Add client</button>
        </form>
      </div>
    </div>
  );
}
