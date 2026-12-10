import { TriangleAlert, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getEdition, useCanStyleExports } from './edition';
import { setExportStylingCheck } from './lib/actions';
import { Sidebar } from './components/Sidebar';
import { decodeModel, SHARE_PARAM, STARTER_PARAM } from './lib/share';
import { BUILTIN_TEMPLATES } from './templates/starters';
import { localizeStarter } from './templates/translations';
import { useLocale, useT } from './i18n';
import { Topbar } from './components/Topbar';
import { useKeyboardHeight } from './lib/touch';
import { ForcesStep } from './steps/ForcesStep';
import { MapStep } from './steps/MapStep';
import { PresentStep } from './steps/PresentStep';
import { ProjectsStep } from './steps/ProjectsStep';
import { ScenariosStep } from './steps/ScenariosStep';
import { SettingsStep } from './steps/SettingsStep';
import { WindTunnelStep } from './steps/WindTunnelStep';
import { useStudio } from './store/useStudio';

export function App() {
  // Actions run outside React; they ask this whether the member may style exports.
  const canStyle = useCanStyleExports();
  useEffect(() => setExportStylingCheck(() => canStyle), [canStyle]);
  const step = useStudio((s) => s.step);
  const presenting = useStudio((s) => s.presenting);
  const screenId = useStudio((s) => s.screen);
  const Screen = screenId ? getEdition().screens?.find((x) => x.id === screenId)?.render : undefined;
  const { t } = useT();
  const [brokenLink, setBrokenLink] = useState(false);
  const keyboardHeight = useKeyboardHeight();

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
    // A link that cannot be read says so, instead of silently showing whatever model was open.
    if (code) void decodeModel(code).then((m) => (m ? loadModel(m) : setBrokenLink(true)));
    else {
      const locale = useLocale.getState().locale;
      const builtin = BUILTIN_TEMPLATES.find((x) => x.meta.id === starter);
      // An edition's own folders of models open by the same short link.
      const m = builtin
        ? localizeStarter(builtin, locale)
        : getEdition()
            .starterFolders?.flatMap((f) => f.models(locale))
            .find((x) => x.meta.id === starter);
      if (m) loadModel(m);
      else setBrokenLink(true);
    }
  }, []);

  // Canvas steps and the side-panel screens manage their own scrolling; the rest scroll as a page.
  const canvas = !Screen && step !== 'projects' && step !== 'settings';
  const Aside = getEdition().Aside;
  const Step = { projects: ProjectsStep, forces: ForcesStep, map: MapStep, futures: ScenariosStep, stress: WindTunnelStep, present: PresentStep, settings: SettingsStep }[step];
  return (
    <div className="flex h-dvh overflow-hidden bg-canvas text-fg" style={keyboardHeight ? { height: keyboardHeight } : undefined}>
      {!presenting && <Sidebar />}
      <div className="flex min-w-0 flex-1 flex-col">
        {!presenting && <Topbar />}
        {brokenLink && (
          <div role="alert" className="flex items-start gap-2 border-b border-line bg-card px-4 py-2.5 text-sm text-fg">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warn" aria-hidden />
            <p className="m-0 flex-1">{t('shell.link.broken')}</p>
            <button
              type="button"
              onClick={() => setBrokenLink(false)}
              aria-label={t('shell.link.close')}
              className="rounded-md p-0.5 text-fg-soft hover:bg-canvas-alt hover:text-fg"
            >
              <X className="size-4" aria-hidden />
            </button>
          </div>
        )}
        <div className="relative flex min-h-0 flex-1">
          <main className={`min-w-0 flex-1 ${canvas ? 'overflow-hidden' : 'overflow-y-auto'}`}>
            {Screen ? <Screen /> : <Step />}
          </main>
          {Aside && !presenting && <Aside />}
        </div>
      </div>
    </div>
  );
}
