import { normalizeModel } from '../engine/model';
import type { ScenarioModel } from '../engine/types';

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

/** The model as a short code: JSON, deflated, base64url. */
export async function encodeModel(model: ScenarioModel): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(model));
  return toBase64Url(await pipe(json, new CompressionStream('deflate-raw')));
}

/** Back from a code to a model; null for anything that is not a valid model. */
export async function decodeModel(code: string): Promise<ScenarioModel | null> {
  try {
    const json = new TextDecoder().decode(await pipe(fromBase64Url(code), new DecompressionStream('deflate-raw'), MAX_MODEL_BYTES));
    return normalizeModel(JSON.parse(json));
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

/** Saves the model as a readable .scenario.json file. */
export function downloadModel(model: ScenarioModel) {
  const slug = model.meta.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'model';
  const url = URL.createObjectURL(new Blob([`${JSON.stringify(model, null, 2)}\n`], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.scenario.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Reads a chosen file; null when it is not a model. */
export async function readModelFile(file: File): Promise<ScenarioModel | null> {
  if (file.size > MAX_MODEL_BYTES * 5) return null;
  try {
    return normalizeModel(JSON.parse(await file.text()));
  } catch {
    return null;
  }
}
