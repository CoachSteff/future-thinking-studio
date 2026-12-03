import { signOf, type CausalLink, type DetectedLoop, type ScenarioModel } from './types';

function canonicalCycleKey(factorIds: string[]): string {
  if (factorIds.length === 0) return '';
  let minIdx = 0;
  for (let i = 1; i < factorIds.length; i++) {
    if (factorIds[i] < factorIds[minIdx]) minIdx = i;
  }
  const rotated = [...factorIds.slice(minIdx), ...factorIds.slice(0, minIdx)];
  return rotated.join('>');
}

/**
 * Enumerates elementary feedback loops (up to length 7, max 24 loops)
 * and classifies each as Reinforcing (R, an even number of opposite links) or Balancing (B, an odd number).
 */
export function detectLoops(model: ScenarioModel): DetectedLoop[] {
  const factorById = new Map(model.factors.map((f) => [f.id, f]));
  const adj = new Map<string, CausalLink[]>();
  for (const link of model.links) {
    if (!factorById.has(link.source) || !factorById.has(link.target)) continue;
    const list = adj.get(link.source) ?? [];
    list.push(link);
    adj.set(link.source, list);
  }

  const seen = new Set<string>();
  const rawCycles: Array<{ factorIds: string[]; linkIds: string[]; links: CausalLink[] }> = [];
  const MAX_LEN = 7;
  const MAX_LOOPS = 24;

  // Every cycle is found once, from its smallest variable id: the search from a start never enters smaller ids.
  // The cap is applied after sorting, so short core loops are never crowded out by long ones found first.
  const SEARCH_CAP = 2000;
  for (const startFactor of model.factors) {
    const startId = startFactor.id;
    const stackFactors: string[] = [startId];
    const stackLinks: CausalLink[] = [];
    const visited = new Set<string>([startId]);

    const dfs = (current: string) => {
      if (rawCycles.length >= SEARCH_CAP) return;
      const edges = adj.get(current) ?? [];
      for (const edge of edges) {
        if (edge.target === startId && stackFactors.length >= 2) {
          const cycleFactors = [...stackFactors];
          const key = canonicalCycleKey(cycleFactors);
          if (!seen.has(key)) {
            seen.add(key);
            rawCycles.push({
              factorIds: cycleFactors,
              linkIds: [...stackLinks.map((l) => l.id), edge.id],
              links: [...stackLinks, edge],
            });
          }
        } else if (edge.target > startId && !visited.has(edge.target) && stackFactors.length < MAX_LEN) {
          visited.add(edge.target);
          stackFactors.push(edge.target);
          stackLinks.push(edge);
          dfs(edge.target);
          stackLinks.pop();
          stackFactors.pop();
          visited.delete(edge.target);
        }
      }
    };

    dfs(startId);
  }

  // Sort shorter, cleaner loops first
  rawCycles.sort((a, b) => a.factorIds.length - b.factorIds.length);

  let rCount = 0;
  let bCount = 0;

  return rawCycles.slice(0, MAX_LOOPS).map((cycle) => {
    const polarityProduct = cycle.links.reduce((acc, l) => acc * signOf(l), 1);
    const type: 'R' | 'B' = polarityProduct > 0 ? 'R' : 'B';
    const code = type === 'R' ? `R${++rCount}` : `B${++bCount}`;
    const key = canonicalCycleKey(cycle.factorIds);
    const hasDelay = cycle.links.some((l) => l.delay !== 'instant');

    return {
      key,
      code,
      type,
      label: model.loopLabels[key] || undefined,
      factorIds: cycle.factorIds,
      linkIds: cycle.linkIds,
      hasDelay,
    };
  });
}
