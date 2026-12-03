import { linkDelay } from './stockflow';
import { signOf, type ArchetypeRole, type ArchetypeType, type CausalLink, type DetectedArchetype, type DetectedLoop, type ScenarioModel } from './types';

/**
 * Recognises the ten system archetypes (Senge, The Fifth Discipline; Kim, Systems Archetypes I) from the
 * structure of the feedback loops: loop type, shared variables, polarities, delays, the symmetry of two actors
 * and a shared resource. Never from names or ids. A match is a hint to discuss, not proof. A loop explains one
 * archetype at most, and the richer structures are matched first. Returns structure only: the interface names
 * the archetype and asks the leverage question.
 */
export function detectArchetypes(model: ScenarioModel, all: DetectedLoop[]): DetectedArchetype[] {
  const results: DetectedArchetype[] = [];
  const linkById = new Map(model.links.map((l) => [l.id, l]));
  const isStock = (id: string) => model.factors.find((f) => f.id === id)?.kind === 'stock';
  const linksOf = (l: DetectedLoop) => l.linkIds.flatMap((id) => linkById.get(id) ?? []);
  const linkInto = (l: DetectedLoop, v: string) => linksOf(l).find((x) => x.target === v);
  const linkOutOf = (l: DetectedLoop, v: string) => linksOf(l).find((x) => x.source === v);
  const negatives = (l: DetectedLoop) => linksOf(l).filter((x) => signOf(x) === -1).length;

  // A drain: a stock and an auxiliary that act on each other at once, where the auxiliary works only on that stock
  // (every loop through it goes on into the stock). It is the stock's own outflow (churn, finishing work), or an
  // inflow that shrinks as the stock grows (forgetting inside a learning rate). Either way it describes how the
  // stock behaves on its own, not a loop of an archetype.
  const isDrain = (l: DetectedLoop) => {
    if (l.type !== 'B' || l.factorIds.length !== 2) return false;
    const [a, b] = l.factorIds;
    if (isStock(a) === isStock(b)) return false;
    const [stock, aux] = isStock(a) ? [a, b] : [b, a];
    if (linksOf(l).some((x) => linkDelay(x) > 0)) return false;
    return all.every((other) => !other.factorIds.includes(aux) || linkOutOf(other, aux)?.target === stock);
  };
  const pool = all.filter((l) => !isDrain(l));

  // Fast and slow by the total delay round the loop: a loop that takes at most one time unit acts at once.
  const delayOf = (l: DetectedLoop) => linksOf(l).reduce((total, x: CausalLink) => total + linkDelay(x), 0);
  const fast = (l: DetectedLoop) => delayOf(l) <= 1;
  const slow = (l: DetectedLoop) => !fast(l);
  const shared = (a: DetectedLoop, b: DetectedLoop) => a.factorIds.filter((id) => b.factorIds.includes(id));
  const shares = (a: DetectedLoop, b: DetectedLoop) => shared(a, b).length > 0;
  const contains = (outer: DetectedLoop, ...inner: DetectedLoop[]) => inner.every((l) => l.factorIds.every((id) => outer.factorIds.includes(id)));
  const longestFirst = (ls: DetectedLoop[]) => [...ls].sort((a, b) => delayOf(b) - delayOf(a));
  const pairs = <T>(xs: T[]) => xs.flatMap((x, i) => xs.slice(i + 1).map((y) => [x, y] as const));

  const used = new Set<string>();
  const free = (from: DetectedLoop[], type: 'R' | 'B') => from.filter((l) => l.type === type && !used.has(l.key));
  const found = (type: ArchetypeType, roles: Partial<Record<ArchetypeRole, DetectedLoop | undefined>>, extra: DetectedLoop[] = []) => {
    const loops = [...Object.values(roles).filter((l): l is DetectedLoop => !!l), ...extra];
    loops.forEach((l) => used.add(l.key));
    results.push({
      id: `${type}-${loops.map((l) => l.key).join('-')}`,
      type,
      roles: Object.fromEntries(Object.entries(roles).flatMap(([role, l]) => (l ? [[role, l.key]] : []))),
      involvedFactorIds: Array.from(new Set(loops.flatMap((l) => l.factorIds))),
    });
  };

  // Accidental adversaries: each partner has a balancing loop of its own fix; one reinforcing loop runs through both
  // fixes (each fix harms the other partner), and a second reinforcing loop, the partnership, links the partners
  // through other variables. Two actors' fixes often look like drains, so this rule sees every loop.
  for (const [fixA, fixB] of pairs(free(all, 'B'))) {
    if (shares(fixA, fixB)) continue;
    const hostility = free(all, 'R').find((r) => contains(r, fixA, fixB));
    if (!hostility) continue;
    // The partnership runs through variables of its own; of several candidates, the one that overlaps the fixes least.
    const overlap = (r: DetectedLoop) => shared(r, fixA).length + shared(r, fixB).length;
    const partnership = free(all, 'R')
      .filter((r) => r !== hostility && shares(r, fixA) && shares(r, fixB) && overlap(r) < r.factorIds.length)
      .sort((a, b) => overlap(a) - overlap(b))[0];
    if (!partnership) continue;
    found('accidental-adversaries', { partnership, fixA, fixB, hostility });
    break;
  }

  // Tragedy of the commons: two or more actors, each with its own reinforcing growth loop, each drawing on one shared
  // resource through a balancing loop. The balancing loops meet in that resource; the growth loops do not touch it
  // or each other.
  for (const resource of model.factors.map((f) => f.id)) {
    const chosen: Array<{ r: DetectedLoop; b: DetectedLoop }> = [];
    for (const b of free(pool, 'B').filter((l) => l.factorIds.includes(resource))) {
      const r = free(pool, 'R').find(
        (r) =>
          !r.factorIds.includes(resource) &&
          shares(r, b) &&
          chosen.every((c) => !shares(c.r, r) && !shares(c.r, b) && !shares(r, c.b)),
      );
      if (r) chosen.push({ r, b });
    }
    if (chosen.length < 2) continue;
    found(
      'tragedy-of-the-commons',
      { growthA: chosen[0].r, depleteA: chosen[0].b, growthB: chosen[1].r, depleteB: chosen[1].b },
      chosen.slice(2).flatMap((c) => [c.r, c.b]),
    );
    break;
  }

  // Growth and underinvestment: limits to growth, where the limit could be lifted by a delayed balancing loop that
  // invests in capacity. That loop shares the limit's performance variable but not the growth loop. Often a further
  // loop lets the performance standard, and so the investment, drift with the performance achieved.
  growth: for (const r of free(pool, 'R')) {
    for (const b of free(pool, 'B').filter((b) => shares(r, b))) {
      const invest = longestFirst(free(pool, 'B').filter((x) => x !== b && slow(x) && !shares(x, r) && shares(x, b)))[0];
      if (!invest) continue;
      const standard = pool.find(
        (x) => !used.has(x.key) && ![r, b, invest].includes(x) && shares(x, invest) && x.factorIds.some((id) => ![r, b, invest].some((l) => l.factorIds.includes(id))),
      );
      found('growth-and-underinvestment', { r, b, invest, standard });
      break growth;
    }
  }

  // Escalation: two actors, each with the same balancing loop (act until you feel safe again), where what one does
  // is the other's threat. Either one reinforcing loop runs through both balancing loops, or the two balancing loops
  // meet in one variable that is not a stock (A relative to B) and pushes them in opposite directions, the
  // figure-eight of Senge. Each actor's balancing loop often looks like a drain, so the first form sees every loop.
  escalation: for (const [partyA, partyB] of pairs(free(all, 'B'))) {
    if (partyA.factorIds.length !== partyB.factorIds.length) continue;
    const common = shared(partyA, partyB);
    if (common.length === 0 && negatives(partyA) === negatives(partyB)) {
      const spiral = free(all, 'R').find((r) => contains(r, partyA, partyB));
      if (spiral) {
        found('escalation', { partyA, partyB, spiral });
        break escalation;
      }
    }
    if (common.length === 1 && meet(partyA, partyB, common[0], 'both') && pool.includes(partyA) && pool.includes(partyB)) {
      found('escalation', { partyA, partyB });
      break escalation;
    }
  }

  // Success to the successful: two reinforcing loops meet in one auxiliary, the allocation, that favours one at the
  // expense of the other: it pushes them in opposite directions and they push it in opposite directions.
  for (const [partyA, partyB] of pairs(free(pool, 'R'))) {
    const common = shared(partyA, partyB);
    if (common.length === 1 && meet(partyA, partyB, common[0], 'both')) {
      found('success-to-the-successful', { partyA, partyB });
      break;
    }
  }

  // Eroding goals: two balancing loops meet in one auxiliary, the gap, one entering it in the same direction (the
  // goal) and one in the opposite direction (the state). The goal loop is the faster one: lowering the goal works
  // at once, correcting the state takes time. Senge calls it a special case of shifting the burden.
  for (const [x, y] of pairs(free(pool, 'B'))) {
    const common = shared(x, y);
    if (common.length !== 1 || !meet(x, y, common[0], 'in')) continue;
    const plus = (l: DetectedLoop) => (linkInto(l, common[0]) ? signOf(linkInto(l, common[0])!) === 1 : false);
    const goalFirst = delayOf(x) !== delayOf(y) ? delayOf(x) < delayOf(y) : plus(x);
    const [goal, correction] = goalFirst ? [x, y] : [y, x];
    found('eroding-goals', { goal, correction });
    break;
  }

  // Shifting the burden: a fast symptomatic and a delayed fundamental balancing loop act on the same symptom; often a
  // reinforcing side-effect loop runs through both, ideally through the quick fix itself.
  stb: for (const quick of free(pool, 'B').filter(fast)) {
    for (const fundamental of longestFirst(free(pool, 'B').filter((b) => slow(b) && shares(quick, b)))) {
      const sides = free(pool, 'R').filter((r) => shares(r, quick) && shares(r, fundamental));
      const throughFix = sides.find((r) => r.factorIds.some((id) => quick.factorIds.includes(id) && !fundamental.factorIds.includes(id)));
      found('shifting-the-burden', { fast: quick, slow: fundamental, side: throughFix ?? sides[0] });
      break stb;
    }
  }

  // Limits to growth: a reinforcing growth loop meets a delayed balancing loop on a shared variable.
  ltg: for (const r of free(pool, 'R')) {
    for (const b of free(pool, 'B').filter((b) => slow(b) && shares(r, b))) {
      found('limits-to-growth', { r, b });
      break ltg;
    }
  }

  // Fixes that fail: a fast balancing fix and a delayed reinforcing side effect that runs through the fix itself
  // (a variable of the fix that is not a stock, so not just the symptom). The longest delay is the likeliest.
  ftf: for (const b of free(pool, 'B').filter(fast)) {
    const fixVars = b.factorIds.filter((id) => !isStock(id));
    const through = (r: DetectedLoop) => (fixVars.length > 0 ? r.factorIds.some((id) => fixVars.includes(id)) : shares(r, b));
    const r = longestFirst(free(pool, 'R').filter((r) => slow(r) && through(r)))[0];
    if (r) {
      found('fixes-that-fail', { b, r });
      break ftf;
    }
  }

  // Balancing process with delay: when nothing richer matched, a delayed balancing loop on its own.
  if (results.length === 0) {
    const b = free(pool, 'B').find(slow);
    if (b) found('balancing-with-delay', { b });
  }

  return results;

  /**
   * Whether loops x and y meet in v, an auxiliary, in opposite directions: the links into v ('in'), or both the
   * links into and out of v ('both'), have opposite polarity. Two loops that meet in a stock are its inflow and
   * outflow, not two parties or a goal and a state.
   */
  function meet(x: DetectedLoop, y: DetectedLoop, v: string, which: 'in' | 'both') {
    if (isStock(v)) return false;
    const differ = (a?: CausalLink, b?: CausalLink) => !!a && !!b && signOf(a) !== signOf(b);
    const inOpp = differ(linkInto(x, v), linkInto(y, v));
    return which === 'in' ? inOpp : inOpp && differ(linkOutOf(x, v), linkOutOf(y, v));
  }
}
