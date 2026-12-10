import { ForcesSection } from '../components/ForcesSection';
import { HelpBox } from '../components/HelpBox';

/** Driving forces, the first step on a model: the forces from outside the boundary, on a large STEEP radar. */
export function ForcesStep() {
  return (
    <div data-step="forces" className="h-full overflow-y-auto px-5 py-6">
      <ForcesSection footer={<HelpBox topic="step.forces" className="rounded-[var(--radius-md)] border border-line" />} />
    </div>
  );
}
