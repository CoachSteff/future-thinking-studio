import rules from '../../docs/model-rules.md?raw';
import guide from '../../docs/studio-guide.md?raw';

/**
 * How the studio calculates, as one Markdown text (docs/model-rules.md). An edition with an assistant sends it
 * along with every question, so the assistant explains a model from the real rules and never invents a
 * mechanism the engine does not have.
 */
export const MODEL_RULES: string = rules;

/** How the studio works from the member's side: screens, steps and controls (docs/studio-guide.md). */
export const STUDIO_GUIDE: string = guide;
