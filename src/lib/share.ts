import { normalizeModel, parseJson } from '../engine/model';
import { withoutSeries } from '../engine/series';
import { type CriticalUncertainty, type MatrixScenario, QUADRANTS, type ScenarioModel } from '../engine/types';

/** Share links carry the whole model in the address, compressed. Nothing is sent to a server. */
export const SHARE_PARAM = 'm';
/** A short link to a built-in starter model: ?starter=<id>. */
export const STARTER_PARAM = 'starter';

const toBase64Url = (bytes: Uint8Array) => {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};

const fromBase64Url = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(bin, (c) => c.charCodeAt(0));
};

/** A model unpacked from a link is never larger than this; a tiny code cannot expand into gigabytes. */
const MAX_MODEL_BYTES = 2_000_000;

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream, limit = Infinity): Promise<Uint8Array> {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      void reader.cancel();
      throw new Error('Model too large');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.byteLength;
  }
  return out;
}

/**
 * A share code holds the model packed into arrays instead of the model file's own shape: the same content in
 * fewer characters, so that a full link still fits in a QR code. The first element is the format, so that a future
 * change can add a format and keep reading this one. Codes made by v0.8.0 and earlier carry the model file as it
 * is; `decodeModel` reads both.
 */
const PACKED = 1;

type Loose = Record<string, unknown>;
const isObj = (v: unknown): v is Loose => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
/** Map positions in whole pixels, bends to a hundredth of the arrow's length: no visible change. */
const px = (v: number) => Math.round(v);
const bend = (v: number) => Math.round(v * 100) / 100;
/** The optional fields of an object, by their own names; nothing when there are none. */
const rest = (o: Loose) => (Object.keys(o).length > 0 ? [o] : []);

/** A scenario as [name, narrative], with its signposts (B-116) as a third element only when it has any. */
const quadrant = ({ name, narrative, signposts }: MatrixScenario) => [
  name, narrative,
  ...(signposts?.length
    ? [signposts.map((s) => (s.factorId === undefined ? [s.text] : [s.text, s.factorId, s.direction === 'below' ? -1 : 1, s.threshold]))]
    : []),
];

function pack(model: ScenarioModel): unknown[] {
  const { engine: _engine, ...meta } = model.meta;
  const m = model.scenarioMatrix;
  const axis = (a: CriticalUncertainty) => [a.factorId, a.lowLabel, a.highLabel, a.low, a.high];
  const packed: unknown[] = [
    PACKED,
    meta,
    model.factors.map(({ id, label, role, tint, initial, inertia, position, pinnedToChart, ...more }) => [
      id, label, role === 'dynamic' ? 0 : role, tint === 'none' ? 0 : tint, initial, inertia, px(position.x), px(position.y), pinnedToChart ? 1 : 0, ...rest(more),
    ]),
    model.links.map(({ id, source, target, polarity, strength, delay, curvature, ...more }, i) => [
      id === `l${i + 1}` ? 0 : id, source, target, polarity, strength === 'normal' ? 0 : strength, delay === 'instant' ? 0 : delay, bend(curvature),
      ...rest(more.skew === undefined ? more : { ...more, skew: bend(more.skew) }),
    ]),
    model.loopLabels,
    model.scenarios.map((s) => [
      s.id, s.name, s.colorIndex, Object.fromEntries(Object.entries(s.overrides).map(([id, o]) => [id, o.initial])),
      ...(s.description === undefined ? [] : [s.description]),
    ]),
    m ? [axis(m.x), axis(m.y), QUADRANTS.map((q) => quadrant(m.scenarios[q]))] : 0,
    model.walkthrough.map((w) => [w.id, w.title, w.note, w.visibleFactorIds]),
  ];
  const notes = model.notes?.length ? model.notes.map((n) => [n.id, n.text, px(n.position.x), px(n.position.y), px(n.width), ...(n.tint ? [n.tint] : [])]) : 0;
  // Driving forces (B-117) take slot 9, after the notes, which are then written as 0 when there are none. Without
  // forces both slots stay out, so a code made before them is unchanged. An unplaced force's own colour (B-143)
  // comes last, after a 0 where the variable would be.
  if (model.forces?.length)
    return [...packed, notes, model.forces.map((f) => [f.id, f.name, f.category, f.kind === 'uncertainty' ? 1 : 0, f.impact, ...(f.factorId ? [f.factorId] : f.tint ? [0, f.tint] : [])])];
  return notes ? [...packed, notes] : packed;
}

/**
 * Back to the model file's shape; normalizeModel checks every field after this, so nothing here is trusted. A 0
 * where a word belongs is a default left out (role, tint, strength, delay), which normalizeModel fills in.
 */
function unpack(p: unknown[]): unknown {
  const [, meta, factors, links, loopLabels, scenarios, m, walkthrough, notes, forces] = p;
  const tuples = (v: unknown) => list(v).map((t) => (Array.isArray(t) ? t : []));
  const more = (v: unknown) => (isObj(v) ? v : {});
  const axis = (a: unknown) => {
    const [factorId, lowLabel, highLabel, low, high] = list(a);
    return { factorId, lowLabel, highLabel, low, high };
  };
  const matrix = list(m);
  const quadrants = list(matrix[2]);
  return {
    schemaVersion: '2.0.0',
    meta,
    factors: tuples(factors).map(([id, label, role, tint, initial, inertia, x, y, pinned, extra]) => ({
      ...more(extra), id, label, role, tint, initial, inertia, position: { x, y }, pinnedToChart: pinned === 1,
    })),
    links: tuples(links).map(([id, source, target, polarity, strength, delay, curvature, extra], i) => ({
      ...more(extra), id: id === 0 ? `l${i + 1}` : id, source, target, polarity, strength, delay, curvature,
    })),
    loopLabels,
    scenarios: tuples(scenarios).map(([id, name, colorIndex, overrides, description]) => ({
      id, name, colorIndex, description,
      overrides: Object.fromEntries(Object.entries(more(overrides)).map(([fid, initial]) => [fid, { initial }])),
    })),
    scenarioMatrix: matrix.length
      ? {
          x: axis(matrix[0]),
          y: axis(matrix[1]),
          scenarios: Object.fromEntries(QUADRANTS.map((q, i) => {
            const [name, narrative, signposts] = list(quadrants[i]);
            return [q, {
              name, narrative,
              signposts: tuples(signposts).map(([text, factorId, direction, threshold]) => ({ text, factorId, direction: direction === -1 ? 'below' : 'above', threshold })),
            }];
          })),
        }
      : undefined,
    walkthrough: tuples(walkthrough).map(([id, title, note, visibleFactorIds]) => ({ id, title, note, visibleFactorIds })),
    notes: tuples(notes).map(([id, text, x, y, width, tint]) => ({ id, text, position: { x, y }, width, tint })),
    forces: tuples(forces).map(([id, name, category, kind, impact, factorId, tint]) => ({
      id, name, category, kind: kind === 1 ? 'uncertainty' : 'predetermined', impact, factorId, tint,
    })),
  };
}

/** The model as a short code: packed, as JSON, deflated, base64url. Uploaded data series stay behind (B-048). */
export async function encodeModel(model: ScenarioModel): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(pack(withoutSeries(model))));
  return toBase64Url(await pipe(json, new CompressionStream('deflate-raw')));
}

/** Back from a code to a model; null for anything that is not a valid model. */
export async function decodeModel(code: string): Promise<ScenarioModel | null> {
  try {
    const json = new TextDecoder().decode(await pipe(fromBase64Url(code), new DecompressionStream('deflate-raw'), MAX_MODEL_BYTES));
    const raw = parseJson(json);
    if (Array.isArray(raw)) return raw[0] === PACKED ? normalizeModel(unpack(raw)) : null;
    return normalizeModel(raw);
  } catch {
    return null;
  }
}

/** The address to share: opens the model on its Framing step. */
export function shareUrl(code: string): string {
  return `${location.origin}${location.pathname}?${SHARE_PARAM}=${code}#/frame`;
}

/** A short address that opens a built-in starter model; small enough for a QR code on a projector. */
export function starterUrl(id: string): string {
  return `${location.origin}${location.pathname}?${STARTER_PARAM}=${encodeURIComponent(id)}#/frame`;
}

/** Saves the model as a readable .scenario.json file, without uploaded data series (B-048). */
export function downloadModel(model: ScenarioModel) {
  const json = modelFileText(model);
  const slug = model.meta.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'model';
  const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.scenario.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** The text of an exported model file. */
export const modelFileText = (model: ScenarioModel) => `${JSON.stringify(withoutSeries(model), null, 2)}\n`;

/** Reads a chosen file; null when it is not a model. */
export async function readModelFile(file: File): Promise<ScenarioModel | null> {
  if (file.size > MAX_MODEL_BYTES * 5) return null;
  try {
    return normalizeModel(parseJson(await file.text()));
  } catch {
    return null;
  }
}
