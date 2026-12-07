const COLORS = ['#7b5ea7', '#c2185b', '#00897b', '#ef6c00', '#3949ab', '#6d4c41', '#2e7d32', '#ad1457'];

export function initials(name = '') {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?';
}

// Initials in a coloured circle; the colour is stable per name.
export default function Avatar({ name, size = 36, status }) {
  let hash = 0;
  for (const ch of name || '') hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return (
    <span
      className="avatar"
      style={{ width: size, height: size, fontSize: size * 0.4, background: COLORS[hash % COLORS.length] }}
      aria-hidden="true"
    >
      {initials(name)}
      {status && <span className={`avatar-dot ${status}`} />}
    </span>
  );
}
