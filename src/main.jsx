import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Offline support is a bonus; the app works without it.
    });

    // Warm the other pages so they open instantly and get cached for offline use.
    const warm = () => {
      import('./pages/Studio');
      import('./pages/Passport');
      import('./pages/FormPhoto');
      import('./pages/IdCopy');
    };

    if ('requestIdleCallback' in window) {
      window.requestIdleCallback(warm, { timeout: 4000 });
    } else {
      setTimeout(warm, 2000);
    }
  });
}
