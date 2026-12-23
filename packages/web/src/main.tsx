import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app.js';
import { localHost } from './local-host.js';
import './styles.css';

const container = document.getElementById('root');

if (container === null) {
  throw new Error('The page has no #root element.');
}

createRoot(container).render(
  <StrictMode>
    <App host={localHost} />
  </StrictMode>,
);
