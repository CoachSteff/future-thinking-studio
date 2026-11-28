import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { type Edition, setEdition } from './edition';
import './index.css';

/**
 * Starts the studio with an edition. The edition is set before the app (and with it the model store) is
 * loaded, so a choice such as `persistLocally: false` already applies to the first read of saved work.
 */
export async function mount(edition: Edition, root: HTMLElement | null = document.getElementById('root')) {
  if (!root) throw new Error('#root missing in index.html');
  setEdition(edition);
  const { App } = await import('./App');
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
