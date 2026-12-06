import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { Shell } from './app/Shell.tsx';
import './styles/app.css';

const root = document.getElementById('root')!;
createRoot(root).render(
  <StrictMode>
    <Shell />
  </StrictMode>,
);


if ('serviceWorker' in navigator && location.protocol !== 'file:' && !location.hostname.includes('localhost-dev')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {
      /* çevrimdışı önbellek isteğe bağlıdır */
    });
  });
}
