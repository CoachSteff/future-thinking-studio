import { useEffect } from 'react';
import { getEdition } from './edition';
import { Sidebar } from './components/Sidebar';
import { decodeModel, SHARE_PARAM, STARTER_PARAM } from './lib/share';
import { BUILTIN_TEMPLATES } from './templates/starters';
import { localizeStarter } from './templates/translations';
import { useLocale } from './i18n';
import { Topbar } from './components/Topbar';
import { FrameStep } from './steps/FrameStep';
import { MapStep } from './steps/MapStep';
import { PresentStep } from './steps/PresentStep';
import { ScenariosStep } from './steps/ScenariosStep';
import { WindTunnelStep } from './steps/WindTunnelStep';
import { useStudio } from './store/useStudio';

export function App() {
  const step = useStudio((s) => s.step);
  const presenting = useStudio((s) => s.presenting);
  const screenId = useStudio((s) => s.screen);
  const Screen = screenId ? getEdition().screens?.find((x) => x.id === screenId)?.render : undefined;

  // A share link carries a model in ?m=, a starter link names a built-in model in ?starter=.
  // Load it once, then drop it from the address so a refresh keeps the participant's own work.
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const code = params.get(SHARE_PARAM);
    const starter = params.get(STARTER_PARAM);
    if (!code && !starter) return;
    params.delete(SHARE_PARAM);
    params.delete(STARTER_PARAM);
    const rest = params.toString();
    history.replaceState(null, '', `${location.pathname}${rest ? `?${rest}` : ''}${location.hash}`);
    const { loadModel } = useStudio.getState();
    if (code) void decodeModel(code).then((m) => m && loadModel(m));
    else {
      const m = BUILTIN_TEMPLATES.find((x) => x.meta.id === starter);
      if (m) loadModel(localizeStarter(m, useLocale.getState().locale));
    }
  }, []);

  // Canvas steps and the side-panel screens manage their own scrolling; the rest scroll as a page.
  const canvas = !Screen && step !== 'frame';
  return (
    <div className="flex h-dvh overflow-hidden bg-canvas text-fg">
      {!presenting && <Sidebar />}
      <div className="flex min-w-0 flex-1 flex-col">
        {!presenting && <Topbar />}
        <main className={`min-h-0 flex-1 ${canvas ? 'overflow-hidden' : 'overflow-y-auto'}`}>
          {Screen ? <Screen /> : step === 'frame' ? <FrameStep /> : step === 'map' ? <MapStep /> : step === 'futures' ? (
            <ScenariosStep />
          ) : step === 'stress' ? (
            <WindTunnelStep />
          ) : (
            <PresentStep />
          )}
        </main>
      </div>
    </div>
  );
}
