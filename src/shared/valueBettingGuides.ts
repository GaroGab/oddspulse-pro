export type ValueGuideCategory =
  | 'fondamenti'
  | 'matematica'
  | 'bankroll'
  | 'statistica'
  | 'operativita';

export type ValueGuideDifficulty = 'principiante' | 'intermedio' | 'avanzato';

export type ValueToolTarget = 'vb_scanner' | 'vb_calculator' | 'vb_simulator' | 'vb_tracker';

export interface ValueGuideCallout {
  tone: 'tip' | 'warning' | 'math' | 'italy';
  title: string;
  body: string;
}

export interface ValueGuideTable {
  caption: string;
  headers: string[];
  rows: string[][];
}

export interface ValueGuideSection {
  id: string;
  title: string;
  paragraphs: string[];
  formula?: {
    label: string;
    expression: string;
    explanation: string;
  };
  bullets?: string[];
  table?: ValueGuideTable;
  callout?: ValueGuideCallout;
}

export interface ValueGuideChecklistItem {
  id: string;
  label: string;
  detail: string;
}

export interface ValueBettingGuide {
  id: string;
  order: number;
  title: string;
  subtitle: string;
  category: ValueGuideCategory;
  difficulty: ValueGuideDifficulty;
  readMinutes: number;
  summary: string;
  keyTakeaways: string[];
  sections: ValueGuideSection[];
  checklist: ValueGuideChecklistItem[];
  commonMistakes: string[];
  recommendedTool: {
    target: ValueToolTarget;
    label: string;
    description: string;
  };
}

export const VALUE_GUIDE_CATEGORY_LABELS: Record<ValueGuideCategory, string> = {
  fondamenti: 'Fondamenti',
  matematica: 'Matematica & Devig',
  bankroll: 'Bankroll & Kelly',
  statistica: 'CLV & Statistica',
  operativita: 'Stealth ADM & Workflow',
};

export const VALUE_BETTING_GUIDES: ValueBettingGuide[] = [
  {
    id: 'vb-fondamenti',
    order: 1,
    title: 'Cos’è il Value Betting (+EV) e differenze col Matched Betting',
    subtitle: 'Comprendere il valore atteso positivo, perché si guadagna senza bancare e cosa aspettarsi',
    category: 'fondamenti',
    difficulty: 'principiante',
    readMinutes: 7,
    summary:
      'Il Value Betting consiste nello scommettere esclusivamente quando la quota offerta da un bookmaker è superiore alla quota reale ("fair") dell’evento. A differenza del Matched Betting non richiede bonus né coperture in Exchange: il profitto emerge matematicamente sul volume di centinaia o migliaia di giocate.',
    keyTakeaways: [
      'Una Value Bet esiste ogni volta che Quota Bookmaker × Probabilità Reale > 1 (EV > 0%).',
      'Non serve "indovinare" le partite né battere gli analisti: basta battere il prezzo di mercato.',
      'Nel breve periodo domina la varianza; nel lungo periodo (500–2.000+ bet) l’edge matematico converge.',
      'Matched Betting e Value Betting sono due mondi distinti: bankroll, tracciamento e mentalità vanno tenuti separati.',
    ],
    sections: [
      {
        id: 'definizione-ev',
        title: '1. Il concetto di Valore Atteso (+EV): l’esempio della moneta truccata',
        paragraphs: [
          'Immagina di lanciare una moneta perfettamente equilibrata: Testa esce il 50% delle volte e Croce il 50%. La quota matematica equa ("Fair Odds") è esattamente 2.00 (= 1 / 0.50). Se un bookmaker ti paga Testa a 1.90, perdi in media 5€ ogni 100€ giocati (-5% EV). Se invece, per un ritardo di aggiornamento o una distorsione di mercato, un bookmaker ti offre Testa a 2.10, la stessa identica scommessa ha un Valore Atteso positivo del +5%.',
          'Su un singolo lancio puoi comunque perdere il 50% delle volte: una Value Bet perdente NON è una scommessa sbagliata, così come una scommessa negativa (-EV) vinta non diventa una buona decisione. Se ripeti quel lancio 1.000 volte puntando 20€ a colpo (20.000€ di volume), vincerai statisticamente circa 500 volte (+11.000€ netti) e perderai 500 volte (-10.000€), generando un profitto atteso di +1.000€.',
        ],
        formula: {
          label: 'Formula fondamentale dell’Expected Value (EV%)',
          expression: 'EV% = (Probabilità Reale × Quota Soft − 1) × 100  =  (Quota Soft / Fair Odds − 1) × 100',
          explanation:
            'Con probabilità reale p = 47.62% (Fair Odds 2.10) e quota trovata su un bookmaker ADM pari a 2.25: EV% = (2.25 / 2.10 − 1) × 100 = +7.14%. Su 30€ di stake, il valore atteso matematico è +2.14€.',
        },
      },
      {
        id: 'confronto-mb-arb-vb',
        title: '2. Matched Betting vs Arbitraggio (Surebet) vs Value Betting',
        paragraphs: [
          'Molti utenti arrivano al Value Betting dopo aver esaurito i Bonus Benvenuto del Matched Betting. Capire le differenze strutturali tra i tre approcci è indispensabile per evitare errori fatali di gestione del capitale.',
        ],
        table: {
          caption: 'Confronto operativo tra i tre approcci matematici alle scommesse',
          headers: ['Caratteristica', 'Matched Betting', 'Surebet / Arbitraggio', 'Value Betting (+EV)'],
          rows: [
            ['Fonte del profitto', 'Bonus e promozioni dei bookmaker', 'Differenza di quota tra 2+ siti', 'Quota soft superiore alla quota fair'],
            ['Copertura / Bancata', 'Sempre (Exchange o Punta-Punta)', 'Sempre (tutti gli esiti coperti)', 'Mai (si accetta la varianza)'],
            ['Varianza breve periodo', 'Quasi nulla (profitto certo)', 'Nulla (profitto certo a match)', 'Alta (downswing di 100–300 bet possibili)'],
            ['ROI / Yield sul volume', 'Dipende dai bonus (alto all’inizio)', '1% – 3% per singola surebet', '2% – 6% sul volume totale'],
            ['Capitale immobilizzato', 'Alto (responsabilità Exchange)', 'Molto alto (tutti i lati coperti)', 'Snello (solo la puntata singola)'],
            ['Velocità di esecuzione', 'Rilassata', 'Critica (rischio cambio quota su 2 siti)', 'Rapida (1 sola puntata da piazzare)'],
            ['Scalabilità nel tempo', 'Limitata dalle promo disponibili', 'Limitata da gubbing rapido', 'Alta con rotazione bookmaker + volume'],
          ],
        },
        callout: {
          tone: 'tip',
          title: 'Perché conviene separare i bankroll',
          body: 'Nel Matched Betting il saldo cresce in modo lineare e prevedibile. Nel Value Betting puoi fare +400€ in una settimana e -250€ in quella successiva pur giocando sempre a +4% EV. Tenere bankroll e Tracker completamente separati (come in OddsPulse Pro) impedisce alla varianza del Value Betting di distorcere i conti del Matched Betting.',
        },
      },
      {
        id: 'aspettative-realistiche',
        title: '3. Aspettative realistiche: volume, edge e crescita del capitale',
        paragraphs: [
          'Un value bettor disciplinato sui bookmaker italiani ADM e internazionali ottiene mediamente un edge reale (verificato dal CLV) tra il +2.5% e il +5.5% e riesce a piazzare tra 15 e 50 scommesse al giorno nelle giornate ricche di calcio, tennis e basket.',
          'Con un bankroll di 1.000€ e stake medio di 20€ (2% del bankroll), 500 scommesse in un mese generano 10.000€ di turnover: con uno yield medio del +3.5%, il profitto atteso mensile è di circa +350€ (+35% sul bankroll), pur attraversando fisiologiche oscillazioni giornaliere e settimanali.',
        ],
      },
    ],
    checklist: [
      {
        id: 'chk-1',
        label: 'Ho definito un bankroll dedicato esclusivamente al Value Betting',
        detail: 'Separa fisicamente o contabilmente il capitale destinato al Value Betting dal saldo Matched Betting.',
      },
      {
        id: 'chk-2',
        label: 'Accetto che anche le singole Value Bet perfette perdano spesso',
        detail: 'Una quota 2.50 con +6% EV perde comunque quasi il 58% delle volte: il risultato si giudica su centinaia di bet.',
      },
      {
        id: 'chk-3',
        label: 'Ho impostato Bankroll, Frazione Kelly e Cap % nel Tracker / Scanner Value',
        detail: 'Evita puntate a sensazione fin dalla prima scommessa.',
      },
    ],
    commonMistakes: [
      'Giudicare la strategia dopo 30 o 50 scommesse (campione dominato quasi totalmente dal caso).',
      'Bancare una Value Bet sull’Exchange "per paura di perdere": così paghi la commissione Exchange e azzeri quasi sempre il valore.',
      'Inseguire le perdite alzando lo stake durante un downswing.',
    ],
    recommendedTool: {
      target: 'vb_scanner',
      label: 'Apri Scanner Value +EV',
      description: 'Esplora subito le opportunità +EV rilevate in tempo reale dallo scraper.',
    },
  },
  {
    id: 'vb-sharp-vs-soft',
    order: 2,
    title: 'Bookmaker Sharp vs Soft: da dove nasce il valore reale',
    subtitle: 'Come Pinnacle, gli Exchange e il Consenso di Mercato smascherano i ritardi dei bookmaker ADM',
    category: 'fondamenti',
    difficulty: 'principiante',
    readMinutes: 8,
    summary:
      'Non serve costruire complessi modelli predittivi sugli expected goals (xG) per fare Value Betting profittevole. Il "top-down value betting" sfrutta l’efficienza dei mercati sharp (Pinnacle e Betting Exchange) per individuare quote disallineate sui bookmaker ricreativi ("soft").',
    keyTakeaways: [
      'I bookmaker Sharp (Pinnacle) accettano limiti enormi e giocatori vincenti: le loro quote incorporano tutte le informazioni globali.',
      'I Betting Exchange (Betfair, Smarkets) aggregano la liquidità di trader professionisti con spread minimi.',
      'I bookmaker Soft (ADM italiani e retail EU) applicano margini più alti (5–9%) e aggiornano più lentamente le linee.',
      'In Italia attenzione ai "Palpable Errors" (errori palesi di quota ADM): EV sopra il 18–20% vanno verificati con estrema cautela.',
    ],
    sections: [
      {
        id: 'top-down-vs-bottom-up',
        title: '1. Approccio Top-Down vs Bottom-Up',
        paragraphs: [
          'Esistono due scuole nel Value Betting: l’approccio Bottom-Up (costruire un modello statistico/ML proprietario per stimare le probabilità di un singolo campionato) e l’approccio Top-Down (usare il prezzo dei mercati più liquidi ed efficienti al mondo come stima della probabilità reale).',
          'Il Top-Down Value Betting è lo standard utilizzato da piattaforme come RebelBetting, Trademate Sports e OddsJam: invece di tentare di essere più bravi di sindacati da milioni di euro che scommettono su Pinnacle, li usi come bussola per colpire i bookmaker soft lenti ad adeguarsi.',
        ],
      },
      {
        id: 'benchmark-confronto',
        title: '2. I 4 Benchmark disponibili nello Scanner di OddsPulse Pro',
        paragraphs: [
          'Ogni benchmark ha punti di forza specifici a seconda del campionato, dell’orario e della liquidità disponibile:',
        ],
        table: {
          caption: 'Come scegliere il Benchmark Sharp nello Scanner Value +EV',
          headers: ['Benchmark', 'Come calcola la Fair Odds', 'Quando usarlo'],
          rows: [
            ['Sharp Blend (Consigliato)', '60% Pinnacle deviggato + 40% Exchange Order Book (fallback automatico)', 'Uso quotidiano: massimo equilibrio tra precisione e copertura eventi'],
            ['Solo Pinnacle', 'Devigging puro (Shin/Power/OR) sul mercato completo di Pinnacle', 'Massimo rigore sharp su calcio top, tennis ATP/WTA e basket NBA/Eurolega'],
            ['Solo Exchange', 'Midpoint Punta/Banca su Betfair/Smarkets/Betflag filtrato per liquidità e spread', 'Ideale vicino al calcio d’inizio (0–6h) quando la liquidità Exchange esplode'],
            ['Consenso di Mercato', 'Media ponderata deviggata di tutti i bookmaker (Wisdom of the Crowd)', 'Utile su campionati/mercati ADM dove Pinnacle non quota ma ci sono 6–12 bookmaker'],
          ],
        },
      },
      {
        id: 'palpable-errors-adm',
        title: '3. Mercato Italiano ADM ed Errori di Quota Palesi ("Palp Errors")',
        paragraphs: [
          'In Italia i concessionari ADM (Sisal, SNAI, Eurobet, GoldBet, Lottomatica, Planetwin365, bet365, Betsson, Betflag, WilliamHill, PokerStars, Gioco Digitale, NetBet, Stanleybet, 888sport, LeoVegas) operano sotto regolamentazione statale con lavagne tipicamente tra il 105% e il 109%.',
          'Quando una notizia improvvisa (infortunio di un titolare, turnover ufficiale, movimento di sindacati asiatici) fa crollare la quota su Pinnacle da 2.20 a 1.95, molti bookmaker ADM impiegano da 30 secondi a diversi minuti prima di riallineare il proprio feed: quella finestra temporale è il terreno ideale del Value Betting.',
        ],
        callout: {
          tone: 'italy',
          title: 'Attenzione agli errori palesi di quota (EV > 20%)',
          body: 'Se lo Scanner segnala un EV del +35% o +50%, quasi certamente si tratta o di un errore di abbinamento squadre oppure di una "quota palesemente errata" (es. 5.50 anziché 1.55). Le norme ADM consentono ai bookmaker di annullare (void) o chiedere revisione sulle quote palesemente invertite, oltre ad attirare subito attenzione manuale sul tuo conto. Per questo il filtro predefinito di OddsPulse limita l’EV massimo al 18%.',
        },
      },
    ],
    checklist: [
      {
        id: 'chk-sharp-1',
        label: 'Ho attivato Pinnacle e almeno 2 Exchange nel Motore Scraping',
        detail: 'Più fonti sharp sono attive, più solido è il calcolo delle Fair Odds.',
      },
      {
        id: 'chk-sharp-2',
        label: 'Verifico sempre che il mercato abbia almeno 4–5 bookmaker a confronto',
        detail: 'Nel Drawer controlla la tabella comparativa: una vera Value Bet spicca chiaramente sopra il mercato, ma in modo credibile.',
      },
      {
        id: 'chk-sharp-3',
        label: 'Evito EV anomali > 20% senza verifica manuale sul sito del bookmaker',
        detail: 'Protegge sia da palp error sia da errori di feed temporanei.',
      },
    ],
    commonMistakes: [
      'Usare il Consenso di Mercato con solo 2 o 3 bookmaker soft: la media di 2 soft non è sharp.',
      'Fidarsi di quote Exchange con 5€ di liquidità e spread larghissimi (es. Punta 2.00 / Banca 2.30).',
      'Ignorare la freschezza del feed: una quota di 4 minuti fa su un aggregatore potrebbe essere già scesa sul bookmaker.',
    ],
    recommendedTool: {
      target: 'vb_scanner',
      label: 'Configura Benchmark nello Scanner',
      description: 'Confronta Sharp Blend, Pinnacle, Exchange e Consenso sui mercati live.',
    },
  },
  {
    id: 'vb-devigging',
    order: 3,
    title: 'Matematica del Devigging: Shin, Power, Odds Ratio e Moltiplicativo',
    subtitle: 'Come rimuovere correttamente l’aggio (vig) da una quota sharp senza cadere nel favorite-longshot bias',
    category: 'matematica',
    difficulty: 'intermedio',
    readMinutes: 9,
    summary:
      'Anche Pinnacle ha un margine (circa 2–3.5% sui mercati principali). Prima di confrontare una quota soft con Pinnacle devi rimuovere il vig ("devigging"). La scelta del modello matematico è cruciale sui mercati a 3 vie (1X2) e sugli sfavoriti.',
    keyTakeaways: [
      'La somma delle probabilità implicite (1/O₁ + 1/O₂ + …) supera sempre 100%: l’eccedenza è l’overround (vig).',
      'Il metodo Moltiplicativo distribuisce il vig in modo proporzionale ma sovrastima le probabilità degli sfavoriti (favorite-longshot bias).',
      'Il modello di Shin (1993 / Jullien-Salanié) modella il volume degli insider (z) ed è il gold standard per il calcio 1X2.',
      'Power Method e Odds Ratio (Cheung) sono eccellenti alternative non lineari per favoriti netti e quote estreme.',
    ],
    sections: [
      {
        id: 'overround-bias',
        title: '1. Overround e Favorite-Longshot Bias',
        paragraphs: [
          'Prendiamo una partita di Serie A su Pinnacle con quote 1X2: Casa 1.45, Pareggio 4.70, Trasferta 7.50. Le probabilità implicite grezze sono 68.97% + 21.28% + 13.33% = 103.58% (overround del 3.58%).',
          'Il bookmaker NON spalma quel 3.58% in modo uniforme! Per proteggersi dagli scommettitori informati e dalla tendenza del pubblico a sovrascommettere sugli outsider ad alta quota, i bookmaker caricano proporzionalmente MOLTO più margine sullo sfavorito a 7.50 che sul favorito a 1.45. Se usi un devigging ingenuo (moltiplicativo), ottieni una fair odds troppo bassa sullo sfavorito e generi falsi segnali +EV proprio sui longshot!',
        ],
      },
      {
        id: 'cinque-metodi',
        title: '2. I 5 metodi di Devigging implementati in OddsPulse Pro',
        paragraphs: [
          'Siano πᵢ = 1 / Oᵢ le probabilità implicite grezze degli n esiti e S = Σ πᵢ la lavagna totale. Ecco come operano i cinque algoritmi:',
        ],
        table: {
          caption: 'Confronto tecnico dei 5 modelli di rimozione dell’aggio',
          headers: ['Modello', 'Principio matematico', 'Comportamento su sfavoriti', 'Uso consigliato'],
          rows: [
            ['Shin (Default)', 'Risolve il parametro insider z ∈ [0,1) tale che Σ pᵢ(z) = 1', 'Corregge realisticamente il longshot bias', 'Calcio 1X2, mercati a 3 vie, uso generale'],
            ['Power Method', 'Trova esponente k > 1 tale che Σ πᵢᵏ = 1 (pᵢ = πᵢᵏ)', 'Penalizza progressivamente gli sfavoriti', 'Tennis H2H, Basket, favoriti pesanti'],
            ['Odds Ratio (Cheung)', 'Scala gli odds-ratio di un fattore costante c > 1', 'Simmetrico sulle log-odds, molto stabile', 'Confronto accademico (Buchdahl) & calcio'],
            ['Moltiplicativo', 'pᵢ = πᵢ / S (divisione lineare per la lavagna)', 'Troppo generoso sugli sfavoriti (falsi +EV)', 'Solo linee equilibrate ~1.90 / 1.90 (O/U, BTTS)'],
            ['Additivo', 'pᵢ = πᵢ − (S − 1) / n (sottrazione fissa)', 'Molto conservativo / aggressivo su outsider', 'Stress test conservativo su quote alte'],
          ],
        },
        formula: {
          label: 'Formula esatta di Shin (Jullien & Salanié, 1994) per n esiti',
          expression: 'pᵢ(z) = [ √( z² + 4(1 − z) · πᵢ² / S ) − z ] / [ 2(1 − z) ]   con  Σ pᵢ(z) = 1',
          explanation:
            'Il parametro z misura la frazione teorica di volume proveniente da scommettitori informati (insider). OddsPulse risolve z con bisezione numerica a precisione 10⁻¹² in meno di un millisecondo.',
        },
      },
      {
        id: 'esempio-pratico-devig',
        title: '3. Esempio pratico: differenza tra Moltiplicativo e Shin su uno sfavorito',
        paragraphs: [
          'Riprendiamo il match 1.45 / 4.70 / 7.50 (overround 3.58%). Sul segno "2" (Trasferta 7.50): il metodo Moltiplicativo stima una Fair Odds di 7.77. Il modello di Shin (con z ≈ 3.4%) stima una Fair Odds di 8.21, e il Power Method circa 8.35!',
          'Se un bookmaker ADM offre il "2" a 8.00: il Moltiplicativo griderebbe "+3.0% EV — Scommetti!", mentre Shin ti salva da una trappola rivelando che la giocata è in realtà a -2.5% EV. Confronta sempre più modelli nel Calcolatore EV & Devig quando valuti quote sopra 3.50!',
        ],
        callout: {
          tone: 'math',
          title: 'Regola d’oro per i principianti',
          body: 'Tieni Shin (o Power) come predefinito nello Scanner. Se una Value Bet risulta positiva con Shin, Power e Odds Ratio contemporaneamente ("consenso tra modelli" visibile nel Drawer), la probabilità che l’edge sia genuino sale drasticamente.',
        },
      },
    ],
    checklist: [
      {
        id: 'chk-devig-1',
        label: 'Uso Shin o Power come modello predefinito per 1X2 e quote > 2.50',
        detail: 'Evita il metodo Moltiplicativo sugli outsider per prevenire falsi positivi.',
      },
      {
        id: 'chk-devig-2',
        label: 'Ho provato il comparatore multi-modello nel Calcolatore EV & Devig',
        detail: 'Osserva visivamente quanto cambiano le fair odds tra 1.90/1.90 e 1.35/3.50/8.00.',
      },
    ],
    commonMistakes: [
      'Confrontare la quota soft direttamente con la quota Pinnacle SENZA rimuovere il vig (sottostima o distorce il vero EV).',
      'Usare il devig Moltiplicativo su quote 5.00–12.00 e accumulare perdite sistematiche sugli sfavoriti.',
      'Fare devig di un mercato incompleto (es. solo 2 segni su 3 in un 1X2).',
    ],
    recommendedTool: {
      target: 'vb_calculator',
      label: 'Apri Calcolatore EV & Devig',
      description: 'Testa in tempo reale tutti i 5 modelli di devigging su quote 2-way, 3-way e N-way.',
    },
  },
  {
    id: 'vb-kelly-bankroll',
    order: 4,
    title: 'Bankroll Management & Criterio di Kelly (Frazionario e Stealth)',
    subtitle: 'Come dimensionare matematicamente ogni puntata per massimizzare la crescita senza rischiare la rovina',
    category: 'bankroll',
    difficulty: 'intermedio',
    readMinutes: 8,
    summary:
      'Trovare buone Value Bet è solo metà del lavoro: uno staking sbagliato può bruciare anche un giocatore con +5% di edge reale. Il Criterio di Kelly Frazionario con Cap massimo e arrotondamento Stealth è lo standard dei professionisti.',
    keyTakeaways: [
      'Il Criterio di Kelly proporziona la puntata sia all’edge (+EV%) sia alla quota: a parità di EV, una quota alta richiede stake minore.',
      'Full Kelly (1.0x) è teoricamente ottimale solo con probabilità esatte al 100%, ma causa drawdown fino al 60–80%: NON usarlo mai.',
      'Quarter Kelly (0.25x) cattura circa il 44% della crescita logaritmica massima con appena 1/4 della volatilità (scelta ideale).',
      'Applica sempre un Cap massimo (2%–3% del bankroll per bet) e riduci lo stake se hai molte giocate simultanee.',
    ],
    sections: [
      {
        id: 'formula-kelly',
        title: '1. Perché Kelly batte lo Stake Fisso (Flat Betting)',
        paragraphs: [
          'Con lo stake fisso (es. sempre 20€) punti la stessa cifra sia su una quota 1.60 al +6% EV sia su una quota 6.00 al +2% EV. Ma la seconda giocata ha un edge tre volte più piccolo e una varianza enormemente più alta!',
          'Il Criterio di Kelly risolve il problema dividendo l’edge per la vincita netta unitaria (O − 1): più alta è la quota, più piccolo è lo stake, stabilizzando la volatilità del bankroll.',
        ],
        formula: {
          label: 'Formula di Kelly Frazionario',
          expression: 'f* = (p · O − 1) / (O − 1) = EV / (O − 1)      →      Stake = Bankroll × min( f* × k , Cap% )',
          explanation:
            'Esempio: Bankroll 1.000€, Quota Soft O = 2.50, EV = +6% (0.06). Full Kelly f* = 0.06 / 1.50 = 4.0% (40€). Con Quarter Kelly (k = 0.25): 1.0% = 10€. Se la quota fosse stata 5.00 con lo stesso +6% EV, f* sarebbe 0.06 / 4 = 1.5%, e Quarter Kelly solo 3.75€.',
        },
      },
      {
        id: 'confronto-frazioni',
        title: '2. Quale frazione di Kelly scegliere?',
        paragraphs: [
          'Nel mondo reale le nostre Fair Odds sono sempre stime affette da piccolo errore. Se sovrastimi il tuo edge del +2% e usi Full Kelly, la crescita logaritmica diventa addirittura negativa! Usare una frazione compresa tra 0.20x e 0.35x garantisce robustezza matematica.',
        ],
        table: {
          caption: 'Profili di Kelly Frazionario consigliati per il Value Betting',
          headers: ['Profilo', 'Moltiplicatore k', 'Cap Max %', 'Drawdown tipico', 'Ideale per'],
          rows: [
            ['Ultra-Conservativo', '0.15x – 0.20x', '1.5% – 2%', '10% – 18%', 'Principianti, bankroll piccolo o quote alte (> 3.0)'],
            ['Quarter Kelly (Standard)', '0.25x – 0.30x', '2.5% – 3%', '15% – 25%', 'La maggior parte dei value bettor ADM (Consigliato)'],
            ['Half Kelly (Pro)', '0.50x', '4% – 5%', '25% – 40%', 'Solo con >1.000 bet di storico a CLV positivo dimostrato'],
            ['Full Kelly (Sconsigliato)', '1.00x', 'Nessuno', '50% – 85%', 'Mai consigliato su mercati sportivi reali'],
          ],
        },
      },
      {
        id: 'simultaneous-stealth',
        title: '3. Scommesse Simultanee e Arrotondamento Stealth',
        paragraphs: [
          'Due accorgimenti pratici essenziali: (1) Scommesse simultanee: se domenica pomeriggio hai 20 scommesse aperte nello stesso orario, l’esposizione complessiva non dovrebbe mai superare il 20–25% del bankroll totale; usa il selettore "Bet Simultanee" nel Calcolatore Kelly per scalare le puntate nei weekend pieni. (2) Arrotondamento Stealth: non puntare mai cifre come 17.43€ su un bookmaker ADM — arrotonda sempre a multipli puliti di 5€ (o 1€ per bankroll sotto i 500€).',
        ],
        callout: {
          tone: 'warning',
          title: 'Distribuzione del capitale sui bookmaker ADM',
          body: 'Evita di tenere l’intero bankroll su 1–2 siti. Distribuisci il capitale (es. 150–250€ per sito su 5–8 bookmaker ADM + una riserva liquida su conto/e-wallet per ribilanciare rapidamente i siti dove incassi o perdi).',
        },
      },
    ],
    checklist: [
      {
        id: 'chk-kelly-1',
        label: 'Ho impostato Quarter Kelly (0.25x) o inferiore con Cap massimo ≤ 3%',
        detail: 'Protegge il bankroll da errori di stima del modello e varianza.',
      },
      {
        id: 'chk-kelly-2',
        label: 'Ho attivato l’arrotondamento Stealth (€5 o €1) nello Scanner',
        detail: 'Scommesse tonde riducono i flag automatici dei sistemi antifrode ADM.',
      },
      {
        id: 'chk-kelly-3',
        label: 'Non supero mai il 25% del bankroll in esposizione simultanea aperta',
        detail: 'Controlla sempre il KPI "Esposizione Aperta" nel Tracker Value.',
      },
    ],
    commonMistakes: [
      'Usare Full Kelly o puntare il 5–10% del bankroll su una singola Value Bet.',
      'Piazzare due volte sullo stesso evento esiti correlati (es. Vittoria Casa 1 + Over 2.5 sulla stessa squadra) raddoppiando il rischio nascosto.',
      'Non aggiornare il bankroll di riferimento dopo crescite o cali significativi (±20%).',
    ],
    recommendedTool: {
      target: 'vb_calculator',
      label: 'Apri Calcolatore Kelly & Bankroll',
      description: 'Calcola lo stake ottimale singolo e per scommesse simultanee con arrotondamento stealth.',
    },
  },
  {
    id: 'vb-clv-statistica',
    order: 5,
    title: 'Closing Line Value (CLV), Z-Score e p-Value: provare la propria abilità',
    subtitle: 'Come misurare se stai realmente battendo il mercato indipendentemente dalla fortuna di breve periodo',
    category: 'statistica',
    difficulty: 'avanzato',
    readMinutes: 9,
    summary:
      'I risultati economici delle prime 200 scommesse sono quasi puro rumore statistico. Il Closing Line Value (CLV) e il test di significatività di Joseph Buchdahl (Z-score e p-value) sono gli unici strumenti oggettivi per validare la tua strategia.',
    keyTakeaways: [
      'La Closing Line (quota di Pinnacle/Exchange al fischio d’inizio) è la miglior stima conosciuta della probabilità reale.',
      'Se batti costantemente la Closing Line no-vig (CLV medio > +1.5%), il profitto di lungo periodo è matematicamente atteso.',
      'Il CLV converge 10 volte più velocemente del profitto reale: già dopo 100–200 bet ti dice se il tuo setup funziona.',
      'Il p-value misura la probabilità che il tuo profitto sia dovuto al caso: sotto 0.05 (1 su 20) inizia la prova statistica.',
    ],
    sections: [
      {
        id: 'cose-clv',
        title: '1. Perché il CLV è la metrica regina del Value Betting',
        paragraphs: [
          'Man mano che si avvicina il calcio d’inizio, sul mercato arrivano formazioni ufficiali, meteo, notizie interne e milioni di euro dei sindacati sharp. Per questo la "Closing Line" (la quota su Pinnacle o Betfair pochi minuti prima del fischio d’inizio, privata del vig) è considerata dagli studi accademici la stima più accurata della realtà sportiva.',
          'Se hai piazzato Inter vincente a 2.15 sei ore prima del match e la quota Fair No-Vig di Pinnacle chiude a 2.02, il tuo CLV è (2.15 / 2.02 − 1) = +6.44%. Anche se l’Inter pareggia al 94°, hai preso una decisione eccellente. Al contrario, se stai vincendo ma il tuo CLV medio è -2.0%, stai semplicemente avendo fortuna e prima o poi la regressione verso la media azzererà i guadagni.',
        ],
        formula: {
          label: 'Closing Line Value (No-Vig CLV%)',
          expression: 'CLV% = ( Quota Piazzata / Fair Odds di Chiusura − 1 ) × 100',
          explanation:
            'Usa sempre la quota di chiusura SENZA aggio (deviggata). Se registri la quota grezza di Pinnacle alla chiusura, ricorda che contiene ancora ~2–3% di margine.',
        },
      },
      {
        id: 'buchdahl-zscore',
        title: '2. Separare abilità e fortuna: Z-Score, p-Value e "1 su X" (Buchdahl)',
        paragraphs: [
          'L’analista Joseph Buchdahl ha dimostrato come misurare la significatività statistica di un rendimento nelle scommesse. Sotto l’ipotesi nulla di "abilità zero" (p₀ = 1/O), la varianza di ogni unità puntata a quota O è (O − 1). Sommando le varianze esatte di tutte le scommesse (quote eterogenee), otteniamo lo Z-score:',
        ],
        formula: {
          label: 'Test di significatività bet-by-bet (Quote eterogenee)',
          expression: 'Z = Profitto Totale / √( Σ [ Stakeᵢ² · (Quotaᵢ − 1) ] )     →     p-value = P(N(0,1) ≥ Z)',
          explanation:
            'Un p-value di 0.02 significa "1 su 50": un giocatore privo di abilità avrebbe solo il 2% di possibilità di ottenere per pura fortuna quel profitto. Il Tracker Value di OddsPulse calcola automaticamente questa formula esatta sul tuo diario!',
        },
        table: {
          caption: 'Quante scommesse servono per dimostrare l’edge (Quota media 2.20, p < 0.05)',
          headers: ['Edge / Yield Reale', 'Bet per p < 0.05 (95% conf.)', 'Bet per p < 0.01 (99% conf.)', 'Interpretazione pratica'],
          rows: [
            ['+2.0% Yield', '~8.100 scommesse', '~16.200 scommesse', 'Serve volume enorme; affidati al CLV!'],
            ['+4.0% Yield', '~2.030 scommesse', '~4.060 scommesse', 'Standard solido su 3–6 mesi di operatività'],
            ['+6.0% Yield', '~900 scommesse', '~1.800 scommesse', 'Edge eccellente, evidenza in ~2 mesi'],
            ['+8.0% Yield', '~510 scommesse', '~1.015 scommesse', 'Molto alto, verifica sempre qualità/palp'],
          ],
        },
      },
    ],
    checklist: [
      {
        id: 'chk-clv-1',
        label: 'Registro la Closing Odds sulle mie Value Bet almeno a campione (o tutte)',
        detail: 'Nel Tracker Value puoi inserire la quota di chiusura direttamente in tabella con un clic.',
      },
      {
        id: 'chk-clv-2',
        label: 'Controllo che il CLV medio rimanga positivo (> +1%) dopo 100+ scommesse',
        detail: 'Se il CLV è negativo dopo 150 bet, rivedi benchmark, timing o filtri dello Scanner.',
      },
    ],
    commonMistakes: [
      'Smettere di fare Value Betting dopo un mese sfortunato nonostante un CLV medio del +3.5%.',
      'Alzare gli stake dopo una serie fortunata di 40 bet con CLV negativo.',
      'Confrontare il proprio CLV contro la chiusura di un bookmaker soft (che ha 8% di aggio) invece che contro Pinnacle o Exchange.',
    ],
    recommendedTool: {
      target: 'vb_tracker',
      label: 'Apri Tracker Value & CLV',
      description: 'Monitora Profitto Reale vs EV Cumulativo, CLV medio e p-Value esatto del tuo diario.',
    },
  },
  {
    id: 'vb-varianza-psicologia',
    order: 6,
    title: 'Varianza, Downswing e Psicologia del Value Bettor',
    subtitle: 'Prepararsi matematicamente alle serie negative con le simulazioni Monte Carlo',
    category: 'statistica',
    difficulty: 'intermedio',
    readMinutes: 7,
    summary:
      'La causa numero uno di fallimento nel Value Betting non è la matematica, ma l’abbandono emotivo durante un downswing del tutto normale. Il Simulatore Monte Carlo ti mostra in anticipo la realtà della varianza.',
    keyTakeaways: [
      'Anche con un ottimo +4% di edge a quota media 2.20, c’è circa il 20–25% di probabilità di essere in perdita dopo 100 bet.',
      'Una serie di 8–12 sconfitte consecutive è statisticamente normale su un campione di 1.000 scommesse a quota 2.30.',
      'Abbassare la quota media massima (es. range 1.50–3.20) riduce drasticamente la varianza rispetto a puntare quote 5.00+.',
      'La disciplina del processo (EV + CLV + Kelly) conta più del risultato della singola giornata.',
    ],
    sections: [
      {
        id: 'anatomia-downswing',
        title: '1. Perché anche un +4% EV può perdere per settimane',
        paragraphs: [
          'La varianza di una singola scommessa cresce in modo quadratico rispetto alla quota: puntare a quota 4.00 ha circa 3 volte la deviazione standard di una puntata a quota 2.00. In un campione di 500 bet con +4% EV e quota media 2.40, il percorso mediano chiude in solido profitto, ma il 5° percentile (il caso sfortunato 1 su 20) può ancora trovarsi vicino al pareggio o leggermente sotto.',
          'Prima di iniziare con denaro reale, apri il Simulatore Varianza Monte Carlo di OddsPulse Pro, imposta il tuo bankroll, la tua quota media e il tuo Kelly: osserva il "Max Drawdown P95" e la "Serie Negativa P95". Chiediti onestamente se riusciresti a sopportare psicologicamente quel drawdown senza cambiare metodo. Se la risposta è no, abbassa la frazione di Kelly (es. da 0.35x a 0.20x) o limita la quota massima a 3.00.',
        ],
        callout: {
          tone: 'tip',
          title: 'Il trucco della quota massima per i primi 500 bet',
          body: 'Quando inizi, filtrare lo Scanner su quote comprese tra 1.50 e 3.00 (escludendo quote altissime 4.50–10.00) abbatte la varianza e riduce la durata dei downswing, aiutandoti a costruire fiducia e a verificare la convergenza verso la linea dell’EV.',
        },
      },
      {
        id: 'regole-mentali',
        title: '2. Le 5 regole d’oro anti-tilt',
        paragraphs: [
          'Tratta il Value Betting come un fondo quantitativo, non come tifo sportivo:',
        ],
        bullets: [
          'Non guardare le partite su cui hai scommesso: genera stress emotivo e bias di conferma.',
          'Valuta i risultati per blocchi di almeno 250–500 scommesse, mai per singolo giorno.',
          'Fissa una routine giornaliera (es. 2 sessioni da 30 minuti) e rispetta i filtri predefiniti.',
          'Se il Tracker mostra Profitto Reale sotto la curva EV Cumulativo ma CLV positivo, stai solo attraversando varianza: continua con calma.',
          'Non "recuperare" mai una giornata storta aumentando la frazione di Kelly o forzando giocate con EV < 1.5%.',
        ],
      },
    ],
    checklist: [
      {
        id: 'chk-var-1',
        label: 'Ho eseguito una simulazione Monte Carlo di almeno 500 bet sul mio profilo',
        detail: 'Conosco il drawdown P95 e la serie perdente massima attesa del mio piano.',
      },
      {
        id: 'chk-var-2',
        label: 'Ho impostato una quota massima coerente con la mia tolleranza alla varianza',
        detail: 'Consigliato 3.00–3.50 all’inizio, fino a 4.50–5.00 con bankroll maturo.',
      },
    ],
    commonMistakes: [
      'Cambiare strategia ogni volta che arrivano 15 bet negative di fila.',
      'Rimuovere i filtri di qualità pur di piazzare più scommesse in una giornata con pochi eventi.',
      'Scommettere sull’esito "a sensazione" scartando le Value Bet sulle squadre che non ti piacciono.',
    ],
    recommendedTool: {
      target: 'vb_simulator',
      label: 'Apri Simulatore Varianza Monte Carlo',
      description: 'Stress-testa bankroll, drawdown P95, Risk of Ruin e lunghezza dei downswing.',
    },
  },
  {
    id: 'vb-stealth-adm',
    order: 7,
    title: 'Longevità Account ADM & Tecniche Anti-Limitazione (Stealth)',
    subtitle: 'Come funzionano gli algoritmi di profilazione dei bookmaker italiani e come prolungare la vita dei conti',
    category: 'operativita',
    difficulty: 'avanzato',
    readMinutes: 8,
    summary:
      'I bookmaker soft ADM guadagnano dai giocatori ricreativi e limitano gli account che battono sistematicamente la closing line ("gubbing"). Conoscere le regole stealth permette di moltiplicare il profitto estraibile da ogni singolo conto.',
    keyTakeaways: [
      'La limitazione (gubbing) è fisiologica nel Value Betting sui soft bookmaker: va gestita come un costo operativo previsto.',
      'I sistemi di risk-management guardano soprattutto il CLV, il tipo di campionato/mercato e le puntate con decimali anomali.',
      'Arrotonda sempre gli stake (€5/€10), privilegia campionati principali e non puntare mai il massimale esatto.',
      'Usa la scheda "Salute Bookmaker ADM" nel Tracker per ruotare i conti e monitorare segnali di limitazione.',
    ],
    sections: [
      {
        id: 'come-limitano',
        title: '1. Cosa fa scattare gli algoritmi di limitazione ADM',
        paragraphs: [
          'Un bookmaker non ti limita semplicemente perché vinci una schedina fortunata: ti limita perché il tuo profilo statistico assomiglia a quello di un trader o di un software scanner. I segnali principali analizzati dai trader ADM sono:',
        ],
        bullets: [
          'Battuta sistematica della Closing Line (CLV costantemente alto su 30–80 giocate).',
          'Focus esclusivo su campionati minori o mercati illiquidi (Serie C, giovanili, ITF tennis, leghe esotiche).',
          'Importi non arrotondati generati da formule (es. 23.47€, 41.82€) o puntate ripetute esattamente al massimale consentito.',
          'Scommesse piazzate pochi secondi dopo un crollo improvviso delle quote asiatiche/Pinnacle.',
          'Prelievi continui subito dopo ogni deposito senza lasciare saldo operativo.',
        ],
      },
      {
        id: 'protocollo-stealth',
        title: '2. Protocollo Stealth pratico per massimizzare la durata dei conti',
        paragraphs: [
          'Nessun trucco rende un conto eterno se batti la closing line per mesi, ma applicare buone abitudini può fare la differenza tra durare 40 scommesse (200€ estratti) e durarne 400 (2.000€+ estratti):',
        ],
        table: {
          caption: 'Checklist operativa Stealth sui bookmaker italiani ADM',
          headers: ['Area', 'Cosa FARE (Profilo Naturale)', 'Cosa EVITARE (Red Flag)'],
          rows: [
            ['Stake', 'Multipli puliti di €5 o €10 (€15, €20, €25, €30, €50)', 'Decimali strani (€17.34) o max stake ripetuto'],
            ['Campionati', 'Top campionati calcio (Serie A, Premier, Liga, UCL), ATP/WTA, NBA', 'Solo leghe minori sconosciute alle 3 di notte'],
            ['Timing', 'Scommettere 1–12 ore prima del match, quando le linee sono più liquide', 'Colpire solo errori di apertura 5 giorni prima'],
            ['Frequenza', 'Ruotare su 6–10 bookmaker ADM invece di martellarne 1 solo', 'Piazzare 30 value bet al giorno sullo stesso conto'],
            ['Cassa', 'Pochi prelievi programmati (es. 1–2 al mese) quando il saldo cresce', 'Depositare e prelevare ogni 2 giorni'],
            ['Errori quota', 'Saltare palp error evidenti (EV > 20%)', 'Sfruttare errori palesi di inversione quote'],
          ],
        },
        callout: {
          tone: 'italy',
          title: 'Rotazione conti e tracciamento stato',
          body: 'Nella sezione Tracker Value → "Salute Bookmaker ADM" puoi contrassegnare ogni bookmaker come Sano, Sotto Osservazione (es. tempi di accettazione più lenti o primi tagli di massimale) oppure Limitato, così puoi escluderlo con un clic dai filtri dello Scanner.',
        },
      },
    ],
    checklist: [
      {
        id: 'chk-stealth-1',
        label: 'Uso arrotondamento Stealth €5 o €10 su tutti i bookmaker ADM',
        detail: 'Impostabile direttamente nella barra parametri dello Scanner Value +EV.',
      },
      {
        id: 'chk-stealth-2',
        label: 'Ho aperto e finanziato almeno 5–6 bookmaker ADM per distribuire il volume',
        detail: 'Meno pressione sul singolo operatore = vita del conto molto più lunga.',
      },
      {
        id: 'chk-stealth-3',
        label: 'Tengo aggiornato lo stato salute dei miei conti nel Tracker Value',
        detail: 'Segnala subito se un bookmaker riduce il massimale o rallenta l’accettazione.',
      },
    ],
    commonMistakes: [
      'Fare sia abuso aggressivo di bonus benvenuto sia Value Betting estremo nello stesso giorno su un conto appena aperto.',
      'Re-scommettere la stessa partita 4 volte di fila sullo stesso sito dopo un rifiuto parziale di stake.',
      'Usare il filtro "Tutte le competizioni" puntando ciecamente su campionati minori con limiti bassissimi.',
    ],
    recommendedTool: {
      target: 'vb_tracker',
      label: 'Gestisci Salute Bookmaker nel Tracker',
      description: 'Monitora stato dei conti ADM, yield per bookmaker e segnali di limitazione.',
    },
  },
  {
    id: 'vb-workflow-quotidiano',
    order: 8,
    title: 'Workflow Quotidiano & Checklist Operativa del Value Bettor',
    subtitle: 'Dalla scansione live alla verifica quota, piazzamento, registrazione e controllo CLV in 5 passi',
    category: 'operativita',
    difficulty: 'principiante',
    readMinutes: 6,
    summary:
      'Mettere insieme tutti gli strumenti di OddsPulse Pro in una routine snella, ripetibile e priva di errori operativi.',
    keyTakeaways: [
      'Una sessione ben strutturata dura 20–40 minuti prima delle fasce orarie di picco (12:00–14:30 e 17:00–20:00).',
      'Verifica sempre la quota live nel Drawer e sul sito del bookmaker PRIMA di piazzare: se è scesa sotto la Fair Odds, salta.',
      'Registra ogni giocata in 1 clic dal Drawer nel Tracker Value per non perdere traccia di EV, varianza e CLV.',
      'Una volta a settimana fai audit su EV Cumulativo vs Profitto Reale, CLV medio e distribuzione del bankroll.',
    ],
    sections: [
      {
        id: 'routine-5-passi',
        title: '1. Il ciclo operativo in 5 passi',
        paragraphs: [
          'Segui sempre questa sequenza standard per mantenere alta qualità esecutiva:',
        ],
        bullets: [
          'Passo 1 — Stato Fonti: controlla in alto nella TitleBar che Pinnacle e gli Exchange siano verdi/attivi (se serve premi "Aggiorna Quote" o apri Motore Scraping).',
          'Passo 2 — Filtro Scanner: seleziona il preset adatto (es. "ADM Safe 2–10% EV" o "Top Campionati"), verifica che Bankroll e Kelly siano aggiornati e imposta il calendario sulle prossime 12–24 ore.',
          'Passo 3 — Ispezione nel Drawer: clicca sulla Value Bet con Confidence alta (≥ 75). Controlla la tabella di tutti i bookmaker, il consenso tra i 5 modelli di devig (Shin / Power / OR) e premi "Verifica Live" per confermare che né il soft né lo sharp si siano mossi.',
          'Passo 4 — Piazzamento & Registrazione: apri il sito del bookmaker, verifica che la quota sia ancora >= quota minima +EV, piazza lo stake arrotondato Stealth e clicca "Registra nel Tracker Value" (1 clic precompila evento, quota, fair odds, EV% e stake).',
          'Passo 5 — Chiusura & CLV: prima dell’inizio (o a fine giornata) aggiorna esito (Vinta/Persa/Void) e, quando possibile, annota la Closing Odds di Pinnacle/Exchange per alimentare la metrica CLV.',
        ],
      },
      {
        id: 'preset-filtri',
        title: '2. Configurazioni consigliate per iniziare subito',
        paragraphs: [
          'Ecco i parametri ottimali per i primi 30 giorni di Value Betting su bookmaker italiani ADM:',
        ],
        table: {
          caption: 'Setup consigliato per i primi 30 giorni',
          headers: ['Parametro', 'Valore consigliato', 'Motivazione'],
          rows: [
            ['Benchmark', 'Sharp Blend (Pinnacle + Exchange)', 'Massima affidabilità e copertura mercati'],
            ['Modello Devig', 'Shin (con check Power/OR nel Drawer)', 'Protegge dal favorite-longshot bias'],
            ['Range EV%', '2.0% – 12.0%', 'Esclude edge marginali e possibili palp error'],
            ['Range Quote', '1.45 – 3.50', 'Contiene la varianza nei primi 500 bet'],
            ['Frazione Kelly', '0.25x (Quarter Kelly) • Cap 2.5%', 'Crescita solida con drawdown gestibile'],
            ['Arrotondamento Stealth', '€5 (o €1 se bankroll < €500)', 'Aspetto naturale sui bookmaker ADM'],
            ['Orizzonte temporale', 'Prossime 12–24 ore', 'Quote sharp già mature, meno rischio news improvvise'],
          ],
        },
        callout: {
          tone: 'tip',
          title: 'Usa lo Split-Screen di OddsPulse Pro!',
          body: 'Nelle Impostazioni (strumento condiviso) puoi affiancare OddsPulse a sinistra o destra dello schermo con 1 clic: tieni lo Scanner Value aperto da un lato e il browser con i bookmaker ADM dall’altro per dimezzare i tempi di esecuzione.',
        },
      },
    ],
    checklist: [
      {
        id: 'chk-wf-1',
        label: 'Ho testato il flusso completo Scanner → Drawer → Verifica Live → Tracker Value',
        detail: 'Assicurati di saper registrare una bet in meno di 10 secondi.',
      },
      {
        id: 'chk-wf-2',
        label: 'Ho fissato un giorno fisso a settimana per l’audit CLV / Varianza / Bankroll',
        detail: 'La revisione settimanale evita decisioni impulsive giornaliere.',
      },
    ],
    commonMistakes: [
      'Piazzare senza ricontrollare che la quota sul bookmaker non sia appena scesa sotto la Fair Odds.',
      'Dimenticare di registrare le scommesse perdenti nel Tracker (distorce completamente Yield, p-value e bankroll).',
      'Scommettere su eventi tra 5 giorni quando Pinnacle ha ancora limiti bassi e linee poco efficienti.',
    ],
    recommendedTool: {
      target: 'vb_scanner',
      label: 'Inizia dallo Scanner Value +EV',
      description: 'Applica il preset "ADM Safe" e trova subito le migliori quote di valore.',
    },
  },
];
