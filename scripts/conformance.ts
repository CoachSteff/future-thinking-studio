// Writes the conformance matrix to docs/conformance.md: `npm run conformance`. With --failing it also prints
// every failing cell, ready for KNOWN_FAILING in src/engine/conformance.test.ts.
import { writeFileSync } from 'node:fs';
import { failing, renderMarkdown, runConformance, STYLES, totals } from '../src/engine/conformance';

const results = runConformance();
writeFileSync('docs/conformance.md', renderMarkdown(results));
const t = totals(results);
console.log(`docs/conformance.md written. ${STYLES.map((s) => `(${s}) ${t[s].pass}/${t[s].total}`).join(', ')}`);
if (process.argv.includes('--failing')) for (const key of failing(results)) console.log(`  '${key}',`);
