import { studioActions } from './actions';
import { MODEL_RULES, STUDIO_GUIDE } from './modelRules';

/** Where each action belongs, as a member would look for it. An action missing here is listed under "Other". */
const GROUPS: [string, string[]][] = [
  ['Read the model', ['read_model', 'analyse_loops']],
  ['Framing', ['set_framing', 'add_force', 'update_force', 'delete_force', 'place_force']],
  [
    'Causal loop diagram (Map)',
    ['add_variable', 'update_variable', 'delete_variable', 'add_link', 'update_link', 'delete_link', 'add_comment', 'update_comment', 'delete_comment', 'arrange_variables', 'select'],
  ],
  ['Simulate', ['predict', 'simulate', 'control_simulation']],
  ['Feedback loops', ['name_loop']],
  ['Scenarios and wind tunnel', ['set_scenario_matrix', 'add_signpost', 'remove_signpost', 'add_strategy', 'update_strategy', 'delete_strategy', 'wind_tunnel']],
  ['Moving around', ['go_to', 'present', 'undo', 'redo']],
  ['Models', ['list_starters', 'open_starter', 'new_model', 'list_saved_models', 'open_saved_model', 'save_copy', 'organise_saved_models']],
  ['Export, share and settings', ['export', 'share_link', 'change_settings']],
];

/**
 * The assistant's own toolbox in a few lines: which actions this edition offers, grouped by step. Their exact
 * parameters travel as tool declarations; this tells the assistant what it can do before it looks them up.
 */
export function actionCatalogue(): string {
  const names = studioActions().map((a) => a.name);
  const placed = new Set(GROUPS.flatMap(([, n]) => n));
  const rows = [...GROUPS, ['Other', names.filter((n) => !placed.has(n))] as [string, string[]]]
    .map(([group, list]) => [group, list.filter((n) => names.includes(n))] as const)
    .filter(([, list]) => list.length)
    .map(([group, list]) => `- ${group}: ${list.map((n) => `\`${n}\``).join(', ')}`);
  return [
    '# Your actions in the studio',
    '',
    'You act in the studio only through these actions, the same things the member can do by hand. Their exact parameters are in your tool definitions. Each change to the model is one undo step for the member. Anything not on this list (the web, files on the member\'s computer, the screen as an image, other members) is out of your reach: say so instead of pretending.',
    '',
    ...rows,
  ].join('\n');
}

/**
 * Everything an edition's assistant should know about the studio, as one Markdown text: how it works for the
 * member (docs/studio-guide.md), what the assistant itself can do (`actionCatalogue`) and how it calculates
 * (docs/model-rules.md). Built per question, since the actions depend on the edition.
 */
export function assistantReference(): string {
  return [STUDIO_GUIDE, actionCatalogue(), MODEL_RULES].map((s) => s.trim()).join('\n\n');
}
