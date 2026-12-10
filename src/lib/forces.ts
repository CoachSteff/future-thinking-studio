import { type DrivingForce, type Factor, type FactorTint, MAX_IMPACT, STEEP, type ScenarioModel } from '../engine/types';

/**
 * The exogenous variables a scenario axis can take, those placed from a critical uncertainty first, the highest
 * impact first among them; the others follow in map order. A matrix is built on the uncertainties that matter most.
 */
export function axisCandidates(model: ScenarioModel): { factor: Factor; uncertainty: boolean }[] {
  const impact = new Map<string, number>();
  for (const f of model.forces ?? [])
    if (f.kind === 'uncertainty' && f.factorId) impact.set(f.factorId, Math.max(impact.get(f.factorId) ?? 0, f.impact));
  return model.factors
    .filter((f) => f.role === 'external')
    .map((factor, order) => ({ factor, order, impact: impact.get(factor.id) ?? 0 }))
    .sort((a, b) => b.impact - a.impact || a.order - b.order)
    .map(({ factor, impact: i }) => ({ factor, uncertainty: i > 0 }));
}

/**
 * A force's colour (B-143): a placed force shows its variable's tint, so map card and radar mark always match; an
 * unplaced one its own optional colour.
 */
export function forceTint(force: DrivingForce, factors: Factor[]): FactorTint {
  if (force.factorId) return factors.find((x) => x.id === force.factorId)?.tint ?? 'none';
  return force.tint ?? 'none';
}

/** The radar's radius in its own units; the picture's viewBox runs from -RADAR_R to RADAR_R. */
export const RADAR_R = 100;
const SECTOR = (2 * Math.PI) / STEEP.length;

/** Where a sector starts, clockwise from the top. */
export const sectorAngle = (i: number) => -Math.PI / 2 + i * SECTOR;

/**
 * Each force's mark on the radar: in its STEEP sector, spread evenly across it, and closer to the centre the
 * higher its impact (impact 5 on the inner ring, 1 near the rim).
 */
export function radarMarks(forces: DrivingForce[]): { force: DrivingForce; x: number; y: number }[] {
  const bySector = STEEP.map((c) => forces.filter((f) => f.category === c));
  return bySector.flatMap((list, s) =>
    list.map((force, i) => {
      const angle = sectorAngle(s) + ((i + 1) / (list.length + 1)) * SECTOR;
      const r = RADAR_R * (0.18 + (0.72 * (MAX_IMPACT - force.impact)) / (MAX_IMPACT - 1));
      return { force, x: Math.round(Math.cos(angle) * r * 10) / 10, y: Math.round(Math.sin(angle) * r * 10) / 10 };
    }),
  );
}
