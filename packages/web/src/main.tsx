import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './ui/values.css';
import './app/styles.css';
import { App } from './app/app.js';
import { localHost } from './host/local-host.js';

const container = document.getElementById('root');

if (container === null) {
  throw new Error('The page has no #root element.');
}

createRoot(container).render(
  <StrictMode>
    <App host={localHost} />
  </StrictMode>,
);
