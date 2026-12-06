import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BellRing,
  BookmarkCheck,
  BookOpen,
  Calculator,
  Command,
  Flame,
  Gift,
  ListPlus,
  Palette,
  PanelLeftClose,
  Play,
  Radar,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Square,
  Table2,
  Target,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import {
  THEME_CATALOG,
  type OddsmatcherRow,
  type ScrapeSnapshot,
  type TerminalWorkspace,
  type ThemeId,
} from '../../shared/types';
import { formatOdds, formatPct } from '../utils/format';
import { useDialogFocus } from '../utils/a11y';
import { BookmakerIcon } from './BookmakerIcon';
import type { DutcherSubTab, MultioddsSubTab, NavTab } from './Sidebar';

interface CommandPaletteProps {
  open: boolean;
  workspace: TerminalWorkspace;
  snapshot: ScrapeSnapshot;
  activeTab: NavTab;
  multioddsSubTab: MultioddsSubTab;
  dutcherSubTab: DutcherSubTab;
  theme: ThemeId;
  soundEnabled: boolean;
  sidebarCompact: boolean;
  autoScrapeActive: boolean;
  onClose: () => void;
  onSelectWorkspace: (ws: TerminalWorkspace) => void;
  onSelectTab: (tab: NavTab) => void;
  onSelectMultioddsSubTab: (sub: MultioddsSubTab) => void;
  onSelectDutcherSubTab: (sub: DutcherSubTab) => void;
  onSelectRow: (row: OddsmatcherRow) => void;
  onRunScrape: () => void;
  onToggleAutoScrape: () => void;
  onToggleSound: () => void;
  onToggleSidebar: () => void;
  onSelectTheme: (theme: ThemeId) => void;
}

interface PaletteItem {
  id: string;
  group:
    | 'Eventi Live'
    | 'Value Betting (+EV)'
    | 'Matched Betting'
    | 'Strumenti Condivisi'
    | 'Azioni Rapide'
    | 'Temi Colore';
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  shortcut?: string;
  onRun: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  workspace,
  snapshot,
  activeTab,
  multioddsSubTab,
  dutcherSubTab,
  theme,
  soundEnabled,
  sidebarCompact,
  autoScrapeActive,
  onClose,
  onSelectWorkspace,
  onSelectTab,
  onSelectMultioddsSubTab,
  onSelectDutcherSubTab,
  onSelectRow,
  onRunScrape,
  onToggleAutoScrape,
  onToggleSound,
  onToggleSidebar,
  onSelectTheme,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const dialogRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useDialogFocus(open, dialogRef, inputRef);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  const items = useMemo<PaletteItem[]>(() => {
    if (!open) return [];
    const q = query.trim().toLowerCase();

    const valueNavItems: PaletteItem[] = [
      {
        id: 'nav-vb-scanner',
        group: 'Value Betting (+EV)',
        title: 'Scanner Value +EV Live',
        subtitle: 'Quote Soft vs Sharp (Pinnacle, Exchange, Consenso), Devig Shin & Kelly',
        keywords: 'value betting scanner ev +ev pinnacle devig shin fair odds kelly',
        icon: <Target className="h-4 w-4 text-emerald-300" />,
        shortcut: workspace === 'value' ? 'Alt+1' : undefined,
        badge:
          activeTab === 'vb_scanner' ? (
            <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectTab('vb_scanner'),
      },
      {
        id: 'nav-vb-calculator',
        group: 'Value Betting (+EV)',
        title: 'Calcolatore EV, Devig, Kelly & CLV',
        subtitle: '5 modelli No-Vig, Kelly Frazionario/Simultaneo, CLV e Buchdahl p-Value',
        keywords: 'calcolatore ev devig shin power odds ratio kelly clv z-score p-value buchdahl',
        icon: <Calculator className="h-4 w-4 text-sky-300" />,
        shortcut: workspace === 'value' ? 'Alt+2' : undefined,
        badge:
          activeTab === 'vb_calculator' ? (
            <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectTab('vb_calculator'),
      },
      {
        id: 'nav-vb-simulator',
        group: 'Value Betting (+EV)',
        title: 'Simulatore Varianza Monte Carlo',
        subtitle: 'Stress-test bankroll, drawdown P95, Risk of Ruin e serie negative',
        keywords: 'simulatore varianza monte carlo drawdown risk of ruin bankroll downswing',
        icon: <Activity className="h-4 w-4 text-violet-300" />,
        shortcut: workspace === 'value' ? 'Alt+3' : undefined,
        badge:
          activeTab === 'vb_simulator' ? (
            <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectTab('vb_simulator'),
      },
      {
        id: 'nav-vb-tracker',
        group: 'Value Betting (+EV)',
        title: 'Tracker Value Bets & CLV',
        subtitle: 'Diario isolato dal Matched Betting, EV vs Reale, CLV medio e Salute ADM',
        keywords: 'tracker value bets clv closing line diario salute bookmaker adm gubbing',
        icon: <BarChart3 className="h-4 w-4 text-emerald-300" />,
        shortcut: workspace === 'value' ? 'Alt+4' : undefined,
        badge:
          activeTab === 'vb_tracker' ? (
            <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectTab('vb_tracker'),
      },
      {
        id: 'nav-vb-guides',
        group: 'Value Betting (+EV)',
        title: 'Guide Value Betting (Accademia +EV)',
        subtitle: '8 manuali operativi: Devig, Kelly, CLV, Varianza, Stealth ADM e Workflow',
        keywords: 'guide manuale accademia value betting stealth adm devig kelly clv',
        icon: <BookOpen className="h-4 w-4 text-sky-300" />,
        shortcut: workspace === 'value' ? 'Alt+5' : undefined,
        badge:
          activeTab === 'vb_guides' ? (
            <span className="rounded bg-emerald-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectTab('vb_guides'),
      },
    ];

    const matchedNavItems: PaletteItem[] = [
      {
        id: 'nav-oddsmatcher',
        group: 'Matched Betting',
        title: 'Oddsmatcher Live',
        subtitle: 'Tabella Punta & Banca in tempo reale, filtri e preset',
        keywords: 'oddsmatcher punta banca quote live surebet',
        icon: <SlidersHorizontal className="h-4 w-4 text-brand-300" />,
        shortcut: workspace === 'matched' ? 'Alt+1' : undefined,
        badge:
          activeTab === 'oddsmatcher' ? (
            <span className="rounded bg-brand-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectTab('oddsmatcher'),
      },
      {
        id: 'nav-multiodds-manual',
        group: 'Matched Betting',
        title: 'Multiodds — Costruttore Manuale',
        subtitle: 'Costruisci la multipla gamba per gamba con bancata sequenziale',
        keywords: 'multiodds multipla costruttore manuale sequenziale gambe',
        icon: <ListPlus className="h-4 w-4 text-accent-300" />,
        shortcut: workspace === 'matched' ? 'Alt+2' : undefined,
        badge:
          activeTab === 'multiodds' && multioddsSubTab === 'manual' ? (
            <span className="rounded bg-brand-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectMultioddsSubTab('manual'),
      },
      {
        id: 'nav-multiodds-saved',
        group: 'Matched Betting',
        title: 'Multiodds — Multiple Salvate',
        subtitle: 'Gestisci e aggiorna progressivamente i piani multipla salvati',
        keywords: 'multiodds multipla salvate piani salvati storico sequenziale',
        icon: <BookmarkCheck className="h-4 w-4 text-emerald-300" />,
        badge:
          activeTab === 'multiodds' && multioddsSubTab === 'saved' ? (
            <span className="rounded bg-brand-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectMultioddsSubTab('saved'),
      },
      {
        id: 'nav-multiodds-auto',
        group: 'Matched Betting',
        title: 'Multiodds — Ottimizzatore Automatico',
        subtitle: 'Ricerca automatica delle migliori combinazioni sequenziali live',
        keywords: 'multiodds multipla ottimizzatore automatico ricerca combinazioni',
        icon: <Sparkles className="h-4 w-4 text-brand-300" />,
        badge:
          activeTab === 'multiodds' && multioddsSubTab === 'auto' ? (
            <span className="rounded bg-brand-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectMultioddsSubTab('auto'),
      },
      {
        id: 'nav-dutcher-auto',
        group: 'Matched Betting',
        title: 'Dutcher — Scanner Automatico',
        subtitle: 'Copertura automatica a 2 o 3 esiti Bookmaker vs Bookmaker senza Exchange',
        keywords: 'dutcher scanner automatico arbs surebet bookmaker lavagna',
        icon: <Zap className="h-4 w-4 text-emerald-300" />,
        shortcut: workspace === 'matched' ? 'Alt+3' : undefined,
        badge:
          activeTab === 'dutcher' && dutcherSubTab === 'auto' ? (
            <span className="rounded bg-brand-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectDutcherSubTab('auto'),
      },
      {
        id: 'nav-dutcher-matcher',
        group: 'Matched Betting',
        title: 'Dutcher — Oddsmatcher Punta-Punta',
        subtitle: 'Confronto manuale Bookmaker Punta 1 con coperture migliori e filtri dedicati',
        keywords: 'dutcher oddsmatcher punta punta confronto manuale bookmaker',
        icon: <Table2 className="h-4 w-4 text-brand-300" />,
        badge:
          activeTab === 'dutcher' && dutcherSubTab === 'matcher' ? (
            <span className="rounded bg-brand-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectDutcherSubTab('matcher'),
      },
      {
        id: 'nav-calculator',
        group: 'Matched Betting',
        title: 'Calcolatore Bonus & Quote Libere',
        subtitle: 'Normale, Freebet SNR, Bonus SR, Rimborso RF, Rollover e Underlay/Overlay',
        keywords: 'calcolatore freebet snr sr rollover rimborso rf underlay overlay',
        icon: <Calculator className="h-4 w-4 text-brand-300" />,
        shortcut: workspace === 'matched' ? 'Alt+4' : undefined,
        badge:
          activeTab === 'calculator' ? (
            <span className="rounded bg-brand-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectTab('calculator'),
      },
      {
        id: 'nav-bonuses',
        group: 'Matched Betting',
        title: 'Bonus Benvenuto',
        subtitle: 'Guide step-by-step ADM, checklist avanzamento e simulatore profittabilità',
        keywords: 'bonus benvenuto welcome guide simulatore benvenuto offerte adm promo',
        icon: <Gift className="h-4 w-4 text-brand-300" />,
        shortcut: workspace === 'matched' ? 'Alt+5' : undefined,
        badge:
          activeTab === 'bonuses' ? (
            <span className="rounded bg-brand-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectTab('bonuses'),
      },
      {
        id: 'nav-watches',
        group: 'Matched Betting',
        title: 'Radar Rating',
        subtitle: 'Monitoraggio automatico soglie rating con allarme sonoro',
        keywords: 'radar rating alert avvisi tracking campanella',
        icon: <BellRing className="h-4 w-4 text-amber-300" />,
        shortcut: workspace === 'matched' ? 'Alt+6' : undefined,
        badge:
          activeTab === 'watches' ? (
            <span className="rounded bg-brand-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectTab('watches'),
      },
      {
        id: 'nav-tracker',
        group: 'Matched Betting',
        title: 'Profit Tracker & Analytics (MB)',
        subtitle: 'Calendario profitti giornalieri, KPI, registro giocate e analytics bookmaker',
        keywords: 'tracker profit profitti calendario storico bilancio grafici guadagno',
        icon: <BarChart3 className="h-4 w-4 text-emerald-300" />,
        shortcut: workspace === 'matched' ? 'Alt+7' : undefined,
        badge:
          activeTab === 'tracker' ? (
            <span className="rounded bg-brand-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectTab('tracker'),
      },
    ];

    const sharedNavItems: PaletteItem[] = [
      {
        id: 'nav-scrapers',
        group: 'Strumenti Condivisi',
        title: 'Motore Scraping & Telemetria',
        subtitle: 'Stato fonti Pinnacle/Exchange/ADM, latenze, log e commissioni',
        keywords: 'scraper fonti bookmaker exchange pinnacle telemetria log connessione',
        icon: <Radar className="h-4 w-4 text-sky-300" />,
        shortcut: workspace === 'value' ? 'Alt+6' : 'Alt+8',
        badge:
          activeTab === 'scrapers' ? (
            <span className="rounded bg-brand-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectTab('scrapers'),
      },
      {
        id: 'nav-settings',
        group: 'Strumenti Condivisi',
        title: 'Impostazioni Schermata & Layout',
        subtitle: 'Temi colore, split-screen, zoom, densità tabella e stake predefinito',
        keywords: 'impostazioni tema colori finestra zoom layout densita',
        icon: <Settings className="h-4 w-4 text-slate-300" />,
        shortcut: workspace === 'value' ? 'Alt+7' : 'Alt+9',
        badge:
          activeTab === 'settings' ? (
            <span className="rounded bg-brand-400/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-brand-200">
              ATTIVA
            </span>
          ) : undefined,
        onRun: () => onSelectTab('settings'),
      },
    ];

    const navItems: PaletteItem[] =
      workspace === 'value'
        ? [...valueNavItems, ...sharedNavItems, ...matchedNavItems]
        : [...matchedNavItems, ...sharedNavItems, ...valueNavItems];

    const quickActions: PaletteItem[] = [
      {
        id: 'act-switch-workspace',
        group: 'Azioni Rapide',
        title:
          workspace === 'value'
            ? 'Passa al Terminale Matched Betting'
            : 'Passa al Terminale Value Betting (+EV)',
        subtitle:
          workspace === 'value'
            ? 'Apre Oddsmatcher, Multiodds, Dutcher, Bonus Benvenuto e Tracker MB'
            : 'Apre Scanner Value +EV, Calcolatore Devig/Kelly, Simulatore Varianza, Tracker CLV e Guide',
        keywords: 'cambia modalita workspace matched value betting +ev',
        icon:
          workspace === 'value' ? (
            <SlidersHorizontal className="h-4 w-4 text-brand-300" />
          ) : (
            <TrendingUp className="h-4 w-4 text-emerald-300" />
          ),
        onRun: () => onSelectWorkspace(workspace === 'value' ? 'matched' : 'value'),
      },
      {
        id: 'act-scrape-now',
        group: 'Azioni Rapide',
        title: 'Avvia Scansione Quote Live Ora',
        subtitle: 'Esegue immediatamente un ciclo di scraping su tutte le fonti attive',
        keywords: 'aggiorna scansione scraping refresh ora',
        icon: <RefreshCw className="h-4 w-4 text-brand-300" />,
        onRun: onRunScrape,
      },
      {
        id: 'act-toggle-autoscrape',
        group: 'Azioni Rapide',
        title: autoScrapeActive
          ? 'Metti in Pausa Auto-Scraping'
          : 'Riavvia Auto-Scraping Periodico',
        subtitle: autoScrapeActive
          ? 'Congela le quote attuali fermando il timer automatico'
          : 'Ripristina la scansione ciclica automatica in background',
        keywords: 'stop pausa riavvia auto scraping timer',
        icon: autoScrapeActive ? (
          <Square className="h-3.5 w-3.5 fill-current text-rose-300" />
        ) : (
          <Play className="h-3.5 w-3.5 fill-current text-emerald-300" />
        ),
        onRun: onToggleAutoScrape,
      },
      {
        id: 'act-toggle-sound',
        group: 'Azioni Rapide',
        title: soundEnabled ? 'Disattiva Avvisi Sonori' : 'Attiva Avvisi Sonori',
        subtitle: 'Controlla i suoni per Surebet, copia importi e allarmi Radar Rating',
        keywords: 'audio suono muto volume allarme',
        icon: soundEnabled ? (
          <VolumeX className="h-4 w-4 text-amber-300" />
        ) : (
          <Volume2 className="h-4 w-4 text-emerald-300" />
        ),
        onRun: onToggleSound,
      },
      {
        id: 'act-toggle-sidebar',
        group: 'Azioni Rapide',
        title: sidebarCompact
          ? 'Espandi Barra Laterale'
          : 'Riduci Barra Laterale (Compatta)',
        subtitle: 'Guadagna spazio orizzontale per le tabelle Oddsmatcher',
        keywords: 'sidebar barra laterale compatta icone',
        icon: <PanelLeftClose className="h-4 w-4 text-accent-300" />,
        onRun: onToggleSidebar,
      },
    ];

    const themeItems: PaletteItem[] = THEME_CATALOG.map((t) => ({
      id: `theme-${t.id}`,
      group: 'Temi Colore',
      title: `Tema: ${t.name}`,
      subtitle: t.subtitle,
      keywords: `tema colore palette ${t.name.toLowerCase()} ${t.id}`,
      icon: (
        <span
          className="h-4 w-4 rounded-full border border-white/25 shadow-sm"
          style={{ background: t.previewGradient }}
        />
      ),
      badge:
        theme === t.id ? (
          <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[9px] font-bold text-emerald-300">
            IN USO
          </span>
        ) : (
          <Palette className="h-3.5 w-3.5 text-slate-500" />
        ),
      onRun: () => onSelectTheme(t.id),
    }));

    // Live events matching query (or top 4 highest-rating rows when query is empty) without sorting all 40k rows
    const topLimit = q ? 10 : 4;
    const matchingRows: OddsmatcherRow[] = [];
    for (const r of snapshot.rows) {
      if (q) {
        const hay = `${r.eventName} ${r.league} ${r.selectionLabel} ${r.bookmakerName} ${r.exchangeName}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      if (
        matchingRows.length < topLimit ||
        r.ratingNormal > matchingRows[matchingRows.length - 1].ratingNormal
      ) {
        let pos = matchingRows.length;
        while (pos > 0 && r.ratingNormal > matchingRows[pos - 1].ratingNormal) {
          pos--;
        }
        matchingRows.splice(pos, 0, r);
        if (matchingRows.length > topLimit) matchingRows.pop();
      }
    }

    const liveEventItems: PaletteItem[] = matchingRows.map((row) => ({
      id: `row-${row.id}`,
      group: 'Eventi Live',
      title: `${row.eventName} — ${row.selectionLabel}`,
      subtitle: `${row.league} • ${row.bookmakerName} @${formatOdds(row.backOdds)} vs ${row.exchangeName} @${formatOdds(row.layOdds)}`,
      keywords: `${row.eventName} ${row.league} ${row.selectionLabel} ${row.bookmakerName}`.toLowerCase(),
      icon: <BookmakerIcon sourceId={row.bookmakerId} size={20} className="rounded-[5px]" />,
      badge: (
        <span
          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-extrabold ${
            row.isSurebet
              ? 'border-brand-400/50 bg-brand-500/20 text-brand-200'
              : 'border-emerald-500/35 bg-emerald-500/15 text-emerald-300'
          }`}
        >
          {row.isSurebet && <Flame className="h-2.5 w-2.5 text-brand-300" />}
          {formatPct(row.ratingNormal)}
        </span>
      ),
      onRun: () => onSelectRow(row),
    }));

    const filterStatic = (list: PaletteItem[]) => {
      if (!q) return list;
      const tokens = q.split(/\s+/).filter(Boolean);
      return list.filter((it) => {
        const hay = `${it.title} ${it.subtitle} ${it.keywords}`.toLowerCase();
        return tokens.every((tk) => hay.includes(tk));
      });
    };

    return [
      ...liveEventItems,
      ...filterStatic(navItems),
      ...filterStatic(quickActions),
      ...filterStatic(themeItems),
    ];
  }, [
    open,
    query,
    workspace,
    snapshot.rows,
    activeTab,
    multioddsSubTab,
    dutcherSubTab,
    theme,
    soundEnabled,
    sidebarCompact,
    autoScrapeActive,
    onSelectWorkspace,
    onSelectTab,
    onSelectMultioddsSubTab,
    onSelectDutcherSubTab,
    onSelectRow,
    onRunScrape,
    onToggleAutoScrape,
    onToggleSound,
    onToggleSidebar,
    onSelectTheme,
  ]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (items.length > 0 ? (prev + 1) % items.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          items.length > 0 ? (prev - 1 + items.length) % items.length : 0
        );
      } else if (e.key === 'Enter' && !e.isComposing && items[activeIndex]) {
        e.preventDefault();
        items[activeIndex].onRun();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, items, activeIndex, onClose]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const activeEl = listRef.current.querySelector<HTMLElement>(
      `[data-palette-idx="${activeIndex}"]`
    );
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <div
          data-testid="command-palette-overlay"
          role="dialog"
          aria-modal="true"
          aria-label="Ricerca rapida e comandi"
          className="fixed inset-0 z-[150] flex items-start justify-center px-4 pt-[11vh]"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm"
          />

          <motion.div
            ref={dialogRef}
            tabIndex={-1}
            initial={{ opacity: 0, scale: 0.96, y: -10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -8 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex max-h-[72vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-brand-400/40 bg-[var(--bg-modal-solid)] shadow-[0_28px_90px_rgba(0,0,0,0.92),0_0_42px_-12px_rgb(var(--brand-400)/0.35)] focus:outline-none"
          >
            <div className="aurora-bar h-[2px] w-full shrink-0" />

            {/* Search Input Bar */}
            <div className="flex items-center gap-3 border-b border-slate-800/85 px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-brand-300" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                role="combobox"
                aria-expanded="true"
                aria-controls="command-palette-listbox"
                aria-activedescendant={
                  items[activeIndex] ? `palette-opt-${items[activeIndex].id}` : undefined
                }
                aria-label="Cerca partita, bookmaker, sezione o comando rapido"
                autoComplete="off"
                spellCheck={false}
                data-testid="command-palette-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Cerca partita, bookmaker, sezione o comando rapido..."
                className="min-w-0 flex-1 bg-transparent text-sm font-medium text-white placeholder-slate-500 focus:outline-none"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  className="rounded-md p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
                  aria-label="Pulisci ricerca"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi palette comandi"
                className="rounded-md border border-slate-700/85 bg-slate-900 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-300 transition hover:border-slate-600 hover:text-white"
              >
                ESC
              </button>
            </div>

            {/* Results List */}
            <div
              ref={listRef}
              id="command-palette-listbox"
              role="listbox"
              aria-label="Risultati comandi ed eventi"
              className="modal-scroll scroll-shadow-y min-h-0 flex-1 overflow-y-auto p-2"
            >
              {items.length === 0 ? (
                <div className="flex flex-col items-center justify-center gap-2 py-10 text-center">
                  <Command className="h-7 w-7 text-slate-500" aria-hidden="true" />
                  <div className="text-xs font-semibold text-slate-200">
                    Nessun comando o evento trovato per &ldquo;{query}&rdquo;
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Prova a cercare il nome di una squadra, una sezione o un tema colore.
                  </div>
                </div>
              ) : (
                items.map((item, idx) => {
                  const prevGroup = idx > 0 ? items[idx - 1].group : null;
                  const showGroupHeader = item.group !== prevGroup;
                  const isSelected = idx === activeIndex;

                  return (
                    <React.Fragment key={item.id}>
                      {showGroupHeader && (
                        <div className="mt-2 first:mt-0.5 mb-1 px-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">
                          {item.group}
                        </div>
                      )}
                      <button
                        id={`palette-opt-${item.id}`}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-no-press="true"
                        data-palette-idx={idx}
                        data-testid={`palette-item-${item.id}`}
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => {
                          item.onRun();
                          onClose();
                        }}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3 py-2 text-left transition-colors ${
                          isSelected
                            ? 'border-brand-400/45 bg-brand-500/15 text-white'
                            : 'border-transparent text-slate-300 hover:bg-slate-900/75'
                        }`}
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-2.5">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition ${
                              isSelected
                                ? 'border-brand-400/45 bg-slate-950 text-brand-200'
                                : 'border-slate-800 bg-slate-900/90 text-slate-400'
                            }`}
                          >
                            {item.icon}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-xs font-bold text-white">
                              {item.title}
                            </div>
                            <div className="truncate text-[10px] text-slate-400">
                              {item.subtitle}
                            </div>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          {item.badge}
                          {item.shortcut && (
                            <span className="rounded border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-400">
                              {item.shortcut}
                            </span>
                          )}
                          <ArrowRight
                            className={`h-3.5 w-3.5 transition-transform ${
                              isSelected
                                ? 'translate-x-0.5 text-brand-300'
                                : 'text-slate-600'
                            }`}
                          />
                        </div>
                      </button>
                    </React.Fragment>
                  );
                })
              )}
            </div>

            {/* Footer Shortcuts Hint */}
            <div className="flex items-center justify-between border-t border-slate-800/80 bg-slate-950/75 px-4 py-2 text-[10px] text-slate-400">
              <div className="flex items-center gap-3">
                <span>
                  <kbd className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[9px] text-slate-300">
                    ↑↓
                  </kbd>{' '}
                  Naviga
                </span>
                <span>
                  <kbd className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[9px] text-slate-300">
                    ↵
                  </kbd>{' '}
                  Esegui
                </span>
                <span>
                  <kbd className="rounded border border-slate-700 bg-slate-900 px-1 py-0.5 font-mono text-[9px] text-slate-300">
                    Alt+1..9
                  </kbd>{' '}
                  Sezioni
                </span>
              </div>
              <span className="font-mono text-brand-300/90">OddsPulse Command Center</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
