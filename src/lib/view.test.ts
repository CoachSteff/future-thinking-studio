import { describe, expect, it, vi } from 'vitest';
import { BUILTIN_TEMPLATES } from '../templates/starters';

describe('what an assistant hears is on the screen', () => {
  it('names the selection, the scenarios, the wind tunnel ratings and the slide, per step', async () => {
    // These tests run without a browser; the store only needs the address and an event hook.
    vi.stubGlobal('window', { location: { hash: '' }, addEventListener: () => {} });
    const { useStudio } = await import('../store/useStudio');
    const { currentView, usePresentSlide } = await import('./view');
    const withMatrix = BUILTIN_TEMPLATES.find((m) => m.scenarioMatrix && m.scenarios.length > 1)!;
    useStudio.getState().loadModel(structuredClone(withMatrix));
    const st = useStudio.getState;
    const f = withMatrix.factors[0];
    const l = withMatrix.links[0];

    useStudio.setState({ step: 'map' });
    expect(currentView()).toEqual({ step: 'map' });
    st().select({ kind: 'factor', id: f.id });
    expect(currentView()).toEqual({ step: 'map', selected: { variable: f.label } });
    st().select({ kind: 'link', id: l.id });
    expect(currentView().selected).toEqual({
      link: {
        from: withMatrix.factors.find((x) => x.id === l.source)!.label,
        to: withMatrix.factors.find((x) => x.id === l.target)!.label,
        polarity: l.polarity === 1 ? '+' : '-',
      },
    });

    useStudio.setState({ step: 'futures', selection: null });
    const futures = currentView();
    expect(futures.scenarios).toEqual(['q1', 'q2', 'q3', 'q4'].map((q) => withMatrix.scenarioMatrix!.scenarios[q as 'q1'].name));

    useStudio.setState({ step: 'forces' });
    expect(currentView()).toEqual({ step: 'forces', forces: [] });
    const d = st().addForce({ name: 'Ageing', category: 'social', kind: 'predetermined', impact: 4 });
    st().placeForce(d);
    useStudio.setState({ step: 'forces', selection: null });
    expect(currentView()).toEqual({ step: 'forces', forces: [{ name: 'Ageing', sector: 'social', kind: 'predetermined', impact: 4, variable: 'Ageing' }] });

    useStudio.setState({ step: 'stress' });
    const tunnel = currentView().windTunnel as { strategy: string; verdict: string; ratings: Record<string, number> }[];
    expect(tunnel.map((s) => s.strategy)).toEqual(withMatrix.scenarios.map((s) => s.name));
    for (const s of tunnel) {
      expect(Object.keys(s.ratings)).toHaveLength(4);
      expect(['robust', 'fragile', 'not-robust']).toContain(s.verdict);
    }

    useStudio.setState({ step: 'present' });
    usePresentSlide.setState({ slide: { number: 2, of: 5, title: 'The delayed sales loop' } });
    expect(currentView()).toEqual({ step: 'present', slide: { number: 2, of: 5, title: 'The delayed sales loop' } });

    useStudio.setState({ step: 'projects' });
    expect(currentView()).toEqual({ step: 'projects' });
  });
});
