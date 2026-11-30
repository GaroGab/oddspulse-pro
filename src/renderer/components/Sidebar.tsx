import React from 'react';
import {
  Activity,
  BarChart3,
  BellRing,
  BookOpen,
  Calculator,
  ChevronLeft,
  Gift,
  Layers,
  Radar,
  Scale,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import type {
  ScrapeSnapshot,
  TerminalWorkspace,
  TrackedBet,
  ValueBetRecord,
} from '../../shared/types';
import { formatEuro } from '../utils/format';
import { LiveTelemetryWave } from './MotionPrimitives';
import { SlidingPillTrack } from './SlidingPillTrack';

export type NavTab =
  | 'oddsmatcher'
  | 'multiodds'
  | 'dutcher'
  | 'calculator'
  | 'bonuses'
  | 'watches'
  | 'tracker'
  | 'vb_scanner'
  | 'vb_calculator'
  | 'vb_simulator'
  | 'vb_tracker'
  | 'vb_guides'
  | 'scrapers'
  | 'settings';

export function isValueTab(tab: NavTab): boolean {
  return (
    tab === 'vb_scanner' ||
    tab === 'vb_calculator' ||
    tab === 'vb_simulator' ||
    tab === 'vb_tracker' ||
    tab === 'vb_guides'
  );
}

export function isSharedTab(tab: NavTab): boolean {
  return tab === 'scrapers' || tab === 'settings';
}

interface SidebarProps {
  workspace: TerminalWorkspace;
  activeTab: NavTab;
  compact: boolean;
  onToggleCompact: () => void;
  onSelectWorkspace: (ws: TerminalWorkspace) => void;
  onSelectTab: (tab: NavTab) => void;
  snapshot: ScrapeSnapshot;
  trackedBets: TrackedBet[];
  valueBets: ValueBetRecord[];
  valueOpportunitiesCount?: number;
  valueGuidesCompleted?: number;
  valueGuidesTotal?: number;
  lockedMultiCount: number;
  activeWatchesCount?: number;
  activeAlertsCount?: number;
  welcomeBonusesCompleted?: number;
  welcomeBonusesTotal?: number;
}

const SIDEBAR_OPEN_WIDTH = 248;
const SIDEBAR_COMPACT_WIDTH = 80;
const NAV_ITEM_HEIGHT = 42;
const NAV_ITEM_GAP = 4;
const NAV_ITEM_STEP = NAV_ITEM_HEIGHT + NAV_ITEM_GAP;

interface NavItemDef {
  id: NavTab;
  label: string;
  subtitle: string;
  icon: React.ReactNode;
  badge?: React.ReactNode;
  badgeText?: string;
  dotColor?: string;
}

export const Sidebar: React.FC<SidebarProps> = React.memo(
  ({
    workspace,
    activeTab,
    compact,
    onToggleCompact,
    onSelectWorkspace,
    onSelectTab,
    snapshot,
    trackedBets,
    valueBets,
    valueOpportunitiesCount = 0,
    valueGuidesCompleted = 0,
    valueGuidesTotal = 0,
    lockedMultiCount,
    activeWatchesCount = 0,
    activeAlertsCount = 0,
    welcomeBonusesCompleted = 0,
    welcomeBonusesTotal = 0,
  }) => {
    const totalProfit = trackedBets.reduce(
      (sum, b) => sum + (b.status === 'pending' ? 0 : b.realizedProfit),
      0
    );
    const totalValueProfit = valueBets.reduce(
      (sum, b) => sum + (b.status === 'pending' || b.status === 'void' ? 0 : b.realizedProfit),
      0
    );
    const okSources = snapshot.sources.filter((s) => s.state === 'ok').length;
    const enabledSources = snapshot.sources.filter((s) => s.enabled).length;
    const failedSources = snapshot.sources.filter((s) => s.enabled && s.state === 'error').length;
    const dutcherSurebets = snapshot.dutcherRows.filter((d) => d.isSurebet).length;

    const matchedItems: NavItemDef[] = [
      {
        id: 'oddsmatcher',
        label: 'Oddsmatcher',
        subtitle: 'Punta & Banca Live',
        icon: <SlidersHorizontal className="h-4 w-4" />,
        badgeText: snapshot.rows.length > 0 ? String(snapshot.rows.length) : undefined,
        badge:
          snapshot.rows.length > 0 ? (
            <span className="rounded-md bg-brand-400/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-brand-300">
              {snapshot.rows.length}
            </span>
          ) : undefined,
      },
      {
        id: 'multiodds',
        label: 'Multiodds',
        subtitle: 'Multiple & Sequenziale',
        icon: <Layers className="h-4 w-4" />,
        badgeText: lockedMultiCount > 0 ? `${lockedMultiCount} LOCK` : 'AUTO',
        dotColor: lockedMultiCount > 0 ? 'bg-accent-400' : undefined,
        badge:
          lockedMultiCount > 0 ? (
            <span className="rounded-md border border-accent-400/40 bg-accent-500/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-accent-200">
              {lockedMultiCount} LOCK
            </span>
          ) : (
            <span className="rounded-md bg-accent-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-accent-300">
              AUTO
            </span>
          ),
      },
      {
        id: 'dutcher',
        label: 'Dutcher & Arbs',
        subtitle: 'Bookie vs Bookie',
        icon: <Scale className="h-4 w-4" />,
        badgeText:
          dutcherSurebets > 0
            ? `${dutcherSurebets} ARB`
            : snapshot.dutcherRows.length > 0
            ? String(snapshot.dutcherRows.length)
            : undefined,
        dotColor: dutcherSurebets > 0 ? 'bg-emerald-400' : undefined,
        badge:
          dutcherSurebets > 0 ? (
            <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
              {dutcherSurebets} ARB
            </span>
          ) : snapshot.dutcherRows.length > 0 ? (
            <span className="rounded-md bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
              {snapshot.dutcherRows.length}
            </span>
          ) : undefined,
      },
      {
        id: 'calculator',
        label: 'Calcolatore',
        subtitle: 'Banca & Punta-Punta',
        icon: <Calculator className="h-4 w-4" />,
        badgeText: 'PRO',
        badge: (
          <span className="rounded-md bg-brand-400/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-brand-300">
            PRO
          </span>
        ),
      },
      {
        id: 'bonuses',
        label: 'Bonus Benvenuto',
        subtitle: 'Guide & Simulatore',
        icon: <Gift className="h-4 w-4" />,
        badgeText:
          welcomeBonusesTotal > 0
            ? `${welcomeBonusesCompleted}/${welcomeBonusesTotal}`
            : undefined,
        dotColor:
          welcomeBonusesTotal > 0 && welcomeBonusesCompleted === welcomeBonusesTotal
            ? 'bg-emerald-400'
            : 'bg-brand-400',
        badge:
          welcomeBonusesTotal > 0 ? (
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                welcomeBonusesCompleted === welcomeBonusesTotal
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-brand-400/15 text-brand-300'
              }`}
            >
              {welcomeBonusesCompleted}/{welcomeBonusesTotal}
            </span>
          ) : undefined,
      },
      {
        id: 'watches',
        label: 'Radar Rating',
        subtitle: 'Alert & Monitoraggio',
        icon: <BellRing className="h-4 w-4" />,
        badgeText:
          activeAlertsCount > 0
            ? `${activeAlertsCount} HIT`
            : activeWatchesCount > 0
            ? `${activeWatchesCount} ON`
            : undefined,
        dotColor:
          activeAlertsCount > 0
            ? 'bg-rose-400'
            : activeWatchesCount > 0
            ? 'bg-emerald-400'
            : undefined,
        badge:
          activeAlertsCount > 0 ? (
            <span className="animate-pulse rounded-md border border-rose-400/50 bg-rose-500/25 px-1.5 py-0.5 font-mono text-[10px] font-bold text-rose-200">
              {activeAlertsCount} HIT
            </span>
          ) : activeWatchesCount > 0 ? (
            <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
              {activeWatchesCount} ON
            </span>
          ) : undefined,
      },
      {
        id: 'tracker',
        label: 'Profit Tracker',
        subtitle: 'Calendario & Analytics',
        icon: <BarChart3 className="h-4 w-4" />,
        badgeText: trackedBets.length > 0 ? formatEuro(totalProfit, true) : undefined,
        badge:
          trackedBets.length > 0 ? (
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                totalProfit >= 0
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-rose-500/15 text-rose-300'
              }`}
            >
              {formatEuro(totalProfit, true)}
            </span>
          ) : undefined,
      },
    ];

    const valueItems: NavItemDef[] = [
      {
        id: 'vb_scanner',
        label: 'Scanner Value +EV',
        subtitle: 'Quote Sharp vs Soft Live',
        icon: <Target className="h-4 w-4" />,
        badgeText: valueOpportunitiesCount > 0 ? `${valueOpportunitiesCount} +EV` : 'LIVE',
        dotColor: valueOpportunitiesCount > 0 ? 'bg-emerald-400' : 'bg-sky-400',
        badge:
          valueOpportunitiesCount > 0 ? (
            <span className="rounded-md border border-emerald-400/35 bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
              {valueOpportunitiesCount} +EV
            </span>
          ) : (
            <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
              LIVE
            </span>
          ),
      },
      {
        id: 'vb_calculator',
        label: 'Calcolatore +EV',
        subtitle: 'Devig, Kelly, CLV, p-Val',
        icon: <Calculator className="h-4 w-4" />,
        badgeText: '5 MOD',
        badge: (
          <span className="rounded-md bg-sky-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-sky-300">
            5 MOD
          </span>
        ),
      },
      {
        id: 'vb_simulator',
        label: 'Simulatore Varianza',
        subtitle: 'Monte Carlo & Drawdown',
        icon: <Activity className="h-4 w-4" />,
        badgeText: 'MC',
        badge: (
          <span className="rounded-md bg-violet-500/20 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-violet-300">
            MC
          </span>
        ),
      },
      {
        id: 'vb_tracker',
        label: 'Tracker Value',
        subtitle: 'Diario, CLV & ADM',
        icon: <BarChart3 className="h-4 w-4" />,
        badgeText: valueBets.length > 0 ? formatEuro(totalValueProfit, true) : undefined,
        dotColor:
          valueBets.length > 0
            ? totalValueProfit >= 0
              ? 'bg-emerald-400'
              : 'bg-rose-400'
            : undefined,
        badge:
          valueBets.length > 0 ? (
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                totalValueProfit >= 0
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : 'bg-rose-500/15 text-rose-300'
              }`}
            >
              {formatEuro(totalValueProfit, true)}
            </span>
          ) : undefined,
      },
      {
        id: 'vb_guides',
        label: 'Guide Value Betting',
        subtitle: 'Accademia & Manuale +EV',
        icon: <BookOpen className="h-4 w-4" />,
        badgeText:
          valueGuidesTotal > 0 ? `${valueGuidesCompleted}/${valueGuidesTotal}` : undefined,
        dotColor:
          valueGuidesTotal > 0 && valueGuidesCompleted === valueGuidesTotal
            ? 'bg-emerald-400'
            : 'bg-sky-400',
        badge:
          valueGuidesTotal > 0 ? (
            <span
              className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                valueGuidesCompleted === valueGuidesTotal
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-sky-500/15 text-sky-300'
              }`}
            >
              {valueGuidesCompleted}/{valueGuidesTotal}
            </span>
          ) : undefined,
      },
    ];

    const sharedItems: NavItemDef[] = [
      {
        id: 'scrapers',
        label: 'Motore Scraping',
        subtitle: 'Fonti & Telemetria',
        icon: <Radar className="h-4 w-4" />,
        badgeText: `${okSources}/${enabledSources}`,
        dotColor: failedSources > 0 ? 'bg-rose-400' : okSources > 0 ? 'bg-emerald-400' : undefined,
        badge: (
          <span
            className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
              failedSources > 0 && okSources === 0
                ? 'bg-rose-500/20 text-rose-300'
                : okSources > 0
                ? 'bg-emerald-500/15 text-emerald-300'
                : 'bg-amber-500/15 text-amber-300'
            }`}
          >
            {okSources}/{enabledSources}
          </span>
        ),
      },
      {
        id: 'settings',
        label: 'Impostazioni',
        subtitle: 'Schermata & Layout',
        icon: <Settings className="h-4 w-4" />,
      },
    ];

    const primaryItems = workspace === 'value' ? valueItems : matchedItems;
    const primaryActiveIdx = primaryItems.findIndex((i) => i.id === activeTab);
    const sharedActiveIdx = sharedItems.findIndex((i) => i.id === activeTab);

    const isValueMode = workspace === 'value';
    const telemetrySources = isValueMode
      ? snapshot.sources.filter(
          (s) =>
            s.id === 'pinnacle' ||
            s.id === 'betfair_exchange' ||
            s.id === 'smarkets_exchange'
        )
      : snapshot.sources.filter((s) => s.kind === 'exchange');

    const renderNavButton = (item: NavItemDef, shortcutNum: number) => {
      const isActive = activeTab === item.id;
      return (
        <button
          key={item.id}
          type="button"
          data-testid={`nav-tab-${item.id}`}
          onClick={() => onSelectTab(item.id)}
          aria-label={item.label}
          className={`group relative z-10 flex h-[42px] w-full items-center rounded-xl border border-transparent px-2.5 text-left transition-colors duration-150 hover:z-20 ${
            isActive
              ? 'text-white'
              : 'text-slate-400 hover:bg-slate-800/40 hover:text-slate-200'
          }`}
        >
          <div className="relative z-10 flex w-full items-center">
            <div
              className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border transition-all duration-200 ${
                isActive
                  ? isValueMode && !isSharedTab(item.id)
                    ? 'scale-105 border-emerald-400/55 bg-emerald-400/18 text-emerald-300 shadow-[0_0_14px_-4px_rgba(16,185,129,0.55)]'
                    : 'scale-105 border-brand-400/50 bg-brand-400/18 text-brand-300 shadow-[0_0_14px_-4px_rgb(var(--brand-400)/0.55)]'
                  : 'border-slate-800 bg-slate-900/80 text-slate-400 group-hover:scale-105 group-hover:border-slate-700 group-hover:text-slate-200'
              }`}
            >
              {item.icon}
              {item.dotColor && (
                <span
                  className={`absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full ring-2 ring-[#0b090e] transition-all duration-150 ${
                    item.dotColor
                  } ${compact ? 'scale-100 opacity-100' : 'scale-0 opacity-0'}`}
                />
              )}
            </div>

            <div className="min-w-0 flex-1 overflow-hidden">
              <div
                aria-hidden={compact}
                className={`sidebar-label ml-2.5 flex items-center justify-between gap-2 whitespace-nowrap ${
                  compact ? '-translate-x-2 opacity-0' : 'translate-x-0 opacity-100'
                }`}
              >
                <div className="min-w-0">
                  <div className="truncate text-[12.5px] font-semibold leading-tight">
                    {item.label}
                  </div>
                  <div className="truncate text-[10px] text-slate-500">{item.subtitle}</div>
                </div>
                {item.badge && <div className="shrink-0">{item.badge}</div>}
              </div>
            </div>
          </div>

          {compact && (
            <div
              data-testid={`sidebar-tooltip-${item.id}`}
              className="pointer-events-none absolute left-[calc(100%+12px)] top-1/2 z-50 flex -translate-y-1/2 items-center gap-2 whitespace-nowrap rounded-xl border border-brand-400/40 bg-[var(--bg-modal-solid)] px-3 py-1.5 opacity-0 shadow-[0_12px_32px_rgba(0,0,0,0.85)] transition-all duration-150 group-hover:translate-x-0.5 group-hover:opacity-100"
            >
              <div>
                <div className="flex items-center gap-1.5 text-xs font-bold text-white">
                  <span>{item.label}</span>
                  <span className="rounded border border-slate-700/80 bg-slate-900 px-1 py-px font-mono text-[9px] font-normal text-slate-400">
                    Alt+{shortcutNum}
                  </span>
                </div>
                <div className="text-[10px] text-slate-400">{item.subtitle}</div>
              </div>
              {item.badgeText && (
                <span className="rounded-md bg-brand-400/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-brand-300">
                  {item.badgeText}
                </span>
              )}
            </div>
          )}
        </button>
      );
    };

    return (
      <aside
        style={{ width: compact ? SIDEBAR_COMPACT_WIDTH : SIDEBAR_OPEN_WIDTH }}
        className="sidebar-rail relative z-40 flex shrink-0 flex-col justify-between border-r border-slate-800/80 bg-[var(--bg-modal-solid)] py-2.5 pl-3 pr-[11px]"
      >
        {/* Floating Edge Collapse/Expand Handle */}
        <button
          type="button"
          onClick={onToggleCompact}
          aria-label={compact ? 'Espandi barra laterale' : 'Riduci barra laterale'}
          data-testid="toggle-sidebar"
          title={
            compact
              ? 'Espandi barra laterale (mostra nomi sezioni)'
              : 'Riduci barra laterale (solo icone)'
          }
          className="absolute -right-3 top-4 z-50 flex h-6 w-6 items-center justify-center rounded-full border border-brand-400/40 bg-[var(--bg-modal-solid)] text-brand-300 shadow-[0_2px_12px_rgba(0,0,0,0.65)] transition-transform duration-150 hover:scale-110 hover:border-brand-300 hover:bg-brand-500/20 hover:text-brand-100 active:scale-95"
        >
          <ChevronLeft
            className={`h-3.5 w-3.5 transition-transform duration-200 ease-out ${
              compact ? 'rotate-180' : 'rotate-0'
            }`}
          />
        </button>

        {/* Top: Workspace Mode Switcher + Dedicated & Shared Nav */}
        <div className="flex min-h-0 flex-col">
          {/* Workspace Switcher: Matched Betting vs Value Betting */}
          <div className="mb-2">
            {compact ? (
              <button
                type="button"
                data-testid="workspace-switch-compact"
                onClick={() => onSelectWorkspace(isValueMode ? 'matched' : 'value')}
                title={
                  isValueMode
                    ? 'Modalità Value Betting attiva — Clicca per passare a Matched Betting'
                    : 'Modalità Matched Betting attiva — Clicca per passare a Value Betting'
                }
                className={`group relative flex h-10 w-full flex-col items-center justify-center rounded-xl border transition-all ${
                  isValueMode
                    ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25'
                    : 'border-brand-400/45 bg-brand-500/15 text-brand-300 hover:bg-brand-500/25'
                }`}
              >
                {isValueMode ? (
                  <TrendingUp className="h-4 w-4" />
                ) : (
                  <SlidersHorizontal className="h-4 w-4" />
                )}
                <span className="mt-0.5 font-mono text-[8px] font-extrabold tracking-wider">
                  {isValueMode ? 'VALUE' : 'MATCH'}
                </span>
              </button>
            ) : (
              <SlidingPillTrack
                activeKey={workspace}
                className="grid grid-cols-2 rounded-xl border border-slate-800/90 bg-slate-950/90 p-1"
                pillClassName={
                  isValueMode
                    ? 'rounded-lg border border-emerald-400/50 bg-gradient-to-r from-emerald-500/25 to-teal-500/20 shadow-[0_0_18px_-6px_rgba(16,185,129,0.6)]'
                    : 'rounded-lg border border-brand-400/45 bg-gradient-to-r from-brand-500/22 to-accent-500/18 shadow-[0_0_18px_-6px_rgb(var(--brand-400)/0.55)]'
                }
              >
                <button
                  type="button"
                  data-pill-key="matched"
                  data-testid="workspace-switch-matched"
                  onClick={() => onSelectWorkspace('matched')}
                  className={`relative z-10 flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors ${
                    !isValueMode ? 'text-white' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Matched</span>
                </button>
                <button
                  type="button"
                  data-pill-key="value"
                  data-testid="workspace-switch-value"
                  onClick={() => onSelectWorkspace('value')}
                  className={`relative z-10 flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-bold transition-colors ${
                    isValueMode ? 'text-emerald-200' : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <TrendingUp className="h-3.5 w-3.5" />
                  <span>Value +EV</span>
                </button>
              </SlidingPillTrack>
            )}
          </div>

          {/* Section Title Label */}
          <div className="mb-1 h-4 overflow-hidden px-2">
            <div
              className={`sidebar-label whitespace-nowrap text-[9.5px] font-bold uppercase tracking-[0.16em] ${
                isValueMode ? 'text-emerald-400/80' : 'text-slate-500'
              } ${compact ? '-translate-x-2 opacity-0' : 'translate-x-0 opacity-100'}`}
            >
              {isValueMode ? 'Terminale Value Betting' : 'Terminale Matched Betting'}
            </div>
          </div>

          {/* Primary Dedicated Navigation Group */}
          <div className="relative flex flex-col gap-1">
            {primaryActiveIdx >= 0 && (
              <div
                aria-hidden="true"
                data-testid="sidebar-active-pill"
                style={{ transform: `translate3d(0, ${primaryActiveIdx * NAV_ITEM_STEP}px, 0)` }}
                className={`sidebar-active-pill pointer-events-none absolute inset-x-0 top-0 z-0 h-[42px] overflow-hidden rounded-xl border ${
                  isValueMode
                    ? 'border-emerald-400/45 bg-gradient-to-r from-emerald-500/22 via-emerald-500/10 to-sky-500/15 shadow-[0_0_24px_-8px_rgba(16,185,129,0.5)]'
                    : 'border-brand-400/40 bg-gradient-to-r from-brand-500/22 via-brand-500/10 to-accent-500/15 shadow-[0_0_24px_-8px_rgb(var(--brand-400)/0.45)]'
                }`}
              >
                <span
                  className={`absolute inset-y-2 left-0 w-[3px] rounded-r-full ${
                    isValueMode
                      ? 'bg-gradient-to-b from-emerald-300 to-sky-400 shadow-[0_0_8px_#34d399]'
                      : 'bg-gradient-to-b from-brand-300 to-accent-400 shadow-[0_0_8px_rgb(var(--brand-300))]'
                  }`}
                />
              </div>
            )}
            {primaryItems.map((item, idx) => renderNavButton(item, idx + 1))}
          </div>

          {/* Shared Tools Divider */}
          <div className="my-2 flex items-center gap-2 px-2">
            <div className="h-px flex-1 bg-slate-800/85" />
            {!compact && (
              <span className="text-[9px] font-bold uppercase tracking-[0.14em] text-slate-500">
                Condivisi
              </span>
            )}
            <div className="h-px flex-1 bg-slate-800/85" />
          </div>

          {/* Shared Navigation Group (Scrapers + Settings) */}
          <div className="relative flex flex-col gap-1">
            {sharedActiveIdx >= 0 && (
              <div
                aria-hidden="true"
                data-testid="sidebar-active-pill-shared"
                style={{ transform: `translate3d(0, ${sharedActiveIdx * NAV_ITEM_STEP}px, 0)` }}
                className="sidebar-active-pill pointer-events-none absolute inset-x-0 top-0 z-0 h-[42px] overflow-hidden rounded-xl border border-brand-400/40 bg-gradient-to-r from-brand-500/22 via-brand-500/10 to-accent-500/15 shadow-[0_0_24px_-8px_rgb(var(--brand-400)/0.45)]"
              >
                <span className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-gradient-to-b from-brand-300 to-accent-400 shadow-[0_0_8px_rgb(var(--brand-300))]" />
              </div>
            )}
            {sharedItems.map((item, idx) => renderNavButton(item, primaryItems.length + idx + 1))}
          </div>
        </div>

        {/* Bottom Live Telemetry Card */}
        <div
          style={{ height: compact ? 48 : 138 }}
          className="sidebar-card-shell relative overflow-hidden rounded-xl border border-slate-800/90 bg-slate-950/75"
        >
          {/* Expanded view */}
          <div
            className={`sidebar-label absolute inset-x-0 top-0 w-[222px] p-2 ${
              compact
                ? 'pointer-events-none translate-y-1.5 opacity-0'
                : 'pointer-events-auto translate-y-0 opacity-100'
            }`}
          >
            <div className="mb-1 flex items-center justify-between px-0.5">
              <span className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-200">
                <LiveTelemetryWave
                  active={Boolean(snapshot.stats.isRunning || okSources > 0)}
                  tone={snapshot.stats.isRunning ? 'brand' : 'emerald'}
                />
                {isValueMode ? 'Fonti Sharp Live' : 'Exchange Live'}
              </span>
              {snapshot.stats.lastCycleDurationMs > 0 && (
                <span className="font-mono text-[10px] text-slate-400">
                  {(snapshot.stats.lastCycleDurationMs / 1000).toFixed(1)}s
                </span>
              )}
            </div>

            <div className="space-y-1">
              {telemetrySources.map((src) => (
                <div
                  key={src.id}
                  className="flex items-center justify-between rounded-lg bg-slate-900/80 px-2.5 py-1 text-[11px]"
                >
                  <div className="flex items-center gap-2">
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        src.state === 'ok'
                          ? 'bg-emerald-400 shadow-[0_0_6px_#10b981]'
                          : src.state === 'error'
                          ? 'bg-rose-400 shadow-[0_0_6px_#f43f5e]'
                          : src.state === 'scraping'
                          ? 'animate-ping bg-brand-400'
                          : 'bg-slate-600'
                      }`}
                    />
                    <span className="font-medium text-slate-300">{src.shortName}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">
                    {src.marketsCount} mkt
                  </span>
                </div>
              ))}
            </div>

            <div className="mt-1 flex items-center justify-between border-t border-slate-800/80 px-0.5 pt-1 text-[10px] text-slate-400">
              <span>{isValueMode ? 'Opportunità +EV' : 'Eventi collegati'}</span>
              <span
                className={`font-mono font-semibold ${
                  isValueMode ? 'text-emerald-300' : 'text-brand-300'
                }`}
              >
                {isValueMode ? valueOpportunitiesCount : snapshot.stats.linkedEventsCount}
              </span>
            </div>
          </div>

          {/* Compact icons-only summary button */}
          <button
            type="button"
            onClick={() => onSelectTab('scrapers')}
            title={`Fonti attive: ${okSources}/${enabledSources} • Clicca per aprire Motore Scraping`}
            className={`sidebar-label absolute inset-0 flex flex-col items-center justify-center gap-1 transition-colors hover:bg-brand-500/10 ${
              compact
                ? 'pointer-events-auto scale-100 opacity-100'
                : 'pointer-events-none scale-90 opacity-0'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-brand-300" />
            <span
              className={`font-mono text-[10px] font-bold ${
                failedSources > 0 && okSources === 0 ? 'text-rose-400' : 'text-emerald-300'
              }`}
            >
              {okSources}/{enabledSources}
            </span>
          </button>
        </div>
      </aside>
    );
  }
);
