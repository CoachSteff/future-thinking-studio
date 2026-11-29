import { linkDelay } from './stockflow';
import type { DetectedArchetype, DetectedLoop, ScenarioModel } from './types';

/**
 * Recognises system archetypes from the structure of the feedback loops (Senge, The Fifth Discipline).
 * Deterministic rules on loop type, shared variables and delays; a match is a hint to discuss, not proof.
 * Returns structure only: the interface names the archetype and asks the leverage question.
 */
export function detectArchetypes(model: ScenarioModel, all: DetectedLoop[]): DetectedArchetype[] {
  const results: DetectedArchetype[] = [];
  // A drain, a stock emptying straight away through an outflow that grows with the stock itself (churn,
  // finishing work), is how a stock behaves on its own, not a loop of an archetype. A brake that works with a
  // delay is a balancing loop in its own right.
  const isStock = (id: string) => model.factors.find((f) => f.id === id)?.kind === 'stock';
  const linkOf = (s: string, t: string) => model.links.find((l) => l.source === s && l.target === t);
  const isDrain = (l: DetectedLoop) => {
    if (l.type !== 'B' || l.factorIds.length !== 2) return false;
    const [a, b] = l.factorIds;
    const [stock, flow] = isStock(a) ? [a, b] : isStock(b) ? [b, a] : [null, null];
    if (stock === null) return false;
    const out = linkOf(stock, flow!);
    const back = linkOf(flow!, stock);
    return out?.polarity === 1 && back?.polarity === -1 && out.delay === 'instant' && back.delay === 'instant';
  };
  const loops = all.filter((l) => !isDrain(l));
  // Fast and slow by the total delay round the loop: a loop that takes at most one time unit acts at once.
  const delayOf = (l: DetectedLoop) =>
    l.linkIds.reduce((total, id) => {
      const link = model.links.find((x) => x.id === id);
      return total + (link ? linkDelay(link) : 0);
    }, 0);
  const fast = (l: DetectedLoop) => delayOf(l) <= 1;
  const slow = (l: DetectedLoop) => !fast(l);
  const shares = (a: DetectedLoop, b: DetectedLoop) => a.factorIds.some((id) => b.factorIds.includes(id));
  const union = (...ls: DetectedLoop[]) => Array.from(new Set(ls.flatMap((l) => l.factorIds)));
  // A loop explains one archetype at most; richer structures are matched first.
  const used = new Set<string>();
  const free = (l: DetectedLoop) => !used.has(l.key);
  const take = (...ls: DetectedLoop[]) => ls.forEach((l) => used.add(l.key));

  // Shifting the burden: a fast symptomatic and a delayed fundamental balancing loop act on the same symptom;
  // often a reinforcing side-effect loop runs through both and undermines the fundamental solution.
  const bLoops = loops.filter((l) => l.type === 'B');
  const stb = bLoops
    .filter((b) => fast(b))
    .flatMap((quick) => bLoops.filter((b) => slow(b) && shares(quick, b)).map((later) => [quick, later] as const))[0];
  if (stb) {
    const [fast, slow] = stb;
    const side = loops.find((l) => l.type === 'R' && shares(l, fast) && shares(l, slow));
    take(fast, slow, ...(side ? [side] : []));
    results.push({
      id: `stb-${fast.key}-${slow.key}`,
      type: 'shifting-the-burden',
      roles: { fast: fast.key, slow: slow.key, ...(side ? { side: side.key } : {}) },
      involvedFactorIds: union(fast, slow, ...(side ? [side] : [])),
    });
  }

  const rLoops = () => loops.filter((l) => l.type === 'R' && free(l));
  const bFree = () => loops.filter((l) => l.type === 'B' && free(l));

  // Limits to growth: a reinforcing growth loop meets a delayed balancing loop on a shared variable.
  const ltg = rLoops().flatMap((r) => bFree().filter((b) => slow(b) && shares(r, b)).map((b) => [r, b] as const))[0];
  if (ltg) {
    const [r, b] = ltg;
    take(r, b);
    results.push({ id: `ltg-${r.key}-${b.key}`, type: 'limits-to-growth', roles: { r: r.key, b: b.key }, involvedFactorIds: union(r, b) });
  }

  // Fixes that fail: a fast balancing fix shares a variable with a delayed reinforcing side effect.
  const ftf = bFree()
    .filter((b) => fast(b))
    .flatMap((b) => rLoops().filter((r) => slow(r) && shares(b, r)).map((r) => [b, r] as const))[0];
  if (ftf) {
    const [b, r] = ftf;
    take(b, r);
    results.push({ id: `ftf-${b.key}-${r.key}`, type: 'fixes-that-fail', roles: { b: b.key, r: r.key }, involvedFactorIds: union(b, r) });
  }

  // Balancing process with delay: when nothing richer matched, a delayed balancing loop on its own.
  if (results.length === 0) {
    const b = bFree().find((l) => slow(l));
    if (b) results.push({ id: `bwd-${b.key}`, type: 'balancing-with-delay', roles: { b: b.key }, involvedFactorIds: b.factorIds });
  }

  return results;
}
