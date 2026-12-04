import { renameInFormula, sameName } from '../engine/formula';
import type { Quadrant, ScenarioModel } from '../engine/types';
import type { Locale } from '../i18n';

/**
 * The words of a starter model in one language. The structure (variables, links, values, positions) lives
 * once in starters.ts, in English; these overlays only replace text. A test checks every key is present.
 */
export interface StarterText {
  title: string;
  description: string;
  category: string;
  factors: Record<string, { label: string; note: string }>;
  loops: Record<string, string>;
  strategies: Record<string, { name: string; description?: string }>;
  matrix?: { x: [string, string]; y: [string, string]; scenarios: Record<Quadrant, { name: string; narrative: string }> };
  walkthrough: Record<string, { title: string; note: string }>;
}

const nl: Record<string, StarterText> = {
  'agency-growth-burnout': {
    title: 'Groei en burn-out in een bureau',
    description: 'Waarom snel klanten winnen ongemerkt de kwaliteit uitholt en na een vertraging klanten doet vertrekken.',
    category: 'Grenzen aan de groei',
    factors: {
      marketing: { label: 'Marketinginspanning', note: 'De sales- en marketinginspanning die je zelf in de hand hebt. Een beleidsvariabele.' },
      clients: { label: 'Actieve klanten', note: 'De huidige klantenportefeuille die omzet en werk oplevert.' },
      workload: { label: 'Werkdruk van het team', note: 'Hoe zwaar de leveringscapaciteit belast is. Bij hoge werkdruk stijgen fouten en vermoeidheid.' },
      quality: { label: 'Dienstkwaliteit', note: 'Vakmanschap en reactiesnelheid zoals de klant ze ervaart. Brokkelt langzaam af als de werkdruk hoog blijft.' },
      wom: { label: 'Mond-tot-mondreclame', note: 'Spontane doorverwijzingen door tevreden klanten.' },
      budgets: { label: 'Klantbudgetten', note: 'Hoeveel klanten in de markt kunnen uitgeven aan externe hulp. Een kritieke onzekerheid.' },
      'ai-market': {
        label: 'AI-adoptie in de markt',
        note: 'Hoe ver klanten en concurrenten AI gebruiken. Verlaagt de inspanning per klant, maar laat klanten meer zelf doen. Een kritieke onzekerheid.',
      },
      capacity: { label: 'Leveringscapaciteit', note: 'Mensen, processen en gestandaardiseerd aanbod die klantwerk opvangen. Een beleidsvariabele.' },
      churn: { label: 'Klantverloop', note: 'Klanten die elke maand vertrekken: altijd een klein deel, meer als de dienstkwaliteit daalt.' },
    },
    loops: {
      'clients>wom': 'Mond-tot-mondreclame',
      'churn>clients': 'Natuurlijk klantverloop',
      'clients>workload>quality>wom': 'De reputatierem',
      'churn>clients>workload>quality': 'De burn-outrem',
    },
    strategies: {
      baseline: { name: 'Huidig beleid', description: 'Gelijkmatige marketing met de huidige leveringscapaciteit.' },
      'push-sales': { name: 'Verkoop opdrijven', description: 'Agressieve marketing zonder extra leveringscapaciteit.' },
      'hire-early': { name: 'Eerst capaciteit bouwen', description: 'Gematigde marketing en vroeg investeren in mensen en gestandaardiseerde levering.' },
    },
    matrix: {
      x: ['Traag', 'Snel'],
      y: ['Krap', 'Groeiend'],
      scenarios: {
        q1: { name: 'Ambachtelijke premium', narrative: 'Budgetten groeien en AI verspreidt zich traag. Klanten betalen voor menselijk vakmanschap.' },
        q2: { name: 'Groei door AI', narrative: 'Budgetten groeien en AI verspreidt zich snel. Levering schaalt, verwachtingen stijgen.' },
        q3: { name: 'Langzaam knellen', narrative: 'Budgetten zijn krap en AI verspreidt zich traag. Over elke euro wordt onderhandeld.' },
        q4: { name: 'Automatiseringsrace', narrative: 'Budgetten zijn krap en AI verspreidt zich snel. Elke klant vraagt minder werk, dus het team kan meer aan.' },
      },
    },
    walkthrough: {
      'step-1': { title: '1. De groeimotor', note: 'Marketing brengt actieve klanten binnen, en tevreden klanten zorgen voor mond-tot-mondreclame.' },
      'step-2': {
        title: '2. De verborgen capaciteitsrem',
        note: 'Meer klanten verhogen de werkdruk. Na een vertraging verliest een overbelast team kwaliteit en drogen doorverwijzingen op. Daardoor schieten de klanten voorbij wat het team aankan en vallen ze terug, in plaats van netjes af te vlakken in een S-curve.',
      },
      'step-3': {
        title: '3. Krachten en keuzes',
        note: 'Klantbudgetten en AI-adoptie in de markt zijn kritieke onzekerheden die je niet in de hand hebt. Leveringscapaciteit is een beleidsvariabele die je wel in de hand hebt.',
      },
    },
  },
  'feast-famine-freelancer': {
    title: 'Feest of hongersnood als freelancer',
    description: 'Waarom stoppen met verkopen zodra je druk bent voorspelbare droge periodes in je omzet veroorzaakt.',
    category: 'Balancerend proces met vertraging',
    factors: {
      'free-time': { label: 'Beschikbare tijd', note: 'Niet-geboekte uren voor prospectie en offertes.' },
      outreach: { label: 'Prospectie', note: 'Gesprekken, netwerken en offertes naar potentiële klanten.' },
      projects: { label: 'Geboekte projecten', note: 'Lopende betaalde klantprojecten. Het duurt maanden voor prospectie omzet wordt.' },
      cash: { label: 'Kasbuffer', note: 'Het geld op je zakelijke rekening.' },
      'sales-time': { label: 'Beschermde verkooptijd', note: 'Uren in je agenda die vastliggen voor verkoop, hoe druk je ook bent. Een beleidsvariabele.' },
      finished: { label: 'Afgeronde projecten', note: 'Projecten die elke maand klaar zijn: ongeveer een vijfde van wat geboekt staat.' },
      costs: { label: 'Vaste kosten', note: 'Wat de freelancer elke maand uitgeeft, hoeveel werk er ook is.' },
    },
    loops: {
      'finished>projects': 'Projecten lopen af',
      'free-time>outreach>projects': 'De feest-of-hongersnoodschommel',
    },
    strategies: {
      baseline: { name: 'Reactief verkopen' },
      'steady-outreach': { name: 'Vaste prospectiegewoonte' },
    },
    walkthrough: {
      'ff-1': { title: '1. De vertraagde verkooplus', note: 'Als je tijd hebt, verkoop je. Projecten komen maanden later binnen en nemen je tijd om te verkopen weg.' },
      'ff-2': { title: '2. De kas voelt de vertraging', note: 'Je kas blijft nog maanden stijgen na de drukste periode, en zakt dan terwijl je je pijplijn weer probeert te vullen. Een vaste verkoopgewoonte houdt werk en kas stabieler.' },
    },
  },
  'discount-death-spiral': {
    title: 'De kortingsspiraal',
    description: 'Hoe noodkortingen deze maand redden en de waarde van je merk het volgende kwartaal verzwakken.',
    category: 'Oplossingen die averechts werken',
    factors: {
      pressure: { label: 'Omzetdruk', note: 'De urgentie om voor het einde van de maand omzet binnen te halen.' },
      discounts: { label: 'Prijskortingen', note: 'Hoe vaak en hoe diep je ad hoc korting geeft.' },
      brand: { label: 'Ervaren waarde', note: 'De bereidheid van klanten om de volle prijs te betalen zonder te onderhandelen.' },
      margin: { label: 'Gezonde marge', note: 'De winst per project na leveringskosten.' },
      'pricing-policy': { label: 'Prijsdiscipline', note: 'Hoe vast je aan je lijstprijzen houdt en druk beantwoordt met extra waarde in plaats van korting. Een beleidsvariabele.' },
      erosion: { label: 'Waardeverlies', note: 'Hoeveel waargenomen waarde elke maand verloren gaat zolang de kortingen diep zijn; onder een lichte korting herstelt de waarde langzaam.' },
    },
    loops: {
      'discounts>pressure': 'Snelle verlichting door korting',
      'brand>pressure>discounts>erosion': 'De spiraal van eroderende waarde',
    },
    strategies: {
      baseline: { name: 'Korting geven onder druk' },
      'hold-price': { name: 'Prijs houden en waarde toevoegen' },
    },
    walkthrough: {
      'dd-1': { title: '1. De snelle oplossing', note: 'Als de omzet krap aanvoelt, haalt korting de directe druk snel weg.' },
      'dd-2': {
        title: '2. De vertraagde boemerang',
        note: 'Herhaalde kortingen leren klanten ongemerkt te wachten op korting. De ervaren waarde daalt en de toekomstige druk stijgt.',
      },
    },
  },
  'ai-adoption-resistance': {
    title: 'AI-adoptie en vertrouwen in het team',
    description: 'Waarom AI-tools verplichten snel gebruikscijfers oplevert, maar de vaardigheden ondermijnt die adoptie echt maken.',
    category: 'Verschuiving van de last',
    factors: {
      pressure: { label: 'Adoptiedruk', note: 'De gevoelde kloof tussen het AI-gebruik dat de leiding wil en wat er echt gebeurt: het probleemsymptoom.' },
      mandates: { label: 'Verplicht toolgebruik', note: 'Regels en doelen van bovenaf om AI-tools te gebruiken: de symptomatische oplossing.' },
      usage: { label: 'Zichtbaar toolgebruik', note: 'Logins, prompts en dashboards die tonen dat tools gebruikt worden.' },
      coaching: { label: 'Begeleiding op de werkvloer', note: 'Tijd om samen AI te leren op echt werk: de fundamentele oplossing.' },
      skills: { label: 'Vaardigheden en zelfvertrouwen', note: 'Wat mensen echt met AI kunnen, en hoe veilig ze zich voelen om te proberen.' },
      adoption: { label: 'Echte adoptie in het werk', note: 'AI ingebouwd in hoe het werk echt gebeurt, niet alleen getoond.' },
      safety: { label: 'Psychologische veiligheid', note: 'Of mensen durven te experimenteren, vragen te stellen en fouten toe te geven: het neveneffect van verplichtingen.' },
      'mandate-policy': { label: 'Verplichtingsbeleid', note: 'Hoe streng de leiding toolgebruik afdwingt. Een beleidsvariabele.' },
      'coaching-budget': { label: 'Begeleidingsbudget', note: 'Tijd en geld voor leren op de werkvloer. Een beleidsvariabele.' },
      learning: {
        label: 'Leren',
        note: 'Wat het team elke maand bijleert, min wat het vergeet. Begeleiding landt alleen waar mensen zich veilig voelen om te proberen, en hoe meer je al kunt, hoe minder er nog te leren valt. Waar mensen zich niet veilig voelen, oefenen ze niet meer en vergeten ze sneller.',
      },
    },
    loops: {
      'learning>skills': 'Leren vlakt af',
      'mandates>usage>pressure': 'Snelle oplossing: verplichten',
      'adoption>pressure>coaching>learning>skills': 'Echte oplossing: begeleiding',
      'adoption>pressure>mandates>safety>learning>skills': 'Neveneffect via veiligheid',
      'adoption>pressure>coaching>safety>learning>skills': 'Begeleiding bouwt veiligheid op',
    },
    strategies: {
      baseline: { name: 'Huidig beleid', description: 'Wat verplichtingen, wat begeleiding.' },
      'mandate-only': { name: 'Alleen verplichten', description: 'Toolgebruik streng afdwingen en het begeleidingsbudget schrappen.' },
      'coaching-first': { name: 'Eerst veiligheid en begeleiding', description: 'Lichte verplichtingen, een ruim begeleidingsbudget.' },
    },
    walkthrough: {
      'ai-1': {
        title: '1. De symptomatische oplossing',
        note: 'Adoptiedruk leidt tot verplichtingen, verplichtingen tonen gebruik, en de druk zakt. Snel, en zichtbaar.',
      },
      'ai-2': {
        title: '2. De fundamentele oplossing',
        note: 'Begeleiding bouwt vaardigheden en zelfvertrouwen op, en die maken adoptie echt. Het werkt, maar traag, en elke stap is kleiner dan de vorige: hoe dichter de vaardigheden bij de top, hoe minder er nog te leren valt.',
      },
      'ai-3': {
        title: '3. Het neveneffect',
        note: 'Verplichtingen tasten de psychologische veiligheid aan. Waar mensen zich niet veilig voelen, landt begeleiding minder en vervagen vaardigheden, dus de fundamentele oplossing verzwakt. Met het huidige beleid stijgt de echte adoptie ongeveer een jaar en brokkelt ze daarna af: de last is naar de verplichtingen verschoven.',
      },
      'ai-4': {
        title: '4. Vergelijk de strategieën',
        note: 'Alleen verplichten duwt het zichtbare gebruik hoog op, terwijl de echte adoptie instort en de veiligheid na zo’n tweeënhalf jaar op is. Eerst veiligheid en begeleiding begint slechter, want de adoptiedruk stijgt de eerste maanden, en wint daarna: de vaardigheden vlakken af onder de top.',
      },
    },
  },
  'shop-cash-inventory': {
    title: 'Kas en leveringsvertraging in een winkel',
    description: 'Hoe levertijden van leveranciers je rekken leeg laten lopen en daarna je kas onder druk zetten.',
    category: 'Balancerend proces met vertraging',
    factors: {
      demand: { label: 'Klantvraag', note: 'Lokale passage en seizoensgebonden koopzin.' },
      stock: { label: 'Voorraad in de rekken', note: 'Goederen die vandaag verkocht kunnen worden. Bij de start is er net een grote levering binnen.' },
      orders: { label: 'Bestellingen bij leveranciers', note: 'Bestellingen die je plaatst als de voorraad laag wordt.' },
      runway: { label: 'Kasreserve', note: 'De beschikbare kas na vooruitbetaling aan leveranciers.' },
      'safety-stock': { label: 'Beleid voor veiligheidsvoorraad', note: 'Hoeveel buffer je bijbestelt bovenop wat de rekken nu nodig hebben. Een beleidsvariabele.' },
      sales: { label: 'Verkoop', note: 'Wat er elke maand verkocht wordt: wat klanten vragen, voor zover de rekken het toelaten.' },
    },
    loops: {
      'orders>stock': 'De bevoorradingsvertraging',
      'sales>stock': 'De rekken lopen leeg',
    },
    strategies: {
      baseline: { name: 'Bijbestellen als de rekken leeg raken' },
      'safety-stock': { name: 'Een veiligheidsvoorraad aanhouden' },
    },
    walkthrough: {
      'sh-1': {
        title: '1. De bevoorradingsvertraging',
        note: 'Lege rekken leiden tot grote bestellingen die maanden later aankomen. De voorraad schommelt tussen tekort en overschot.',
      },
      'sh-2': { title: '2. De kas komt onder druk', note: 'Je betaalt leveranciers voor de goederen er zijn. Zo zakt je kasreserve enkele maanden nadat de rekken leeg raakten.' },
    },
  },
  'consultancy-2x2-windtunnel': {
    title: 'Toekomsten voor een adviesbureau',
    description: 'Test facturatie per uur tegenover gestandaardiseerd advies in vier toekomsten van de markt. Binnenin zit grenzen aan de groei: herinvesteren bouwt een gracht tot navolgers je inhalen.',
    category: 'Scenario’s en windtunnelen',
    factors: {
      'ai-shift': { label: 'Commoditisering door AI', note: 'Hoe snel routineanalyses en deliverables geautomatiseerd worden. Een kritieke onzekerheid.' },
      'ai-pressure': { label: 'Prijsdruk door AI', note: 'Het deel van je werk dat AI kan vervangen: commoditisering door AI maal je aandeel factureerbare uren.' },
      differentiation: { label: 'Unieke positionering', note: 'Eigen kaders, toolkits en een vertrouwde niche. Herinvestering laat ze groeien; navolgers vreten eraan.' },
      'pricing-power': { label: 'Prijszettingsmacht', note: 'Het vermogen om gezonde tarieven te verdedigen zonder korting.' },
      resilience: { label: 'Veerkracht van het bedrijf', note: 'Terugkerende stabiliteit en winst bij wisselende marktomstandigheden.' },
      reinvestment: { label: 'Herinvestering', note: 'Wat elke maand naar nieuw aanbod gaat: winst maal standaardisering.' },
      cbudgets: { label: 'Klantbudgetten', note: 'Hoeveel klanten kunnen uitgeven aan advieswerk. Een kritieke onzekerheid.' },
      productisation: { label: 'Inzet op gestandaardiseerd aanbod', note: 'Investering in verpakte workshops, toolkits en herhaalbaar aanbod. Een beleidsvariabele.' },
      imitation: { label: 'Navolging', note: 'Positionering die concurrenten elke maand kopiëren. Goede tarieven trekken ze aan, met vertraging; AI versnelt ze.' },
    },
    loops: {
      'differentiation>pricing-power>resilience>reinvestment': 'De herinvesteringsgracht',
      'differentiation>pricing-power>imitation': 'Navolgers halen je in',
    },
    strategies: {
      'hourly-billing': { name: 'Facturatie per uur', description: 'Generalist blijven en factureerbare uren verkopen.' },
      'productised-advisory': { name: 'Gestandaardiseerd advies', description: 'Herhaalbare strategische workshops en toolkits verpakken.' },
    },
    matrix: {
      x: ['Laag', 'Hoog'],
      y: ['Krap', 'Groeiend'],
      scenarios: {
        q1: { name: 'Ambachtelijke premium', narrative: 'Budgetten groeien en routinewerk blijft mensenwerk. Uren houden stand; een gestandaardiseerde gracht groeit het langst.' },
        q2: { name: 'Groei door AI', narrative: 'Budgetten groeien en routinewerk wordt geautomatiseerd. Uren verliezen waarde; navolgers halen je sneller in.' },
        q3: { name: 'Langzaam knellen', narrative: 'Budgetten zijn krap en verandering gaat traag. Uren verliezen terrein; gestandaardiseerd aanbod groeit trager.' },
        q4: { name: 'Automatiseringsrace', narrative: 'Budgetten zijn krap en routinewerk wordt geautomatiseerd. Uren krijgen de hardste klap; gestandaardiseerd advies houdt stand.' },
      },
    },
    walkthrough: {
      'cw-1': {
        title: '1. De krachten van buitenaf',
        note: 'Commoditisering door AI en klantbudgetten zijn de twee kritieke onzekerheden. Hoe meer uren je verkoopt, hoe harder AI je prijszettingsmacht raakt. Budgetten voeden je veerkracht.',
      },
      'cw-2': {
        title: '2. De herinvesteringsgracht',
        note: 'Prijszettingsmacht voedt veerkracht, veerkracht voedt herinvestering, herinvestering verdiept je positionering, en positionering tilt je prijszettingsmacht op. Een versterkende lus.',
      },
      'cw-3': {
        title: '3. Navolgers halen je in',
        note: 'Goede tarieven trekken navolgers aan, maanden later. Wat zij kopiëren, vreet aan je positionering, en AI versnelt ze. Eerst leidt de gracht, dan nemen de navolgers het over. De praktijk start al gevestigd, voorbij het steile deel van haar S-curve, dus de positionering groeit alleen nog trager en vlakt af.',
      },
      'cw-4': {
        title: '4. Je strategische keuze',
        note: 'De inzet op gestandaardiseerd aanbod is de beleidsvariabele. Gestandaardiseerd advies bouwt zo’n half jaar een gracht, dan nemen navolgers het over. Facturatie per uur bouwt er nooit een.',
      },
    },
  },
  'first-model': {
    title: 'Je eerste model',
    description: 'Teken een versterkende lus, geef ze een duwtje, voeg dan een rem toe en kijk hoe ze afvlakt.',
    category: 'Aan de slag',
    factors: {
      customers: { label: 'Klanten', note: 'Mensen die bij je kopen. 50 is het niveau van vandaag.' },
      wom: { label: 'Mond-tot-mondreclame', note: 'Wat klanten aan anderen over je vertellen.' },
      saturation: { label: 'Marktverzadiging', note: 'Hoeveel van de markt je al bereikt hebt. Ze stijgt mee met je klanten.' },
    },
    loops: {
      'customers>wom': 'Groei door mond-tot-mondreclame',
    },
    strategies: {
      baseline: { name: 'Basis' },
    },
    walkthrough: {
      'fm-1': {
        title: '1. Twee variabelen, één lus',
        note: 'Dubbelklik op het canvas om een variabele toe te voegen en sleep van haar bolletje naar een andere variabele om een pijl te tekenen. Klanten brengen mond-tot-mondreclame en mond-tot-mondreclame brengt klanten: die kring is een versterkende lus, R.',
      },
      'fm-2': {
        title: '2. Geef een duwtje',
        note: 'Klik op Simuleren. Beide starten op 50, waar niets duwt, dus de lijnen blijven vlak. Duw onder de grafiek Klanten omhoog en kijk hoe de lus vertrekt.',
      },
      'fm-3': {
        title: '3. Lees de curve',
        note: 'Elke maand komt er meer bij dan de maand ervoor: de curve buigt omhoog, steeds steiler. Dat is exponentiële groei, het kenmerk van een versterkende lus.',
      },
      'fm-4': {
        title: '4. Voeg een rem toe',
        note: 'Klanten vullen de markt. Teken een pijl van Marktverzadiging naar Klanten en zet de werking op Begrenst (⊣). Duw opnieuw: de groei vertraagt en vlakt af. Een balancerende lus, B, neemt het over.',
      },
    },
  },
};

const fr: Record<string, StarterText> = {
  'agency-growth-burnout': {
    title: 'Croissance et épuisement dans une agence',
    description: 'Pourquoi gagner vite des clients érode discrètement la qualité et provoque des départs après un retard.',
    category: 'Limites à la croissance',
    factors: {
      marketing: { label: 'Effort marketing', note: 'L’effort commercial et marketing que vous maîtrisez directement. Une variable de décision.' },
      clients: { label: 'Clients actifs', note: 'Le portefeuille actuel de clients qui génère du chiffre d’affaires et du travail.' },
      workload: { label: 'Charge de travail de l’équipe', note: 'Le niveau de sollicitation de la capacité de production. Une charge élevée augmente erreurs et fatigue.' },
      quality: { label: 'Qualité de service', note: 'Le savoir-faire et la réactivité perçus par le client. S’érode lentement si la charge reste élevée.' },
      wom: { label: 'Bouche-à-oreille', note: 'Les recommandations spontanées de clients satisfaits.' },
      budgets: { label: 'Budgets des clients', note: 'Ce que les clients du marché peuvent dépenser en aide extérieure. Une incertitude critique.' },
      'ai-market': {
        label: 'Adoption de l’IA sur le marché',
        note: 'Le degré d’usage de l’IA chez les clients et les concurrents. Réduit l’effort par client, mais permet aux clients d’en faire plus eux-mêmes. Une incertitude critique.',
      },
      capacity: { label: 'Capacité de production', note: 'Personnes, processus et offres standardisées qui absorbent le travail client. Une variable de décision.' },
      churn: { label: 'Départ de clients', note: 'Les clients qui partent chaque mois : toujours une petite part, davantage quand la qualité du service baisse.' },
    },
    loops: {
      'clients>wom': 'Bouche-à-oreille',
      'churn>clients': 'Attrition naturelle',
      'clients>workload>quality>wom': 'Le frein de la réputation',
      'churn>clients>workload>quality': 'Le frein de l’épuisement',
    },
    strategies: {
      baseline: { name: 'Politique actuelle', description: 'Un marketing régulier avec la capacité de production actuelle.' },
      'push-sales': { name: 'Pousser les ventes', description: 'Un marketing agressif sans capacité de production supplémentaire.' },
      'hire-early': { name: 'D’abord la capacité', description: 'Un marketing modéré et des investissements précoces dans les personnes et une production standardisée.' },
    },
    matrix: {
      x: ['Lente', 'Rapide'],
      y: ['Serrés', 'En hausse'],
      scenarios: {
        q1: { name: 'Premium artisanal', narrative: 'Les budgets augmentent et l’IA se diffuse lentement. Les clients paient pour le savoir-faire humain.' },
        q2: { name: 'Croissance par l’IA', narrative: 'Les budgets augmentent et l’IA se diffuse vite. La production passe à l’échelle, les attentes montent.' },
        q3: { name: 'Lent étranglement', narrative: 'Les budgets sont serrés et l’IA se diffuse lentement. Chaque euro se négocie.' },
        q4: { name: 'Course à l’automatisation', narrative: 'Les budgets sont serrés et l’IA se diffuse vite. Chaque client demande moins de travail, l’équipe peut donc en servir davantage.' },
      },
    },
    walkthrough: {
      'step-1': { title: '1. Le moteur de croissance', note: 'Le marketing attire des clients actifs, et les clients satisfaits alimentent le bouche-à-oreille.' },
      'step-2': {
        title: '2. Le frein caché de la capacité',
        note: 'Plus de clients augmente la charge de travail. Après un retard, une équipe surchargée perd en qualité et les recommandations se tarissent. Les clients dépassent donc ce que l’équipe peut servir puis retombent, au lieu de plafonner en douceur selon une courbe en S.',
      },
      'step-3': {
        title: '3. Forces et choix',
        note: 'Les budgets des clients et l’adoption de l’IA sur le marché sont des incertitudes critiques que vous ne maîtrisez pas. La capacité de production est une variable de décision que vous maîtrisez.',
      },
    },
  },
  'feast-famine-freelancer': {
    title: 'Abondance ou disette pour un indépendant',
    description: 'Pourquoi arrêter de vendre dès que vous êtes occupé crée des creux de chiffre d’affaires prévisibles.',
    category: 'Processus d’équilibrage avec retard',
    factors: {
      'free-time': { label: 'Temps disponible', note: 'Les heures non réservées pour la prospection et les propositions.' },
      outreach: { label: 'Prospection', note: 'Appels, réseautage et propositions envoyées à des clients potentiels.' },
      projects: { label: 'Projets réservés', note: 'Les projets clients payants en cours. La prospection met des mois à se convertir.' },
      cash: { label: 'Coussin de trésorerie', note: 'L’argent sur le compte professionnel.' },
      'sales-time': { label: 'Temps de vente protégé', note: 'Les heures bloquées dans l’agenda pour vendre, quelle que soit la charge. Une variable de décision.' },
      finished: { label: 'Projets terminés', note: 'Les projets achevés chaque mois : environ un cinquième de ce qui est réservé.' },
      costs: { label: 'Frais fixes', note: 'Ce que le freelance dépense chaque mois, quel que soit le travail.' },
    },
    loops: {
      'finished>projects': 'Les projets s’achèvent',
      'free-time>outreach>projects': 'Le balancier abondance-disette',
    },
    strategies: {
      baseline: { name: 'Vendre en réaction' },
      'steady-outreach': { name: 'Une habitude de prospection protégée' },
    },
    walkthrough: {
      'ff-1': { title: '1. La boucle de vente retardée', note: 'Quand vous avez du temps, vous vendez. Les projets arrivent des mois plus tard et vous privent du temps pour vendre.' },
      'ff-2': { title: '2. La trésorerie ressent le retard', note: 'La trésorerie continue de monter pendant des mois après la période la plus chargée, puis baisse pendant que vous cherchez à remplir à nouveau le carnet de commandes. Une habitude de vente protégée rend le travail et la trésorerie plus stables.' },
    },
  },
  'discount-death-spiral': {
    title: 'La spirale des remises',
    description: 'Comment les remises d’urgence sauvent ce mois-ci et affaiblissent la valeur de la marque au trimestre suivant.',
    category: 'Solutions qui échouent',
    factors: {
      pressure: { label: 'Pression sur le chiffre d’affaires', note: 'L’urgence de conclure du chiffre d’affaires avant la fin du mois.' },
      discounts: { label: 'Remises de prix', note: 'La fréquence et l’ampleur des remises ponctuelles.' },
      brand: { label: 'Valeur perçue', note: 'La disposition des clients à payer le plein prix sans négocier.' },
      margin: { label: 'Marge saine', note: 'Le bénéfice conservé par projet après les coûts de production.' },
      'pricing-policy': { label: 'Discipline tarifaire', note: 'La fermeté avec laquelle vous tenez vos prix catalogue et répondez à la pression par de la valeur ajoutée plutôt que par une remise. Une variable de décision.' },
      erosion: { label: 'Érosion de la valeur', note: 'La valeur perçue perdue chaque mois tant que les remises sont fortes ; sous une remise légère, la valeur se rétablit lentement.' },
    },
    loops: {
      'discounts>pressure': 'Le soulagement rapide par la remise',
      'brand>pressure>discounts>erosion': 'La spirale de l’érosion de la valeur',
    },
    strategies: {
      baseline: { name: 'Accorder des remises sous pression' },
      'hold-price': { name: 'Tenir le prix et ajouter de la valeur' },
    },
    walkthrough: {
      'dd-1': { title: '1. La solution rapide', note: 'Quand le chiffre d’affaires semble serré, une remise soulage vite la pression immédiate.' },
      'dd-2': {
        title: '2. Le boomerang retardé',
        note: 'Des remises répétées apprennent aux clients à attendre les rabais. La valeur perçue baisse et la pression future augmente.',
      },
    },
  },
  'ai-adoption-resistance': {
    title: 'Adoption de l’IA et confiance de l’équipe',
    description: 'Pourquoi imposer des outils d’IA donne vite des chiffres d’usage, mais sape les compétences qui rendent l’adoption réelle.',
    category: 'Transfert de charge',
    factors: {
      pressure: { label: 'Pression à l’adoption', note: 'L’écart ressenti entre l’usage de l’IA voulu par la direction et la réalité : le symptôme du problème.' },
      mandates: { label: 'Usage imposé des outils', note: 'Règles et objectifs imposés d’en haut pour utiliser l’IA : la solution symptomatique.' },
      usage: { label: 'Usage visible des outils', note: 'Connexions, prompts et tableaux de bord qui montrent que les outils sont utilisés.' },
      coaching: { label: 'Accompagnement sur le terrain', note: 'Du temps pour apprendre l’IA ensemble sur du vrai travail : la solution fondamentale.' },
      skills: { label: 'Compétences et confiance', note: 'Ce que les gens savent réellement faire avec l’IA, et à quel point ils se sentent en sécurité pour essayer.' },
      adoption: { label: 'Adoption réelle dans le travail', note: 'L’IA intégrée dans la façon dont le travail se fait vraiment, pas seulement affichée.' },
      safety: { label: 'Sécurité psychologique', note: 'Si les gens osent expérimenter, poser des questions et reconnaître leurs erreurs : l’effet secondaire des obligations.' },
      'mandate-policy': { label: 'Politique d’obligation', note: 'La fermeté avec laquelle la direction impose l’usage des outils. Une variable de décision.' },
      'coaching-budget': { label: 'Budget d’accompagnement', note: 'Le temps et l’argent réservés à l’apprentissage sur le terrain. Une variable de décision.' },
      learning: {
        label: 'Apprentissage',
        note: 'Ce que l’équipe apprend chaque mois, moins ce qu’elle oublie. L’accompagnement ne prend que là où l’on ose essayer, et plus les compétences montent, moins il reste à apprendre. Là où l’on ne se sent pas en sécurité, on cesse de pratiquer et on oublie plus vite.',
      },
    },
    loops: {
      'learning>skills': 'L’apprentissage plafonne',
      'mandates>usage>pressure': 'Solution rapide : imposer',
      'adoption>pressure>coaching>learning>skills': 'Vraie solution : l’accompagnement',
      'adoption>pressure>mandates>safety>learning>skills': 'Effet secondaire par la sécurité',
      'adoption>pressure>coaching>safety>learning>skills': 'L’accompagnement construit la sécurité',
    },
    strategies: {
      baseline: { name: 'Politique actuelle', description: 'Quelques obligations, un peu d’accompagnement.' },
      'mandate-only': { name: 'Seulement imposer', description: 'Imposer fermement l’usage des outils et supprimer le budget d’accompagnement.' },
      'coaching-first': { name: 'D’abord sécurité et accompagnement', description: 'Des obligations légères, un budget d’accompagnement généreux.' },
    },
    walkthrough: {
      'ai-1': {
        title: '1. La solution symptomatique',
        note: 'La pression à l’adoption mène aux obligations, les obligations montrent de l’usage, et la pression baisse. Rapide, et visible.',
      },
      'ai-2': {
        title: '2. La solution fondamentale',
        note: 'L’accompagnement développe compétences et confiance, qui rendent l’adoption réelle. Cela fonctionne, mais lentement, et chaque pas est plus petit que le précédent : plus les compétences approchent du sommet, moins il reste à apprendre.',
      },
      'ai-3': {
        title: '3. L’effet secondaire',
        note: 'Les obligations érodent la sécurité psychologique. Là où l’on ne se sent pas en sécurité, l’accompagnement prend moins et les compétences s’effacent : la solution fondamentale s’affaiblit. Avec la politique actuelle, l’adoption réelle progresse pendant environ un an, puis s’érode : la charge s’est déplacée vers les obligations.',
      },
      'ai-4': {
        title: '4. Comparez les stratégies',
        note: 'Seulement imposer pousse l’usage visible très haut, tandis que l’adoption réelle s’effondre et que la sécurité s’épuise en deux ans et demi environ. D’abord sécurité et accompagnement commence moins bien, car la pression à l’adoption monte les premiers mois, puis l’emporte : les compétences plafonnent sous le sommet.',
      },
    },
  },
  'shop-cash-inventory': {
    title: 'Trésorerie et délais de livraison d’un commerce',
    description: 'Comment les délais des fournisseurs vident les rayons, puis mettent la trésorerie sous tension.',
    category: 'Processus d’équilibrage avec retard',
    factors: {
      demand: { label: 'Demande des clients', note: 'La fréquentation locale et l’envie d’achat saisonnière.' },
      stock: { label: 'Stock en rayon', note: 'Les marchandises prêtes à être vendues aujourd’hui. Au départ, une grosse livraison vient d’arriver.' },
      orders: { label: 'Commandes aux fournisseurs', note: 'Les commandes passées quand le stock devient bas.' },
      runway: { label: 'Réserve de trésorerie', note: 'La trésorerie disponible après le paiement anticipé des fournisseurs.' },
      'safety-stock': { label: 'Politique de stock de sécurité', note: 'La marge de stock que vous commandez au-delà des besoins actuels des rayons. Une variable de décision.' },
      sales: { label: 'Ventes', note: 'Ce qui se vend chaque mois : ce que demandent les clients, dans la limite des rayons.' },
    },
    loops: {
      'orders>stock': 'Le retard de réapprovisionnement',
      'sales>stock': 'Les rayons se vident',
    },
    strategies: {
      baseline: { name: 'Recommander quand les rayons se vident' },
      'safety-stock': { name: 'Garder un stock de sécurité' },
    },
    walkthrough: {
      'sh-1': {
        title: '1. Le retard de réapprovisionnement',
        note: 'Des rayons vides déclenchent de grosses commandes qui arrivent des mois plus tard. Le stock oscille entre rupture et surplus.',
      },
      'sh-2': { title: '2. La trésorerie sous tension', note: 'Vous payez les fournisseurs avant l’arrivée des marchandises. La trésorerie baisse donc quelques mois après que les rayons se sont vidés.' },
    },
  },
  'consultancy-2x2-windtunnel': {
    title: 'Futurs d’un cabinet de conseil',
    description: 'Testez la facturation à l’heure face au conseil standardisé dans quatre futurs du marché. Au cœur du modèle, les limites à la croissance : réinvestir creuse un fossé jusqu’à ce que les imitateurs rattrapent.',
    category: 'Scénarios et soufflerie',
    factors: {
      'ai-shift': { label: 'Banalisation par l’IA', note: 'La vitesse à laquelle les analyses de routine et les livrables sont automatisés. Une incertitude critique.' },
      'ai-pressure': { label: 'Pression de l’IA sur les prix', note: 'La part de votre travail que l’IA peut remplacer : la banalisation par l’IA fois votre part d’heures facturées.' },
      differentiation: { label: 'Positionnement unique', note: 'Des cadres propres, des outils et une niche reconnue. Le réinvestissement le fait grandir ; les imitateurs l’érodent.' },
      'pricing-power': { label: 'Pouvoir de fixation des prix', note: 'La capacité à défendre des honoraires sains sans remise.' },
      resilience: { label: 'Résilience de l’entreprise', note: 'Une stabilité et un bénéfice récurrents dans des conditions de marché changeantes.' },
      reinvestment: { label: 'Réinvestissement', note: 'Ce qui va chaque mois dans de nouvelles offres : le bénéfice fois la standardisation.' },
      cbudgets: { label: 'Budgets des clients', note: 'Ce que les clients peuvent dépenser en conseil. Une incertitude critique.' },
      productisation: { label: 'Effort de standardisation', note: 'L’investissement dans des ateliers packagés, des boîtes à outils et des offres reproductibles. Une variable de décision.' },
      imitation: { label: 'Imitation', note: 'Le positionnement que les concurrents copient chaque mois. De bons honoraires les attirent, avec un délai ; l’IA les accélère.' },
    },
    loops: {
      'differentiation>pricing-power>resilience>reinvestment': 'Le fossé du réinvestissement',
      'differentiation>pricing-power>imitation': 'Les imitateurs rattrapent',
    },
    strategies: {
      'hourly-billing': { name: 'Facturation à l’heure', description: 'Rester généraliste et vendre des heures facturables.' },
      'productised-advisory': { name: 'Conseil standardisé', description: 'Packager des ateliers stratégiques et des boîtes à outils reproductibles.' },
    },
    matrix: {
      x: ['Faible', 'Forte'],
      y: ['Serrés', 'En hausse'],
      scenarios: {
        q1: { name: 'Premium artisanal', narrative: 'Les budgets augmentent et le travail de routine reste humain. Les heures tiennent ; un fossé standardisé grandit le plus longtemps.' },
        q2: { name: 'Croissance par l’IA', narrative: 'Les budgets augmentent et le travail de routine est automatisé. Les heures perdent de la valeur ; les imitateurs rattrapent plus vite.' },
        q3: { name: 'Lent étranglement', narrative: 'Les budgets sont serrés et le changement est lent. Les heures perdent du terrain ; les offres standardisées grandissent plus lentement.' },
        q4: { name: 'Course à l’automatisation', narrative: 'Les budgets sont serrés et le travail de routine est automatisé. Les heures sont les plus touchées ; le conseil standardisé tient bon.' },
      },
    },
    walkthrough: {
      'cw-1': {
        title: '1. Les forces extérieures',
        note: 'La banalisation par l’IA et les budgets des clients sont les deux incertitudes critiques. Plus vous vendez d’heures, plus l’IA pèse sur votre pouvoir de fixation des prix. Les budgets nourrissent la résilience.',
      },
      'cw-2': {
        title: '2. Le fossé du réinvestissement',
        note: 'Le pouvoir de fixation des prix nourrit la résilience, la résilience nourrit le réinvestissement, le réinvestissement renforce le positionnement, et le positionnement relève le pouvoir de fixation des prix. Une boucle de renforcement.',
      },
      'cw-3': {
        title: '3. Les imitateurs rattrapent',
        note: 'De bons honoraires attirent des imitateurs, des mois plus tard. Ce qu’ils copient érode votre positionnement, et l’IA les accélère. Le fossé mène d’abord, puis les imitateurs prennent le dessus. Le cabinet démarre déjà établi, au-delà de la partie raide de sa courbe en S : son positionnement ne fait que ralentir puis plafonner.',
      },
      'cw-4': {
        title: '4. Votre choix stratégique',
        note: 'L’effort de standardisation est la variable de décision. Le conseil standardisé creuse un fossé pendant environ six mois, puis les imitateurs prennent le dessus. La facturation à l’heure n’en creuse jamais.',
      },
    },
  },
  'first-model': {
    title: 'Votre premier modèle',
    description: 'Dessinez une boucle de renforcement, donnez-lui un coup de pouce, puis ajoutez un frein et regardez-la se stabiliser.',
    category: 'Pour commencer',
    factors: {
      customers: { label: 'Clients', note: 'Les personnes qui achètent chez vous. 50 est le niveau d’aujourd’hui.' },
      wom: { label: 'Bouche-à-oreille', note: 'Ce que vos clients disent de vous à d’autres.' },
      saturation: { label: 'Saturation du marché', note: 'La part du marché que vous avez déjà atteinte. Elle monte avec vos clients.' },
    },
    loops: {
      'customers>wom': 'Croissance par le bouche-à-oreille',
    },
    strategies: {
      baseline: { name: 'Référence' },
    },
    walkthrough: {
      'fm-1': {
        title: '1. Deux variables, une boucle',
        note: 'Double-cliquez sur le canevas pour ajouter une variable, puis faites glisser son point vers une autre variable pour tracer une flèche. Les clients amènent le bouche-à-oreille et le bouche-à-oreille amène des clients : ce cercle est une boucle de renforcement, R.',
      },
      'fm-2': {
        title: '2. Donnez un coup de pouce',
        note: 'Cliquez sur Simuler. Les deux partent de 50, où rien ne pousse : les lignes restent plates. Sous le graphique, poussez Clients vers le haut et regardez la boucle démarrer.',
      },
      'fm-3': {
        title: '3. Lisez la courbe',
        note: 'Chaque mois ajoute plus que le précédent : la courbe s’incurve vers le haut, de plus en plus raide. C’est la croissance exponentielle, la signature d’une boucle de renforcement.',
      },
      'fm-4': {
        title: '4. Ajoutez un frein',
        note: 'Les clients remplissent le marché. Tracez une flèche de Saturation du marché vers Clients et réglez son action sur Limite (⊣). Poussez à nouveau : la croissance ralentit et se stabilise. Une boucle d’équilibrage, B, a pris le relais.',
      },
    },
  },
};

export const STARTER_TEXT: Partial<Record<Locale, Record<string, StarterText>>> = { nl, fr };

/** A starter model with its words in the given language; English (the source) when there is no overlay. */
export function localizeStarter(model: ScenarioModel, locale: Locale): ScenarioModel {
  const text = STARTER_TEXT[locale]?.[model.meta.id];
  if (!text) return model;
  const m = model.scenarioMatrix;
  const labelIn = (name: string) => {
    const f = model.factors.find((x) => sameName(x.label, name));
    return f ? (text.factors[f.id]?.label ?? null) : null;
  };
  return {
    ...model,
    meta: { ...model.meta, title: text.title, description: text.description, category: text.category },
    factors: model.factors.map((f) => {
      const localized = { ...f, ...(text.factors[f.id] ?? {}) };
      // Formulas are written with the English names; they read the translated names here.
      if (f.formula) localized.formula = renameInFormula(f.formula, (name) => labelIn(name));
      return localized;
    }),
    loopLabels: { ...model.loopLabels, ...text.loops },
    scenarios: model.scenarios.map((s) => ({ ...s, ...(text.strategies[s.id] ?? {}) })),
    scenarioMatrix:
      m && text.matrix
        ? {
            x: { ...m.x, lowLabel: text.matrix.x[0], highLabel: text.matrix.x[1] },
            y: { ...m.y, lowLabel: text.matrix.y[0], highLabel: text.matrix.y[1] },
            scenarios: text.matrix.scenarios,
          }
        : m,
    walkthrough: model.walkthrough.map((w) => ({ ...w, ...(text.walkthrough[w.id] ?? {}) })),
  };
}
