import { DELAY_TAU, STRENGTH_WEIGHT } from './solver';
import type { ScenarioModel } from './types';

function xmlEscape(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function safeIdent(id: string): string {
  return id.replace(/[^a-zA-Z0-9_]/g, '_');
}

/**
 * Exports any Future Thinking Studio model to standard OASIS XMILE (.stmx) XML,
 * compatible with Simlin, Stella Architect, and PySD.
 */
export function exportToXmile(model: ScenarioModel): string {
  const { meta, factors, links } = model;
  const incomingByTarget = new Map<string, typeof links>();
  for (const l of links) {
    const arr = incomingByTarget.get(l.target) ?? [];
    arr.push(l);
    incomingByTarget.set(l.target, arr);
  }

  const varBlocks: string[] = [];

  for (const f of factors) {
    const ident = safeIdent(f.id);
    const inc = incomingByTarget.get(f.id) ?? [];
    const flowName = `${ident}_change`;

    if (inc.length === 0 && (f.role === 'lever' || f.role === 'external')) {
      varBlocks.push(`      <aux name="${xmlEscape(ident)}">
        <eqn>${f.initial.toFixed(4)}</eqn>
        <doc>${xmlEscape(f.note || f.label)}</doc>
      </aux>`);
      continue;
    }

    const terms = inc.map((l) => {
      const src = safeIdent(l.source);
      const tau = DELAY_TAU[l.delay];
      const w = STRENGTH_WEIGHT[l.strength];
      const sig = tau > 0 ? `SMTH1(${src}, ${tau.toFixed(2)})` : src;
      const sign = l.polarity > 0 ? '+' : '-';
      return `${sign} ${w.toFixed(2)} * (${sig} - 0.5)`;
    });

    const logitBase = Math.log(
      Math.max(0.02, Math.min(0.98, f.initial)) /
        (1 - Math.max(0.02, Math.min(0.98, f.initial)))
    );
    const driveExpr = terms.length > 0 ? `3.2 * (${terms.join(' ')}) + (${logitBase.toFixed(4)})` : `${logitBase.toFixed(4)}`;
    const targetExpr = `1 / (1 + EXP(-(${driveExpr})))`;
    const tau = Math.max(0.4, f.inertia || 2.0);

    varBlocks.push(`      <stock name="${xmlEscape(ident)}">
        <eqn>${f.initial.toFixed(4)}</eqn>
        <inflow>${xmlEscape(flowName)}</inflow>
        <doc>${xmlEscape(f.note || f.label)}</doc>
      </stock>
      <flow name="${xmlEscape(flowName)}">
        <eqn>((${targetExpr}) - ${ident}) / ${tau.toFixed(2)}</eqn>
      </flow>`);
  }

  return `<?xml version="1.0" encoding="utf-8"?>
<xmile version="1.0" xmlns="http://docs.oasis-open.org/xmile/ns/XMILE/v1.0">
  <header>
    <vendor>Future Thinking Studio</vendor>
    <product version="0.1.0">Future Thinking Studio</product>
    <name>${xmlEscape(meta.title)}</name>
  </header>
  <sim_specs>
    <start>0</start>
    <stop>${meta.horizon}</stop>
    <dt>${meta.dt}</dt>
    <method>RK4</method>
    <time_units>${xmlEscape(meta.timeUnit)}</time_units>
  </sim_specs>
  <model>
    <variables>
${varBlocks.join('\n')}
    </variables>
  </model>
</xmile>
`;
}

/**
 * Generates plain-language + mathematical equations for Gear 3 ("Under the Hood") inspection.
 */
export function describeFactorEquation(model: ScenarioModel, factorId: string): string {
  const f = model.factors.find((x) => x.id === factorId);
  if (!f) return '';
  const inc = model.links.filter((l) => l.target === factorId);
  if (inc.length === 0) {
    return `${safeIdent(f.id)}(t) = ${(f.initial * 100).toFixed(0)}%  (${f.role === 'lever' ? 'Policy lever' : 'External driver'})`;
  }
  const parts = inc.map((l) => {
    const src = model.factors.find((x) => x.id === l.source)?.id ?? l.source;
    const sign = l.polarity > 0 ? '+' : '-';
    const w = STRENGTH_WEIGHT[l.strength];
    const tau = DELAY_TAU[l.delay];
    const term = tau > 0 ? `SMTH1(${safeIdent(src)}, τ=${tau})` : safeIdent(src);
    return `${sign} ${w}·(${term} - 0.5)`;
  });
  return `d(${safeIdent(f.id)})/dt = [ σ(3.2·(${parts.join(' ')}) + logit(x₀)) - ${safeIdent(f.id)} ] / ${f.inertia.toFixed(1)}`;
}

/** Encode model safely into a compact URL hash string (UTF-8 Base64URL). */
export function encodeModelToHash(model: ScenarioModel): string {
  const json = JSON.stringify(model);
  const bytes = new TextEncoder().encode(json);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeModelFromHash(hash: string): ScenarioModel | null {
  try {
    const clean = hash.replace(/^#m=/, '');
    const b64 = clean.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(b64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json) as ScenarioModel;
    if (parsed && parsed.schemaVersion === '1.0.0' && Array.isArray(parsed.factors)) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}
