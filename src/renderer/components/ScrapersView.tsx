import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  Ban,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Layers,
  Play,
  Radar,
  RefreshCw,
  Search,
  Settings2,
  ShieldAlert,
  Square,
  Terminal,
  X,
  XCircle,
} from 'lucide-react';
import {
  CHROMIUM_ELIGIBLE_BOOKMAKER_IDS,
  isChromiumVerifiedBookmaker,
} from '../../shared/quoteReliability';
import {
  SOURCE_CATALOG,
  type AppSettings,
  type ScrapeSnapshot,
  type SourceId,
} from '../../shared/types';
import { AnimatedNumber } from './AnimatedNumber';
import { BookmakerIcon } from './BookmakerIcon';
import { CustomSelect } from './CustomSelect';
import { LiveTelemetryWave, RadarScannerIcon, SpotlightCard } from './MotionPrimitives';
import { SlidingPillTrack } from './SlidingPillTrack';

interface ScrapersViewProps {
  snapshot: ScrapeSnapshot;
  settings: AppSettings;
  autoScrapeActive: boolean;
  isTogglingAutoScrape?: boolean;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRunScrape: () => void;
  onStopAutoScrape: () => void;
  onStartAutoScrape: () => void;
  onSetChromiumBookmaker?: (sourceId: SourceId | null) => void;
  onSetChromiumWindowVisible?: (visible: boolean) => void;
  onReloadChromiumSession?: () => void;
}

export const ScrapersView: React.FC<ScrapersViewProps> = ({
  snapshot,
  settings,
  autoScrapeActive,
  isTogglingAutoScrape = false,
  onUpdateSettings,
  onRunScrape,
  onStopAutoScrape,
  onStartAutoScrape,
  onSetChromiumBookmaker,
  onSetChromiumWindowVisible,
  onReloadChromiumSession,
}) => {
  const [activePage, setActivePage] = useState<'overview' | 'sources'>('overview');
  const [apiKeyDraft, setApiKeyDraft] = useState(settings.theOddsApiKey);
  const [sourceSearch, setSourceSearch] = useState('');
  const [sourceKindFilter, setSourceKindFilter] = useState<'ALL' | 'bookmaker' | 'exchange'>('ALL');
  const [logFilter, setLogFilter] = useState<'all' | 'success' | 'issues'>('all');
  const [consoleExpanded, setConsoleExpanded] = useState<boolean>(false);

  useEffect(() => {
    if (activePage !== 'sources') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActivePage('overview');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [activePage]);

  const sourceMetaMap = useMemo(() => new Map(SOURCE_CATALOG.map((c) => [c.id, c])), []);

  const chromiumSession = snapshot.chromiumSession;
  const activeChromiumId: SourceId | null =
    chromiumSession?.targetSourceId ?? settings.chromiumBookmakerId ?? null;

  const chromiumSelectOptions = useMemo(
    () => [
      {
        value: '__none__',
        label: 'Disattivata (nessuna finestra browser)',
        hint: '0 MB RAM',
        dotColor: 'bg-slate-500',
      },
      ...CHROMIUM_ELIGIBLE_BOOKMAKER_IDS.map((id) => {
        const meta = sourceMetaMap.get(id);
        const isNativeVerified = isChromiumVerifiedBookmaker(id);
        return {
          value: id,
          label: meta?.name ?? id,
          hint: isNativeVerified ? 'Diretta Verificata' : 'WAF · Fallback ADM',
          dotColor: isNativeVerified ? 'bg-emerald-400' : 'bg-amber-400',
        };
      }),
    ],
    [sourceMetaMap]
  );

  const handleSelectChromiumTarget = (val: string) => {
    const nextId: SourceId | null = val === '__none__' ? null : (val as SourceId);
    if (onSetChromiumBookmaker) {
      onSetChromiumBookmaker(nextId);
    } else {
      onUpdateSettings({ chromiumBookmakerId: nextId });
    }
  };

  const telemetryStats = useMemo(() => {
    const enabledList = snapshot.sources.filter(
      (s) => settings.enabledSources[s.id] ?? sourceMetaMap.get(s.id)?.enabled ?? s.enabled
    );
    const okList = enabledList.filter((s) => s.state === 'ok');
    const errorList = enabledList.filter((s) => s.state === 'error');
    const withLat = okList.filter((s) => s.latencyMs > 0);
    const avgLatency =
      withLat.length > 0
        ? Math.round(withLat.reduce((acc, s) => acc + s.latencyMs, 0) / withLat.length)
        : 0;
    return {
      enabledCount: enabledList.length,
      okCount: okList.length,
      errorCount: errorList.length,
      avgLatency,
      previewSources: enabledList.slice(0, 8),
    };
  }, [snapshot.sources, settings.enabledSources, sourceMetaMap]);

  const filteredLogs = useMemo(() => {
    if (logFilter === 'all') return snapshot.logs;
    if (logFilter === 'success') return snapshot.logs.filter((l) => l.level === 'success');
    return snapshot.logs.filter((l) => l.level === 'error' || l.level === 'warn');
  }, [snapshot.logs, logFilter]);

  const latestLog = snapshot.logs[0] ?? null;
  const issuesCount = useMemo(
    () => snapshot.logs.filter((l) => l.level === 'error' || l.level === 'warn').length,
    [snapshot.logs]
  );

  const filteredSources = useMemo(() => {
    const q = sourceSearch.trim().toLowerCase();
    return snapshot.sources.filter((src) => {
      if (sourceKindFilter !== 'ALL' && src.kind !== sourceKindFilter) return false;
      if (!q) return true;
      const meta = sourceMetaMap.get(src.id);
      const hay = `${src.name} ${src.shortName} ${src.id} ${meta?.region ?? ''}`.toLowerCase();
      return hay.includes(q);
    });
  }, [snapshot.sources, sourceKindFilter, sourceSearch, sourceMetaMap]);

  const bookmakersTotal = useMemo(
    () => snapshot.sources.filter((s) => s.kind === 'bookmaker').length,
    [snapshot.sources]
  );
  const exchangesTotal = useMemo(
    () => snapshot.sources.filter((s) => s.kind === 'exchange').length,
    [snapshot.sources]
  );

  const enabledFilteredCount = useMemo(
    () =>
      filteredSources.reduce((acc, src) => {
        const meta = sourceMetaMap.get(src.id);
        const isEnabled = settings.enabledSources[src.id] ?? meta?.enabled ?? src.enabled;
        return acc + (isEnabled ? 1 : 0);
      }, 0),
    [filteredSources, settings.enabledSources, sourceMetaMap]
  );

  const allFilteredEnabled =
    filteredSources.length > 0 && enabledFilteredCount === filteredSources.length;
  const noneFilteredEnabled = filteredSources.length === 0 || enabledFilteredCount === 0;

  const toggleSource = (id: SourceId) => {
    onUpdateSettings({
      enabledSources: {
        ...settings.enabledSources,
        [id]: !settings.enabledSources[id],
      },
    });
  };

  const setFilteredSourcesEnabled = (enabled: boolean) => {
    if (filteredSources.length === 0) return;
    const nextEnabledSources: AppSettings['enabledSources'] = {
      ...settings.enabledSources,
    };
    for (const src of filteredSources) {
      nextEnabledSources[src.id] = enabled;
    }
    onUpdateSettings({ enabledSources: nextEnabledSources });
  };

  // =========================================================================
  // SUB-PAGE: FULL-SCREEN BOOKMAKER & FONTI MANAGEMENT (WelcomeBonus pattern)
  // =========================================================================
  if (activePage === 'sources') {
    return (
      <div
        key="scrapers-sources-subpage"
        data-testid="scrapers-sources-page"
        className="view-enter flex h-full min-h-0 flex-col overflow-hidden"
      >
        <div className="glass-panel relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl">
          {/* Luminous brand hairline */}
          <div className="aurora-bar h-[2px] w-full shrink-0" />

          {/* Sticky Top Navigation Bar */}
          <div className="relative z-30 flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-slate-800/80 bg-slate-950/85 px-5 py-2.5">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => setActivePage('overview')}
                data-testid="back-to-scrapers"
                className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-1.5 text-xs font-bold text-slate-200 transition-colors hover:border-brand-400/55 hover:bg-slate-800/90 hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-brand-300" />
                <span>Torna al Motore Scraping</span>
              </button>

              <div className="flex min-w-0 items-center gap-2">
                <h1 className="truncate font-display text-sm font-bold text-white">
                  Bookmaker & Fonti Live
                </h1>
                <span className="shrink-0 whitespace-nowrap rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                  {telemetryStats.okCount} / {telemetryStats.enabledCount} connesse
                </span>
              </div>
            </div>

            <motion.button
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              onClick={onRunScrape}
              disabled={snapshot.stats.isRunning}
              className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-xl bg-gradient-to-r from-brand-300 to-accent-400 px-3.5 py-1.5 text-xs font-bold text-slate-950 shadow-glow transition hover:brightness-110 disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${snapshot.stats.isRunning ? 'animate-spin' : ''}`} />
              {snapshot.stats.isRunning ? 'Scansione in corso...' : 'Aggiorna Fonti'}
            </motion.button>
          </div>

          {/* Scrollable Sources Sub-page Body */}
          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-4">
            {/* Bookmakers & Sources Search / Filter Bar */}
            <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-white">Elenco Bookmaker & Fonti</span>
                  <span className="rounded-lg border border-slate-800 bg-slate-950/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-300">
                    {filteredSources.length} / {snapshot.sources.length}
                  </span>
                </div>

                <SlidingPillTrack
                  activeKey={sourceKindFilter}
                  pillClassName="rounded-lg bg-slate-800 shadow-inner"
                  className="flex items-center rounded-xl border border-slate-800 bg-slate-950/75 p-0.5"
                >
                  {(
                    [
                      { id: 'ALL', label: `Tutti (${snapshot.sources.length})` },
                      { id: 'bookmaker', label: `Bookmaker (${bookmakersTotal})` },
                      { id: 'exchange', label: `Exchange (${exchangesTotal})` },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      data-pill-key={tab.id}
                      data-testid={`scrapers-kind-${tab.id.toLowerCase()}`}
                      onClick={() => setSourceKindFilter(tab.id)}
                      className={`relative z-10 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        sourceKindFilter === tab.id
                          ? 'text-brand-300'
                          : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </SlidingPillTrack>
              </div>

              <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFilteredSourcesEnabled(true)}
                    disabled={allFilteredEnabled}
                    data-testid="scrapers-select-all"
                    title="Attiva tutte le fonti visibili nell'elenco"
                    className="flex h-9 items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-2.5 text-[11px] font-bold text-emerald-200 transition hover:border-emerald-400/65 hover:bg-emerald-500/25 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <CheckCheck className="h-3.5 w-3.5 shrink-0" />
                    <span>Seleziona tutti</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilteredSourcesEnabled(false)}
                    disabled={noneFilteredEnabled}
                    data-testid="scrapers-deselect-all"
                    title="Disattiva tutte le fonti visibili nell'elenco"
                    className="flex h-9 items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-2.5 text-[11px] font-bold text-rose-200 transition hover:border-rose-400/65 hover:bg-rose-500/20 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Ban className="h-3.5 w-3.5 shrink-0" />
                    <span>Deseleziona tutti</span>
                  </button>
                </div>

                <div className="relative w-full sm:w-72">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={sourceSearch}
                    onChange={(e) => setSourceSearch(e.target.value)}
                    placeholder="Cerca bookmaker o exchange..."
                    data-testid="scrapers-bookmaker-search"
                    className="h-9 w-full rounded-xl border border-slate-800 bg-slate-950/90 pl-8 pr-8 text-xs text-white placeholder-slate-500 focus:border-brand-400 focus:outline-none"
                  />
                  {sourceSearch && (
                    <button
                      type="button"
                      aria-label="Azzera ricerca bookmaker"
                      data-testid="scrapers-bookmaker-search-clear"
                      onClick={() => setSourceSearch('')}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 transition hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Sources Health Cards Grid */}
            {filteredSources.length === 0 ? (
              <div className="glass-card flex flex-col items-center justify-center gap-2 rounded-2xl p-8 text-center">
                <Search className="h-6 w-6 text-slate-500" />
                <div className="text-xs font-semibold text-slate-300">
                  Nessun bookmaker o fonte trovato
                  {sourceSearch.trim() ? ` per "${sourceSearch.trim()}"` : ''}.
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSourceSearch('');
                    setSourceKindFilter('ALL');
                  }}
                  className="mt-1 rounded-lg border border-brand-400/40 bg-brand-500/15 px-3 py-1.5 text-[11px] font-bold text-brand-200 transition hover:bg-brand-500/25"
                >
                  Mostra tutte le fonti
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-3 pt-1 md:grid-cols-2 xl:grid-cols-3">
                {filteredSources.map((src, idx) => {
                  const meta = sourceMetaMap.get(src.id);
                  if (!meta) return null;
                  const isEnabled = settings.enabledSources[src.id] ?? meta.enabled;

                  return (
                    <motion.div
                      key={src.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: Math.min(idx * 0.02, 0.2) }}
                      className={`glass-card spotlight-card relative overflow-hidden rounded-2xl p-4 transition ${
                        isEnabled ? 'border-slate-800/90' : 'opacity-60 border-slate-900'
                      }`}
                    >
                      {src.state === 'scraping' && (
                        <div
                          aria-hidden="true"
                          className="scraping-card-sheen pointer-events-none absolute inset-0 z-0"
                        />
                      )}
                      {/* Brand top color accent */}
                      <div
                        className="absolute inset-x-0 top-0 h-[2px]"
                        style={{ backgroundColor: isEnabled ? src.color : '#334155' }}
                      />

                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5">
                          <BookmakerIcon sourceId={src.id} size={40} className="rounded-xl" />
                          <div>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-white">{src.name}</span>
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-bold uppercase text-slate-300">
                                {src.kind === 'exchange' ? 'EXCHANGE' : meta.region}
                              </span>
                              {activeChromiumId === src.id && (
                                <span
                                  className={`rounded border px-1.5 py-0.5 font-mono text-[9px] font-bold uppercase ${
                                    chromiumSession?.usingFallbackAggregator ||
                                    chromiumSession?.state === 'blocked'
                                      ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                                      : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-200'
                                  }`}
                                >
                                  {chromiumSession?.usingFallbackAggregator ||
                                  chromiumSession?.state === 'blocked'
                                    ? 'CHROMIUM · FALLBACK'
                                    : 'CHROMIUM DIRETTA'}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-400 line-clamp-1">
                              {meta.description}
                            </p>
                          </div>
                        </div>

                        {/* Enable/Disable Toggle */}
                        <button
                          type="button"
                          role="switch"
                          aria-checked={isEnabled}
                          aria-label={`${isEnabled ? 'Disattiva' : 'Attiva'} fonte ${src.name}`}
                          onClick={() => toggleSource(src.id)}
                          className={`relative h-5 w-9 shrink-0 rounded-full transition-colors ${
                            isEnabled ? 'bg-brand-400' : 'bg-slate-700'
                          }`}
                        >
                          <span
                            className={`absolute top-0.5 h-4 w-4 rounded-full bg-slate-950 transition-transform ${
                              isEnabled ? 'left-[18px]' : 'left-0.5'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="mt-3.5 grid grid-cols-3 gap-2 rounded-xl bg-slate-950/70 p-2.5 text-center">
                        <div>
                          <div className="text-[10px] text-slate-500">Eventi</div>
                          <div className="font-mono text-xs font-bold text-white">
                            {src.eventsCount}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">Mercati</div>
                          <div className="font-mono text-xs font-bold text-brand-300">
                            {src.marketsCount}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-500">Latenza</div>
                          <div className="font-mono text-xs font-bold text-emerald-300">
                            {src.latencyMs > 0 ? `${src.latencyMs}ms` : '--'}
                          </div>
                        </div>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between text-[11px]">
                        <span className="flex items-center gap-1.5">
                          {src.state === 'ok' && (
                            <>
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                              <span className="text-emerald-300 font-medium">Connesso</span>
                              {src.lastCacheAgeSec !== undefined && src.lastCacheAgeSec >= 60 && (
                                <span
                                  title={`Feed pubblico con cache CDN upstream di circa ${Math.round(
                                    src.lastCacheAgeSec / 60
                                  )} minuti`}
                                  className="rounded border border-amber-400/35 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[9px] font-bold text-amber-200"
                                >
                                  Cache ~{Math.round(src.lastCacheAgeSec / 60)}m
                                </span>
                              )}
                            </>
                          )}
                          {src.state === 'scraping' && (
                            <>
                              <Activity className="h-3.5 w-3.5 animate-pulse text-brand-400" />
                              <span className="text-brand-300 font-medium">
                                Scraping in corso...
                              </span>
                            </>
                          )}
                          {src.state === 'error' && (
                            <>
                              <XCircle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                              <span
                                className="truncate max-w-[205px] text-amber-300"
                                title={src.lastError ?? ''}
                              >
                                {src.lastError}
                              </span>
                            </>
                          )}
                          {(src.state === 'idle' || src.state === 'disabled') && (
                            <span className="text-slate-500">
                              {src.state === 'disabled' ? 'Disattivato' : 'In attesa'}
                            </span>
                          )}
                        </span>

                        <span className="font-mono text-[10px] text-slate-500">
                          OK:{src.successCount} / ERR:{src.errorCount}
                        </span>
                      </div>

                      {/* Optional API key input for The Odds API */}
                      {src.id === 'the_odds_api' && (
                        <div className="mt-3 flex items-center gap-1.5 border-t border-slate-800/80 pt-2.5">
                          <KeyRound className="h-3.5 w-3.5 shrink-0 text-accent-400" />
                          <input
                            type="password"
                            value={apiKeyDraft}
                            onChange={(e) => setApiKeyDraft(e.target.value)}
                            placeholder="API Key opzionale (the-odds-api.com)"
                            className="w-full rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 font-mono text-[11px] text-white focus:border-accent-400 focus:outline-none"
                          />
                          <button
                            onClick={() => onUpdateSettings({ theOddsApiKey: apiKeyDraft })}
                            className="rounded-lg bg-accent-500/20 px-2.5 py-1 text-[10px] font-bold text-accent-200 hover:bg-accent-500/35"
                          >
                            Salva
                          </button>
                        </div>
                      )}
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // =========================================================================
  // MAIN PAGE: TELEMETRY OVERVIEW, SETTINGS, SOURCES LAUNCHER & CONSOLE LOG
  // =========================================================================
  return (
    <div className="view-enter flex h-full flex-col gap-3.5 overflow-y-auto pr-1 pb-2">
      {/* Top Engine Control Bar */}
      <div className="glass-panel shrink-0 flex flex-col gap-3 rounded-2xl p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="shrink-0">
            <RadarScannerIcon
              active={Boolean(snapshot.stats.isRunning || autoScrapeActive)}
              size={42}
            />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-base font-bold text-white">
                Motore di Scraping Live & Telemetria
              </h1>
              <span
                data-testid="scrapers-auto-status-badge"
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-2 py-0.5 font-mono text-[10px] font-bold ${
                  autoScrapeActive
                    ? 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300'
                    : 'border-amber-400/40 bg-amber-500/15 text-amber-300'
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    autoScrapeActive ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                {autoScrapeActive
                  ? `AUTO ATTIVO (${settings.refreshIntervalSec}s)`
                  : 'AUTO FERMO'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Scraping live su Exchange e Bookmaker ADM italiani + EU con telemetria e controllo stato fonti.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {autoScrapeActive || snapshot.stats.isRunning ? (
            <motion.button
              key="scrapers-auto-stop"
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              onClick={onStopAutoScrape}
              disabled={isTogglingAutoScrape}
              data-testid="scrapers-auto-scrape-toggle"
              className="flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-500/15 px-3.5 py-2 text-xs font-bold text-rose-200 transition hover:border-rose-400/75 hover:bg-rose-500/25 disabled:opacity-60"
            >
              <Square className="h-3.5 w-3.5 fill-current" />
              Stoppa Auto-Scraping
            </motion.button>
          ) : (
            <motion.button
              key="scrapers-auto-restart"
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              onClick={onStartAutoScrape}
              disabled={isTogglingAutoScrape}
              data-testid="scrapers-auto-scrape-toggle"
              className="flex items-center gap-2 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3.5 py-2 text-xs font-bold text-emerald-200 transition hover:border-emerald-400/80 hover:bg-emerald-500/30 disabled:opacity-60"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              Riavvia Auto-Scraping
            </motion.button>
          )}

          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            onClick={onRunScrape}
            disabled={snapshot.stats.isRunning}
            data-testid="scrapers-run-now-btn"
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-brand-300 to-accent-400 px-4 py-2 text-xs font-bold text-slate-950 shadow-glow transition hover:brightness-110 disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${snapshot.stats.isRunning ? 'animate-spin' : ''}`} />
            {snapshot.stats.isRunning ? 'Scansione Live in corso...' : 'Avvia Scraping Completo'}
          </motion.button>
        </div>
      </div>

      {/* Live Telemetry Overview KPIs */}
      <div className="grid shrink-0 grid-cols-2 gap-3 pt-1 lg:grid-cols-4">
        <SpotlightCard
          interactive
          onClick={() => setActivePage('sources')}
          className="rounded-2xl p-3.5"
        >
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Fonti Connesse</span>
            <LiveTelemetryWave
              active={Boolean(snapshot.stats.isRunning || telemetryStats.okCount > 0)}
              tone={snapshot.stats.isRunning ? 'brand' : 'emerald'}
            />
          </div>
          <div className="mt-1.5 flex items-baseline gap-1.5">
            <span className="font-display text-2xl font-extrabold text-emerald-300">
              {telemetryStats.okCount}
            </span>
            <span className="font-mono text-xs text-slate-500">
              / {telemetryStats.enabledCount} attive
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
            <div
              style={{
                width: `${
                  telemetryStats.enabledCount > 0
                    ? Math.round((telemetryStats.okCount / telemetryStats.enabledCount) * 100)
                    : 0
                }%`,
                transition: 'width 320ms cubic-bezier(0.22, 1, 0.36, 1)',
              }}
              className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-brand-300"
            />
          </div>
        </SpotlightCard>

        <SpotlightCard className="rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Eventi Collegati Cross-Site</span>
            <Radar className="h-3.5 w-3.5 text-brand-300" />
          </div>
          <AnimatedNumber
            value={snapshot.stats.linkedEventsCount}
            flashOnChange
            formatter={(v) => Math.round(v).toLocaleString('it-IT')}
            className="mt-1.5 block font-display text-2xl font-extrabold text-white"
          />
          <div className="mt-1 text-[10px] text-slate-500">
            Match sincronizzati tra Book ed Exchange
          </div>
        </SpotlightCard>

        <SpotlightCard className="rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Mercati Scaricati</span>
            <Activity className="h-3.5 w-3.5 text-accent-300" />
          </div>
          <AnimatedNumber
            value={snapshot.stats.totalRawMarkets}
            flashOnChange
            formatter={(v) => Math.round(v).toLocaleString('it-IT')}
            className="mt-1.5 block font-display text-2xl font-extrabold text-brand-200"
          />
          <div className="mt-1 text-[10px] text-slate-500">
            Ultimo ciclo:{' '}
            {snapshot.stats.lastCycleDurationMs > 0
              ? `${(snapshot.stats.lastCycleDurationMs / 1000).toFixed(1)}s`
              : '--'}
          </div>
        </SpotlightCard>

        <SpotlightCard className="rounded-2xl p-3.5">
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>Latenza Media HTTP</span>
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-bold ${
                telemetryStats.avgLatency === 0
                  ? 'bg-slate-800 text-slate-400'
                  : telemetryStats.avgLatency < 400
                  ? 'bg-emerald-500/15 text-emerald-300'
                  : telemetryStats.avgLatency < 900
                  ? 'bg-amber-500/15 text-amber-300'
                  : 'bg-rose-500/15 text-rose-300'
              }`}
            >
              {telemetryStats.avgLatency === 0
                ? 'IDLE'
                : telemetryStats.avgLatency < 400
                ? 'OTTIMA'
                : telemetryStats.avgLatency < 900
                ? 'NORMALE'
                : 'LENTA'}
            </span>
          </div>
          <div className="mt-1.5 font-display text-2xl font-extrabold text-white">
            {telemetryStats.avgLatency > 0 ? `${telemetryStats.avgLatency}ms` : '--'}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
            <div
              style={{
                width: `${
                  telemetryStats.avgLatency > 0
                    ? Math.max(12, Math.min(100, 100 - telemetryStats.avgLatency / 16))
                    : 0
                }%`,
                transition: 'width 320ms ease',
              }}
              className={`h-full rounded-full ${
                telemetryStats.avgLatency < 400
                  ? 'bg-emerald-400'
                  : telemetryStats.avgLatency < 900
                  ? 'bg-amber-400'
                  : 'bg-rose-400'
              }`}
            />
          </div>
        </SpotlightCard>
      </div>

      {/* Global Settings Row */}
      <div className="glass-card shrink-0 grid grid-cols-1 items-start gap-3.5 rounded-2xl p-4 md:grid-cols-5">
        <div className="flex flex-col">
          <label className="flex h-4 items-center gap-1.5 text-[11px] font-semibold text-slate-300">
            <Settings2 className="h-3.5 w-3.5 shrink-0 text-brand-400" />
            <span className="truncate">Frequenza Auto-Scraping</span>
          </label>
          <CustomSelect<number>
            data-testid="scrapers-interval-select"
            className="mt-1.5"
            minMenuWidth={220}
            value={settings.refreshIntervalSec}
            onChange={(val) =>
              onUpdateSettings({
                refreshIntervalSec: val,
                autoScrapeEnabled: val > 0,
              })
            }
            triggerClassName="h-9 rounded-xl py-0"
            options={[
              { value: 0, label: 'Manuale (On-Demand)', dotColor: 'bg-slate-400' },
              { value: 20, label: 'Ogni 20 secondi', hint: 'Ultra-rapido', dotColor: 'bg-brand-300' },
              { value: 30, label: 'Ogni 30 secondi', hint: 'Veloce', dotColor: 'bg-amber-400' },
              { value: 60, label: 'Ogni 60 secondi', hint: 'Consigliato', dotColor: 'bg-emerald-400' },
              { value: 120, label: 'Ogni 2 minuti', dotColor: 'bg-brand-300' },
              { value: 300, label: 'Ogni 5 minuti', dotColor: 'bg-slate-400' },
            ]}
          />
          {!autoScrapeActive && settings.refreshIntervalSec > 0 && (
            <p className="mt-1.5 text-[10px] font-medium text-amber-300/90">
              In pausa (riprenderà ogni {settings.refreshIntervalSec}s al riavvio)
            </p>
          )}
        </div>

        <div className="flex flex-col">
          <label className="flex h-4 items-center text-[11px] font-semibold text-slate-300">
            <span className="truncate">Comm. Betfair EX (%)</span>
          </label>
          <input
            type="number"
            min={0}
            max={15}
            step={0.5}
            value={Math.round(settings.betfairCommission * 1000) / 10}
            onChange={(e) =>
              onUpdateSettings({
                betfairCommission: Math.max(0, (parseFloat(e.target.value) || 0) / 100),
              })
            }
            className="mt-1.5 h-9 w-full rounded-xl border border-slate-800 bg-slate-950 px-3 font-mono text-xs font-bold text-amber-300 focus:border-brand-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-col">
          <label className="flex h-4 items-center text-[11px] font-semibold text-slate-300">
            <span className="truncate">Comm. Betflag EX (%)</span>
          </label>
          <input
            type="number"
            min={0}
            max={15}
            step={0.5}
            value={Math.round((settings.betflagCommission ?? 0.05) * 1000) / 10}
            onChange={(e) =>
              onUpdateSettings({
                betflagCommission: Math.max(0, (parseFloat(e.target.value) || 0) / 100),
              })
            }
            className="mt-1.5 h-9 w-full rounded-xl border border-slate-800 bg-slate-950 px-3 font-mono text-xs font-bold text-sky-300 focus:border-brand-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-col">
          <label className="flex h-4 items-center text-[11px] font-semibold text-slate-300">
            <span className="truncate">Comm. Smarkets (%)</span>
          </label>
          <input
            type="number"
            min={0}
            max={15}
            step={0.5}
            value={Math.round(settings.smarketsCommission * 1000) / 10}
            onChange={(e) =>
              onUpdateSettings({
                smarketsCommission: Math.max(0, (parseFloat(e.target.value) || 0) / 100),
              })
            }
            className="mt-1.5 h-9 w-full rounded-xl border border-slate-800 bg-slate-950 px-3 font-mono text-xs font-bold text-emerald-300 focus:border-brand-400 focus:outline-none"
          />
        </div>

        <div className="flex flex-col">
          <label className="flex h-4 items-center text-[11px] font-semibold text-slate-300">
            <span className="truncate">Eventi In-Play (LIVE)</span>
          </label>
          <button
            type="button"
            onClick={() => onUpdateSettings({ includeLiveEvents: !settings.includeLiveEvents })}
            className={`mt-1.5 flex h-9 items-center justify-between rounded-xl border px-3 text-xs font-semibold transition ${
              settings.includeLiveEvents
                ? 'border-brand-400/50 bg-brand-500/15 text-brand-200'
                : 'border-slate-800 bg-slate-950 text-slate-400 hover:border-slate-700 hover:text-slate-300'
            }`}
          >
            <span className="truncate">
              {settings.includeLiveEvents ? 'Inclusi (Pre + Live)' : 'Solo Pre-Match'}
            </span>
            <span
              className={`h-2.5 w-2.5 shrink-0 rounded-full ${
                settings.includeLiveEvents
                  ? 'bg-brand-400 shadow-[0_0_8px_rgb(var(--brand-400))]'
                  : 'bg-slate-600'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Dynamic Single-Bookmaker Native Chromium Session Card */}
      <div
        data-testid="scrapers-chromium-card"
        className="glass-card shrink-0 rounded-2xl p-4"
      >
        <div className="flex flex-col gap-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex min-w-0 flex-1 items-start gap-3.5">
            <div className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent-400/35 bg-accent-500/15 text-accent-300">
              <Globe className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-bold text-white">
                  Sessione Browser Diretta Chromium (1 Bookmaker)
                </h2>
                <span
                  data-testid="scrapers-chromium-status-badge"
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border px-2 py-0.5 font-mono text-[10px] font-bold ${
                    !activeChromiumId || chromiumSession?.state === 'disabled'
                      ? 'border-slate-700/80 bg-slate-900/90 text-slate-400'
                      : chromiumSession?.state === 'warming' ||
                        chromiumSession?.state === 'scraping'
                      ? 'border-brand-400/45 bg-brand-500/15 text-brand-200'
                      : chromiumSession?.state === 'blocked' ||
                        chromiumSession?.usingFallbackAggregator
                      ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                      : chromiumSession?.state === 'error'
                      ? 'border-rose-500/45 bg-rose-500/15 text-rose-200'
                      : 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                  }`}
                >
                  {!activeChromiumId || chromiumSession?.state === 'disabled'
                    ? 'DISATTIVATA · 0 MB RAM'
                    : chromiumSession?.state === 'warming'
                    ? 'AVVIO SESSIONE...'
                    : chromiumSession?.state === 'scraping'
                    ? 'LETTURA QUOTE LIVE...'
                    : chromiumSession?.state === 'blocked'
                    ? 'WAF ATTIVO · FALLBACK ADM'
                    : chromiumSession?.usingFallbackAggregator
                    ? 'FALLBACK FEED ADM'
                    : chromiumSession?.state === 'error'
                    ? 'ERRORE · FALLBACK ADM'
                    : 'DIRETTA LIVE ATTIVA'}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-400">
                Dedica una singola finestra browser Chromium nativa a 1 bookmaker ADM cambiabile a
                caldo. <strong className="text-emerald-300">Eurobet.it</strong> estrae le quote JSON
                in tempo reale (0 lag); gli altri bookmaker ADM protetti da WAF/Akamai attivano
                automaticamente il fallback sul feed ADM senza errori.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <div className="w-full sm:w-72">
              <CustomSelect<string>
                aria-label="Seleziona bookmaker per la sessione browser diretta Chromium"
                data-testid="scrapers-chromium-select"
                minMenuWidth={300}
                value={activeChromiumId ?? '__none__'}
                onChange={handleSelectChromiumTarget}
                triggerClassName="h-9 rounded-xl py-0"
                options={chromiumSelectOptions}
              />
            </div>

            {activeChromiumId && (
              <>
                <button
                  type="button"
                  aria-pressed={Boolean(chromiumSession?.windowVisible)}
                  data-testid="scrapers-chromium-visibility-btn"
                  onClick={() =>
                    onSetChromiumWindowVisible?.(!chromiumSession?.windowVisible)
                  }
                  title={
                    chromiumSession?.windowVisible
                      ? 'Nascondi la finestra browser Chromium in background'
                      : 'Mostra la finestra browser Chromium reale di questo bookmaker'
                  }
                  className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
                    chromiumSession?.windowVisible
                      ? 'border-brand-400/60 bg-brand-500/20 text-brand-100'
                      : 'border-slate-700/80 bg-slate-950/90 text-slate-200 hover:border-slate-600 hover:text-white'
                  }`}
                >
                  {chromiumSession?.windowVisible ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5 shrink-0 text-brand-300" aria-hidden="true" />
                      <span>Nascondi Finestra</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                      <span>Mostra Finestra</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  data-testid="scrapers-chromium-reload-btn"
                  disabled={
                    chromiumSession?.state === 'warming' || chromiumSession?.state === 'scraping'
                  }
                  onClick={() => onReloadChromiumSession?.()}
                  title="Ricarica da zero la sessione browser Chromium del bookmaker selezionato"
                  className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-slate-700/80 bg-slate-950/90 px-3 text-xs font-bold text-slate-200 transition hover:border-brand-400/55 hover:text-white disabled:opacity-50"
                >
                  <RefreshCw
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 shrink-0 ${
                      chromiumSession?.state === 'warming' ||
                      chromiumSession?.state === 'scraping'
                        ? 'animate-spin text-brand-300'
                        : 'text-slate-400'
                    }`}
                  />
                  <span>Ricarica</span>
                </button>
              </>
            )}
          </div>
        </div>

        {activeChromiumId && (
          <div
            data-testid="scrapers-chromium-details"
            className="mt-3 flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-800/85 bg-slate-950/70 px-3.5 py-2 text-[11px]"
          >
            <div className="flex min-w-0 items-center gap-2">
              <BookmakerIcon
                sourceId={activeChromiumId}
                size={20}
                className="shrink-0 rounded-md"
              />
              {chromiumSession?.state === 'blocked' || chromiumSession?.usingFallbackAggregator ? (
                <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-400" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
              )}
              <span className="min-w-0 truncate text-slate-300">
                {chromiumSession?.statusMessage ??
                  `Sessione assegnata a ${
                    sourceMetaMap.get(activeChromiumId)?.name ?? activeChromiumId
                  }`}
              </span>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2 font-mono text-[10px]">
              <span className="rounded-md border border-slate-800 bg-slate-900/90 px-2 py-0.5 text-slate-300">
                Eventi: <strong className="text-white">{chromiumSession?.eventsCount ?? 0}</strong>
              </span>
              <span className="rounded-md border border-slate-800 bg-slate-900/90 px-2 py-0.5 text-slate-300">
                Mercati:{' '}
                <strong className="text-brand-300">{chromiumSession?.marketsCount ?? 0}</strong>
              </span>
              <span className="rounded-md border border-slate-800 bg-slate-900/90 px-2 py-0.5 text-slate-300">
                Latenza:{' '}
                <strong className="text-emerald-300">
                  {chromiumSession?.latencyMs ? `${chromiumSession.latencyMs}ms` : '--'}
                </strong>
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Bookmakers & Fonti Sub-Page Launcher Banner */}
      <SpotlightCard className="shrink-0 rounded-2xl p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand-400/35 bg-brand-500/15 text-brand-300">
              <Layers className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm font-bold text-white">
                  Bookmaker & Fonti Live
                </h2>
                <span className="rounded-lg border border-emerald-500/35 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                  {telemetryStats.okCount} / {telemetryStats.enabledCount} connesse
                </span>
                {telemetryStats.errorCount > 0 && (
                  <span className="rounded-lg border border-amber-500/35 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                    {telemetryStats.errorCount} in errore
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Attiva, disattiva e monitora latenza e mercati dei {bookmakersTotal} bookmaker e{' '}
                {exchangesTotal} exchange configurati.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Compact enabled source logos preview */}
            {telemetryStats.previewSources.length > 0 && (
              <div className="hidden items-center -space-x-1.5 sm:flex">
                {telemetryStats.previewSources.map((src) => (
                  <div
                    key={src.id}
                    title={src.name}
                    className="rounded-lg ring-2 ring-[var(--bg-modal-solid)]"
                  >
                    <BookmakerIcon sourceId={src.id} size={24} className="rounded-lg" />
                  </div>
                ))}
                {telemetryStats.enabledCount > telemetryStats.previewSources.length && (
                  <span className="inline-flex h-6 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 px-1.5 font-mono text-[10px] font-bold text-slate-300 ring-2 ring-[var(--bg-modal-solid)]">
                    +{telemetryStats.enabledCount - telemetryStats.previewSources.length}
                  </span>
                )}
              </div>
            )}

            <button
              type="button"
              data-testid="scrapers-open-sources-btn"
              onClick={() => setActivePage('sources')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-brand-400/50 bg-gradient-to-r from-brand-500/25 to-brand-400/15 px-4 py-2 text-xs font-bold text-brand-100 shadow-[0_0_18px_-8px_rgb(var(--brand-400)/0.85)] transition-all hover:border-brand-300/80 hover:from-brand-500/35 hover:to-brand-400/25 hover:text-white active:scale-[0.98]"
            >
              <span>Gestisci Bookmaker & Fonti</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </SpotlightCard>

      {/* Compact Click-to-Expand Live Terminal Scraping Log */}
      <div className="glass-panel shrink-0 overflow-hidden rounded-2xl">
        <div
          role="button"
          tabIndex={0}
          data-testid="scrapers-console-toggle"
          aria-expanded={consoleExpanded}
          onClick={() => setConsoleExpanded((prev) => !prev)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              setConsoleExpanded((prev) => !prev);
            }
          }}
          className="flex w-full cursor-pointer flex-wrap items-center justify-between gap-2.5 bg-slate-950/90 px-4 py-2.5 transition-colors hover:bg-slate-900/90"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2.5 text-xs">
            <Terminal className="h-4 w-4 shrink-0 text-brand-400" />
            <span className="shrink-0 font-bold text-slate-200">Console Log Scraping Live</span>
            <span className="h-2 w-1.5 shrink-0 animate-pulse bg-brand-300" aria-hidden="true" />
            {!consoleExpanded && latestLog && (
              <span className="hidden min-w-0 truncate font-mono text-[11px] text-slate-400 md:inline">
                <span className="text-slate-600">
                  {new Date(latestLog.timestamp).toLocaleTimeString('it-IT')}
                </span>{' '}
                <span
                  className={
                    latestLog.level === 'success'
                      ? 'text-emerald-400'
                      : latestLog.level === 'error'
                      ? 'text-rose-400'
                      : latestLog.level === 'warn'
                      ? 'text-amber-400'
                      : 'text-brand-300'
                  }
                >
                  [{latestLog.source}]
                </span>{' '}
                {latestLog.message}
              </span>
            )}
          </div>

          <div
            className="flex shrink-0 items-center gap-2.5"
            onClick={(e) => {
              if (consoleExpanded) e.stopPropagation();
            }}
          >
            {consoleExpanded && (
              <SlidingPillTrack
                activeKey={logFilter}
                pillClassName="rounded-md bg-slate-800"
                className="flex items-center rounded-lg border border-slate-800 bg-slate-950 p-0.5"
              >
                {(
                  [
                    { id: 'all', label: 'Tutti' },
                    { id: 'success', label: 'OK' },
                    { id: 'issues', label: 'Avvisi / Errori' },
                  ] as const
                ).map((lf) => (
                  <button
                    key={lf.id}
                    type="button"
                    data-pill-key={lf.id}
                    onClick={() => setLogFilter(lf.id)}
                    className={`relative z-10 rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                      logFilter === lf.id ? 'text-brand-200' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {lf.label}
                  </button>
                ))}
              </SlidingPillTrack>
            )}

            {!consoleExpanded && issuesCount > 0 && (
              <span className="rounded-md border border-amber-500/35 bg-amber-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                {issuesCount} avvisi
              </span>
            )}

            <span className="font-mono text-[10px] text-slate-500">
              {consoleExpanded
                ? `${filteredLogs.length} / ${snapshot.logs.length} eventi`
                : `${snapshot.logs.length} eventi`}
            </span>

            <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-900/90 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
              <span>{consoleExpanded ? 'Riduci' : 'Dettagli'}</span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-slate-400 transition-transform duration-200 ${
                  consoleExpanded ? 'rotate-180 text-brand-300' : ''
                }`}
              />
            </span>
          </div>
        </div>

        <AnimatePresence initial={false}>
          {consoleExpanded && (
            <motion.div
              key="scrapers-console-body"
              data-testid="scrapers-console-body"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden border-t border-slate-800/80"
            >
              <div className="modal-scroll scroll-shadow-y select-text max-h-72 overflow-y-auto bg-black/45 p-3 font-mono text-[11px] space-y-1">
                {filteredLogs.length === 0 ? (
                  <div className="text-slate-400">
                    {snapshot.logs.length === 0
                      ? 'In attesa di eventi dallo scraper...'
                      : 'Nessun evento registrato per questo filtro.'}
                  </div>
                ) : (
                  filteredLogs.map((log) => (
                    <div key={log.id} className="flex items-start gap-2.5 leading-relaxed">
                      <span className="shrink-0 text-slate-500">
                        {new Date(log.timestamp).toLocaleTimeString('it-IT')}
                      </span>
                      <span
                        className={`w-28 shrink-0 font-bold ${
                          log.level === 'success'
                            ? 'text-emerald-400'
                            : log.level === 'error'
                            ? 'text-rose-400'
                            : log.level === 'warn'
                            ? 'text-amber-400'
                            : 'text-brand-400'
                        }`}
                      >
                        [{log.source}]
                      </span>
                      <span className="text-slate-300">{log.message}</span>
                    </div>
                  ))
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
};
