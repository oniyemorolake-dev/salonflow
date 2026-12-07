import { useState } from 'react';
import { BASE, isRemembered, setRemembered } from '../api';

export default function Settings({ onLogout }) {
  const [remember, setRemember] = useState(isRemembered);

  function toggle(e) {
    setRemember(e.target.checked);
    setRemembered(e.target.checked);
  }

  return (
    <div>
      <h1>Settings</h1>
      <div className="card">
        <h2>This device</h2>
        <label className="checkbox">
          <input type="checkbox" checked={remember} onChange={toggle} />
          Keep me signed in on this device (Remember me)
        </label>
        <p className="muted small">
          When off, you are signed out when you close this browser tab. Sessions last up to 12
          hours either way.
        </p>
        <button className="secondary" onClick={onLogout}>
          Sign out
        </button>
      </div>
      <div className="card">
        <h2>About</h2>
        <p className="muted small">
          SalonFlow prototype for Intshi Hair. Connected to the API at <code>{BASE}</code>.
        </p>
      </div>
    </div>
  );
}
