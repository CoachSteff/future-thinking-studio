import forces from './forces';
import formula from './formula';
import frame from './frame';
import futures from './futures';
import help from './help';
import loops from './loops';
import model from './model';
import projects from './projects';
import shell from './shell';
import steps from './steps';
import stockflow from './stockflow';
import work from './work';
import workshop from './workshop';

/** Every namespace of the catalogue. NL is the source; EN and FR must have exactly its keys. */
export const nl = { ...shell.nl, ...steps.nl, ...projects.nl, ...frame.nl, ...model.nl, ...work.nl, ...loops.nl, ...futures.nl, ...workshop.nl, ...help.nl, ...stockflow.nl, ...formula.nl, ...forces.nl };
export const en: Record<MessageKey, string> = { ...shell.en, ...steps.en, ...projects.en, ...frame.en, ...model.en, ...work.en, ...loops.en, ...futures.en, ...workshop.en, ...help.en, ...stockflow.en, ...formula.en, ...forces.en };
export const fr: Record<MessageKey, string> = { ...shell.fr, ...steps.fr, ...projects.fr, ...frame.fr, ...model.fr, ...work.fr, ...loops.fr, ...futures.fr, ...workshop.fr, ...help.fr, ...stockflow.fr, ...formula.fr, ...forces.fr };

export type MessageKey = keyof typeof nl;
