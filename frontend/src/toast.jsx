import { useEffect, useState } from 'react';

// toast('Saved') or toast('Something failed', 'error') from anywhere.
export function toast(message, type = 'success') {
  window.dispatchEvent(new CustomEvent('salonflow:toast', { detail: { message, type } }));
}

let nextId = 1;

export function Toaster() {
  const [items, setItems] = useState([]);

  useEffect(() => {
    function onToast(e) {
      const id = nextId++;
      setItems((list) => [...list, { id, ...e.detail }]);
      setTimeout(() => setItems((list) => list.filter((t) => t.id !== id)), 3500);
    }
    window.addEventListener('salonflow:toast', onToast);
    return () => window.removeEventListener('salonflow:toast', onToast);
  }, []);

  return (
    <div className="toaster" role="status" aria-live="polite">
      {items.map((t) => (
        <div key={t.id} className={`toast ${t.type}`}>
          <span className="toast-icon">{t.type === 'error' ? '!' : '✓'}</span>
          {t.message}
          <button
            className="toast-close"
            aria-label="Dismiss"
            onClick={() => setItems((list) => list.filter((x) => x.id !== t.id))}
          >
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
