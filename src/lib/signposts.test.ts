import { describe, expect, it } from 'vitest';
import { normalizeModel, parseJson, tidyReferences } from '../engine/model';
import { MAX_SIGNPOSTS, type ScenarioModel, type Signpost } from '../engine/types';
import { BUILTIN_TEMPLATES } from '../templates/starters';
import { localizeStarter } from '../templates/translations';
import { decodeModel, encodeModel, modelFileText } from './share';

const agency = () => normalizeModel(localizeStarter(BUILTIN_TEMPLATES.find((t) => t.meta.id === 'agency-growth-burnout')!, 'en'))!;

/** The agency starter with signposts on two of its four scenarios. */
function withSignposts(): ScenarioModel {
  const base = agency();
  const m = base.scenarioMatrix!;
  const exo = m.x.factorId;
  const q1: Signpost[] = [
    { text: 'Client budgets rising above 70', factorId: exo, direction: 'above', threshold: 70 },
    { text: 'Two competitors close their studios' },
    { text: '', factorId: m.y.factorId, direction: 'below', threshold: 12.5 },
  ];
  return {
    ...base,
    scenarioMatrix: { ...m, scenarios: { ...m.scenarios, q1: { ...m.scenarios.q1, signposts: q1 }, q4: { ...m.scenarios.q4, signposts: [{ text: 'Rates fall' }] } } },
  };
}

describe('Signposts (B-116)', () => {
  it('survive a share code inside the scenario entries', async () => {
    const model = withSignposts();
    expect(await decodeModel(await encodeModel(model))).toEqual(model);
  });

  it('survive the exported model file and re-import', () => {
    const model = withSignposts();
    expect(normalizeModel(parseJson(modelFileText(model)))).toEqual(model);
  });

  it('survive a save in the browser, which stores the model as JSON and normalises it on load', () => {
    const model = withSignposts();
    expect(normalizeModel(JSON.parse(JSON.stringify(model)))).toEqual(model);
  });

  it('leave a scenario without signposts without the field', () => {
    for (const q of ['q1', 'q2', 'q3', 'q4'] as const) expect('signposts' in agency().scenarioMatrix!.scenarios[q]).toBe(false);
  });

  it('keep at most five per scenario, and a variable only with a direction and a number', () => {
    const model = withSignposts();
    const m = model.scenarioMatrix!;
    const many = Array.from({ length: 8 }, (_, i) => ({ text: `sign ${i}`, factorId: i === 0 ? m.x.factorId : undefined, threshold: i === 0 ? 'high' : undefined }));
    const read = normalizeModel({ ...model, scenarioMatrix: { ...m, scenarios: { ...m.scenarios, q2: { ...m.scenarios.q2, signposts: many } } } })!;
    const q2 = read.scenarioMatrix!.scenarios.q2.signposts!;
    expect(q2).toHaveLength(MAX_SIGNPOSTS);
    expect(q2[0]).toEqual({ text: 'sign 0' });
  });

  it('keep their text when the variable they watch is deleted', () => {
    const model = withSignposts();
    const gone = model.scenarioMatrix!.y.factorId;
    // The matrix itself goes with its axis variable, so watch a variable that is not an axis.
    const other = model.factors.find((f) => f.id !== gone && f.id !== model.scenarioMatrix!.x.factorId)!;
    const m = model.scenarioMatrix!;
    const watched = { ...model, scenarioMatrix: { ...m, scenarios: { ...m.scenarios, q2: { ...m.scenarios.q2, signposts: [{ text: 'Watch', factorId: other.id, direction: 'above' as const, threshold: 5 }] } } } };
    const tidy = tidyReferences({ ...watched, factors: watched.factors.filter((f) => f.id !== other.id) });
    expect(tidy.scenarioMatrix!.scenarios.q2.signposts).toEqual([{ text: 'Watch' }]);
    // Nothing dangling: the matrix stays the same object.
    expect(tidyReferences(watched).scenarioMatrix).toBe(watched.scenarioMatrix);
  });
});

describe('Signposts beside driving forces (B-116 with B-117)', () => {
  it('survive a share code and the model file together with forces', async () => {
    const model = normalizeModel({
      ...withSignposts(),
      forces: [{ id: 'f1', name: 'Remote work', category: 'social', kind: 'uncertainty', impact: 4 }],
    })!;
    expect(model.forces).toHaveLength(1);
    expect(await decodeModel(await encodeModel(model))).toEqual(model);
    expect(normalizeModel(parseJson(modelFileText(model)))).toEqual(model);
  });
});
