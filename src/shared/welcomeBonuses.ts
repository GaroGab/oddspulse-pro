import type { BetMode, SourceId } from './types';
import type { WelcomeBonusSimulationModel } from './welcomeBonusSimulator';

export const WELCOME_BONUSES_LAST_UPDATED = '2026-11-30';

export type WelcomeBonusCategory = 'sport' | 'exchange' | 'casino_fallback';

export type WelcomeBonusTier = 'S' | 'A' | 'B' | 'C';

export type WelcomeBonusDifficulty = 'principiante' | 'intermedio' | 'avanzato';

export type WelcomeBonusStepPhase =
  | 'setup'
  | 'qualificante'
  | 'sblocco'
  | 'conversione'
  | 'prelievo';

export type RegistrationMethodTag = 'standard' | 'spid_recommended' | 'cie_recommended';

export interface WelcomeBonusToolAction {
  target: 'oddsmatcher' | 'multiodds' | 'calculator' | 'external';
  label: string;
  presetMode?: BetMode;
  url?: string;
}

export interface WelcomeBonusStep {
  id: string;
  stepNumber: number;
  phase: WelcomeBonusStepPhase;
  title: string;
  exactAction: string;
  description: string;
  mathTip?: string;
  warning?: string;
  toolAction?: WelcomeBonusToolAction;
}

export interface WelcomeBonusTermsSummary {
  bonusStructure: string;
  rolloverRule: string;
  minOddsRule: string;
  minLegs: number | null;
  excludedPayments: string[];
  validityRule: string;
  conversionCap: string;
  criticalWarnings: string[];
}

export interface WelcomeBonusGuide {
  id: string;
  sourceId: SourceId;
  /** Altri SourceId dello stesso operatore che condividono un unico conto gioco (es. Sportsbook + Exchange) */
  relatedSourceIds?: SourceId[];
  bookmakerName: string;
  url: string;
  category: WelcomeBonusCategory;
  /** Obbligatorio per category === 'casino_fallback': spiega con i numeri perché lo sport è stato scartato */
  categoryReason?: string;
  tier: WelcomeBonusTier;
  difficulty: WelcomeBonusDifficulty;
  headline: string;
  summary: string;
  promoCode: string | null;
  registrationMethod: RegistrationMethodTag;
  registrationNote: string;
  estimatedTimeLabel: string;
  expiryDays: number;
  strategyTags: string[];
  termsSummary: WelcomeBonusTermsSummary;
  simulationModel: WelcomeBonusSimulationModel;
  steps: WelcomeBonusStep[];
}

export interface ExcludedWelcomeSite {
  sourceId: SourceId;
  siteName: string;
  region: string;
  reasonShort: string;
  sportAudit: string;
  casinoAudit: string;
  note?: string;
  url: string;
}

export const WELCOME_BONUS_GUIDES: WelcomeBonusGuide[] = [
  // =========================================================================
  // 1. BET365.IT — SPORT (TIER S)
  // =========================================================================
  {
    id: 'bet365_sport_welcome',
    sourceId: 'bet365_it',
    bookmakerName: 'bet365.it',
    url: 'https://www.bet365.it/',
    category: 'sport',
    tier: 'S',
    difficulty: 'avanzato',
    headline: '100% fino a 500€ sul primo deposito (Singole ≥ 3.00 · 30 giorni)',
    summary:
      'Il bonus sportivo ADM dal valore assoluto più alto e con scadenza comoda (30 giorni): singole ammesse a quota ≥ 3.00 senza limiti restrittivi di puntata. Con la strategia Bust-Out in modalità Rollover il profitto atteso supera i 410€ su deposito 500€ (ma è scalabile anche a 100€–200€ per bankroll ridotti).',
    promoCode: null,
    registrationMethod: 'standard',
    registrationNote:
      'Registrazione standard + richiesta manuale offerta in "Il mio conto → Offerte" entro 7 giorni (eventuali codici presentazione non aumentano il massimale).',
    estimatedTimeLabel: '2–6 giorni (scad. 30gg)',
    expiryDays: 30,
    strategyTags: ['Singole Ammesse', 'Scadenza 30gg Comoda', 'Bust-Out Rollover', 'Scalabile'],
    termsSummary: {
      bonusStructure: '100% sul primo versamento qualificante da 5€ fino a 500€ di saldo bonus.',
      rolloverRule:
        'Sblocco con 1x deposito refertato; prelievo dopo 10x l’importo del bonus (es. 5.000€ su bonus 500€).',
      minOddsRule:
        'Quota minima 3.00 su singole (oppure almeno una selezione ≥ 3.00 nelle multiple).',
      minLegs: 1,
      excludedPayments: ['PayPal', 'Paysafecard'],
      validityRule:
        '7 giorni per richiedere/attivare l’offerta; 30 giorni completi dall’accredito per completare il rollover.',
      conversionCap: 'Nessun cap penalizzante sul profitto bancabile.',
      criticalWarnings: [
        'NON depositare con PayPal o Paysafecard: usa Carta di debito/credito o Bonifico.',
        'Esclusi dal rollover: Cash Out, scommesse nulle (push), Asian Handicap, Somma Gol Asiatica, Ippica e Virtuali.',
        'La quota minima 3.00 richiede liquidità Exchange adeguata (responsabilità ~2.2x–3x la puntata): se hai bankroll ridotto scala il deposito a 100€–200€ nel simulatore.',
      ],
    },
    simulationModel: {
      defaultDeposit: 500,
      minDeposit: 50,
      maxDeposit: 500,
      scalableDeposit: true,
      baseRecommendedBankroll: 1650,
      components: [
        {
          kind: 'qualifying_bet',
          label: 'Qualificante 1x deposito (singole ≥ 3.00)',
          depositMultiplier: 1,
          scalesWithDeposit: true,
          legs: 1,
          avgLegOdds: 3.3,
          deadlineDays: 7,
          typicalStakePerTicket: 250,
          settlementIncludedInDeadline: true,
        },
        {
          kind: 'rollover_bustout',
          label: 'Rollover 10x Bonus (strategia Bust-Out)',
          pctOfDeposit: 100,
          maxAmount: 500,
          rolloverMultiplier: 10,
          legs: 1,
          avgLegOdds: 3.5,
          maxStakePerBet: 500,
          typicalStakePerTicket: 250,
          deadlineDays: 30,
          settlementIncludedInDeadline: true,
        },
      ],
    },
    steps: [
      {
        id: 'bet365_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrazione, convalida e deposito con metodo idoneo',
        exactAction:
          'Apri conto su bet365.it, valida il documento e deposita 500€ (o l’importo scelto nel simulatore) con Carta Visa/Mastercard.',
        description:
          'Completa l’iscrizione ed effettua il primo deposito qualificante (minimo 5€, ottimale 500€ se disponi di ~1.650€ sull’Exchange, oppure 100€–200€ se preferisci iniziare con responsabilità ridotta).',
        warning: 'Evita tassativamente PayPal e Paysafecard per il primo deposito: non qualificano per l’offerta.',
        toolAction: { target: 'external', label: 'Apri bet365.it', url: 'https://www.bet365.it/' },
      },
      {
        id: 'bet365_s2',
        stepNumber: 2,
        phase: 'setup',
        title: 'Richiedi manualmente l’offerta entro 7 giorni',
        exactAction:
          'Vai in "Il mio conto" → "Offerte" → "Offerte disponibili" e clicca "Richiedi" prima di scommettere.',
        description:
          'Su bet365 il bonus non si attiva in automatico al deposito: va reclamato esplicitamente entro 7 giorni dalla registrazione/versamento.',
      },
      {
        id: 'bet365_s3',
        stepNumber: 3,
        phase: 'qualificante',
        title: 'Piazza la scommessa qualificante 1x a quota ≥ 3.00',
        exactAction:
          'Scommetti il valore del deposito (es. 500€, anche diviso in 2×250€) su singole a quota ≥ 3.00 in modalità Normale entro 7 giorni.',
        description:
          'Usa l’Oddsmatcher filtrando su bet365 con quota minima 3.00 e rating ≥ 96.5% (mercati liquidi 1X2 o Over/Under 2.5 di calcio). Banca l’esito opposto sull’Exchange.',
        mathTip:
          'Se dividi 500€ in 2 singole da 250€ su eventi non sovrapposti dimezzi la responsabilità istantanea richiesta sull’Exchange.',
        warning:
          'Mai usare Cash Out e mai puntare su Asian Handicap, Somma Gol Asiatica o mercati rimborsabili (DNB/push).',
        toolAction: { target: 'oddsmatcher', label: 'Cerca quote ≥ 3.00 in Oddsmatcher', presetMode: 'normal' },
      },
      {
        id: 'bet365_s4',
        stepNumber: 4,
        phase: 'sblocco',
        title: 'Attiva la strategia Bust-Out sul saldo Bonus (1° tentativo)',
        exactAction:
          'Una volta accreditato il bonus (500€), punta l’intero bonus su una singola liquida a quota 3.20–4.00 usando il Calcolatore in modalità Rollover.',
        description:
          'Inserisci nel Calcolatore Pro: modalità Rollover, Saldo Reale attuale su bet365, Saldo Bonus 500€, Rollover rimanente 5.000€, Rating stimato 96.5%. Punta su bet365 e banca esattamente la cifra calcolata.',
        mathTip:
          'A quota 3.50 c’è il 71% di probabilità che la puntata perda su bet365: in quel caso il saldo si azzera, il rollover 10x si chiude all’istante e incassi subito ~+440€ sull’Exchange!',
        toolAction: { target: 'calculator', label: 'Apri Calcolatore Rollover', presetMode: 'rollover' },
      },
      {
        id: 'bet365_s5',
        stepNumber: 5,
        phase: 'conversione',
        title: 'Se la prima giocata vince su bet365: completa il rollover nei 30 giorni',
        exactAction:
          'Se la scommessa vince su bet365 (prob. ~29%), prosegui con singole da 250€–500€ a quota ≥ 3.00 (rating ≥ 96.5%) fino al completamento dei 5.000€ entro 30 giorni.',
        description:
          'Con 30 giorni a disposizione e singole da 250€ (~20 singole totali, meno di 1 al giorno), anche il caso peggiore lineare si completa comodamente mantenendo circa +307€ netti (a rating 96.5%).',
        toolAction: { target: 'oddsmatcher', label: 'Apri Oddsmatcher', presetMode: 'rollover' },
      },
      {
        id: 'bet365_s6',
        stepNumber: 6,
        phase: 'prelievo',
        title: 'Verifica completamento rollover e prelievo',
        exactAction:
          'Attendi che il saldo bonus passi a saldo prelevabile e registra il profitto netto nel Tracker.',
        description:
          'Non richiedere alcun prelievo prima che la barra del rollover sia al 100% o il saldo bonus sia azzerato sull’Exchange, pena la decadenza immediata dei fondi bonus.',
      },
    ],
  },

  // =========================================================================
  // 2. BETFLAG.IT / BETFLAG EXCHANGE — CASINÒ LIVE CIE +EV (TIER S RISCHIO ZERO!)
  // =========================================================================
  {
    id: 'betflag_casino_cie_welcome',
    sourceId: 'betflag_it',
    relatedSourceIds: ['betflag_exchange'],
    bookmakerName: 'Betflag.it',
    url: 'https://www.betflag.it/',
    category: 'casino_fallback',
    categoryReason:
      'Scartati sia lo Sport Deposito (scaglioni 24x–47x fino a 235.000€ di volume, matematicamente in perdita oltre i 50€!) sia il pacchetto CIE Slot 5.000€ (10×500€ a 50x = 25.000€ per tranche in SOLI 2 giorni/48 ore, con una nuova tranche ogni 24h: a spin prudenti da 0.50€ richiederebbe 32 ore di gioco continuo in 48h — fisicamente impraticabile!). Al contrario, il Bonus Registrazione CIE "1.000€ Casinò Live" (5 tranche × 200€ attivate ogni 2 giorni, turnover SOLO 5x = 1.000€, cap 100€/tranche) è pienamente completabile in ~2.8 ore per tranche su Blackjack Live (contribuzione 25%, RTP ~99.4%) con probabilità di conversione ~58%–75% ed EV ~+280€ a rischio 0,00€!',
    tier: 'S',
    difficulty: 'intermedio',
    headline: 'Casinò Live +EV: 1.000€ Senza Deposito CIE (5×200€, turnover SOLO 5x · 48h)',
    summary:
      'Miglior bonus senza deposito a rischio ZERO realmente completabile entro la scadenza: con CIE scegli "1.000€ Casinò Live" (5 tranche da 200€ attivate ogni 2 giorni senza sovrapposizioni, turnover 5x, cap 100€ Real Bonus ciascuna). Su Blackjack Live (strategia base RTP ~99.4%, contrib. 25%) bastano ~2.8 ore a tranche (~400 mani da 10€) per un EV stimato di ~+280€ senza depositare 1 euro!',
    promoCode: null,
    registrationMethod: 'cie_recommended',
    registrationNote:
      'Usa OBBLIGATORIAMENTE la CIE (Carta d’Identità Elettronica) e seleziona il Bonus Senza Deposito "Casinò Live" (1.000€). Convalida subito SMS ed Email.',
    estimatedTimeLabel: '10 giorni (~2.5h ogni 2gg)',
    expiryDays: 2,
    strategyTags: ['Rischio 0,00 €', 'Turnover 5x Fattibile', 'Blackjack Live 99.4%', 'CIE 1.000€'],
    termsSummary: {
      bonusStructure:
        '1.000€ senza deposito CIE Casinò Live suddivisi in 5 tranche da 200€ su provider Live (Playtech / Pragmatic Play), attivate a distanza di 2 giorni l’una dall’altra.',
      rolloverRule:
        'Turnover 5x (= 1.000€ nominali) per ciascuna tranche da 200€. Su Blackjack Live con contribuzione 25% equivalgono a 4.000€ di giocate (~400 mani da 10€, ~2.8 ore). Real Bonus convertito da rigiocare 1x.',
      minOddsRule:
        'Tavoli Live dei provider indicati nella tranche (Playtech / Pragmatic Play). Verifica sempre la percentuale esatta nella sezione "Tabelle di conversione Welcome Bonus" di BetFlag.',
      minLegs: null,
      excludedPayments: ['Nessun deposito richiesto! (Obbligatoria convalida CIE, email e cellulare)'],
      validityRule:
        'Ogni tranche dura 2 giorni (48 ore) dall’attivazione e la successiva parte solo dopo 48 ore (zero sovrapposizioni!).',
      conversionCap:
        'Cap massimo convertibile 100€ Real Bonus per ciascuna delle 5 tranche (massimo totale 500€ Real Bonus).',
      criticalWarnings: [
        'NON scegliere il pacchetto CIE Slot 5.000€ se non hai 8+ ore libere ogni 24–48h: 50x su 500€ sono 25.000€ di spin in 48 ore (impossibile a spin bassi!). Il Casinò Live 5x è nettamente più rapido e sostenibile.',
        'NON scegliere lo Sport Deposito sopra i 50€ (scaglioni 24x–47x in perdita matematica). I bonus di benvenuto BetFlag sono mutuamente esclusivi in registrazione.',
        'Prima di sederti al tavolo verifica nella pagina "Tabelle di conversione Welcome Bonus" di BetFlag che il tavolo Blackjack Live (Playtech/Pragmatic) scelto contribuisca al 25% (evita tavoli esclusi o al 2.5%).',
        'Dopo la conversione del bonus CIE, le sezioni Poker e Carte possono restare bloccate per 30 giorni (l’Exchange resta comunque utilizzabile).',
      ],
    },
    simulationModel: {
      defaultDeposit: 0,
      minDeposit: 0,
      maxDeposit: 0,
      scalableDeposit: false,
      baseRecommendedBankroll: 0,
      isPureCasino: true,
      components: [
        {
          kind: 'casino_live_table',
          label: '5 Tranche CIE Casinò Live × 200€ (5x @25% Blackjack Live, cap 100€)',
          bonusPerTranche: 200,
          tranches: 5,
          wageringMultiplier: 5,
          conversionCapPerTranche: 100,
          rtp: 0.994,
          betPerHand: 10,
          contributionPct: 25,
          secPerHand: 25,
          deadlineDays: 2,
          seed: 777,
        },
      ],
    },
    steps: [
      {
        id: 'bfl_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrati con CIE selezionando Bonus Senza Deposito Casinò Live (1.000€)',
        exactAction:
          'Apri conto su Betflag.it tramite CIE, seleziona il Bonus Registrazione "Casinò Live" (5×200€) e convalida subito Email e numero di cellulare.',
        description:
          'Non depositare nulla. Questa scelta è nettamente superiore sia allo Sport (scaglioni punitivi) sia alle Slot CIE 5.000€ (25.000€ in 48h insostenibili a spin prudenti) e lascia libero l’Exchange Betflag.',
        warning:
          'Assicurati di selezionare il comparto Casinò Live durante la registrazione CIE: la scelta non è modificabile dopo l’apertura.',
        toolAction: { target: 'external', label: 'Apri Betflag.it', url: 'https://www.betflag.it/' },
      },
      {
        id: 'bfl_s2',
        stepNumber: 2,
        phase: 'setup',
        title: 'Verifica la Tabella di Conversione del provider attivo nella tranche',
        exactAction:
          'Prima di giocare la tranche da 200€, apri su Betflag "Info Giochi → Tabelle di conversione Welcome Bonus" e individua un tavolo Blackjack Live (es. Speed Blackjack / All Bets Blackjack Playtech o Pragmatic) con contribuzione 25%.',
        description:
          'A contribuzione 25%, i 1.000€ di turnover (5x) richiedono 4.000€ di mani giocate. A strategia base Blackjack (RTP ~99.4%) la perdita matematica attesa su 4.000€ è di soli ~24€ a fronte di 200€ di bonus!',
        warning:
          'Evita tavoli con contribuzione inferiore (es. 2.5% o 0%) e non fare mai puntate opposte vietate (es. Rosso+Nero simultanei alla Roulette).',
      },
      {
        id: 'bfl_s3',
        stepNumber: 3,
        phase: 'sblocco',
        title: 'Completa il 5x su Blackjack Live entro 48 ore con strategia base',
        exactAction:
          'Gioca con tabella strategia base Blackjack (puntata fissa 5€–10€ a mano, senza side bet!) per ~400 mani da 10€ (~2.5–3 ore comode nell’arco delle 48 ore) fino al 100% del turnover.',
        description:
          'Partendo da 200€ con perdita attesa di soli ~24€, hai ~58%–75% di probabilità di chiudere il turnover con saldo ben sopra i 100€, ottenendo il CAP pieno di 100€ in Real Bonus!',
        mathTip:
          'Se hai ~5 ore nelle 48 ore e abbassi la mano a 5€, riduci la varianza e la probabilità di chiudere al CAP sale fino al ~75% (~+350€ EV totale sulle 5 tranche)! Mai giocare le side bet (RTP ~93%).',
      },
      {
        id: 'bfl_s4',
        stepNumber: 4,
        phase: 'conversione',
        title: 'Rigioca 1x il Real Bonus convertito (max 100€/tranche)',
        exactAction:
          'Appena il bonus converte in Real Bonus (fino a 100€), rigiocalo 1 sola volta (1x) su Blackjack Live strategia base a puntate piccole (1€–5€) per renderlo prelevabile.',
        description:
          'Il rigioco 1x su Blackjack Live trattiene mediamente oltre il 99% del Real Bonus (~99€ prelevabili per ogni tranche convertita!).',
      },
      {
        id: 'bfl_s5',
        stepNumber: 5,
        phase: 'prelievo',
        title: 'Ripeti ogni 2 giorni per tutte e 5 le tranche e preleva',
        exactAction:
          'Segna sul calendario l’attivazione di ciascuna delle 5 tranche (giorni 1, 3, 5, 7, 9) così da non farne scadere nessuna nelle 48h, poi preleva il profitto totale.',
        description:
          'Zero euro rischiati, zero overlap tra le tranche e un impegno di tempo pienamente sostenibile (~1.4 ore al giorno per 10 giorni).',
      },
    ],
  },

  // =========================================================================
  // 3. GIOCO DIGITALE — SPORT (TIER S)
  // =========================================================================
  {
    id: 'giocodigitale_sport_welcome',
    sourceId: 'giocodigitale_it',
    bookmakerName: 'Gioco Digitale',
    url: 'https://www.giocodigitale.it/it/sports',
    category: 'sport',
    tier: 'S',
    difficulty: 'intermedio',
    headline: '100% fino a 200€ Real Bonus Sport (3x deposito @ 3.50 in 7 giorni)',
    summary:
      'Uno dei migliori rapporti tempo/profitto in Italia: singole ammesse per qualificazione 3x a quota ≥ 3.50 (600€ volume) che sbloccano 200€ di Real Bonus 1x. Profitto netto pulito di circa +172€, ma ATTENZIONE: i 7 giorni includono il giorno stesso della registrazione!',
    promoCode: null,
    registrationMethod: 'standard',
    registrationNote:
      'Registrazione standard + primo deposito e completamento 3x tassativamente entro 7 giorni (giorno di apertura incluso).',
    estimatedTimeLabel: '2–4 giorni (scad. 7gg)',
    expiryDays: 7,
    strategyTags: ['Singole Ammesse', 'Real Bonus 1x', 'Scadenza 7gg Stretta', 'Alto ROI'],
    termsSummary: {
      bonusStructure: '100% sul primo deposito fino a 200€ in Real Bonus Sport (+ 5€ Bingo).',
      rolloverRule:
        'Sblocco: movimentare 3x il deposito (600€ su dep. 200€) con saldo reale entro 7 giorni. Real Bonus: rigioco 1x (max 100€ per singola giocata bonus).',
      minOddsRule: 'Quota minima complessiva 3.50 per le scommesse qualificanti (singole ammesse!).',
      minLegs: 1,
      excludedPayments: ['Maestro', 'Skrill', 'Neteller', 'Paysafecard'],
      validityRule:
        '7 giorni tassativi dalla data di registrazione (giorno di apertura incluso) per deposito e qualificante 3x.',
      conversionCap: 'Max 100€ di bonus per singola schedina (quindi 2 giocate da 100€).',
      criticalWarnings: [
        'Deposita ESCLUSIVAMENTE con Visa, Mastercard o Postepay (il circuito Maestro e gli e-wallet sono esclusi!).',
        'I 7 giorni decorrono dal giorno stesso della registrazione: iscriviti di giovedì/venerdì quando il weekend calcistico permette di chiudere 3–6 singole in 48 ore.',
        'Il tetto per giocata bonus è 100€: spezza i 200€ di Real Bonus in 2 scommesse singole da 100€.',
      ],
    },
    simulationModel: {
      defaultDeposit: 200,
      minDeposit: 20,
      maxDeposit: 200,
      scalableDeposit: true,
      baseRecommendedBankroll: 750,
      components: [
        {
          kind: 'qualifying_bet',
          label: 'Qualificante 3x deposito (singole ≥ 3.50)',
          depositMultiplier: 3,
          scalesWithDeposit: true,
          legs: 1,
          avgLegOdds: 3.6,
          deadlineDays: 7,
          typicalStakePerTicket: 100,
          settlementIncludedInDeadline: true,
        },
        {
          kind: 'real_bonus_sr',
          label: 'Real Bonus 100% (2×100€ singole SR 1x)',
          pctOfDeposit: 100,
          maxAmount: 200,
          legs: 1,
          avgLegOdds: 2.2,
          maxStakePerBet: 100,
          deadlineDays: 7,
        },
      ],
    },
    steps: [
      {
        id: 'gd_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrati di giovedì/venerdì e deposita 200€ con Visa/Mastercard/Postepay',
        exactAction:
          'Apri conto su Gioco Digitale prima del weekend, invia il documento e deposita 200€ con Visa, Mastercard o Postepay.',
        description:
          'Seleziona l’offerta di benvenuto Sport (NON quella Casinò). Controlla di avere almeno 650€–750€ disponibili sull’Exchange per coprire le quote ≥ 3.50.',
        warning: 'Esclusi circuito Maestro, Skrill, Neteller e Paysafecard.',
        toolAction: { target: 'external', label: 'Apri Gioco Digitale', url: 'https://www.giocodigitale.it/it/sports' },
      },
      {
        id: 'gd_s2',
        stepNumber: 2,
        phase: 'qualificante',
        title: 'Completa i 600€ di volume qualificante a quota ≥ 3.50 entro 7 giorni',
        exactAction:
          'Piazza 3 scommesse singole da 200€ (oppure 6×100€) con saldo reale a quota ≥ 3.50 in modalità Normale con rating ≥ 96.5%.',
        description:
          'Essendo ammesse le singole, puoi completare tutti i 600€ in un solo weekend senza sovrapporre i rischi. Se la prima puntata perde su Gioco Digitale puoi ridepositare senza compromettere il bonus.',
        mathTip: 'A rating 96.5% i 600€ di volume qualificante ti costano solo ~21€ a fronte di 200€ di Real Bonus!',
        warning: 'Tutti i 600€ devono essere giocati e refertati entro il 7° giorno dalla registrazione (giorno 1 incluso).',
        toolAction: { target: 'oddsmatcher', label: 'Cerca quote ≥ 3.50 su Gioco Digitale', presetMode: 'normal' },
      },
      {
        id: 'gd_s3',
        stepNumber: 3,
        phase: 'conversione',
        title: 'Converti i 200€ di Real Bonus in 2 singole da 100€',
        exactAction:
          'Appena accreditato il Real Bonus (200€), piazza 2 singole da 100€ (quota bassa 1.60–2.30, rating ≥ 97%) in modalità SR (Bonus Reale).',
        description:
          'Trattandosi di Real Bonus (Stake Returned), usa il Calcolatore in modalità SR su quote basse/medie per estrarre ~96.5%–98% del valore nominale (~193€).',
        toolAction: { target: 'calculator', label: 'Apri Calcolatore SR', presetMode: 'sr' },
      },
      {
        id: 'gd_s4',
        stepNumber: 4,
        phase: 'prelievo',
        title: 'Preleva il saldo residuo e sfrutta i 5€ Bingo extra',
        exactAction:
          'Preleva l’eventuale saldo vinto su Gioco Digitale e chiudi l’operazione registrando il profitto (~+172€).',
        description:
          'I 5€ extra Bingo inclusi nel pacchetto sono giocabili a rischio zero per un piccolo EV aggiuntivo (~+3€).',
      },
    ],
  },

  // =========================================================================
  // 4. BETSSON.IT — SPORT (TIER A — AVANZATO, SOGLIA RATING + SCADENZA 30GG)
  // =========================================================================
  {
    id: 'betsson_sport_welcome',
    sourceId: 'betsson_it',
    bookmakerName: 'Betsson.it',
    url: 'https://www.betsson.it/scommesse',
    category: 'sport',
    tier: 'A',
    difficulty: 'avanzato',
    headline: '100% fino a 2.000€ (calibra 500€ · 6x 3 eventi in 30gg) + CIE/SPID',
    summary:
      'Massimale fino a 2.000€, ma con rollover deposito 6x su multiple da 3 eventi (≥ 1.50) da completare in 30 giorni. ATTENZIONE DOPPIA: 1) break-even a ~95.3%/gamba (serve rating ≥ 96.5%/gamba); 2) sopra i 1.000€ di deposito il volume in 30gg diventa difficilissimo da smaltire! Calibrato su 500€ (3.000€ in 30gg → ~+145€ netti).',
    promoCode: null,
    registrationMethod: 'cie_recommended',
    registrationNote:
      'Con CIE sblocchi anche fino a 2.000€ senza deposito (metà Casinò, metà Sport 8 eventi non bancabile); con SPID 1.000€, manuale 200€.',
    estimatedTimeLabel: '12–25 giorni (scad. 30gg)',
    expiryDays: 30,
    strategyTags: ['Multiodds Obbligatorio', 'Rating ≥ 96.5%/gamba', 'Calibra Deposito', 'Bonus CIE Extra'],
    termsSummary: {
      bonusStructure:
        '100% sul primo deposito fino a 2.000€ + Bonus Senza Deposito CIE (2.000€) / SPID (1.000€) / Standard (200€).',
      rolloverRule:
        'Deposito da rigiocare 6x (in rare campagne 7x: regolabile nel simulatore) entro 30 giorni; Real Bonus finale da rigiocare 1x su 3 eventi.',
      minOddsRule:
        'Multiple ≥ 3 eventi con quota minima 1.50 per ogni evento. (Il Fun Bonus Sport senza deposito richiede 8 eventi ≥ 1.50 in 3–5gg: non bancabile, usalo solo come freeroll gratuito).',
      minLegs: 3,
      excludedPayments: ['Skrill', 'Neteller'],
      validityRule:
        '30 giorni dalla registrazione per completare l’intero 6x deposito; 3–5 giorni per le tranche senza deposito.',
      conversionCap: 'Nessun cap penalizzante sul bonus deposito fino a 2.000€.',
      criticalWarnings: [
        'LIMITE PRATICO SCADENZA 30 GIORNI: a 2.000€ di deposito dovresti piazzare 12.000€ di multiple sequenziali da 3 eventi (~60 multiple = 180 partite in 30 giorni → quasi impraticabile!). Calibra il deposito su 300€–500€ (o max 1.000€ solo se hai grande bankroll).',
        'SOGLIA CRITICA RATING: con 6x su multiple da 3 eventi, sotto 95.3%/gamba vai in PERDITA! Gioca SOLO match con rating ≥ 96.5%/gamba (rating multipla ≥ 90%).',
        'Escluse singole, sistemi e depositi con Skrill/Neteller.',
      ],
    },
    simulationModel: {
      defaultDeposit: 500,
      minDeposit: 50,
      maxDeposit: 2000,
      scalableDeposit: true,
      baseRecommendedBankroll: 1200,
      variableRollover: {
        label: 'Rollover Deposito Betsson (6x standard / 7x variante)',
        defaultValue: 6,
        min: 6,
        max: 7,
      },
      components: [
        {
          kind: 'qualifying_bet',
          label: 'Rollover deposito (multiple 3 eventi ≥ 1.50)',
          depositMultiplier: 6,
          scalesWithDeposit: true,
          legs: 3,
          avgLegOdds: 1.58,
          deadlineDays: 30,
          typicalStakePerTicket: 150,
          settlementIncludedInDeadline: true,
        },
        {
          kind: 'real_bonus_sr',
          label: 'Real Bonus 100% (1x su multiple 3 eventi ≥ 1.50)',
          pctOfDeposit: 100,
          maxAmount: 2000,
          legs: 3,
          avgLegOdds: 1.58,
          deadlineDays: 30,
          typicalStakePerTicket: 150,
        },
      ],
    },
    steps: [
      {
        id: 'betsson_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrati con CIE o SPID e verifica il moltiplicatore attivo (6x)',
        exactAction:
          'Apri il conto su Betsson.it con CIE (o SPID) e verifica nei T&C se il rollover sul deposito è 6x (standard 2026) oppure 7x.',
        description:
          'Con CIE ottieni in aggiunta il pacchetto senza deposito. Gioca la parte Casinò a rischio zero; la parte Sport da 8 eventi (scadenza 3–5gg) non va bancata.',
        toolAction: { target: 'external', label: 'Apri Betsson.it', url: 'https://www.betsson.it/scommesse' },
      },
      {
        id: 'betsson_s2',
        stepNumber: 2,
        phase: 'setup',
        title: 'Calibra il deposito in base alla scadenza 30gg e versa con Carta',
        exactAction:
          'Usa il Simulatore per verificare la fattibilità temporale: consigliato 300€–500€ (3.000€ di volume = ~20 multiple in 30gg) tramite Carta o Bonifico.',
        description:
          'Non farti attirare dai 2.000€ se non hai tempo e bankroll per 12.000€ di multiple sequenziali ad alto rating in 30 giorni: rischi di far scadere il bonus dopo aver già pagato i costi qualificanti!',
        warning: 'Skrill e Neteller sono esclusi dalla promozione.',
      },
      {
        id: 'betsson_s3',
        stepNumber: 3,
        phase: 'qualificante',
        title: 'Sviluppa il 6x SOLO con multiple 3 eventi ad altissimo rating',
        exactAction:
          'Usa Multiodds su Betsson impostando 3 eventi non sovrapposti (gap ≥ 2h), quota minima 1.50 e filtro rating multipla ≥ 90% (≥ 96.5%/gamba).',
        description:
          'Pianifica 4–5 multiple ogni weekend di calcio top (Serie A, Premier, Champions) per arrivare comodamente al 100% entro il 25° giorno lasciandoti 5 giorni di margine.',
        mathTip:
          'Su deposito 500€ (6x = 3.000€): a 96.5%/gamba perdi ~304€ e incassi ~449€ dal bonus (+145€ netti); a 97.8%/gamba il profitto netto balza a +274€!',
        warning:
          'Fermati subito se trovi solo rating < 95.5%/gamba: aspetta le ore pre-match del weekend.',
        toolAction: { target: 'multiodds', label: 'Apri Multiodds su Betsson', presetMode: 'normal' },
      },
      {
        id: 'betsson_s4',
        stepNumber: 4,
        phase: 'conversione',
        title: 'Converti il Real Bonus sbloccato (1x su 3 eventi ≥ 1.50)',
        exactAction:
          'Al raggiungimento del volume 6x, gioca il Real Bonus ricevuto su multiple sequenziali da 3 eventi (q ≥ 1.50) in modalità SR.',
        description:
          'Costruisci le multiple in Multiodds (modalità SR) preferendo quote 1.50–1.70 per tenere bassa la responsabilità cumulativa sull’Exchange.',
        toolAction: { target: 'multiodds', label: 'Converti Bonus in Multiodds (SR)', presetMode: 'sr' },
      },
      {
        id: 'betsson_s5',
        stepNumber: 5,
        phase: 'prelievo',
        title: 'Incassa il profitto e registra l’operazione',
        exactAction:
          'Preleva l’eventuale saldo reale residuo su Betsson dopo la refertazione delle multiple bonus.',
        description: 'Annota il guadagno effettivo nella scheda Bonus Benvenuto e nel Tracker.',
      },
    ],
  },

  // =========================================================================
  // 5. SNAI.IT — SPORT (TIER A — AGGIORNATO 2026: 6x IN 7 GIORNI PER TRANCHE!)
  // =========================================================================
  {
    id: 'snai_sport_welcome',
    sourceId: 'snai_it',
    bookmakerName: 'SNAI.it',
    url: 'https://www.snai.it/sport',
    category: 'sport',
    tier: 'A',
    difficulty: 'avanzato',
    headline: 'Bonus Gold 50% fino a 500€ a tranche (cod. BB_SPORT · 6x in 7gg/tranche)',
    summary:
      'AGGIORNAMENTO SCADENZE 2026: il Bonus Gold SNAI richiede oggi rollover 6x su multiple ≥ 3 eventi (≥ 1.50, max 100€/ticket) con validità di SOLI 7 giorni per tranche! Grazie al Bust-Out (73% chiusura al 1° colpo!) resta molto profittevole (~+139€ su 400€ di deposito = 2 tranche da 100€), MA va calibrato evitando importi unici non smaltibili in 7 giorni.',
    promoCode: 'BB_SPORT',
    registrationMethod: 'standard',
    registrationNote:
      'Inserisci il codice BB_SPORT in registrazione, convalida subito il documento e verifica nei T&C del conto se l’accredito avviene in 4–5 tranche settimanali oppure in unica soluzione.',
    estimatedTimeLabel: '2–5 settimane (7gg/tranche!)',
    expiryDays: 7,
    strategyTags: ['Bonus Gold 6x', 'Scadenza 7gg/Tranche', 'Bust-Out 73%', 'Calibra Deposito'],
    termsSummary: {
      bonusStructure:
        '50% del primo deposito in Bonus Gold Sport fino a 500€ (tipicamente erogato in tranche settimanali da ~100€–125€; deposito consigliato 400€ → 200€ bonus, scalabile).',
      rolloverRule:
        'Rollover standard 2026: 6x sull’importo di ciascuna tranche di Bonus Gold (es. 600€ per tranche da 100€; alcune campagne storiche/partner prevedono 3x — regolabile nel simulatore).',
      minOddsRule:
        'Solo multiple ≥ 3 eventi, quota minima 1.50 per ogni singolo evento; max 100€ di Bonus Gold per singolo ticket; vietato saldo misto.',
      minLegs: 3,
      excludedPayments: ['Bonifico Bancario'],
      validityRule:
        'ATTENZIONE: 7 giorni (in alcune promo 6–7gg, rare varianti 15gg) dall’accredito di OGNI singola tranche per completare il 6x!',
      conversionCap: 'Nessun cap penalizzante: il saldo convertito al termine del 6x diventa saldo prelevabile/Real.',
      criticalWarnings: [
        'TRAPPOLA SCADENZA 7 GIORNI + 6x: se la promo nel tuo account accreditasse l’intero Bonus Gold in un’unica soluzione da 7 giorni (senza tranche settimanali), NON depositare più di 200€ (100€ bonus = max 6 multiple da 100€ nel worst-case)! Su 500€ tutti insieme (30 multiple in 7gg) sarebbe IMPRATICABILE!',
        'Attiva/sblocca ogni tranche di giovedì/venerdì: nel 73% dei casi la prima multipla da 100€ perde su SNAI chiudendo subito il rollover in 24–48h; nel restante 27% avrai bisogno dell’intero weekend per chiudere le 5 multiple residue.',
        'NON usare Bonifico Bancario al primo deposito; esclusi singole, sistemi, Cash Out e MyCombo/SGP.',
      ],
    },
    simulationModel: {
      defaultDeposit: 400,
      minDeposit: 100,
      maxDeposit: 1000,
      scalableDeposit: true,
      baseRecommendedBankroll: 750,
      variableRollover: {
        label: 'Moltiplicatore Rollover Bonus Gold (6x standard 2026 / 3x promo)',
        defaultValue: 6,
        min: 3,
        max: 6,
      },
      components: [
        {
          kind: 'qualifying_bet',
          label: 'Movimentazione 1x deposito reale (singole)',
          depositMultiplier: 1,
          scalesWithDeposit: true,
          legs: 1,
          avgLegOdds: 2.0,
          deadlineDays: 14,
          typicalStakePerTicket: 200,
        },
        {
          kind: 'rollover_bustout',
          label: 'Bonus Gold 50% a tranche da max 100€ (3 eventi ≥ 1.50)',
          pctOfDeposit: 50,
          maxAmount: 500,
          rolloverMultiplier: 6,
          rolloverRange: [3, 6],
          legs: 3,
          avgLegOdds: 1.56,
          maxStakePerBet: 100,
          typicalStakePerTicket: 100,
          tranchesCount: 5,
          deadlineDays: 7,
          settlementIncludedInDeadline: true,
        },
      ],
    },
    steps: [
      {
        id: 'snai_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrati con codice BB_SPORT e verifica scadenza & tranche nei T&C',
        exactAction:
          'Registrati su SNAI.it inserendo il codice promo BB_SPORT, invia il documento e leggi nei T&C se il Bonus Gold è diviso in tranche settimanali (es. 4–5 tranche) e se il rollover è 6x o 3x.',
        description:
          'Questo controllo preliminare evita la trappola dei 7 giorni: se l’accredito è rateizzato in tranche da ≤100€ puoi puntare a 400€–1.000€ di deposito; se è in unica soluzione da 7 giorni, fermati a 200€ di deposito (100€ bonus).',
        warning: 'Senza convalida del documento il Bonus Gold non viene erogato.',
        toolAction: { target: 'external', label: 'Apri SNAI.it', url: 'https://www.snai.it/sport' },
      },
      {
        id: 'snai_s2',
        stepNumber: 2,
        phase: 'setup',
        title: 'Deposita l’importo calibrato (evita Bonifico) prima del weekend',
        exactAction:
          'Deposita 400€ (consigliato per 2 tranche da 100€, o 200€ se tranche unica da 7gg) con Carta o PayPal di giovedì/venerdì.',
        description:
          'Sincronizzare l’accredito con il weekend ti dà la massima densità di partite liquide per chiudere l’eventuale rollover residuo entro il 7° giorno.',
        warning: 'Il Bonifico Bancario è escluso dalla promozione di benvenuto.',
      },
      {
        id: 'snai_s3',
        stepNumber: 3,
        phase: 'qualificante',
        title: 'Movimenta il deposito reale 1x su singole ad alto rating',
        exactAction:
          'Gioca il deposito reale su 1–2 scommesse singole liquide a quota bassa (1.50–2.10) con rating ≥ 96.5% per renderlo prelevabile.',
        description:
          'Ripulisci prima il saldo reale su singole così da non mischiare mai saldo reale e Bonus Gold.',
        toolAction: { target: 'oddsmatcher', label: 'Trova singole SNAI ≥ 96.5%', presetMode: 'normal' },
      },
      {
        id: 'snai_s4',
        stepNumber: 4,
        phase: 'sblocco',
        title: 'Gioca ogni tranche da 100€ con Multiodds Sequenziale (Bust-Out)',
        exactAction:
          'Appena ricevi una tranche (es. 100€), costruisci subito 1 multipla sequenziale da 100€ (3 eventi non sovrapposti ≥ 1.50, gap ≥ 2h) in modalità Rollover.',
        description:
          'Usa Multiodds su SNAI filtrando rating per gamba ≥ 96.5%. Con quota totale ~3.80 la tranche ha il 73.7% di probabilità di perdere su SNAI già al 1° colpo, azzerando il 6x all’istante e pagando subito sull’Exchange!',
        mathTip:
          'Grazie al Bust-Out il volume medio effettivo per una tranche da 100€ a 6x scende da 600€ a soli ~232€ (~+76€ netti per tranche)!',
        warning: 'Vietato combinare Bonus Gold e Saldo Reale nella stessa schedina; esclusi Cash Out, sistemi e MyCombo.',
        toolAction: { target: 'multiodds', label: 'Apri Multiodds su SNAI (Rollover)', presetMode: 'rollover' },
      },
      {
        id: 'snai_s5',
        stepNumber: 5,
        phase: 'conversione',
        title: 'Se una tranche vince il 1° ticket: smaltisci subito le 5 multiple residue entro il 7° giorno',
        exactAction:
          'Nel 26% dei casi in cui vinci tutte e 3 le partite (~380€ sul conto), piazza subito 1–2 multiple sequenziali al giorno da 100€ (3 eventi ≥ 1.50) per completare i restanti 500€ prima della scadenza di 7 giorni.',
        description:
          'Aggiorna passo dopo passo Saldo Bonus e Rollover Rimanente nel modulo Multiodds (modalità Rollover, regola Bonus First): anche completando il 100% del 6x lineare mantieni un profitto netto positivo (~+32€–+64€).',
        warning: 'Non rimandare al 6° giorno: se le partite non sono concluse entro la scadenza della tranche il bonus si azzera.',
        toolAction: { target: 'multiodds', label: 'Continua Rollover in Multiodds', presetMode: 'rollover' },
      },
      {
        id: 'snai_s6',
        stepNumber: 6,
        phase: 'prelievo',
        title: 'Conversione completata e prelievo',
        exactAction:
          'Ripeti per tutte le tranche accreditate, attendi la conversione finale in saldo prelevabile e preleva.',
        description: 'Registra il profitto effettivo nel Tracker Profitti.',
      },
    ],
  },

  // =========================================================================
  // 6. PLANETWIN365.IT — SPORT (TIER A)
  // =========================================================================
  {
    id: 'planetwin365_sport_welcome',
    sourceId: 'planetwin365_it',
    bookmakerName: 'Planetwin365.it',
    url: 'https://www.planetwin365.it/it/scommesse',
    category: 'sport',
    tier: 'A',
    difficulty: 'intermedio',
    headline: '25% fino a 100€ (5x in 7gg) + Rimborso 10€/sett × 10 settimane',
    summary:
      'Doppia leva di profitto del gruppo GBO: 100€ di Bonus Rigioco Sport sulla prima ricarica (5x su 5 eventi @1.70: 93% di chiusura immediata Bust-Out, ma scadenza stretta di 7 giorni!) PIÙ 10€ a settimana per 10 settimane (100€ extra molto comodi). Profitto combinato ~+130€.',
    promoCode: null,
    registrationMethod: 'standard',
    registrationNote:
      'Registrazione standard con CIE, Patente o Passaporto (NO carta d’identità cartacea); seleziona Bonus Sport nel form.',
    estimatedTimeLabel: '10 settimane (7gg 1ª fase)',
    expiryDays: 7,
    strategyTags: ['Bust-Out 93%', 'Rimborso 10 Settimane', 'Scadenza 7gg Stretta', 'Multiodds'],
    termsSummary: {
      bonusStructure:
        '25% primo deposito fino a 100€ Bonus Rigioco Sport (dep. 400€) + 50% rimborso settimanale fino a 10€/sett per 10 settimane (tot. 100€).',
      rolloverRule:
        'Bonus prima ricarica: 5x (= 500€) entro 7 giorni (refertazione inclusa!) → saldo residuo convertito in Real Bonus 1x (valido 7gg). Bonus settimanali: rigioco 1x entro 7gg.',
      minOddsRule:
        'Multipla ≥ 5 eventi con quota minima 1.70 per evento (in alcune campagne 3 eventi ≥ 1.50: controlla sempre Area Bonus!).',
      minLegs: 5,
      excludedPayments: ['Skrill', 'Neteller', 'OnShop', 'Titolo di Ricarica'],
      validityRule:
        'Primo deposito entro 7 giorni; Bonus Rigioco 5x da completare e refertare entro 7 giorni dall’accredito (Real Bonus valido ulteriori 7gg).',
      conversionCap:
        'Controlla sempre il box Area Bonus prima di giocare per eventuali cap/percentuali di conversione attivi nel mese.',
      criticalWarnings: [
        'SCADENZA 7 GIORNI CON REFERTAZIONE INCLUSA: inizia giovedì/venerdì! Con 2×50€ su 5 eventi @1.72 hai il ~93% per schedina di chiudere subito in 2 giorni (Bust-Out); se invece una schedina fa 5/5 (~6.6%), dovrai smaltire i 200€–400€ residui prima del 7° giorno!',
        'NON utilizzare Carta d’Identità cartacea: accettati solo CIE, Passaporto o Patente.',
        'Dividi i 100€ di bonus in 2×50€ per dimezzare la responsabilità massima sull’Exchange (~750€ anziché ~1.500€). Esclusi Skrill, Neteller, OnShop, sistemi e Cash Out.',
      ],
    },
    simulationModel: {
      defaultDeposit: 400,
      minDeposit: 20,
      maxDeposit: 400,
      scalableDeposit: true,
      baseRecommendedBankroll: 900,
      components: [
        {
          kind: 'qualifying_bet',
          label: 'Movimentazione 1x deposito reale (singole)',
          depositMultiplier: 1,
          scalesWithDeposit: true,
          legs: 1,
          avgLegOdds: 2.0,
          deadlineDays: 7,
          typicalStakePerTicket: 200,
        },
        {
          kind: 'rollover_bustout',
          label: 'Bonus Rigioco 25% (5x su 5 eventi ≥ 1.70, 2×50€)',
          pctOfDeposit: 25,
          maxAmount: 100,
          rolloverMultiplier: 5,
          legs: 5,
          avgLegOdds: 1.72,
          maxStakePerBet: 50,
          typicalStakePerTicket: 100,
          finalRealBonusWagering: 1,
          finalRealLegs: 1,
          deadlineDays: 7,
          settlementIncludedInDeadline: true,
        },
        {
          kind: 'qualifying_bet',
          label: 'Qualificanti settimanali (10 sett × 20€, 3 eventi)',
          stake: 20,
          count: 10,
          tranchesCount: 10,
          legs: 3,
          avgLegOdds: 1.55,
          deadlineDays: 7,
          typicalStakePerTicket: 20,
        },
        {
          kind: 'real_bonus_sr',
          label: 'Rimborsi settimanali (10 sett × 10€ Bonus Sport)',
          fixedAmount: 10,
          count: 10,
          tranchesCount: 10,
          legs: 3,
          avgLegOdds: 1.55,
          deadlineDays: 7,
          maxStakePerBet: 10,
        },
      ],
    },
    steps: [
      {
        id: 'pw_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrati prima del weekend selezionando Bonus Sport e valida il conto',
        exactAction:
          'Apri conto su Planetwin365.it di giovedì/venerdì, seleziona "Bonus Benvenuto Sport" nel form e carica CIE, Patente o Passaporto.',
        description:
          'Non serve alcun codice promo testuale, ma è obbligatorio selezionare il bonus sport durante l’iscrizione.',
        warning: 'La carta d’identità cartacea non è più accettata per nuove aperture.',
        toolAction: { target: 'external', label: 'Apri Planetwin365.it', url: 'https://www.planetwin365.it/it/scommesse' },
      },
      {
        id: 'pw_s2',
        stepNumber: 2,
        phase: 'setup',
        title: 'Deposita 400€ entro 7 giorni con Carta o PayPal',
        exactAction:
          'Effettua una prima ricarica di 400€ (per ottenere il massimo di 100€) entro 7 giorni usando Carta o PayPal.',
        description:
          'Se vuoi ridurre il capitale o il rischio scadenza worst-case, puoi scalare il deposito (es. 200€ → 50€ bonus) nel simulatore.',
        warning: 'Esclusi Skrill, Neteller, OnShop e Titolo di Ricarica.',
      },
      {
        id: 'pw_s3',
        stepNumber: 3,
        phase: 'qualificante',
        title: 'Movimenta il deposito 400€ su singole liquide (1x)',
        exactAction:
          'Piazza 1 o 2 singole per un totale di 400€ su quote 1.60–2.20 con rating ≥ 96.5% in modalità Normale.',
        description: 'Libera subito il saldo reale senza vincoli di multipla.',
        toolAction: { target: 'oddsmatcher', label: 'Trova singole Planetwin365', presetMode: 'normal' },
      },
      {
        id: 'pw_s4',
        stepNumber: 4,
        phase: 'sblocco',
        title: 'Converti i 100€ di Bonus Rigioco in 2×50€ (5 eventi ≥ 1.70) entro 7gg',
        exactAction:
          'Seleziona il wallet Bonus in schedina e piazza 2 multiple sequenziali da 50€ (5 eventi non sovrapposti ≥ 1.70) con Multiodds in modalità Rollover.',
        description:
          'Con 5 eventi a quota ~1.72 la quota totale è ~15.0: nel 93.4% dei casi ciascuna multipla si ferma su una delle 5 gambe entro 48h, azzerando subito il rollover 5x!',
        mathTip:
          'Se una tranche da 50€ vince tutte e 5 le partite (6.6%, saldo ~750€), alza subito la puntata a 100€/schedina per smaltire i restanti 400€ in 4 multiple entro il 7° giorno!',
        warning:
          'Controlla nell’Area Bonus i requisiti esatti del mese (3 eventi @1.50 o 5 eventi @1.70 ed eventuale cap). Tutti gli eventi devono concludersi entro il 7° giorno.',
        toolAction: { target: 'multiodds', label: 'Costruisci Multiple in Multiodds', presetMode: 'rollover' },
      },
      {
        id: 'pw_s5',
        stepNumber: 5,
        phase: 'conversione',
        title: 'Sfrutta i 10€ di rimborso settimanale per 10 settimane',
        exactAction:
          'Ogni settimana (lun–dom) per 10 settimane, piazza la multipla qualificante da 20€ e converti il bonus da 10€ accreditato il lunedì (valido 7gg).',
        description:
          'Questa è la componente più comoda e sicura: ~+7€ netti a settimana × 10 settimane = ~+70€ extra senza alcuna fretta!',
        toolAction: { target: 'multiodds', label: 'Prepara Multipla Settimanale', presetMode: 'normal' },
      },
      {
        id: 'pw_s6',
        stepNumber: 6,
        phase: 'prelievo',
        title: 'Rigioco finale Real Bonus (1x entro 7gg) e prelievo',
        exactAction:
          'Se una tranche completa il 5x e si trasforma in Real Bonus, rigiocala 1x in modalità SR entro 7 giorni e preleva il saldo reale.',
        description: 'Tieni traccia delle 10 settimane spuntando lo step solo a ciclo completato.',
      },
    ],
  },

  // =========================================================================
  // 7. EUROBET.IT — SPORT (TIER A)
  // =========================================================================
  {
    id: 'eurobet_sport_welcome',
    sourceId: 'eurobet_it',
    bookmakerName: 'Eurobet.it',
    url: 'https://www.eurobet.it/it/scommesse/',
    category: 'sport',
    tier: 'A',
    difficulty: 'intermedio',
    headline: '50% fino a 100€ Real Bonus Sport (1x su multipla 5 eventi ≥ 1.50 · 7gg)',
    summary:
      'Semplice, pulito e senza rollover multiplo: depositi 200€, liberi i 200€ reali in singola e rigiochi 100€ di Real Bonus 1 sola volta (1x) su multipla da 5 eventi a quota ≥ 1.50 entro 7 giorni. Profitto netto ~+79€ in 2–3 giorni.',
    promoCode: null,
    registrationMethod: 'spid_recommended',
    registrationNote:
      'Con SPID o CIE la convalida documento è immediata e velocizza l’accredito del Real Bonus.',
    estimatedTimeLabel: '2–3 giorni (scad. 7gg)',
    expiryDays: 7,
    strategyTags: ['Real Bonus 1x', 'Multipla 5 Eventi', 'Multiodds', 'Bonus Multipla +3%'],
    termsSummary: {
      bonusStructure:
        '50% del primo deposito fino a 100€ in Real Bonus Sport (deposito ottimale 200€, min 20€).',
      rolloverRule:
        'Real Bonus da rigiocare 1 sola volta (1x) entro 7 giorni (solo 1–2 schedine totali!). Deposito reale libero (1x in singola).',
      minOddsRule:
        'Multipla ≥ 5 eventi con quota minima 1.50 per ogni evento; max 100€ per ticket bonus.',
      minLegs: 5,
      excludedPayments: ['Skrill', 'Neteller', 'Paysafecard', 'OnShop', 'Admiral Pay'],
      validityRule:
        '7 giorni dalla registrazione per depositare; 7 giorni dall’accredito per giocare il Real Bonus (pienamente comodi per 1x!).',
      conversionCap: 'Nessun cap penalizzante (max 100€ puntata bonus per singola schedina).',
      criticalWarnings: [
        'Esclusi Skrill, Neteller, Paysafecard, OnShop e Admiral Pay: deposita con Carta, Postepay o PayPal.',
        'Sulla multipla da 5 eventi con Real Bonus sono vietati singole, sistemi, Virtual e Cash Out.',
        'Distanzia sempre le 5 partite di almeno 2 ore l’una dall’altra (Multiodds Sequenziale) per non dover bancare eventi simultanei.',
      ],
    },
    simulationModel: {
      defaultDeposit: 200,
      minDeposit: 20,
      maxDeposit: 200,
      scalableDeposit: true,
      baseRecommendedBankroll: 750,
      components: [
        {
          kind: 'qualifying_bet',
          label: 'Movimentazione 1x deposito reale (singola)',
          depositMultiplier: 1,
          scalesWithDeposit: true,
          legs: 1,
          avgLegOdds: 2.0,
          deadlineDays: 7,
          typicalStakePerTicket: 100,
        },
        {
          kind: 'real_bonus_sr',
          label: 'Real Bonus 50% (1x su multipla 5 eventi ≥ 1.50, +3% boost)',
          pctOfDeposit: 50,
          maxAmount: 100,
          legs: 5,
          avgLegOdds: 1.55,
          multiBoostPct: 3,
          maxStakePerBet: 50,
          deadlineDays: 7,
        },
      ],
    },
    steps: [
      {
        id: 'eurobet_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrazione (meglio SPID/CIE) e deposito 200€',
        exactAction:
          'Apri il conto su Eurobet.it (preferibilmente con SPID/CIE) e deposita 200€ entro 7 giorni con Carta o PayPal.',
        description:
          'La convalida del documento è obbligatoria per l’erogazione del Real Bonus Sport da 100€.',
        warning: 'Non usare Skrill, Neteller, Paysafecard, OnShop o Admiral Pay.',
        toolAction: { target: 'external', label: 'Apri Eurobet.it', url: 'https://www.eurobet.it/it/scommesse/' },
      },
      {
        id: 'eurobet_s2',
        stepNumber: 2,
        phase: 'qualificante',
        title: 'Movimenta i 200€ reali in singola ad alto rating',
        exactAction:
          'Piazza 1 singola da 200€ (o 2×100€) su Eurobet in modalità Normale con rating ≥ 96.5%.',
        description:
          'Ripulisci subito i 200€ reali con una spesa minima (~7€) in modo da poterli prelevare senza vincoli.',
        toolAction: { target: 'oddsmatcher', label: 'Trova singola Eurobet ≥ 96.5%', presetMode: 'normal' },
      },
      {
        id: 'eurobet_s3',
        stepNumber: 3,
        phase: 'conversione',
        title: 'Gioca i 100€ di Real Bonus con Multiodds Sequenziale (5 eventi ≥ 1.50)',
        exactAction:
          'Apri Multiodds, imposta Eurobet, modalità SR, puntata 100€ (oppure 2 multiple da 50€), 5 eventi non sovrapposti con quota ≥ 1.50.',
        description:
          'Salva il piano in "Multiple Salvate" e banca una partita alla volta solo se quella precedente è risultata vincente su Eurobet. Se Eurobet applica il bonus multipla sul 5° evento (+3–4%), inserisci il boost nel calcolatore!',
        mathTip:
          'Dividere in 2 multiple da 50€ (invece di 1 da 100€) dimezza la responsabilità massima nel caso vincano tutte e 5 le gambe (~380€ anziché ~760€) restando comodamente entro i 7 giorni.',
        warning: 'Completa entro 7 giorni dall’accredito; niente Cash Out né sistemi.',
        toolAction: { target: 'multiodds', label: 'Costruisci Multipla 5 Eventi (SR)', presetMode: 'sr' },
      },
      {
        id: 'eurobet_s4',
        stepNumber: 4,
        phase: 'prelievo',
        title: 'Preleva le vincite e archivia la guida',
        exactAction:
          'A schedine refertate preleva l’eventuale saldo vinto su Eurobet e segna completato.',
        description: 'Le vincite generate dal Real Bonus 1x sono immediatamente prelevabili.',
      },
    ],
  },

  // =========================================================================
  // 8. WILLIAMHILL.IT — SPORT (TIER A)
  // =========================================================================
  {
    id: 'williamhill_sport_welcome',
    sourceId: 'williamhill_it',
    bookmakerName: 'WilliamHill.it',
    url: 'https://sports.williamhill.it/',
    category: 'sport',
    tier: 'A',
    difficulty: 'intermedio',
    headline: '10€ Senza Deposito SPID + 100% fino a 100€ (1x 5 eventi q tot ≥ 5.00 · 7gg)',
    summary:
      'Pacchetto pulito con rollover solo 1x: 10€ immediati con SPID (5€ manuale) + fino a 100€ di bonus deposito in tranche su multiple da 5 eventi con quota totale ≥ 5.00 (basta ~1.40 per evento, altissima liquidità!). Profitto core ~+76€ in 5–10 giorni.',
    promoCode: null,
    registrationMethod: 'spid_recommended',
    registrationNote:
      'Con SPID ottieni 10€ senza deposito subito (contro 5€ con documento manuale entro 96h). Nessun codice promo richiesto.',
    estimatedTimeLabel: '5–10 giorni (7gg/fase)',
    expiryDays: 7,
    strategyTags: ['Bonus SPID 10€', 'Rollover Solo 1x', 'Quota Totale ≥ 5.00', 'Multiodds'],
    termsSummary: {
      bonusStructure:
        '10€ senza deposito (SPID) / 5€ (manuale) + 100% deposito fino a 100€ (2 fasi da 50€ in tranche) + Extra Bet Club settimanale.',
      rolloverRule:
        'Rollover 1x (qualificante 1x + rigioco tranche 1x entro 7 giorni dall’accredito).',
      minOddsRule:
        'Multiple ≥ 5 eventi con quota totale ≥ 5.00 (media ~1.38–1.40 per selezione — spread strettissimi!).',
      minLegs: 5,
      excludedPayments: ['Skrill', 'Neteller', 'Paysafecard', 'Bonifico Bancario', 'Revolut'],
      validityRule:
        '96 ore per invio documento (se manuale); 7 giorni per sbloccare e rigiocare ciascuna fase/tranche.',
      conversionCap: 'Nessun cap penalizzante sulle vincite delle tranche cash/bonus.',
      criticalWarnings: [
        'Lista metodi esclusi molto severa: usa ESCLUSIVAMENTE Carta di credito/debito tradizionale (NO Revolut!) o PayPal.',
        'Ricorda di selezionare/attivare manualmente il token bonus in schedina prima di confermare la giocata.',
        'Verifica che la quota totale della multipla da 5 eventi sia almeno 5.10–5.20 (margine di sicurezza contro piccoli cali quota).',
      ],
    },
    simulationModel: {
      defaultDeposit: 100,
      minDeposit: 20,
      maxDeposit: 100,
      scalableDeposit: true,
      baseRecommendedBankroll: 500,
      components: [
        {
          kind: 'real_bonus_sr',
          label: 'Bonus Senza Deposito SPID (10€)',
          fixedAmount: 10,
          legs: 3,
          avgLegOdds: 1.5,
          deadlineDays: 7,
          maxStakePerBet: 10,
        },
        {
          kind: 'qualifying_bet',
          label: 'Qualificante deposito (1x su 5 eventi q tot ≥ 5.00)',
          depositMultiplier: 1,
          scalesWithDeposit: true,
          legs: 5,
          avgLegOdds: 1.4,
          deadlineDays: 7,
          typicalStakePerTicket: 50,
        },
        {
          kind: 'real_bonus_sr',
          label: 'Bonus Deposito 100% (tranche su 5 eventi q tot ≥ 5.00)',
          pctOfDeposit: 100,
          maxAmount: 100,
          legs: 5,
          avgLegOdds: 1.4,
          tranchesCount: 2,
          maxStakePerBet: 25,
          deadlineDays: 7,
        },
      ],
    },
    steps: [
      {
        id: 'wh_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrati con SPID per i 10€ subito (senza codice)',
        exactAction:
          'Apri il conto su WilliamHill.it tramite SPID selezionando il Bonus Benvenuto Sport.',
        description:
          'Con SPID ottieni 10€ senza deposito e validazione immediata; se usi registrazione manuale invia il documento entro 96 ore (riceverai 5€).',
        toolAction: { target: 'external', label: 'Apri WilliamHill.it', url: 'https://sports.williamhill.it/' },
      },
      {
        id: 'wh_s2',
        stepNumber: 2,
        phase: 'setup',
        title: 'Deposita 100€ con Carta tradizionale o PayPal',
        exactAction:
          'Effettua il deposito di 100€ (o diviso nelle due fasi da 50€ secondo i T&C della promo attiva) con Carta Visa/Mastercard o PayPal.',
        description:
          'Controlla la scheda "Promozioni" nel conto per verificare se la fase 2 da 50€ richiede un secondo deposito separato.',
        warning: 'NO Skrill, Neteller, Paysafecard, Bonifico Bancario o Revolut!',
      },
      {
        id: 'wh_s3',
        stepNumber: 3,
        phase: 'qualificante',
        title: 'Piazza le qualificanti su 5 eventi a quota media ~1.40 (q tot ≥ 5.00)',
        exactAction:
          'In Multiodds costruisci multiple da 5 eventi non sovrapposti (es. quote 1.38–1.45 ciascuna → quota totale ~5.30) con rating per gamba ≥ 96.5%.',
        description:
          'Senza quota minima per singola gamba, usare 5 favorite a ~1.40 garantisce spread bassissimi e responsabilità ridotta sull’Exchange!',
        toolAction: { target: 'multiodds', label: 'Apri Multiodds (5 eventi q tot ≥ 5)', presetMode: 'normal' },
      },
      {
        id: 'wh_s4',
        stepNumber: 4,
        phase: 'conversione',
        title: 'Converti i 10€ SPID e le tranche man mano che arrivano (entro 7gg)',
        exactAction:
          'Spunta il bonus nel carrello schedina e converti ogni tranche in modalità SR (oppure SNR se token Freebet Extra Bet Club) entro 7 giorni.',
        description:
          'Con rollover 1x bastano poche multiple da 5 eventi in un weekend; poi puoi proseguire con l’Extra Bet Club settimanale.',
        toolAction: { target: 'multiodds', label: 'Converti Tranche in Multiodds', presetMode: 'sr' },
      },
      {
        id: 'wh_s5',
        stepNumber: 5,
        phase: 'prelievo',
        title: 'Preleva il saldo e registra il risultato',
        exactAction: 'Preleva le vincite accumulate dopo aver completato tutte le tranche.',
        description: 'Archivia il profitto netto nel Tracker.',
      },
    ],
  },

  // =========================================================================
  // 9. SISAL.IT — SPORT (TIER A — AGGIORNATO T&C 2026: 5 EVENTI Q TOT ≥ 6.00 · 7GG)
  // =========================================================================
  {
    id: 'sisal_sport_welcome',
    sourceId: 'sisal_it',
    bookmakerName: 'Sisal.it',
    url: 'https://www.sisal.it/scommesse-matchpoint',
    category: 'sport',
    tier: 'A',
    difficulty: 'intermedio',
    headline: '50% prima ricarica fino a 70€ Real Bonus (1x · 5 eventi q≥6.00 · 7gg) + Salva il Bottino',
    summary:
      'AGGIORNAMENTO 2026: la finestra del Real Bonus Sport è salita a 7 giorni (non più 3gg!) e il vincolo 2026 è su multiple ≥ 5 eventi con quota totale ≥ 6.00 (basta ~1.45/evento: molto più liquido e con responsabilità dimezzata rispetto a 4 eventi @1.90!). Profitto core ~+54€ (+ Salva il Bottino 5.000€ virtuali gratis).',
    promoCode: null,
    registrationMethod: 'standard',
    registrationNote:
      'Convalida documento e primo deposito (min 20€) entro 7 giorni dalla registrazione. Verifica sulla landing Sisal il massimale del mese (50€, 70€ o 100€) e regolalo nel simulatore.',
    estimatedTimeLabel: '2–4 giorni (scad. 7gg)',
    expiryDays: 7,
    strategyTags: ['Real Bonus 1x', '5 Eventi q tot ≥ 6.00', 'Scadenza 7gg Comoda', 'Salva il Bottino'],
    termsSummary: {
      bonusStructure:
        '50% sulla prima ricarica fino a 70€ Real Bonus Sport (campagne 2026 oscillano tra 50%–70% fino a 50€–100€: scalabile nel simulatore) + Salva il Bottino (5.000€ virtuali gratuiti).',
      rolloverRule:
        'Real Bonus Sport da rigiocare 1 sola volta (1x) entro 7 giorni dall’accredito; deposito reale movimentabile 1x in singola.',
      minOddsRule:
        'Multiple ≥ 5 eventi con quota minima totale ≥ 6.00 (media ~1.44–1.48 per evento — altissima liquidità!).',
      minLegs: 5,
      excludedPayments: ['Bonifico Bancario', 'Skrill', 'Neteller'],
      validityRule:
        '7 giorni dalla registrazione per convalida/deposito; 7 giorni dall’accredito per giocare il Real Bonus Sport. Salva il Bottino: 20gg totali con max 3gg tra una domanda e l’altra.',
      conversionCap: 'Nessun cap sulle vincite del Real Bonus (vincite prelevabili dopo rigioco 1x).',
      criticalWarnings: [
        'Controlla sulla pagina promo ufficiale di Sisal.it al momento dell’iscrizione se il massimale Real Bonus Sport attivo del mese è 50€, 70€ o 100€ (o diviso 25% Sport + 25% Casinò) e calibra il deposito di conseguenza.',
        'Su Salva il Bottino NON far passare più di 3 giorni tra una domanda e la successiva, altrimenti il bottino virtuale residuo si azzera!',
        'Evita Bonifico Bancario, Skrill e Neteller per la prima ricarica; niente Cash Out né sistemi.',
      ],
    },
    simulationModel: {
      defaultDeposit: 140,
      minDeposit: 20,
      maxDeposit: 200,
      scalableDeposit: true,
      baseRecommendedBankroll: 500,
      components: [
        {
          kind: 'qualifying_bet',
          label: 'Movimentazione 1x deposito reale (singola)',
          depositMultiplier: 1,
          scalesWithDeposit: true,
          legs: 1,
          avgLegOdds: 2.0,
          deadlineDays: 7,
          typicalStakePerTicket: 140,
        },
        {
          kind: 'real_bonus_sr',
          label: 'Real Bonus 50% (1x su 5 eventi q tot ≥ 6.00)',
          pctOfDeposit: 50,
          maxAmount: 100,
          legs: 5,
          avgLegOdds: 1.46,
          maxStakePerBet: 50,
          deadlineDays: 7,
        },
      ],
    },
    steps: [
      {
        id: 'sisal_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Verifica il massimale del mese su Sisal.it, registrati e valida il conto',
        exactAction:
          'Registrati su Sisal.it scegliendo il Bonus Scommesse, controlla la %/massimale attivo del mese (es. 50% fino 70€–100€) e invia subito il documento.',
        description:
          'Convalida documento e primo deposito vanno completati entro 7 giorni dalla registrazione.',
        toolAction: { target: 'external', label: 'Apri Sisal.it', url: 'https://www.sisal.it/scommesse-matchpoint' },
      },
      {
        id: 'sisal_s2',
        stepNumber: 2,
        phase: 'setup',
        title: 'Deposita l’importo ottimale (es. 140€ per 70€ bonus) con Carta o PayPal',
        exactAction:
          'Effettua la prima ricarica (140€ per 70€ bonus al 50%, oppure 200€ se il massimale promo è 100€) tramite Carta o PayPal.',
        description: 'Regola lo slider Deposito nel Simulatore per adeguare i calcoli al massimale attivo.',
        warning: 'Evita Bonifico Bancario, Skrill e Neteller.',
      },
      {
        id: 'sisal_s3',
        stepNumber: 3,
        phase: 'qualificante',
        title: 'Sblocca il deposito reale con 1 singola ad alto rating',
        exactAction:
          'Gioca il deposito reale su 1 singola liquida (rating ≥ 96.5%) in modalità Normale per renderlo prelevabile.',
        description: 'Costo medio ~5€ su 140€; l’intero saldo reale torna subito libero.',
        toolAction: { target: 'oddsmatcher', label: 'Trova singole Sisal', presetMode: 'normal' },
      },
      {
        id: 'sisal_s4',
        stepNumber: 4,
        phase: 'conversione',
        title: 'Converti il Real Bonus in 1–2 multiple da 5 eventi (q tot ≥ 6.00) entro 7gg',
        exactAction:
          'Apri Multiodds su Sisal, modalità SR, imposta 5 eventi sfalsati di almeno 2h con quote intorno a 1.44–1.50 ciascuna (quota totale ~6.30–7.00) e salva in Multiple Salvate.',
        description:
          'Banca la gamba 1 prima del fischio d’inizio; solo se vince su Sisal banchi la gamba 2, poi la 3, 4 e 5. Con 7 giorni completi e quote ~1.46 hai tutto il tempo necessario con bassa responsabilità!',
        mathTip:
          'Usare 5 favorite a ~1.46 (q tot ~6.6) invece di quote alte mantiene la responsabilità massima su 70€ sotto ~400€ (o ~200€ dividendo in 2×35€).',
        toolAction: { target: 'multiodds', label: 'Costruisci 5-Eventi Sisal (SR)', presetMode: 'sr' },
      },
      {
        id: 'sisal_s5',
        stepNumber: 5,
        phase: 'prelievo',
        title: 'Preleva le vincite e gioca "Salva il Bottino" (max 3gg tra domande!)',
        exactAction:
          'Preleva il saldo reale e gioca gratis i 5.000€ virtuali di "Salva il Bottino" rispondendo almeno ogni 2–3 giorni (entro 20gg totali) per ulteriore EV a rischio zero.',
        description: 'Eventuali vincite salvate a fine percorso diventano Real Bonus extra gratuito.',
        warning: 'Ricorda: su Salva il Bottino se lasci passare più di 3 giorni tra una domanda e la successiva il bottino decade!',
      },
    ],
  },

  // =========================================================================
  // 10. BETFAIR.IT (EXCHANGE + SPORTSBOOK) — EXCHANGE (TIER A — PRINCIPIANTI)
  // =========================================================================
  {
    id: 'betfair_exchange_welcome',
    sourceId: 'betfair_exchange',
    relatedSourceIds: ['betfair_sportsbook'],
    bookmakerName: 'Betfair.it',
    url: 'https://www.betfair.it/exchange/plus/it/calcio-scommesse-1',
    category: 'exchange',
    tier: 'A',
    difficulty: 'principiante',
    headline: 'Rimborso 100% perdite Exchange fino a 50€ (10€/sett × 5 sett — cod. ZBETEX)',
    summary:
      'Il bonus benvenuto più facile e rilassato in assoluto: usi Betfair Exchange come banca durante gli altri bonus e ogni settimana con perdita netta ≥ 10€ ricevi 10€ di Bonus Sport (1x in singola @1.50 entro 7gg). NOTA NOV 2026: verifica sempre che ZBETEX sia attivo in pagina Promo prima di depositare (dopo lo stop affiliazioni di ottobre 2026).',
    promoCode: 'ZBETEX',
    registrationMethod: 'standard',
    registrationNote:
      'Inserisci OBBLIGATORIAMENTE il codice ZBETEX in registrazione (verificandone l’attivazione live sulla pagina Promo di Betfair.it) e convalida il documento PRIMA di scommettere.',
    estimatedTimeLabel: '5 settimane (5 min/sett)',
    expiryDays: 35,
    strategyTags: ['Principiante', 'Singole 1x @ 1.50', 'Verifica Promo 2026', 'Codice ZBETEX'],
    termsSummary: {
      bonusStructure:
        'Rimborso 100% sulle perdite nette settimanali dell’Exchange fino a 10€/settimana per 5 settimane (max 50€ totali).',
      rolloverRule:
        'Ogni rimborso da 10€ arriva il lunedì come Bonus Sport da rigiocare 1 sola volta (1x) su Betfair Sportsbook entro 7 giorni.',
      minOddsRule: 'Quota minima 1.50 sul Bonus Sport (singole ammesse!).',
      minLegs: 1,
      excludedPayments: ['Carte Prepagate', 'Skrill', 'Neteller', 'Paysafecard'],
      validityRule:
        '5 cicli settimanali (lun–dom); ogni bonus da 10€ scade dopo 7 giorni dall’accredito (comodissimo per 1 singola!).',
      conversionCap: 'Nessun cap: le vincite dal Bonus Sport 1x sono interamente prelevabili.',
      criticalWarnings: [
        'AGGIORNAMENTO NOVEMBRE 2026: Betfair.it e l’Exchange restano operativi sotto ADM (decisione finale Flutter sull’Italia rinviata al 2027), ma dopo la chiusura del programma affiliazioni (31/10/2026) alcune promo sono soggette a sospensioni improvvise: controlla sempre che ZBETEX sia attivo in pagina Promo prima di depositare!',
        'Valgono SOLO le scommesse piazzate DOPO la convalida del documento d’identità!',
        'Deposita SOLO con Carta di credito/debito tradizionale (NO prepagate!), Apple Pay o PayPal. Preleva periodicamente le eccedenze di bankroll non utilizzate.',
      ],
    },
    simulationModel: {
      defaultDeposit: 100,
      minDeposit: 50,
      maxDeposit: 500,
      scalableDeposit: false,
      baseRecommendedBankroll: 150,
      components: [
        {
          kind: 'exchange_cashback',
          label: 'Rimborso Exchange ZBETEX (5 settimane × 10€)',
          maxRefundPerPeriod: 10,
          periods: 5,
          qualifyingVolumePerPeriod: 20,
          bonusLegs: 1,
          bonusAvgLegOdds: 1.65,
          deadlineDays: 7,
        },
      ],
    },
    steps: [
      {
        id: 'bf_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Verifica lo stato live di ZBETEX, registrati e attendi convalida documento',
        exactAction:
          'Controlla nella sezione Promozioni di Betfair.it che il codice ZBETEX risulti attivo, poi registrati inserendolo e carica subito il documento d’identità.',
        description:
          'Betfair Exchange e Sportsbook condividono lo stesso conto ADM: completa la verifica documento PRIMA di piazzare qualsiasi bancata valida ai fini del rimborso.',
        warning:
          'Le giocate fatte prima della convalida del documento NON generano rimborso! Verifica sempre la promo live (aggiornamento riorganizzazione Flutter 2026/2027).',
        toolAction: { target: 'external', label: 'Apri Betfair.it', url: 'https://www.betfair.it/exchange/plus/it/calcio-scommesse-1' },
      },
      {
        id: 'bf_s2',
        stepNumber: 2,
        phase: 'setup',
        title: 'Effettua il primo deposito con Carta (no prepagata), PayPal o Apple Pay',
        exactAction:
          'Deposita almeno 50€–100€ tramite Carta di debito/credito non prepagata, PayPal o Apple Pay.',
        description:
          'Questo saldo ti servirà comunque come bankroll di bancata per tutte le altre guide di OddsPulse Pro.',
        warning: 'Le carte prepagate, Skrill, Neteller e Paysafecard escludono dal bonus benvenuto.',
      },
      {
        id: 'bf_s3',
        stepNumber: 3,
        phase: 'qualificante',
        title: 'Registra almeno 10€ di perdita netta sull’Exchange (per 5 settimane)',
        exactAction:
          'Ogni settimana (lun–dom), durante le tue normali bancate, verifica entro domenica sera di avere saldo settimanale Exchange ≤ -10€ (altrimenti piazza una copertura da ~15€–20€ su quota bassa).',
        description:
          'Perdi sull’Exchange quando vince il bookmaker dall’altro lato (il capitale totale perde solo ~0.50€ di spread!). Se in una settimana l’Exchange chiude in attivo, non ricevi il rimborso per quella settimana.',
        mathTip:
          'Se venerdì sei ancora in attivo sull’Exchange, usa un bookmaker su quota 1.50–1.70 (rating ≥ 97%) per avere ~60% di probabilità di spostare 10€ dall’Exchange al bookmaker.',
        toolAction: { target: 'oddsmatcher', label: 'Trova match con Betfair Exchange', presetMode: 'normal' },
      },
      {
        id: 'bf_s4',
        stepNumber: 4,
        phase: 'conversione',
        title: 'Converti i 10€ di Bonus Sport ogni lunedì (1x singola ≥ 1.50 entro 7gg)',
        exactAction:
          'Ogni lunedì mattina, gioca i 10€ di Bonus Sport su Betfair Sportsbook su una singola ≥ 1.50 in modalità SR, bancandola su Betflag Exchange (o Dutcher Punta-Punta).',
        description:
          'Non bancare su Betfair Exchange una puntata fatta su Betfair Sportsbook: usa Betflag Exchange per evitare conflitti di operatore e non sporcare le perdite nette della settimana successiva!',
        mathTip: 'Ogni 10€ di Bonus Sport rigiocati 1x a rating 96.5% si trasformano in +9.65€ puliti!',
        warning: 'Ogni bonus da 10€ scade dopo 7 giorni dall’accredito.',
        toolAction: { target: 'oddsmatcher', label: 'Converti su Betfair SB vs Betflag EX', presetMode: 'sr' },
      },
      {
        id: 'bf_s5',
        stepNumber: 5,
        phase: 'prelievo',
        title: 'Ripeti per 5 settimane e consolida ~+45€ netti',
        exactAction: 'Ripeti i passi 3 e 4 per tutte e 5 le settimane della promozione.',
        description:
          'A fine ciclo preleva eventuali eccedenze inutilizzate e registra il guadagno nel Tracker.',
      },
    ],
  },

  // =========================================================================
  // 11. STANLEYBET.IT — SPORT (TIER A — MIGLIOR ROI SU 20€, ATTENZIONE TRANCHE 3GG!)
  // =========================================================================
  {
    id: 'stanleybet_sport_welcome',
    sourceId: 'stanleybet_it',
    bookmakerName: 'Stanleybet.it',
    url: 'https://www.stanleybet.it/sport',
    category: 'sport',
    tier: 'A',
    difficulty: 'principiante',
    headline: 'Deposita 20€ → 40€ Real Bonus (4×10€ · 3gg/tranche) + 5€ App + 50 FS (WB_2026)',
    summary:
      'Miglior ROI percentuale dell’intera app (~+200% sul deposito!): con soli 20€ di ricarica ottieni 40€ Real Bonus Sport (4×10€ settimanali, 1x su 3 eventi ≥ 1.50), 5€ App e 50 Free Spins ELK (~+40€ netti). ATTENZIONE: ogni tranche da 10€ scade in SOLI 3 giorni!',
    promoCode: 'WB_2026',
    registrationMethod: 'standard',
    registrationNote: 'Inserisci il codice promo WB_2026 in registrazione e invia il documento d’identità.',
    estimatedTimeLabel: '4 settimane (scad. 3gg/tranche!)',
    expiryDays: 3,
    strategyTags: ['Deposito Solo 20€', 'ROI ~200%', 'Tranche Scad. 3gg', 'Codice WB_2026'],
    termsSummary: {
      bonusStructure:
        '40€ Real Bonus Sport (4 tranche settimanali da 10€) + 5€ Real Bonus App + 5€ Virtual + 50 Free Spins (slot ELK).',
      rolloverRule:
        'Qualificante 20€ (1x) su 3 eventi q ≥ 1.80; ogni tranche da 10€ Real Bonus rigioco 1x su 3 eventi q ≥ 1.50.',
      minOddsRule:
        'Qualificante: ≥ 3 eventi, quota ≥ 1.80 per evento. Real Bonus: ≥ 3 eventi, quota ≥ 1.50 per evento.',
      minLegs: 3,
      excludedPayments: ['Verifica esclusioni e-wallet nei T&C (usa Carta o PayPal)'],
      validityRule:
        'Deposito entro 7 giorni dalla registrazione; OGNI singola tranche bonus dura SOLO 3 giorni (72 ore) dall’erogazione!',
      conversionCap: 'Nessun cap penalizzante sul Real Bonus Sport.',
      criticalWarnings: [
        'SCADENZA STRETTA 3 GIORNI PER TRANCHE: imposta un promemoria settimanale! Una sola multipla da 10€ (3 eventi) si chiude facilmente in 24–48h, ma se te ne dimentichi dopo 72h la tranche scade.',
        'Inserisci tassativamente il codice WB_2026 in fase di apertura conto.',
        'Esclusi sistemi, Antepost, Cash Out, Bet Builder, scommesse rimborsate e mercato Pari/Dispari.',
      ],
    },
    simulationModel: {
      defaultDeposit: 20,
      minDeposit: 20,
      maxDeposit: 20,
      scalableDeposit: false,
      baseRecommendedBankroll: 160,
      components: [
        {
          kind: 'qualifying_bet',
          label: 'Qualificante 20€ (1x su 3 eventi ≥ 1.80)',
          stake: 20,
          legs: 3,
          avgLegOdds: 1.85,
          deadlineDays: 7,
          typicalStakePerTicket: 20,
        },
        {
          kind: 'real_bonus_sr',
          label: '40€ Real Bonus Sport (4×10€, 1x su 3 eventi ≥ 1.50)',
          fixedAmount: 10,
          count: 4,
          tranchesCount: 4,
          legs: 3,
          avgLegOdds: 1.55,
          maxStakePerBet: 10,
          deadlineDays: 3,
        },
        {
          kind: 'real_bonus_sr',
          label: '5€ Real Bonus App mobile (1x)',
          fixedAmount: 5,
          legs: 1,
          avgLegOdds: 1.8,
          deadlineDays: 3,
          maxStakePerBet: 5,
        },
        {
          kind: 'casino_free_spins',
          label: '50 Free Spins ELK inclusi (25x su vincite — rischio 0€)',
          spinsCount: 50,
          spinValue: 0.1,
          rtp: 0.962,
          wageringMultiplier: 25,
          conversionCapPerTranche: 20,
          tranches: 1,
          deadlineDays: 3,
          seed: 514,
        },
      ],
    },
    steps: [
      {
        id: 'stan_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrati con codice WB_2026, valida documento e deposita 20€',
        exactAction:
          'Apri conto su Stanleybet.it inserendo il codice WB_2026, convalida il documento e ricarica 20€ entro 7 giorni con Carta o PayPal.',
        description:
          'Bastano esattamente 20€ di deposito per attivare l’intero pacchetto da 40€ + 5€ App + 50 Free Spins.',
        toolAction: { target: 'external', label: 'Apri Stanleybet.it', url: 'https://www.stanleybet.it/sport' },
      },
      {
        id: 'stan_s2',
        stepNumber: 2,
        phase: 'qualificante',
        title: 'Piazza la qualificante da 20€ (3 eventi ≥ 1.80)',
        exactAction:
          'Costruisci in Multiodds una multipla sequenziale da 20€ su Stanleybet con 3 eventi sfalsati, ciascuno a quota ≥ 1.80 (modalità Normale).',
        description:
          'Con soli 20€ la perdita qualificante è minuscola (~2€) e la responsabilità massima resta sotto i ~120€.',
        warning: 'Esclusi sistemi, Cash Out, Bet Builder, Antepost e mercati Pari/Dispari.',
        toolAction: { target: 'multiodds', label: 'Costruisci 3-Eventi Stanleybet', presetMode: 'normal' },
      },
      {
        id: 'stan_s3',
        stepNumber: 3,
        phase: 'conversione',
        title: 'Converti le 4 tranche da 10€ Real Bonus entro 3 giorni ciascuna',
        exactAction:
          'Appena ricevi ogni tranche settimanale da 10€, giocala entro 72 ore in Multiodds modalità SR su 3 eventi ≥ 1.50.',
        description:
          'Ogni tranche da 10€ genera circa +8.95€ netti con pochissima responsabilità sull’Exchange (~28€–35€).',
        warning: 'Ogni tranche dura solo 3 giorni: metti un promemoria settimanale per non perderne nessuna!',
        toolAction: { target: 'multiodds', label: 'Converti Tranche 10€ (SR)', presetMode: 'sr' },
      },
      {
        id: 'stan_s4',
        stepNumber: 4,
        phase: 'conversione',
        title: 'Sblocca i 5€ App Real Bonus e gira i 50 Free Spins ELK',
        exactAction:
          'Accedi dall’App mobile Stanleybet per ricevere i 5€ Real Bonus (converti 1x in SR entro 3gg) e gioca i 50 Free Spins ELK + 5€ Virtual a rischio zero.',
        description: 'Tutto valore aggiunto puro senza ulteriore deposito.',
      },
      {
        id: 'stan_s5',
        stepNumber: 5,
        phase: 'prelievo',
        title: 'Preleva il saldo e registra ~+40€ netti',
        exactAction:
          'Al termine della 4ª settimana preleva eventuali vincite residue e archivia la guida.',
        description: 'Ottimo rapporto profitto/capitale impegnato.',
      },
    ],
  },

  // =========================================================================
  // 12. LOTTOMATICA.IT (BETTER) — SPORT (TIER B — SCADENZA 7GG + 5x!)
  // =========================================================================
  {
    id: 'lottomatica_sport_welcome',
    sourceId: 'lottomatica_it',
    bookmakerName: 'Lottomatica.it',
    url: 'https://www.lottomatica.it/scommesse',
    category: 'sport',
    tier: 'B',
    difficulty: 'avanzato',
    headline: '5€ Senza Deposito + 25% fino a 100€ Bonus Rigioco (5x in 7gg refertati)',
    summary:
      'Offerta sportiva Better (Gruppo GBO): 5€ alla convalida + 100€ Bonus Rigioco Sport su deposito 400€ (5x su 5 eventi @1.70 entro 7 giorni, refertazione inclusa!). Profittevole (~+67€) SOLO grazie al Bust-Out al 1° colpo (93% di chiusura in 2gg): nel 7% worst-case servono 4–5 multiple residue prima del 7° giorno!',
    promoCode: null,
    registrationMethod: 'standard',
    registrationNote:
      'Usa registrazione standard con CIE, Patente o Passaporto (NO carta d’identità cartacea). Seleziona Bonus Sport nel form.',
    estimatedTimeLabel: '2–5 giorni (scad. 7gg!)',
    expiryDays: 7,
    strategyTags: ['5€ No-Deposito', 'Bust-Out 93%', 'Scad. 7gg Refertati', '5 Eventi ≥ 1.70'],
    termsSummary: {
      bonusStructure:
        '5€ Bonus Rigioco Sport alla convalida + 25% primo deposito fino a 100€ (deposito 400€, min 20€).',
      rolloverRule:
        'Bonus Rigioco 5x (= 500€ su bonus 100€, 25€ sui 5€) entro 7 giorni con eventi refertati entro la scadenza → saldo residuo convertito in Real Bonus 1x.',
      minOddsRule:
        'Multiple ≥ 5 eventi con quota minima 1.70 per ogni singolo evento (anche per i 5€ senza deposito).',
      minLegs: 5,
      excludedPayments: ['Skrill', 'Neteller', 'OnShop', 'Titolo di Ricarica'],
      validityRule:
        '7 giorni dalla registrazione per il deposito; 7 giorni dall’accredito per completare il 5x CON TUTTI GLI EVENTI REFERTATI entro il 7° giorno!',
      conversionCap:
        'Verifica sempre nell’Area Bonus eventuali cap/percentuali di conversione attivi nella promo del mese; vietato saldo misto.',
      criticalWarnings: [
        'SCADENZA STRETTA 7 GIORNI (REFERTAZIONE INCLUSA): deposita SOLO di giovedì/venerdì! Con 2×50€ su 5 eventi @1.72 hai ~93.4% per ticket di chiudere subito in Bust-Out; ma nel raro 6.6% in cui fai 5/5 dovrai giocare subito ticket da 100€ per chiudere i 500€ prima del 7° giorno.',
        'Nel caso peggiore lineare (5x completo su 5 eventi senza bust-out) il profitto scende vicino al pareggio (~+4€ a 96.5%/gamba): questo bonus vive quasi interamente sull’efficienza del Bust-Out!',
        'Non mischiare mai saldo bonus e saldo reale nella stessa schedina; esclusi Skrill, Neteller, OnShop e sistemi.',
      ],
    },
    simulationModel: {
      defaultDeposit: 400,
      minDeposit: 20,
      maxDeposit: 400,
      scalableDeposit: true,
      baseRecommendedBankroll: 850,
      components: [
        {
          kind: 'real_bonus_sr',
          label: '5€ Senza Deposito (5x = 25€ su 5 eventi ≥ 1.70)',
          fixedAmount: 5,
          legs: 5,
          avgLegOdds: 1.72,
          deadlineDays: 7,
          maxStakePerBet: 5,
        },
        {
          kind: 'qualifying_bet',
          label: 'Movimentazione 1x deposito reale (singole)',
          depositMultiplier: 1,
          scalesWithDeposit: true,
          legs: 1,
          avgLegOdds: 2.0,
          deadlineDays: 7,
          typicalStakePerTicket: 200,
        },
        {
          kind: 'rollover_bustout',
          label: 'Bonus Rigioco 25% (5x su 5 eventi ≥ 1.70, 2×50€)',
          pctOfDeposit: 25,
          maxAmount: 100,
          rolloverMultiplier: 5,
          legs: 5,
          avgLegOdds: 1.72,
          maxStakePerBet: 50,
          typicalStakePerTicket: 100,
          finalRealBonusWagering: 1,
          finalRealLegs: 1,
          deadlineDays: 7,
          settlementIncludedInDeadline: true,
        },
      ],
    },
    steps: [
      {
        id: 'lotto_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrati prima del weekend (Bonus Sport) e convalida documento',
        exactAction:
          'Apri conto su Lottomatica.it di giovedì/venerdì selezionando "Bonus Benvenuto Scommesse" e invia CIE, Patente o Passaporto.',
        description: 'Alla convalida ricevi i primi 5€ di Bonus Rigioco Sport senza deposito (5x = 25€ in 7gg).',
        toolAction: { target: 'external', label: 'Apri Lottomatica.it', url: 'https://www.lottomatica.it/scommesse' },
      },
      {
        id: 'lotto_s2',
        stepNumber: 2,
        phase: 'setup',
        title: 'Deposito 400€ entro 7 giorni (controlla eventuali cap in Area Bonus)',
        exactAction:
          'Effettua la prima ricarica di 400€ (o 200€ per ridurre rischio) con Carta o PayPal e apri l’Area Bonus per verificare che non siano stati introdotti cap 1x.',
        description: 'Ricevi il 25% fino a 100€ nel portafoglio Bonus Rigioco Sport.',
        warning: 'NO Skrill, Neteller, OnShop o Titolo di Ricarica.',
      },
      {
        id: 'lotto_s3',
        stepNumber: 3,
        phase: 'qualificante',
        title: 'Movimenta i 400€ reali in singola',
        exactAction:
          'Gioca i 400€ reali su 1–2 singole a rating ≥ 96.5% (modalità Normale) per renderli prelevabili.',
        description: 'Mantiene il costo sul saldo reale intorno ai ~14€.',
        toolAction: { target: 'oddsmatcher', label: 'Trova singole Lottomatica', presetMode: 'normal' },
      },
      {
        id: 'lotto_s4',
        stepNumber: 4,
        phase: 'sblocco',
        title: 'Converti i 5€ + 100€ Bonus Rigioco in 2×50€ (5 eventi ≥ 1.70) entro 7gg',
        exactAction:
          'Costruisci 2 multiple sequenziali da 50€ (e 1 da 5€) con 5 eventi ≥ 1.70 non sovrapposti che terminino nei primi 2–3 giorni del weekend (Multiodds Rollover).',
        description:
          'Con quota totale ~15, nel 93.4% dei casi la multipla perde su Lottomatica entro i 5 eventi, azzerando subito il rollover 5x e pagando sull’Exchange!',
        mathTip:
          'Se una tranche da 50€ fa 5/5 (prob. 6.6%, saldo ~750€), piazza subito multiple da 100€ sui restanti 4 giorni per chiudere i 200€–400€ residui prima della scadenza!',
        warning: 'Tutti gli eventi devono essere conclusi e refertati entro il 7° giorno dall’accredito.',
        toolAction: { target: 'multiodds', label: 'Apri Multiodds su Lottomatica', presetMode: 'rollover' },
      },
      {
        id: 'lotto_s5',
        stepNumber: 5,
        phase: 'prelievo',
        title: 'Prelievo e registrazione profitto',
        exactAction: 'Preleva il saldo reale residuo al termine del rigioco (o dopo il rigioco 1x del Real Bonus).',
        description: 'Segna completata la guida per aggiornare il totale guadagnato.',
      },
    ],
  },

  // =========================================================================
  // 13. GOLDBET.IT — SPORT (TIER B — SCADENZA 7GG + 5x 3 EVENTI!)
  // =========================================================================
  {
    id: 'goldbet_sport_welcome',
    sourceId: 'goldbet_it',
    bookmakerName: 'GoldBet.it',
    url: 'https://www.goldbet.it/scommesse/sport',
    category: 'sport',
    tier: 'B',
    difficulty: 'avanzato',
    headline: '25% fino a 100€ Bonus Rigioco Sport (5x su 3 eventi ≥ 1.50 · 7gg)',
    summary:
      'Cugino di Lottomatica nello stesso gruppo GBO, con vincolo più morbido sulle multiple (3 eventi ≥ 1.50) e peggior caso lineare molto più solido (~+34€ vs +4€). Con Bust-Out (73% al 1° colpo) genera ~+62€ netti, MA nel 26% worst-case devi chiudere 4 multiple residue in 5 giorni!',
    promoCode: null,
    registrationMethod: 'standard',
    registrationNote:
      'Seleziona obbligatoriamente il Bonus Sport al 4° step di registrazione; convalida con CIE/Patente/Passaporto.',
    estimatedTimeLabel: '2–6 giorni (scad. 7gg!)',
    expiryDays: 7,
    strategyTags: ['Bust-Out 73%', '3 Eventi ≥ 1.50', 'Scad. 7gg Stretta', 'Multiodds'],
    termsSummary: {
      bonusStructure:
        '25% del primo deposito fino a 100€ in Bonus Rigioco Sport (deposito 400€, min 20€).',
      rolloverRule:
        'Bonus Rigioco 5x (= 500€) entro 7 giorni dall’accredito → saldo residuo convertito in Real Bonus 1x.',
      minOddsRule:
        'Multiple ≥ 3 eventi con quota minima 1.50 per evento (verifica sempre in Area Bonus eventuali varianti mensili).',
      minLegs: 3,
      excludedPayments: ['Skrill', 'Neteller', 'OnShop', 'MyBank', 'Titolo di Ricarica'],
      validityRule:
        '7 giorni dalla registrazione per il deposito; 7 giorni dall’accredito per completare il rigioco 5x.',
      conversionCap:
        'Verifica sempre nel box Area Bonus eventuali cap/percentuali di conversione del mese; vietato saldo misto.',
      criticalWarnings: [
        'TIMING WEEKEND OBBLIGATORIO: se la prima multipla da 100€ vince (26.3% di probabilità → ~380€ saldo), dovrai completare altri 400€ (= 4 multiple da 100€) nei restanti 5 giorni prima della scadenza!',
        'Ricorda di selezionare il Bonus Benvenuto Sport al 4° step della registrazione (non è attivabile a posteriori!).',
        'Esclusi Skrill, Neteller, OnShop, MyBank e sistemi.',
      ],
    },
    simulationModel: {
      defaultDeposit: 400,
      minDeposit: 20,
      maxDeposit: 400,
      scalableDeposit: true,
      baseRecommendedBankroll: 700,
      components: [
        {
          kind: 'qualifying_bet',
          label: 'Movimentazione 1x deposito reale (singole)',
          depositMultiplier: 1,
          scalesWithDeposit: true,
          legs: 1,
          avgLegOdds: 2.0,
          deadlineDays: 7,
          typicalStakePerTicket: 200,
        },
        {
          kind: 'rollover_bustout',
          label: 'Bonus Rigioco 25% (5x su 3 eventi ≥ 1.50)',
          pctOfDeposit: 25,
          maxAmount: 100,
          rolloverMultiplier: 5,
          legs: 3,
          avgLegOdds: 1.56,
          maxStakePerBet: 100,
          typicalStakePerTicket: 100,
          finalRealBonusWagering: 1,
          finalRealLegs: 1,
          deadlineDays: 7,
          settlementIncludedInDeadline: true,
        },
      ],
    },
    steps: [
      {
        id: 'gb_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrati prima del weekend (step 4: Bonus Sport) e convalida',
        exactAction:
          'Apri conto su GoldBet.it di giovedì/venerdì, seleziona Bonus Benvenuto Sport al 4° step e convalida con CIE, Patente o Passaporto.',
        description: 'La selezione durante lo step 4 è indispensabile per agganciare la promozione.',
        toolAction: { target: 'external', label: 'Apri GoldBet.it', url: 'https://www.goldbet.it/scommesse/sport' },
      },
      {
        id: 'gb_s2',
        stepNumber: 2,
        phase: 'setup',
        title: 'Deposita 400€ (o 200€ prudenziale) con Carta o PayPal',
        exactAction:
          'Effettua una ricarica da 400€ per ricevere 100€ di Bonus Rigioco Sport (entro 7gg dalla registrazione) e controlla subito l’Area Bonus.',
        description:
          'Conferma nell’Area Bonus il requisito eventi (3 eventi @1.50) e l’assenza di cap penalizzanti.',
        warning: 'Esclusi Skrill, Neteller, OnShop, MyBank.',
      },
      {
        id: 'gb_s3',
        stepNumber: 3,
        phase: 'qualificante',
        title: 'Ripulisci i 400€ reali su singole ad alto rating',
        exactAction:
          'Piazza 1–2 singole per 400€ totali su GoldBet (rating ≥ 96.5%, modalità Normale).',
        description: 'Costo medio ~14€; libera subito il saldo reale.',
        toolAction: { target: 'oddsmatcher', label: 'Trova singole GoldBet', presetMode: 'normal' },
      },
      {
        id: 'gb_s4',
        stepNumber: 4,
        phase: 'sblocco',
        title: 'Piazza i 100€ di Bonus Rigioco in Multiodds (Rollover Bust-Out)',
        exactAction:
          'Punta i 100€ di bonus su 1 multipla sequenziale da 3 eventi (q ≥ 1.50, rating ≥ 96.5%/gamba) nei primi 2 giorni, in modalità Rollover.',
        description:
          'Con quota totale ~3.80, nel 73.7% dei casi la multipla si ferma su una delle 3 partite, chiude il rollover 5x all’istante e incassi direttamente sull’Exchange!',
        mathTip:
          'Se vince (26.3% dei casi, saldo ~380€), piazza subito 1 multipla da 100€ al giorno per i 4 giorni successivi (profitto netto worst-case comunque ~+34€!) e poi rigioca 1x il Real Bonus in singola.',
        warning: 'Non far passare troppi giorni prima della prima giocata: il timer di 7 giorni corre dall’accredito.',
        toolAction: { target: 'multiodds', label: 'Apri Multiodds su GoldBet', presetMode: 'rollover' },
      },
      {
        id: 'gb_s5',
        stepNumber: 5,
        phase: 'prelievo',
        title: 'Preleva le vincite e registra il profitto',
        exactAction: 'Preleva l’eventuale saldo reale residuo su GoldBet.',
        description: 'Aggiorna lo stato della guida a Completato.',
      },
    ],
  },

  // =========================================================================
  // 14. DAZN BET.IT — SPORT (TIER B)
  // =========================================================================
  {
    id: 'daznbet_sport_welcome',
    sourceId: 'daznbet_it',
    bookmakerName: 'DAZN Bet.it',
    url: 'https://www.daznbet.it/scommesse',
    category: 'sport',
    tier: 'B',
    difficulty: 'intermedio',
    headline: '5€ Freebet No-Deposito + 50% fino a 100€ Real Bonus (1x · 5 eventi · 7gg)',
    summary:
      'Doppia offerta con rollover leggero (1x qualificante + 1x bonus): 5€ Freebet alla convalida + 100€ Real Bonus su deposito 200€ su multiple da 5 eventi con quota totale ≥ 5.00. Profitto ~+54€, ma TUTTI gli eventi devono concludersi entro la mezzanotte del 7° giorno!',
    promoCode: null,
    registrationMethod: 'standard',
    registrationNote:
      'Seleziona l’offerta Benvenuto Sport in registrazione e convalida il documento per la Freebet da 5€.',
    estimatedTimeLabel: '3–5 giorni (scad. 7gg)',
    expiryDays: 7,
    strategyTags: ['5€ Freebet Gratis', 'Quota Totale ≥ 5.00', 'Real Bonus 1x', 'Multiodds'],
    termsSummary: {
      bonusStructure:
        '5€ Freebet senza deposito + 50% primo deposito fino a 100€ Real Bonus (dep. 200€; alternativa compatta 100% fino 25€).',
      rolloverRule:
        'Deposito 1x su multipla 5 eventi (q tot ≥ 5.00) entro 7gg → Real Bonus 100€ da rigiocare 1x su 5 eventi entro 3–7 giorni.',
      minOddsRule:
        'Multiple ≥ 5 eventi con quota totale ≥ 5.00 (o q ≥ 1.40/evento a seconda della variante). Esclusi Antepost, Marcatori/Giocatori, Sistemi, Cash Out.',
      minLegs: 5,
      excludedPayments: ['Skrill', 'Neteller', 'OnShop', 'Bonifico Bancario'],
      validityRule:
        'TUTTI gli eventi del ticket qualificante devono concludersi tassativamente entro la mezzanotte del 7° giorno dall’attivazione! Real Bonus valido 3–7 giorni.',
      conversionCap:
        'Nessun cap penalizzante sul Real Bonus; vincite della Freebet 5€ accreditate come Real Bonus.',
      criticalWarnings: [
        'REGOLA EVENTI ANNULLATI: se una delle 5 partite viene rinviata (quota 1.00) il ticket scende a 4 eventi e VIENE INVALIDATO! Evita tennis all’aperto a rischio pioggia/ritiro e usa calcio top affidabile.',
        'Tutti gli eventi devono concludersi entro la mezzanotte del 7° giorno dall’attivazione (non basta aver piazzato il ticket!).',
        'Esclusi Skrill, Neteller, OnShop, Bonifico Bancario, mercati Giocatori/Marcatori e Cash Out.',
      ],
    },
    simulationModel: {
      defaultDeposit: 200,
      minDeposit: 25,
      maxDeposit: 200,
      scalableDeposit: true,
      baseRecommendedBankroll: 750,
      components: [
        {
          kind: 'freebet_snr',
          label: '5€ Freebet Senza Deposito (5 eventi q tot ≥ 5.00)',
          fixedAmount: 5,
          legs: 5,
          avgLegOdds: 1.42,
          deadlineDays: 7,
        },
        {
          kind: 'qualifying_bet',
          label: 'Qualificante 1x deposito (5 eventi q tot ≥ 5.00)',
          depositMultiplier: 1,
          scalesWithDeposit: true,
          legs: 5,
          avgLegOdds: 1.4,
          deadlineDays: 7,
          typicalStakePerTicket: 100,
          settlementIncludedInDeadline: true,
        },
        {
          kind: 'real_bonus_sr',
          label: 'Real Bonus 50% (1x su 5 eventi q tot ≥ 5.00)',
          pctOfDeposit: 50,
          maxAmount: 100,
          legs: 5,
          avgLegOdds: 1.4,
          maxStakePerBet: 50,
          deadlineDays: 5,
          settlementIncludedInDeadline: true,
        },
      ],
    },
    steps: [
      {
        id: 'dazn_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrazione, convalida documento e Freebet 5€ gratis',
        exactAction:
          'Registrati su DAZN Bet di giovedì/venerdì selezionando il Bonus Sport 50% fino 100€ + 5€ e carica il documento.',
        description:
          'Appena convalidato ricevi la Freebet da 5€ da giocare in un’unica soluzione su 5 eventi (q tot ≥ 5.00) in modalità SNR.',
        toolAction: { target: 'external', label: 'Apri DAZN Bet.it', url: 'https://www.daznbet.it/scommesse' },
      },
      {
        id: 'dazn_s2',
        stepNumber: 2,
        phase: 'setup',
        title: 'Deposita 200€ con Carta o PayPal',
        exactAction: 'Effettua un primo deposito di 200€ tramite Carta Visa/Mastercard, Postepay o PayPal.',
        description:
          'In alternativa esiste la variante compatta 100% fino a 25€ (deposito 25€ → ~+17€ netti con pochissimo bankroll).',
        warning: 'Esclusi Skrill, Neteller, OnShop e Bonifico Bancario.',
      },
      {
        id: 'dazn_s3',
        stepNumber: 3,
        phase: 'qualificante',
        title: 'Piazza la qualificante 200€ (2×100€ su 5 eventi q tot ≥ 5.00)',
        exactAction:
          'Costruisci in Multiodds 2 multiple sequenziali da 100€ (5 partite di calcio top a ~1.40–1.45, q tot ~5.40) che terminino TUTTE entro la mezzanotte del 7° giorno.',
        description:
          'Evita partite di tennis a rischio ritiro: un evento a quota 1.00 farebbe scendere il ticket a 4 eventi invalidando la promo!',
        mathTip: 'Mantieni rating per gamba ≥ 96.5% per contenere la spesa qualificante entro ~32€.',
        toolAction: { target: 'multiodds', label: 'Costruisci Qualificanti DAZN Bet', presetMode: 'normal' },
      },
      {
        id: 'dazn_s4',
        stepNumber: 4,
        phase: 'conversione',
        title: 'Converti i 100€ di Real Bonus (1x su 5 eventi q tot ≥ 5.00)',
        exactAction:
          'Una volta accreditato il Real Bonus da 100€, giocalo subito (entro 3–7 giorni secondo la nota informativa) in 2 multiple da 50€ (modalità SR).',
        description: 'Scegli sempre 5 quote basse/medie (~1.40) per minimizzare la responsabilità totale sull’Exchange.',
        toolAction: { target: 'multiodds', label: 'Converti Real Bonus (SR)', presetMode: 'sr' },
      },
      {
        id: 'dazn_s5',
        stepNumber: 5,
        phase: 'prelievo',
        title: 'Preleva le vincite e chiudi',
        exactAction: 'A refertazione conclusa preleva il saldo residuo e registra il profitto.',
        description: 'Conferma il saldo finale nel Tracker.',
      },
    ],
  },

  // =========================================================================
  // 15. 888SPORT.IT — SPORT (TIER B — AGGIORNATO 2026: ROLLOVER VARIABILE 2x–10x · 30GG!)
  // =========================================================================
  {
    id: '888sport_welcome',
    sourceId: '888sport_it',
    bookmakerName: '888sport.it',
    url: 'https://www.888sport.it/',
    category: 'sport',
    tier: 'B',
    difficulty: 'principiante',
    headline: '100% fino a 100€ (cod. ITALIA — Singole ≥ 2.00 a blocchi da 10€ · 30gg)',
    summary:
      'Ottima offerta SOLO singole con scadenza comoda di 30 giorni: 10€ subito alla ricarica + 9 blocchi da 10€ sbloccati ogni 100€ giocati a quota ≥ 2.00. AGGIORNAMENTO 2026: modellato prudentemente a 5x di rigioco sui blocchi (range 2x–10x regolabile nel simulatore secondo i T&C del conto → ~+51€ netti!).',
    promoCode: 'ITALIA',
    registrationMethod: 'standard',
    registrationNote:
      'Inserisci il codice promozionale ITALIA al momento del primo deposito (minimo 10€, ottimale 100€).',
    estimatedTimeLabel: '6–15 giorni (scad. 30gg)',
    expiryDays: 30,
    strategyTags: ['Singole Ammesse', 'Scadenza 30gg Comoda', 'Codice ITALIA', 'Bassa Responsabilità'],
    termsSummary: {
      bonusStructure:
        '100% sul primo deposito fino a 100€ (10€ subito + 9 tranche da 10€) + 5€ bonus casinò (30x separato).',
      rolloverRule:
        'Ogni blocco da 10€ si sblocca dopo 100€ di scommesse refertate (900€ totali per gli ultimi 9 blocchi). Il rigioco dei blocchi sbloccati varia nei T&C tra 2x, 5x e 10x (default prudente 5x nel simulatore!).',
      minOddsRule: 'Quota minima 2.00 su scommesse singole o multiple.',
      minLegs: 1,
      excludedPayments: ['PayPal', 'Skrill', 'Neteller', 'Paysafecard', 'MuchBetter', 'Moneybookers'],
      validityRule: '30 giorni dall’accredito per completare sblocchi e rigioco (molto comodi su singole!).',
      conversionCap: 'Nessun cap penalizzante sul profitto sportivo.',
      criticalWarnings: [
        'NON usare PayPal, Skrill, Neteller, Paysafecard o MuchBetter al primo deposito: usa Carta di debito/credito o Bonifico!',
        'Inserisci manualmente il codice ITALIA in fase di ricarica.',
        'Controlla nei T&C della tua area bonus il moltiplicatore di rigioco dei blocchi da 10€ (2x / 5x / 10x) e regolalo nel Simulatore: anche a 10x resta in profitto (~+33€) se mantieni rating ≥ 96.5%!',
      ],
    },
    simulationModel: {
      defaultDeposit: 100,
      minDeposit: 10,
      maxDeposit: 100,
      scalableDeposit: true,
      baseRecommendedBankroll: 350,
      variableRollover: {
        label: 'Rigioco sui blocchi bonus 10€ (2x / 5x prudente / 10x max)',
        defaultValue: 5,
        min: 2,
        max: 10,
      },
      components: [
        {
          kind: 'qualifying_bet',
          label: 'Volume sblocco 9 blocchi (9×100€ singole ≥ 2.00)',
          depositMultiplier: 9,
          scalesWithDeposit: true,
          legs: 1,
          avgLegOdds: 2.15,
          deadlineDays: 30,
          typicalStakePerTicket: 100,
          settlementIncludedInDeadline: true,
        },
        {
          kind: 'real_bonus_sr',
          label: '100€ Bonus totale (10€ subito + 9×10€, rigioco 2x–10x @ 2.00)',
          pctOfDeposit: 100,
          maxAmount: 100,
          legs: 1,
          avgLegOdds: 2.15,
          rolloverMultiplier: 5,
          rolloverRange: [2, 10],
          deadlineDays: 30,
          typicalStakePerTicket: 50,
        },
      ],
    },
    steps: [
      {
        id: '888_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrazione e deposito 100€ con codice ITALIA',
        exactAction:
          'Apri conto su 888sport.it, valida il documento e deposita 100€ inserendo il codice promozionale ITALIA con Carta o Bonifico.',
        description:
          'Ricevi immediatamente il primo blocco da 10€ di bonus; gli altri 90€ restano in stato Pending (9 blocchi da 10€).',
        warning: 'PayPal, Skrill, Neteller, Paysafecard e MuchBetter NON attivano il bonus!',
        toolAction: { target: 'external', label: 'Apri 888sport.it', url: 'https://www.888sport.it/' },
      },
      {
        id: '888_s2',
        stepNumber: 2,
        phase: 'qualificante',
        title: 'Sblocca i 9 blocchi da 10€ con singole a quota 2.00–2.40 (entro 30gg)',
        exactAction:
          'Piazza 9 scommesse singole da 100€ (o 18 da 50€) su 888sport a quota ≥ 2.00 con rating ≥ 96.5% in modalità Normale.',
        description:
          'Piattaforma Kambi con ottime quote su Calcio e Tennis: 9 singole in 30 giorni sono meno di 2–3 a settimana, con responsabilità ridotta (~110€–140€ a puntata).',
        mathTip:
          'Ogni 100€ giocati a 96.5% ti costano solo 3.50€ e sbloccano 10€ di bonus!',
        toolAction: { target: 'oddsmatcher', label: 'Trova singole 888sport ≥ 2.00', presetMode: 'normal' },
      },
      {
        id: '888_s3',
        stepNumber: 3,
        phase: 'conversione',
        title: 'Converti i blocchi da 10€ sbloccati (rigioco @ ≥ 2.00 entro 30gg)',
        exactAction:
          'Verifica nella tua area bonus il rigioco esatto (2x, 5x o 10x) e gioca i blocchi su singole ≥ 2.00 (rating ≥ 96.5%) in modalità SR fino a sblocco.',
        description: 'Puoi accumulare più blocchi insieme e giocarli comodamente nell’arco dei 30 giorni.',
        toolAction: { target: 'calculator', label: 'Apri Calcolatore SR', presetMode: 'sr' },
      },
      {
        id: '888_s4',
        stepNumber: 4,
        phase: 'prelievo',
        title: 'Preleva il saldo reale e gioca i 5€ Casinò extra',
        exactAction:
          'Completati tutti i 9 blocchi entro 30 giorni, preleva il saldo residuo e sfrutta i 5€ casinò extra (rischio 0€).',
        description: 'Registra il guadagno effettivo nel Tracker.',
      },
    ],
  },

  // =========================================================================
  // 16. DOMUSBET.IT — CASINÒ +EV FALLBACK (TIER B — AGGIORNATO 2026: 5×50€ IN 5 SETT!)
  // =========================================================================
  {
    id: 'domusbet_casino_spid_welcome',
    sourceId: 'domusbet_it',
    bookmakerName: 'DomusBet.it',
    url: 'https://www.domusbet.it/scommesse',
    category: 'casino_fallback',
    categoryReason:
      'Confermato dai T&C ufficiali DomusBet 2026: il Bonus Benvenuto Sport (50% fino a 100€) applica un CAP di conversione pari a 1x (pari al Fun Bonus iniziale) sul Fun Bonus Sport 3x su multiple ≥ 4 eventi @ 1.50 con scadenza di SOLI 3 giorni, rendendo il bancaggio matematicamente in perdita (-EV) dopo il costo della qualificante! Al contrario, il Senza Deposito SPID Casinò (5 tranche settimanali × 50€ = 250€, wagering 45x = 2.250€ in 3 giorni per tranche) è pienamente completabile (~2.9h a 0.50€) a rischio 0,00€!',
    tier: 'B',
    difficulty: 'intermedio',
    headline: 'Casinò +EV: 250€ Senza Deposito SPID in 5×50€ settimanali (45x · 3gg/tranche)',
    summary:
      'AGGIORNAMENTO 2026: il Senza Deposito SPID da 500€ è suddiviso in 5 tranche settimanali da 50€ Casinò + 50€ Sport (non 250€ tutti insieme!). Ogni tranche Casinò da 50€ richiede solo 2.250€ di volume (45x) in 3 giorni (~2.9 ore comode a 0.50€!). Modellato prudentemente con cap 25€/tranche → EV ~+21€ a rischio 0,00€.',
    promoCode: null,
    registrationMethod: 'spid_recommended',
    registrationNote:
      'Con SPID il pacchetto senza deposito raddoppia a 500€ totali (5×50€ Casinò + 5×50€ Sport in 5 settimane) contro 250€ con registrazione classica.',
    estimatedTimeLabel: '5 settimane (~2h/sett, 3gg/tranche)',
    expiryDays: 3,
    strategyTags: ['Rischio 0,00 €', '5×50€ Fattibili in 3gg', 'SPID Consigliato', 'Sport 1x Cap Scartato'],
    termsSummary: {
      bonusStructure:
        'Senza deposito SPID 500€ totali in 5 tranche settimanali: 50€ Fun Bonus Casinò + 50€ Fun Bonus Sport a settimana per 5 settimane.',
      rolloverRule:
        'Ogni tranche Casinò da 50€ richiede wagering 40x–45x (= 2.000€–2.250€) entro 3 giorni → Real Bonus convertito 1x.',
      minOddsRule: 'Slot machine della sezione "Offerta di Benvenuto" indicate nei T&C DomusBet.',
      minLegs: null,
      excludedPayments: ['Nessun deposito richiesto'],
      validityRule:
        '3 giorni (72 ore) dall’accredito di ciascuna tranche settimanale (~2.9 ore di spin a 0.50€ → pienamente gestibile!).',
      conversionCap:
        'Cap massimo convertibile per tranche (tipicamente 25€–50€: modellato prudentemente a 25€/tranche = 125€ max su 5 settimane).',
      criticalWarnings: [
        'NON effettuare il deposito da 200€ per il Bonus Sport 50%: il cap 1x sul Fun Bonus 3x 4 eventi (3 giorni di scadenza!) lo rende -EV.',
        'Ogni tranche settimanale da 50€ dura 3 giorni (72h): segna il giorno di accredito settimanale per non farne scadere nessuna.',
        'Le 5 tranche Sport da 50€ senza deposito hanno rischio zero: NON bancarle (sono cappate 1x), usale eventualmente solo come tentativi gratuiti freeroll.',
      ],
    },
    simulationModel: {
      defaultDeposit: 0,
      minDeposit: 0,
      maxDeposit: 0,
      scalableDeposit: false,
      baseRecommendedBankroll: 0,
      isPureCasino: true,
      components: [
        {
          kind: 'casino_fun_bonus',
          label: '5 Tranche SPID × 50€ Fun Bonus Casinò (45x, cap prudente 25€/tranche)',
          bonusPerTranche: 50,
          tranches: 5,
          wageringMultiplier: 45,
          conversionCapPerTranche: 25,
          rtpPhase1: 0.96,
          rtpPhase2: 0.965,
          maxBetPerSpin: 2,
          contributionPct: 100,
          deadlineDays: 3,
          seed: 2022,
        },
      ],
    },
    steps: [
      {
        id: 'dom_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrati tramite SPID senza depositare',
        exactAction:
          'Apri il conto su DomusBet.it con SPID (evita di depositare per il bonus sport cappato) e attendi l’accredito della 1ª tranche settimanale da 50€ Casinò.',
        description:
          'Con SPID ricevi 50€ Casinò (+ 50€ Sport freeroll) ogni settimana per 5 settimane consecutive, senza rischiare denaro personale.',
        warning: 'Non depositare 200€ per il bonus sport: cap 1x + 3 giorni di scadenza = -EV.',
        toolAction: { target: 'external', label: 'Apri DomusBet.it', url: 'https://www.domusbet.it/scommesse' },
      },
      {
        id: 'dom_s2',
        stepNumber: 2,
        phase: 'sblocco',
        title: 'Fase 1: Alta Volatilità su ciascuna tranche da 50€',
        exactAction:
          'Appena arriva la tranche da 50€, apri una slot idonea ad alta volatilità (puntata 0.80€–1.00€/spin) puntando a raggiungere ~140€–180€ di saldo.',
        description:
          'Con 45x (= 2.250€ di volume) il costo atteso in Fase 2 è ~80€: serve prima uno spike in Fase 1 per creare il cuscinetto fino al cap.',
      },
      {
        id: 'dom_s3',
        stepNumber: 3,
        phase: 'conversione',
        title: 'Fase 2: Completa i 2.250€ a 0.30€–0.50€/spin entro 3 giorni',
        exactAction:
          'Superata la soglia di ~150€, passa a una slot a bassa volatilità/alto RTP (spin 0.30€–0.50€ → ~2.5–3 ore totali in 3 giorni) fino al 100% del rollover.',
        description:
          'Essendo spezzato in 50€ a settimana (solo 2.250€ per tranche), il wagering si completa comodamente in 3 giorni senza maratone estreme.',
      },
      {
        id: 'dom_s4',
        stepNumber: 4,
        phase: 'prelievo',
        title: 'Rigioca 1x il Real Bonus e ripeti per 5 settimane',
        exactAction:
          'Rigioca 1x il Real Bonus convertito (fino al cap di tranche) a spin minimo e preleva al termine delle 5 settimane.',
        description: 'Operazione al 100% priva di rischio sul capitale personale.',
      },
    ],
  },

  // =========================================================================
  // 17. NETBET.IT — SPORT + 200 FS SPID (TIER C — SCADENZA CRITICA 5GG / MAX 10€!)
  // =========================================================================
  {
    id: 'netbet_sport_welcome',
    sourceId: 'netbet_it',
    bookmakerName: 'NetBet.it',
    url: 'https://www.netbet.it/scommesse/',
    category: 'sport',
    tier: 'C',
    difficulty: 'avanzato',
    headline: '100% fino 1.000€ (CALIBRA 100€ · scad. 5gg max 10€/ticket!) + 200 FS SPID',
    summary:
      'DECLASSATO A TIER C PER SCADENZA 5 GIORNI: il Fun Bonus Sport va rigiocato 1x in SOLI 5 giorni con limite 10€ per ticket (a 1.000€ sarebbero 100 multiple = 300 partite in 5gg → IMPOSSIBILE!). Calibrato su 100€ (10 multiple da 10€ nel weekend) + 200 Free Spin SPID su Legacy of Dead (~+31€ totali, ma solo se hai rating ≥ 96.5%/gamba!).',
    promoCode: null,
    registrationMethod: 'spid_recommended',
    registrationNote:
      'Con SPID ottieni 200 Free Spin senza deposito su Legacy of Dead (4×50 FS settimanali, 35x = max 350€ in 3gg → ~1h, pienamente fattibili!).',
    estimatedTimeLabel: '10–20 giorni (5gg critica Fun Bonus!)',
    expiryDays: 5,
    strategyTags: ['Scadenza 5gg Critica', 'Limite 10€/Ticket', '200 FS SPID Comodi', 'Max Dep. 100€'],
    termsSummary: {
      bonusStructure:
        '100% sul primo deposito fino a 1.000€ Fun Bonus Sport (sconsigliato sopra 100€!) + 200 Free Spin SPID (4×50 FS @ 0.20€ su Legacy of Dead).',
      rolloverRule:
        'Deposito 6x su multiple ≥ 3 eventi q ≥ 1.50 (refertati entro 30gg) → Fun Bonus 1x in 5 giorni (puntata 1€–10€/ticket!) → Real Bonus 1x. Free Spin: 35x entro 3gg → Real 1x entro 3gg.',
      minOddsRule:
        'Multiple ≥ 3 eventi con quota minima 1.50 per evento. Free Spin solo su Legacy of Dead (spin 0.20€).',
      minLegs: 3,
      excludedPayments: ['Skrill', 'Neteller', 'PayPal', 'OnShop'],
      validityRule:
        '7 giorni per primo deposito; 30 giorni per refertare il 6x; SOLI 5 GIORNI per rigiocare il Fun Bonus Sport con max 10€/schedina; 3 giorni per ciascun set di 50 Free Spin.',
      conversionCap:
        'Cap 1.000€ sul Fun Bonus Sport; max 10€ Fun Bonus / 10€ Real Bonus a settimana sui 200 Free Spin SPID (40€ tot.).',
      criticalWarnings: [
        'TRAPPOLA SCADENZA 5 GIORNI + LIMITE 10€/TICKET: NON depositare oltre 100€ (massimo assoluto 150€)! Già a 100€ devi chiudere 10 multiple da 10€ (30 partite!) in 5 giorni: completa l’ultima qualificante del 6x di giovedì/venerdì prima del weekend!',
        'SOGLIA CRITICA RATING: con 6x su 3 eventi il break-even sport è ~95.3%/gamba. Se trovi rating < 96.5%/gamba lascia perdere il deposito Sport e prendi SOLO i 200 Free Spin SPID a rischio 0€!',
        'NON usare PayPal, Skrill, Neteller o OnShop: deposita solo con Carta di credito/debito.',
      ],
    },
    simulationModel: {
      defaultDeposit: 100,
      minDeposit: 50,
      maxDeposit: 200,
      scalableDeposit: true,
      baseRecommendedBankroll: 450,
      components: [
        {
          kind: 'qualifying_bet',
          label: 'Qualificante 6x deposito (3 eventi ≥ 1.50 in 30gg)',
          depositMultiplier: 6,
          scalesWithDeposit: true,
          legs: 3,
          avgLegOdds: 1.56,
          deadlineDays: 30,
          typicalStakePerTicket: 100,
          settlementIncludedInDeadline: true,
        },
        {
          kind: 'real_bonus_sr',
          label: 'Fun Bonus 100% (1x in ticket max 10€ in 5gg, 3 eventi)',
          pctOfDeposit: 100,
          maxAmount: 1000,
          legs: 3,
          avgLegOdds: 1.56,
          rolloverMultiplier: 1,
          maxStakePerBet: 10,
          deadlineDays: 5,
          settlementIncludedInDeadline: true,
        },
        {
          kind: 'qualifying_bet',
          label: 'Rigioco finale 1x Real Bonus convertito (singole)',
          depositMultiplier: 0.9,
          scalesWithDeposit: true,
          legs: 1,
          avgLegOdds: 2.0,
          deadlineDays: 7,
          typicalStakePerTicket: 50,
        },
        {
          kind: 'casino_free_spins',
          label: '200 Free Spin SPID (4×50 FS @ 0.20€, 35x max 350€, cap 10€/sett)',
          spinsCount: 200,
          spinValue: 0.2,
          rtp: 0.9658,
          wageringMultiplier: 35,
          conversionCapPerTranche: 10,
          tranches: 4,
          deadlineDays: 3,
          seed: 404,
        },
      ],
    },
    steps: [
      {
        id: 'nb_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrati con SPID (200 Free Spin certi a rischio 0€)',
        exactAction:
          'Apri il conto su NetBet.it tramite SPID per ricevere i 200 Free Spin su Legacy of Dead (4×50 FS settimanali); valuta poi se aggiungere anche il deposito Sport da 100€.',
        description:
          'I 4 blocchi da 50 Free Spin (cap 10€ ciascuno, 35x = max 350€ → ~1 ora in 3 giorni) sono comodi e privi di rischio.',
        toolAction: { target: 'external', label: 'Apri NetBet.it', url: 'https://www.netbet.it/scommesse/' },
      },
      {
        id: 'nb_s2',
        stepNumber: 2,
        phase: 'setup',
        title: 'Se fai anche lo Sport: deposita SOLO 100€ entro 7gg con Carta',
        exactAction:
          'Ricarica esattamente 100€ (NON di più!) entro 7 giorni dalla registrazione con Carta Visa/Mastercard.',
        description:
          'Con 100€ generi 600€ di qualificanti in 30 giorni e limiterai il Fun Bonus a 10 schedine da 10€ (gestibili in un weekend).',
        warning: 'PayPal, Skrill, Neteller e OnShop sono esclusi! Non superare 100€ per via della scadenza 5 giorni.',
      },
      {
        id: 'nb_s3',
        stepNumber: 3,
        phase: 'qualificante',
        title: 'Completa i 600€ (6x) con rating ≥ 96.5%/gamba chiudendo di giovedì/venerdì',
        exactAction:
          'Usa Multiodds su NetBet filtrando 3 eventi ≥ 1.50 con rating multipla ≥ 90% (es. 6 multiple da 100€) programmando la refertazione dell’ultima di giovedì/venerdì.',
        description:
          'Far scattare l’accredito del Fun Bonus proprio prima del weekend è fondamentale per avere 3 giorni pieni di calcio per le 10 schedine da 10€!',
        warning: 'Non piazzare multiple sotto 96%/gamba: azzererebbero il margine sportivo.',
        toolAction: { target: 'multiodds', label: 'Apri Multiodds su NetBet', presetMode: 'normal' },
      },
      {
        id: 'nb_s4',
        stepNumber: 4,
        phase: 'conversione',
        title: 'Rigioca i 100€ di Fun Bonus in 10 schedine da 10€ entro 5 giorni',
        exactAction:
          'Spunta il Fun Bonus nel carrello e piazza 10 multiple pre-match da 10€ (3 eventi ≥ 1.50) nel weekend in modalità SR, poi rigioca 1x il Real Bonus.',
        description:
          'Con puntata 10€ la responsabilità per schedina è minuscola (~28€–35€): puoi gestirne 3–4 al giorno tra venerdì, sabato e domenica.',
        warning: 'Dopo 5 giorni il Fun Bonus residuo si azzera: non fare prelievi anticipati prima della conversione!',
        toolAction: { target: 'multiodds', label: 'Converti Fun Bonus (10€×10)', presetMode: 'sr' },
      },
      {
        id: 'nb_s5',
        stepNumber: 5,
        phase: 'conversione',
        title: 'Completa i 4 blocchi da 50 Free Spin su Legacy of Dead (entro 3gg/blocco)',
        exactAction:
          'Ogni settimana apri Legacy of Dead, imposta spin 0.20€, gioca i 50 FS gratuiti e completa il 35x entro 3 giorni (cap 10€ Real Bonus 1x sempre su Legacy of Dead entro 3gg).',
        description: 'Rischio monetario 0,00 € (~1 ora a settimana per ~+6€–+9€ EV extra).',
      },
    ],
  },

  // =========================================================================
  // 18. POKERSTARS.IT — CASINÒ +EV FALLBACK (TIER C — SCADENZA CRITICA 48H SU 65x!)
  // =========================================================================
  {
    id: 'pokerstars_casino_welcome',
    sourceId: 'pokerstars_it',
    bookmakerName: 'PokerStars.it',
    url: 'https://www.pokerstars.it/scommesse',
    category: 'casino_fallback',
    categoryReason:
      'Lo Sport (100% fino a 100€ in 5 tranche da 20€) impone multiple ≥ 3 eventi con quota totale minima 15.00 in 6–7 giorni, rendendo il bancaggio inefficiente. Il Casinò offre 200€ Fun Bonus + 10 Free Spin a rischio 0,00€, MA ATTENZIONE ALLA SCADENZA: 65x (= 13.000€) in SOLI 2 giorni (48 ore) è impossibile a spin bassi (0.20€ richiederebbe 41 ore di gioco!) e va tentato solo con spin ≥ 1.65€ e 4–5 ore libere.',
    tier: 'C',
    difficulty: 'avanzato',
    headline: 'Casinò +EV (Scad. 48h Critica!): 200€ 65x + 10 Free Spin Senza Deposito',
    summary:
      'DECLASSATO A TIER C PER SCADENZA 48 ORE: deposito 0,00€ (quindi nessuna perdita possibile), ma i 200€ Fun Bonus richiedono 65x (= 13.000€) in appena 48 ore! Impossibile completarli a 0.20€–0.50€/spin (17–41 ore!): servono spin ≥ 1.65€–2.00€ (~4–5 ore nelle 48h, prob. sblocco ~12.5%) + 10 Free Spin (2 minuti). EV stimato ~+25€.',
    promoCode: null,
    registrationMethod: 'standard',
    registrationNote:
      'Registrati SOLO quando hai 4–5 ore libere nelle 48 ore successive e invia subito il documento per i 10 Free Spin.',
    estimatedTimeLabel: '48 ore (~4–5h di gioco!)',
    expiryDays: 2,
    strategyTags: ['Rischio 0,00 €', 'Scadenza 48h Critica', 'Spin ≥ 1.65€ Obbligatori', '10 Free Spin'],
    termsSummary: {
      bonusStructure:
        '200€ Fun Bonus Senza Deposito alla registrazione + 10 Free Spin (0.20€, vincite in Real Bonus) alla convalida documento.',
      rolloverRule:
        'Fun Bonus 200€ senza deposito: wagering 65x (= 13.000€!) entro SOLI 2 giorni (48 ore) → Real Bonus 1x.',
      minOddsRule:
        'Slot machine designate nei T&C (es. Book of Ra Deluxe, Legacy of Dead, Pirots); esclusi Live, Tavoli e Poker.',
      minLegs: null,
      excludedPayments: ['Nessun deposito richiesto (per l’eventuale 300% deposito è escluso il Bonifico Bancario)'],
      validityRule:
        'CRITICA: SOLO 2 GIORNI (48 ore) dall’accredito per completare 13.000€ di wagering!',
      conversionCap: 'Cap massimo convertibile 200€ in Real Bonus sui 200€ senza deposito.',
      criticalWarnings: [
        'IMPOSSIBILE A SPIN BASSI IN 48 ORE: 13.000€ a 0.20€/spin = 65.000 spin (~41 ore di gioco continuo!) e a 0.50€ = 16.6 ore! Per completare il 65x in 48h devi tenere spin ≥ 1.65€–2.00€ (circa 4–5 ore totali), accettando una varianza alta (prob. conversione ~12.5%).',
        'Non hai rischio monetario (deposito 0€): se non hai 4–5 ore libere nelle 48 ore, prendi comunque i 10 Free Spin alla convalida (2 minuti) e lascia stare lo Sport (q≥15.00).',
        'Evita il 300% sul deposito (40x in 7gg) se i T&C vincolano il denaro reale al wagering (sticky = -EV).',
      ],
    },
    simulationModel: {
      defaultDeposit: 0,
      minDeposit: 0,
      maxDeposit: 0,
      scalableDeposit: false,
      baseRecommendedBankroll: 0,
      isPureCasino: true,
      components: [
        {
          kind: 'casino_fun_bonus',
          label: '200€ Fun Bonus Senza Deposito (65x = 13.000€ in 48h, cap 200€)',
          bonusPerTranche: 200,
          tranches: 1,
          wageringMultiplier: 65,
          conversionCapPerTranche: 200,
          rtpPhase1: 0.96,
          rtpPhase2: 0.965,
          maxBetPerSpin: 2.5,
          contributionPct: 100,
          deadlineDays: 2,
          seed: 3033,
        },
        {
          kind: 'casino_free_spins',
          label: '10 Free Spin alla convalida documento (0.20€ Real Bonus)',
          spinsCount: 10,
          spinValue: 0.2,
          rtp: 0.965,
          wageringMultiplier: 1,
          tranches: 1,
          deadlineDays: 7,
          seed: 3034,
        },
      ],
    },
    steps: [
      {
        id: 'ps_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrati SOLO con 4–5 ore libere nel weekend e valida il documento',
        exactAction:
          'Apri conto su PokerStars.it scegliendo il Casinò Senza Deposito (200€ Fun Bonus + 10 Free Spin) e invia subito il documento, SENZA depositare.',
        description:
          'Avendo deposito 0€ non rischi nulla, ma siccome i 200€ scadono in 48 ore ha senso attivarli solo quando puoi dedicarci 4–5 ore tra giorno 1 e giorno 2.',
        warning: 'Scadenza 48 ore tassativa: non registrarti se non puoi giocare entro 2 giorni!',
        toolAction: { target: 'external', label: 'Apri PokerStars.it', url: 'https://www.pokerstars.it/scommesse' },
      },
      {
        id: 'ps_s2',
        stepNumber: 2,
        phase: 'sblocco',
        title: 'Fase 1: Alta Volatilità sui 200€ Fun Bonus (spin 2.00€–2.50€)',
        exactAction:
          'Apri una delle slot idonee ad alta volatilità (es. Legacy of Dead / Book of Ra Deluxe) a 2.00€–2.50€/spin puntando a superare ~700€–850€ di saldo.',
        description:
          'Con 65x (= 13.000€) la perdita attesa in Fase 2 è ~455€: serve uno spike consistente in Fase 1 per avere chance reali di sopravvivere al rollover.',
      },
      {
        id: 'ps_s3',
        stepNumber: 3,
        phase: 'conversione',
        title: 'Fase 2: Completa i 13.000€ entro 48 ore con spin ≥ 1.65€–2.00€',
        exactAction:
          'Se raggiungi ~750€+, passa a una slot idonea a volatilità più contenuta mantenendo spin da ~1.65€–2.00€ (~3.5–5 ore totali in 48h) fino al 100%; gioca inoltre i 10 Free Spin.',
        description:
          'Non scendere a 0.20€–0.50€/spin: fisicamente non faresti in tempo a completare 13.000€ prima dello scadere delle 48 ore!',
        warning: 'Monitora il timer delle 48 ore: se restano poche ore, adegua lo spin per arrivare al 100% prima della scadenza.',
      },
      {
        id: 'ps_s4',
        stepNumber: 4,
        phase: 'prelievo',
        title: 'Rigioca 1x l’eventuale Real Bonus e preleva',
        exactAction:
          'Rigioca 1x l’eventuale Real Bonus convertito (max 200€) + le vincite dei 10 Free Spin e preleva. Ignora il 300% deposito se sticky.',
        description: 'Profitto a rischio monetario zero.',
      },
    ],
  },

  // =========================================================================
  // 19. LEOVEGAS.IT — CASINÒ FREE SPINS SPID FALLBACK (TIER C RISCHIO ZERO)
  // =========================================================================
  {
    id: 'leovegas_casino_spid_welcome',
    sourceId: 'leovegas_it',
    bookmakerName: 'LeoVegas.it',
    url: 'https://www.leovegas.it/scommesse',
    category: 'casino_fallback',
    categoryReason:
      'LeoVegas Italia non propone un Welcome Bonus Sport fisso profittevole (solo promo temporanee di vincite potenziate). Inoltre il Bonus Deposito Casinò fino a 1.500€ richiede 35x in DENARO REALE sulle slot (a 96.5% RTP la perdita attesa è 122.5% del deposito contro 100% di bonus = -EV!). È invece al 100% profittevole, istantaneo e senza scadenze punitive il Bonus SPID da 50 Free Spin con vincite in Real Bonus 1x!',
    tier: 'C',
    difficulty: 'principiante',
    headline: 'Casinò +EV: 50 Free Spin SPID Senza Deposito (Real Bonus 1x — 5 minuti)',
    summary:
      'Operazione lampo da 5 minuti a rischio 0,00€: registrandoti con SPID ricevi 50 Free Spin su Big Bass Bonanza / Gates of LeoVegas le cui vincite sono accreditate direttamente come Real Bonus 1x (senza scadenza una volta vinte!). EV pulito ~+6€–+9€, evitando la trappola -EV del deposito 35x.',
    promoCode: null,
    registrationMethod: 'spid_recommended',
    registrationNote:
      'SPID obbligatorio per i 50 Free Spin senza deposito. Presta il consenso alle comunicazioni promo/bonus in registrazione!',
    estimatedTimeLabel: '5–10 minuti (attiva entro 24h)',
    expiryDays: 3,
    strategyTags: ['Rischio 0,00 €', 'Real Bonus 1x', 'SPID Obbligatorio', '5 Minuti'],
    termsSummary: {
      bonusStructure:
        '50 Free Spin senza deposito con SPID (valore 0.10€–0.20€ ciascuno su Big Bass Bonanza / Gates of LeoVegas 1000) con vincite in Real Bonus 1x!',
      rolloverRule:
        'Vincite dei 50 Free Spin accreditate direttamente in Real Bonus con rigioco 1x (EVITA invece il bonus deposito 35x in denaro reale: -EV!).',
      minOddsRule: 'Slot designata per i 50 FS; rigioco 1x su slot ad alto RTP.',
      minLegs: null,
      excludedPayments: ['Nessun deposito richiesto (Skrill/Neteller esclusi per eventuali promo future)'],
      validityRule:
        'Accetta la scheda bonus in "Promozioni Attive" entro 24 ore dall’accredito; gira i 50 FS entro 72 ore; il Real Bonus derivante non ha scadenza!',
      conversionCap: 'Nessun cap punitivo sulle vincite dei 50 Free Spin (Real Bonus 1x).',
      criticalWarnings: [
        'NON fare il Bonus Deposito Casinò 1.500€ (35x in denaro reale): matematicamente -EV di circa -26€ ogni 100€ depositati!',
        'Attiva la scheda dei 50 Free Spin entro 24 ore dall’accredito in "Promozioni Attive" o scadono.',
        'Spunta il consenso a ricevere offerte/bonus durante la registrazione (altrimenti LeoVegas non assegna promozioni).',
      ],
    },
    simulationModel: {
      defaultDeposit: 0,
      minDeposit: 0,
      maxDeposit: 0,
      scalableDeposit: false,
      baseRecommendedBankroll: 0,
      isPureCasino: true,
      components: [
        {
          kind: 'casino_free_spins',
          label: '50 Free Spin SPID su Big Bass Bonanza (Real Bonus 1x)',
          spinsCount: 50,
          spinValue: 0.15,
          rtp: 0.9671,
          wageringMultiplier: 1,
          tranches: 1,
          deadlineDays: 3,
          seed: 901,
        },
      ],
    },
    steps: [
      {
        id: 'leo_s1',
        stepNumber: 1,
        phase: 'setup',
        title: 'Registrati tramite SPID spuntando il consenso bonus',
        exactAction:
          'Apri conto su LeoVegas.it con SPID selezionando il benvenuto Casinò e attiva i consensi alle promozioni.',
        description: 'I 50 Free Spin gratuiti vengono accreditati dopo la validazione SPID.',
        warning: 'Non depositare per il bonus 35x (matematicamente -EV su slot standard).',
        toolAction: { target: 'external', label: 'Apri LeoVegas.it', url: 'https://www.leovegas.it/scommesse' },
      },
      {
        id: 'leo_s2',
        stepNumber: 2,
        phase: 'sblocco',
        title: 'Accetta la scheda entro 24 ore e gira i 50 Free Spin entro 72 ore',
        exactAction:
          'Vai in "Promozioni attive", accetta la scheda dei 50 Free Spin entro 24 ore e giocali entro 72 ore (bastano 5 minuti!).',
        description:
          'Le vincite dei giri gratis arrivano direttamente come Real Bonus 1x senza scadenza!',
      },
      {
        id: 'leo_s3',
        stepNumber: 3,
        phase: 'conversione',
        title: 'Rigioca 1x le vincite e preleva',
        exactAction:
          'Rigioca 1 volta (1x) il Real Bonus vinto su una slot ad alto RTP a puntata minima (0.10€) per renderlo prelevabile.',
        description:
          'Incasso rapido a costo zero; tieni d’occhio eventuali future promo sport "Vincite Potenziate" con boost ≥ 20%.',
      },
    ],
  },
];

/**
 * Siti presenti in SOURCE_CATALOG esaminati ed ESCLUSI dalle guide operative
 * (chiusi in Italia, non ADM, assenza di bonus profittevole o restrizioni geografiche).
 */
export const EXCLUDED_WELCOME_SITES: ExcludedWelcomeSite[] = [
  {
    sourceId: 'unibet',
    siteName: 'Unibet',
    region: 'EU (Chiuso in Italia)',
    reasonShort: 'Attività cessata in Italia dal 10/11/2025 (concessione ADM non rinnovata)',
    sportAudit:
      'Kindred Group non ha rinnovato la concessione ADM nella riforma del gioco online: il dominio unibet.it non accetta nuove registrazioni dall’Italia.',
    casinoAudit:
      'Non disponibile in Italia (i vecchi conti esistenti sono stati migrati verso Codere.it).',
    note: 'Impossibile aprire un nuovo conto o riscattare bonus benvenuto dall’Italia (verifica novembre 2026).',
    url: 'https://www.unibet.it/',
  },
  {
    sourceId: 'pinnacle',
    siteName: 'Pinnacle',
    region: 'INTL (Non ADM)',
    reasonShort: 'Pinnacle.it cessato (no licenza ADM) + politica sharp senza bonus sport',
    sportAudit:
      'Dopo la breve parentesi italiana, Pinnacle.it ha cessato le attività e oggi non possiede licenza ADM attiva. Inoltre, per modello sharp a basso aggio, Pinnacle non offre bonus benvenuto sulle scommesse sportive.',
    casinoAudit:
      'Operatore privo di concessione ADM Italia: non registrabile legalmente da residenti in Italia.',
    note: 'Utilissimo nell’app come riferimento quote sharp per surebet/value, non per bonus benvenuto.',
    url: 'https://www.pinnacle.com/',
  },
  {
    sourceId: 'paf',
    siteName: 'Paf Sports',
    region: 'EU (Non ADM)',
    reasonShort: 'Operatore nordico/ES privo di licenza ADM Italia',
    sportAudit:
      'Offre piccole freebet (es. 5€–20€ wager-free) esclusivamente nei mercati regolamentati in cui opera (Finlandia, Svezia, Spagna, Baltici).',
    casinoAudit: 'Non rientra nell’elenco dei concessionari GAD/ADM autorizzati in Italia.',
    note: 'Presente nell’Oddsmatcher/Dutcher come fonte quote EU, ma non idoneo a nuove iscrizioni dall’Italia.',
    url: 'https://www.paf.com/',
  },
  {
    sourceId: 'smarkets_exchange',
    siteName: 'Smarkets Exchange',
    region: 'EU (UK / IE / MT — Non ADM)',
    reasonShort: 'Privo di concessione ADM Italia; promo 0% riservata a UK/IE/MT',
    sportAudit:
      'Smarkets non possiede licenza ADM in Italia. La promo benvenuto (codice COMMFREE: 0% commissione per 60 giorni) è riservata dai T&C ai residenti in UK, Irlanda e Malta.',
    casinoAudit: 'Smarkets è un Betting Exchange puro (nessun casinò).',
    note: 'Se risiedi legalmente in UK, Irlanda o Malta, inserisci il codice COMMFREE in registrazione (esclusi PayPal, Skrill, Neteller, Revolut e prepagate) per 60 giorni a 0% commissione.',
    url: 'https://smarkets.com/',
  },
];
