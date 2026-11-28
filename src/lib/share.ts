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

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

/** The model as a short code: JSON, deflated, base64url. */
export async function encodeModel(model: ScenarioModel): Promise<string> {
  const json = new TextEncoder().encode(JSON.stringify(model));
  return toBase64Url(await pipe(json, new CompressionStream('deflate-raw')));
}

/** Back from a code to a model; null for anything that is not a valid model. */
export async function decodeModel(code: string): Promise<ScenarioModel | null> {
  try {
    const json = new TextDecoder().decode(await pipe(fromBase64Url(code), new DecompressionStream('deflate-raw')));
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
  try {
    return normalizeModel(JSON.parse(await file.text()));
  } catch {
    return null;
  }
}
