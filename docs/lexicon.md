# Multilingual Terminology Lexicon

A machine-readable, multilingual lexicon of standard terminology for systems thinking, system dynamics, system archetypes, scenario thinking, complexity thinking and cybernetics.

Future Thinking Studio teaches standard vocabulary rather than substituting softer everyday words. This lexicon formalises that vocabulary across all 11 European languages with 20 million or more speakers so that software, translation pipelines and AI assistants can process, validate and translate domain terms consistently.

## Files

| File | Format | Purpose |
|---|---|---|
| `docs/lexicon.json` | JSON (UTF-8) | Canonical source of truth with definitions, disambiguation notes, aliases, avoid-lists, references, studio i18n keys and concept cross-references. |
| `docs/lexicon.schema.json` | JSON Schema (Draft 2020-12) | Structural contract for validating `lexicon.json` and generating typed bindings. |
| `docs/lexicon.csv` | CSV (UTF-8, RFC 4180) | Flat tabular export generated from `lexicon.json` (one row per concept, one column per language) for spreadsheets, data frames, CAT tools and RAG ingestion. |

## Languages covered

The lexicon covers the 11 European languages with 20M+ speakers: the nine EU official languages meeting the threshold in Europe or globally, plus the two major non-EU European languages with 20M+ speakers in Europe.

| Code | Language | Native name | Script | EU official |
|---|---|---|---|---|
| `en` | English | English | Latin | Yes |
| `nl` | Dutch | Nederlands | Latin | Yes |
| `fr` | French | Français | Latin | Yes |
| `de` | German | Deutsch | Latin | Yes |
| `es` | Spanish | Español | Latin | Yes |
| `it` | Italian | Italiano | Latin | Yes |
| `pt` | Portuguese | Português | Latin | Yes |
| `pl` | Polish | Polski | Latin | Yes |
| `ro` | Romanian | Română | Latin | Yes |
| `uk` | Ukrainian | Українська | Cyrillic | No |
| `ru` | Russian | Русский | Cyrillic | No |

European languages below 20M speakers (such as Greek, Hungarian, Czech, Swedish and Catalan) and primarily non-European transcontinental languages (such as Turkish) are outside this initial scope. British English is the primary `en` form (matching the Future Thinking Studio UI), with American English variants listed under `aliases` so lookup tools match both.

## Domains (126 concepts)

| Domain ID | Scope | Terms |
|---|---|---|
| `systems-thinking` | Boundaries, structure, behaviour, mental models, leverage points, holism, SSM and systemic intervention | 24 |
| `system-dynamics` | Causal loop diagrams, variables, polarity, feedback loops, delays, loop dominance, stocks, flows and dynamic modes | 33 |
| `system-archetypes` | Classic Senge, Meadows and Braun archetypes from Limits to Growth to Accidental Adversaries | 12 |
| `scenario-thinking` | Critical uncertainties, scenario matrices, wind tunnelling, robust strategies, horizon scanning and foresight methods | 22 |
| `complexity-thinking` | Complex adaptive systems, emergence, self-organisation, tipping points, resilience, antifragility and Cynefin | 24 |
| `cybernetics-and-control` | Circular causality, homeostasis, Ashby's law of requisite variety, VSM, feedforward and double-loop learning | 11 |

Forty-eight concepts carry `coreInStudio: true`, indicating direct alignment with Future Thinking Studio's Dutch, English and French interface (`ftsKeys` points to the matching keys in `src/i18n/messages/`).

## Entry structure

Each entry in `terms` inside `docs/lexicon.json` has the following shape:

```json
{
  "id": "same-direction",
  "domain": "system-dynamics",
  "coreInStudio": true,
  "ftsKeys": ["link.same", "help.link.same.title"],
  "symbol": "+",
  "definition": "Link polarity indicating that cause and effect change in the same direction... Marked + in system dynamics and s in Senge (1990).",
  "disambiguation": "Marks the same direction of change, never a good or desirable effect. Systems thinking does not call a link positive: say same (s) or mark it +.",
  "references": ["Sterman (2000)", "Senge (1990)"],
  "related": ["polarity", "opposite-direction", "causal-link", "reinforcing-loop"],
  "translations": {
    "en": { "term": "Same direction", "aliases": ["Same polarity", "s link", "+ link"], "avoid": ["Positive polarity", "Positive link", "Good effect"] },
    "nl": { "term": "Gelijke relatie", "aliases": ["De relatie is gelijk", "Zelfde richting"], "avoid": ["Positieve polariteit", "Positieve relatie", "Goed effect"] }
  }
}
```

Every `related` entry references another valid `id` in the same file, forming a closed concept graph. The optional `avoid` field flags everyday terms that distort technical meaning (such as calling a scenario a forecast, or a link positive or negative when it only runs in the same or the opposite direction).

## Using the lexicon in software and AI tools

### JavaScript / TypeScript lookup

```ts
import lexicon from './docs/lexicon.json';

const byId = new Map(lexicon.terms.map((t) => [t.id, t]));
const termDe = byId.get('causal-loop-diagram')?.translations.de.term;
// "Kausalschleifendiagramm"
```

### Python / pandas

```python
import json, pandas as pd

with open("docs/lexicon.json", encoding="utf-8") as f:
    lexicon = json.load(f)

df = pd.read_csv("docs/lexicon.csv")
print(df[df["domain"] == "system-archetypes"][["id", "en", "nl", "de", "fr"]])
```

### Grounding an LLM or translation agent

Pass either the full `docs/lexicon.json` (or a filtered subset for the target language pair) as structured context in the system prompt so the model enforces canonical `term` values, recognises `aliases` in user input, respects `disambiguation` rules and avoids words listed under `avoid`.

## Licence

Documentation and lexicon content are licensed under [CC BY-SA 4.0](../LICENSE-CONTENT.md).
