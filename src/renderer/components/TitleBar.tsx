import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import {
  Activity,
  Command,
  Maximize2,
  Minimize2,
  Minus,
  Play,
  RefreshCw,
  Search,
  Square,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
  Zap,
} from 'lucide-react';
import { formatScrapeDateWindowLabel } from '../../shared/dateRange';
import {
  THEME_CATALOG,
  type ScrapeSnapshot,
  type TerminalWorkspace,
  type ThemeId,
} from '../../shared/types';
import { isMacPlatform } from '../utils/a11y';
import { LiveTelemetryWave } from './MotionPrimitives';

interface TitleBarProps {
  workspace: TerminalWorkspace;
  valueOpportunitiesCount?: number;
  snapshot: ScrapeSnapshot;
  theme: ThemeId;
  isBrowserOnline: boolean;
  refreshIntervalSec: number;
  autoScrapeActive: boolean;
  isTogglingAutoScrape?: boolean;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onRunScrape: () => void;
  onStopAutoScrape: () => void;
  onStartAutoScrape: () => void;
  onOpenCommandPalette?: () => void;
}

export const TitleBar: React.FC<TitleBarProps> = React.memo(({
  workspace,
  valueOpportunitiesCount = 0,
  snapshot,
  theme,
  isBrowserOnline,
  refreshIntervalSec,
  autoScrapeActive,
  isTogglingAutoScrape = false,
  soundEnabled,
  onToggleSound,
  onRunScrape,
  onStopAutoScrape,
  onStartAutoScrape,
  onOpenCommandPalette,
}) => {
  const themeMeta = THEME_CATALOG.find((t) => t.id === theme) ?? THEME_CATALOG[0];
  const isOffline = !isBrowserOnline || snapshot.connection.health === 'offline';
  const isMac = isMacPlatform();
  const [isMaximized, setIsMaximized] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(refreshIntervalSec);

  useEffect(() => {
    window.oddspulse?.isMaximized().then(setIsMaximized).catch(() => {});
    const unsub = window.oddspulse?.onMaximizedChange((m) => setIsMaximized(m));
    return () => {
      unsub?.();
    };
  }, []);

  useEffect(() => {
    if (!autoScrapeActive || refreshIntervalSec <= 0) {
      setSecondsLeft(0);
      return;
    }
    const targetAt = snapshot.stats.nextAutoRefreshAt;
    if (!targetAt) {
      if (!snapshot.stats.lastCompletedAt) {
        setSecondsLeft(refreshIntervalSec);
        return;
      }
      const fallbackTick = () => {
        const elapsed = Math.floor((Date.now() - (snapshot.stats.lastCompletedAt ?? Date.now())) / 1000);
        const rem = Math.max(0, refreshIntervalSec - (elapsed % Math.max(1, refreshIntervalSec)));
        setSecondsLeft(rem);
      };
      fallbackTick();
      const id = setInterval(fallbackTick, 1000);
      return () => clearInterval(id);
    }

    const tick = () => {
      const rem = Math.max(0, Math.ceil((targetAt - Date.now()) / 1000));
      setSecondsLeft(Math.min(refreshIntervalSec, rem));
    };
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [
    autoScrapeActive,
    refreshIntervalSec,
    snapshot.stats.nextAutoRefreshAt,
    snapshot.stats.lastCompletedAt,
  ]);

  const progress =
    autoScrapeActive && refreshIntervalSec > 0
      ? Math.max(0, Math.min(1, secondsLeft / refreshIntervalSec))
      : 0;
  const radius = 8;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);

  const activeSources = snapshot.sources.filter((s) => s.enabled && s.state === 'ok').length;
  const enabledSources = snapshot.sources.filter((s) => s.enabled).length;
  const isAnyScraping = Boolean(snapshot.stats.isRunning || snapshot.stats.isDateRangeScraping);
  const dateRangeLabel = snapshot.stats.activeDateRange
    ? formatScrapeDateWindowLabel(snapshot.stats.activeDateRange)
    : null;

  return (
    <header className="relative z-40 h-12 shrink-0 select-none border-b border-slate-800/85 bg-[var(--bg-header)] backdrop-blur-md">
      {/* Animated top neon hairline */}
      <div className="aurora-bar absolute inset-x-0 top-0 h-[2px]" />

      {/* Bottom indeterminate sweep line during live scraping */}
      {isAnyScraping && (
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] overflow-hidden bg-brand-400/10">
          <div className="scrape-sweep-bar h-full w-1/3 rounded-full bg-gradient-to-r from-transparent via-brand-300 to-transparent" />
        </div>
      )}

      <div className="app-drag flex h-full items-center justify-between px-4">
        {/* Left: Brand Logo */}
        <div className="flex items-center gap-3">
          <div className="relative flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-brand-400 via-brand-400 to-accent-500 shadow-glow transition-transform duration-200 hover:scale-105">
            <Zap className="h-4 w-4 text-slate-950" strokeWidth={2.6} />
            {isAnyScraping && (
              <span className="absolute -right-0.5 -top-0.5 flex h-2.5 w-2.5">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-300 opacity-80" />
                <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-brand-400" />
              </span>
            )}
          </div>
          <div className="flex items-baseline gap-2">
            <span className="font-display text-sm font-bold tracking-tight text-white">
              Odds<span className="bg-gradient-to-r from-brand-200 to-accent-300 bg-clip-text text-transparent">Pulse</span>
            </span>
            <span className="rounded bg-brand-400/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-brand-300 border border-brand-400/30">
              PRO
            </span>
            <span
              data-testid="titlebar-workspace-badge"
              className={`hidden items-center gap-1 rounded-md border px-1.5 py-0.5 font-mono text-[9.5px] font-bold tracking-wider md:inline-flex ${
                workspace === 'value'
                  ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                  : 'border-brand-400/45 bg-brand-500/15 text-brand-300'
              }`}
            >
              {workspace === 'value' ? (
                <>
                  <TrendingUp className="h-2.5 w-2.5" />
                  VALUE BETTING
                </>
              ) : (
                'MATCHED BETTING'
              )}
            </span>
          </div>

          <div className="mx-1 hidden h-4 w-px bg-slate-800 sm:block" />

          {/* Live Scraper Status Telemetry Pill */}
          <div
            data-testid="titlebar-status-pill"
            className={`hidden items-center gap-2 rounded-full border px-3 py-1 text-xs transition-colors sm:flex ${
              isOffline
                ? 'border-rose-500/45 bg-rose-500/10'
                : !isAnyScraping && !autoScrapeActive
                ? 'border-amber-400/35 bg-amber-500/10'
                : 'border-slate-800/90 bg-slate-900/70'
            }`}
          >
            {isAnyScraping ? (
              <LiveTelemetryWave active tone="brand" />
            ) : !isOffline && autoScrapeActive && activeSources > 0 ? (
              <LiveTelemetryWave active tone="emerald" />
            ) : (
              <span className="relative flex h-2 w-2">
                {isOffline ? (
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" />
                ) : (
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-amber-400" />
                )}
              </span>
            )}
            <span className="text-slate-300">
              {snapshot.stats.isDateRangeScraping ? (
                <span className="text-brand-300 font-medium">
                  Ricerca periodo {dateRangeLabel ?? 'futuro'}...
                </span>
              ) : snapshot.stats.isRunning ? (
                <span className="text-brand-300 font-medium">Scraping Live in corso...</span>
              ) : isOffline ? (
                <span className="font-semibold text-rose-300">
                  {autoScrapeActive
                    ? 'Offline • Problemi di connessione'
                    : 'Offline • Auto-scraping fermo'}
                </span>
              ) : !autoScrapeActive ? (
                <span className="font-semibold text-amber-300">
                  Auto-scraping fermo
                </span>
              ) : (
                <>
                  <span className="font-mono font-semibold text-emerald-300">
                    {activeSources}/{enabledSources}
                  </span>{' '}
                  <span className="text-slate-400">fonti attive</span>
                </>
              )}
            </span>
            {snapshot.stats.totalMatchesCount > 0 && (
              <>
                <span className="text-slate-700">•</span>
                <span className="font-mono text-slate-300">
                  <span className="text-white font-semibold">
                    {snapshot.stats.totalMatchesCount.toLocaleString('it-IT')}
                  </span>{' '}
                  <span className="text-slate-400">quote</span>
                </span>
              </>
            )}
            {workspace === 'value' ? (
              valueOpportunitiesCount > 0 && (
                <span className="ml-1 flex items-center gap-1 rounded-full border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                  <TrendingUp className="h-2.5 w-2.5" />
                  {valueOpportunitiesCount} VALUE +EV
                </span>
              )
            ) : (
              snapshot.stats.surebetsCount > 0 && (
                <span className="surebet-badge ml-1 flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[10px] font-bold text-brand-200">
                  <Activity className="h-2.5 w-2.5" />
                  {snapshot.stats.surebetsCount} SUREBET
                </span>
              )
            )}
          </div>
        </div>

        {/* Right: Quick Controls + Window Controls */}
        <div className="app-no-drag flex items-center gap-2">
          {/* Quick Command Palette Trigger (Ctrl+K / ⌘K) */}
          {onOpenCommandPalette && (
            <motion.button
              type="button"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={onOpenCommandPalette}
              data-testid="titlebar-command-palette-btn"
              title={`Apri ricerca rapida partite, sezioni e comandi (${isMac ? '⌘K' : 'Ctrl+K'})`}
              className="hidden items-center gap-2 rounded-lg border border-slate-700/80 bg-slate-950/85 px-2.5 py-1 text-xs text-slate-300 transition hover:border-brand-400/50 hover:text-white lg:flex"
            >
              <Search className="h-3.5 w-3.5 text-brand-300" aria-hidden="true" />
              <span className="text-[11px] font-medium">Comandi &amp; Ricerca</span>
              <kbd className="inline-flex items-center gap-0.5 rounded border border-slate-700/85 bg-slate-900 px-1.5 py-0.5 font-mono text-[9.5px] font-semibold text-slate-300">
                {isMac ? (
                  <>
                    <Command className="h-2.5 w-2.5" aria-hidden="true" />K
                  </>
                ) : (
                  'Ctrl K'
                )}
              </kbd>
            </motion.button>
          )}
          {/* Countdown + Scrape Now button */}
          <motion.button
            type="button"
            whileHover={{ scale: 1.03 }}
            whileTap={{ scale: 0.96 }}
            onClick={onRunScrape}
            disabled={snapshot.stats.isRunning}
            data-testid="titlebar-run-scrape-btn"
            className="flex items-center gap-2 rounded-lg border border-brand-400/35 bg-brand-500/12 px-3 py-1.5 text-xs font-semibold text-brand-200 transition hover:border-brand-400/65 hover:bg-brand-500/22 disabled:opacity-60"
            title="Avvia subito nuovo ciclo di scraping live"
          >
            {autoScrapeActive && refreshIntervalSec > 0 && !snapshot.stats.isRunning ? (
              <svg className="h-4 w-4 -rotate-90" viewBox="0 0 20 20" aria-hidden="true">
                <circle
                  cx="10"
                  cy="10"
                  r={radius}
                  fill="none"
                  stroke="rgba(148,163,184,0.2)"
                  strokeWidth="2"
                />
                <circle
                  cx="10"
                  cy="10"
                  r={radius}
                  fill="none"
                  stroke={themeMeta.primaryHex}
                  strokeWidth="2"
                  strokeDasharray={circumference}
                  strokeDashoffset={dashOffset}
                  strokeLinecap="round"
                  className="transition-all duration-700"
                />
              </svg>
            ) : (
              <RefreshCw
                className={`h-3.5 w-3.5 text-brand-300 ${
                  snapshot.stats.isRunning ? 'animate-spin' : ''
                }`}
              />
            )}
            <span>
              {snapshot.stats.isRunning
                ? 'Scansione...'
                : autoScrapeActive && refreshIntervalSec > 0
                ? `Aggiorna (${secondsLeft}s)`
                : 'Aggiorna Quote'}
            </span>
          </motion.button>

          {/* Stop / Restart Auto-Scraping toggle */}
          {autoScrapeActive || snapshot.stats.isRunning ? (
            <motion.button
              key="titlebar-auto-stop"
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              onClick={onStopAutoScrape}
              disabled={isTogglingAutoScrape}
              data-testid="titlebar-auto-scrape-toggle"
              title={
                snapshot.stats.isRunning
                  ? "Ferma la scansione in corso e disattiva l'aggiornamento automatico"
                  : "Ferma l'aggiornamento automatico dello scraping"
              }
              className="flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/15 px-2.5 py-1.5 text-xs font-semibold text-rose-200 transition hover:border-rose-400/70 hover:bg-rose-500/25 disabled:opacity-60"
            >
              <Square className="h-3 w-3 fill-current" />
              <span>Stop</span>
            </motion.button>
          ) : (
            <motion.button
              key="titlebar-auto-restart"
              type="button"
              whileHover={{ scale: 1.03 }}
              whileTap={{ scale: 0.96 }}
              onClick={onStartAutoScrape}
              disabled={isTogglingAutoScrape}
              data-testid="titlebar-auto-scrape-toggle"
              title={`Riavvia l'aggiornamento automatico dello scraping (ogni ${
                refreshIntervalSec > 0 ? refreshIntervalSec : 60
              }s)`}
              className="flex items-center gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 transition hover:border-emerald-400/75 hover:bg-emerald-500/25 disabled:opacity-60"
            >
              <Play className="h-3 w-3 fill-current" />
              <span>Riavvia</span>
            </motion.button>
          )}

          {/* Sound toggle */}
          <button
            type="button"
            onClick={onToggleSound}
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Disattiva avvisi sonori' : 'Attiva avvisi sonori'}
            className={`flex h-7 w-7 items-center justify-center rounded-lg border transition ${
              soundEnabled
                ? 'border-slate-700/85 bg-slate-800/70 text-brand-300 hover:border-brand-400/45'
                : 'border-slate-800 bg-slate-900/70 text-slate-500 hover:border-slate-700 hover:text-slate-300'
            }`}
            title={soundEnabled ? 'Avvisi sonori Surebet attivi' : 'Avvisi sonori disattivati'}
          >
            {soundEnabled ? (
              <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <div className="mx-1 h-4 w-px bg-slate-800" aria-hidden="true" />

          {/* Native Electron Window Controls */}
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void window.oddspulse?.minimize()}
              aria-label="Riduci finestra a icona"
              className="flex h-7 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800 hover:text-white"
              title="Riduci a icona"
            >
              <Minus className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() =>
                void window.oddspulse?.maximize().then((m) => setIsMaximized(m))
              }
              aria-label={isMaximized ? 'Ripristina finestra' : 'Ingrandisci finestra'}
              className="flex h-7 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800 hover:text-white"
              title={isMaximized ? 'Ripristina' : 'Ingrandisci'}
            >
              {isMaximized ? (
                <Minimize2 className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void window.oddspulse?.close()}
              aria-label="Chiudi applicazione"
              className="flex h-7 w-8 items-center justify-center rounded-md text-slate-400 transition hover:bg-rose-500/85 hover:text-white"
              title="Chiudi"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
});
