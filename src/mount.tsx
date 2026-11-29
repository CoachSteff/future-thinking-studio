import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { type Edition, setEdition } from './edition';
import { startAutosave, useLibrary } from './store/useLibrary';
import { useStudio } from './store/useStudio';
import './index.css';

/**
 * Starts the studio with an edition. The model store may already exist (any import from the package creates
 * it), so saved work is only loaded here, after the edition is set: `persistLocally: false` then reads from the
 * tab's storage, and an address such as #/x-settings finds the edition's screen.
 */
export async function mount(edition: Edition, root: HTMLElement | null = document.getElementById('root')) {
  if (!root) throw new Error('#root missing in index.html');
  setEdition(edition);
  await useStudio.persist.rehydrate();
  await useLibrary.persist.rehydrate();
  useStudio.getState().syncAddress();
  startAutosave();
  const { App } = await import('./App');
  createRoot(root).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
