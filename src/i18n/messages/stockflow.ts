import { defineMessages } from '../define';

/** Stocks, auxiliaries, limits and the exact values behind ƒx, in the side panel. */
export default defineMessages({
  nl: {
    'inspector.factor.kind': 'Soort',
    'kind.auxiliary': 'Hulpvariabele',
    'kind.stock': 'Voorraad',
    'kind.auxiliary.hint': 'Volgt haar oorzaken: verandert een oorzaak, dan verandert zij mee.',
    'kind.stock.hint': 'Stapelt op: haar oorzaken laten er per tijdseenheid iets bij- of afstromen.',
    'fx.toggle': 'Exacte waarden',
    'fx.default': 'standaard {n}',
    'inspector.factor.unit': 'Eenheid',
    'inspector.factor.unit.placeholder': 'bv. klanten, EUR',
    'inspector.factor.value': 'Startwaarde',
    'inspector.factor.min': 'Minimum',
    'inspector.factor.max': 'Maximum',
    'inspector.factor.none': 'geen',
    'inspector.factor.negative': 'Mag onder nul gaan',
    'inspector.link.rate': 'Effect in %',
    'inspector.link.rate.stock': 'Zoveel % van de oorzaak stroomt per tijdseenheid bij, of af bij een negatieve relatie.',
    'inspector.link.rate.aux': 'Het gevolg beweegt zoveel % van elke verandering in de oorzaak.',
    'inspector.link.delayTime': 'Vertraging in tijdseenheden',
    'help.factor.kind.title': 'Voorraad of hulpvariabele',
    'help.factor.kind':
      'Het onderscheid waar systeemdynamica op rust. Een voorraad (stock) stapelt op en houdt bij wat erin stroomt: klanten, kas, kennis, voorraad. Een hulpvariabele volgt rechtstreeks haar oorzaken: drukte, kloof, omzet per maand. Groei en geheugen zitten in voorraden: een versterkende lus zonder voorraad groeit niet vanzelf.',
    'help.kind.auxiliary.title': 'Hulpvariabele',
    'help.kind.auxiliary':
      'Begint op haar startwaarde en beweegt mee met de veranderingen in haar oorzaken. Ze houdt zelf niets bij: zakken de oorzaken terug, dan zakt zij mee terug.',
    'help.kind.stock.title': 'Voorraad',
    'help.kind.stock':
      'Begint op haar startwaarde en verandert door wat er per tijdseenheid in- en uitstroomt: elke positieve relatie laat een deel van de oorzaak binnenstromen, elke negatieve laat een deel wegstromen. Wat erin zit blijft, ook als de oorzaken terugvallen.',
    'help.factor.fx.title': 'Exacte waarden (ƒx)',
    'help.factor.fx':
      'Voor wie verder wil dan hoog en laag: een eenheid, een exacte startwaarde en grenzen. Zonder eenheid is de waarde een index waarop 50 gemiddeld is en 100 hoog. Standaard kan een variabele niet onder nul en heeft ze geen bovengrens: wil je een plafond, dan zet je het hier, of je tekent het als remmende lus in het model.',
    'help.link.rate.title': 'Effect in %',
    'help.link.rate':
      'Het exacte effect van de relatie, in plaats van zwak, normaal of sterk. Naar een voorraad: het deel van de oorzaak dat per tijdseenheid binnenstroomt (of wegstroomt bij een negatieve relatie). Naar een hulpvariabele: hoeveel het gevolg meebeweegt met elke verandering van de oorzaak; 100 % is één op één.',
    'help.link.delayTime.title': 'Vertraging in tijdseenheden',
    'help.link.delayTime':
      'Hoe lang het duurt voor het gevolg een verandering van de oorzaak volgt, in de tijdseenheid van het model. Het gevolg ziet een uitgevlakte versie van de oorzaak: na de vertragingstijd is ongeveer twee derde van de verandering doorgekomen. Kort is 2, lang is 6.',
  },
  en: {
    'inspector.factor.kind': 'Kind',
    'kind.auxiliary': 'Auxiliary',
    'kind.stock': 'Stock',
    'kind.auxiliary.hint': 'Follows its causes: when a cause changes, it changes along.',
    'kind.stock.hint': 'Accumulates: its causes make something flow in or out per time unit.',
    'fx.toggle': 'Exact values',
    'fx.default': 'default {n}',
    'inspector.factor.unit': 'Unit',
    'inspector.factor.unit.placeholder': 'e.g. clients, EUR',
    'inspector.factor.value': 'Starting value',
    'inspector.factor.min': 'Minimum',
    'inspector.factor.max': 'Maximum',
    'inspector.factor.none': 'none',
    'inspector.factor.negative': 'May go below zero',
    'inspector.link.rate': 'Effect in %',
    'inspector.link.rate.stock': 'This % of the cause flows in per time unit, or out for a negative link.',
    'inspector.link.rate.aux': 'The effect moves this % of every change in the cause.',
    'inspector.link.delayTime': 'Delay in time units',
    'help.factor.kind.title': 'Stock or auxiliary',
    'help.factor.kind':
      'The distinction system dynamics rests on. A stock accumulates and keeps what flows into it: clients, cash, knowledge, inventory. An auxiliary follows its causes directly: crowding, a gap, revenue per month. Growth and memory live in stocks: a reinforcing loop without a stock does not grow by itself.',
    'help.kind.auxiliary.title': 'Auxiliary',
    'help.kind.auxiliary':
      'Starts at its starting value and moves with the changes in its causes. It keeps nothing itself: when the causes fall back, it falls back with them.',
    'help.kind.stock.title': 'Stock',
    'help.kind.stock':
      'Starts at its starting value and changes through what flows in and out per time unit: every positive link lets a share of the cause flow in, every negative link lets a share flow out. What is in it stays, even when the causes fall back.',
    'help.factor.fx.title': 'Exact values (ƒx)',
    'help.factor.fx':
      'For those who want to go beyond high and low: a unit, an exact starting value and limits. Without a unit the value is an index where 50 is average and 100 is high. By default a variable cannot go below zero and has no upper limit: if you want a ceiling, set it here, or draw it as a balancing loop in the model.',
    'help.link.rate.title': 'Effect in %',
    'help.link.rate':
      'The exact effect of the link, in place of weak, normal or strong. Into a stock: the share of the cause that flows in per time unit (or out, for a negative link). Into an auxiliary: how much the effect moves with every change of the cause; 100 % is one to one.',
    'help.link.delayTime.title': 'Delay in time units',
    'help.link.delayTime':
      'How long the effect takes to follow a change of the cause, in the model’s time unit. The effect sees a smoothed version of the cause: after the delay time about two thirds of the change has come through. Short is 2, long is 6.',
  },
  fr: {
    'inspector.factor.kind': 'Type',
    'kind.auxiliary': 'Variable auxiliaire',
    'kind.stock': 'Stock',
    'kind.auxiliary.hint': 'Suit ses causes : quand une cause change, elle change avec.',
    'kind.stock.hint': 'S’accumule : ses causes font entrer ou sortir quelque chose à chaque unité de temps.',
    'fx.toggle': 'Valeurs exactes',
    'fx.default': 'par défaut {n}',
    'inspector.factor.unit': 'Unité',
    'inspector.factor.unit.placeholder': 'p. ex. clients, EUR',
    'inspector.factor.value': 'Valeur de départ',
    'inspector.factor.min': 'Minimum',
    'inspector.factor.max': 'Maximum',
    'inspector.factor.none': 'aucun',
    'inspector.factor.negative': 'Peut passer sous zéro',
    'inspector.link.rate': 'Effet en %',
    'inspector.link.rate.stock': 'Ce % de la cause entre à chaque unité de temps, ou sort pour un lien négatif.',
    'inspector.link.rate.aux': 'L’effet suit ce % de chaque changement de la cause.',
    'inspector.link.delayTime': 'Retard en unités de temps',
    'help.factor.kind.title': 'Stock ou variable auxiliaire',
    'help.factor.kind':
      'La distinction sur laquelle repose la dynamique des systèmes. Un stock s’accumule et garde ce qui y entre : clients, trésorerie, connaissances, inventaire. Une variable auxiliaire suit directement ses causes : affluence, écart, chiffre d’affaires mensuel. La croissance et la mémoire vivent dans les stocks : une boucle de renforcement sans stock ne croît pas d’elle-même.',
    'help.kind.auxiliary.title': 'Variable auxiliaire',
    'help.kind.auxiliary':
      'Part de sa valeur de départ et bouge avec les changements de ses causes. Elle ne garde rien elle-même : quand les causes reviennent, elle revient avec elles.',
    'help.kind.stock.title': 'Stock',
    'help.kind.stock':
      'Part de sa valeur de départ et change par ce qui entre et sort à chaque unité de temps : chaque lien positif fait entrer une part de la cause, chaque lien négatif en fait sortir une part. Ce qui y est reste, même quand les causes reviennent.',
    'help.factor.fx.title': 'Valeurs exactes (ƒx)',
    'help.factor.fx':
      'Pour qui veut aller au-delà de haut et bas : une unité, une valeur de départ exacte et des limites. Sans unité, la valeur est un indice où 50 est moyen et 100 est élevé. Par défaut, une variable ne peut pas passer sous zéro et n’a pas de limite haute : pour un plafond, fixez-le ici, ou dessinez-le comme boucle d’équilibrage dans le modèle.',
    'help.link.rate.title': 'Effet en %',
    'help.link.rate':
      'L’effet exact du lien, à la place de faible, normal ou fort. Vers un stock : la part de la cause qui entre à chaque unité de temps (ou sort, pour un lien négatif). Vers une variable auxiliaire : combien l’effet suit chaque changement de la cause ; 100 % est un pour un.',
    'help.link.delayTime.title': 'Retard en unités de temps',
    'help.link.delayTime':
      'Le temps que met l’effet à suivre un changement de la cause, dans l’unité de temps du modèle. L’effet voit une version lissée de la cause : après le temps de retard, environ deux tiers du changement sont passés. Court vaut 2, long vaut 6.',
  },
});
