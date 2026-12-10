import React, { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Flame, Sparkles, X } from 'lucide-react';
import {
  applyDataUpdate,
  applyGroupPatch,
  applyRowPatch,
  applySnapshotMeta,
  unpackFullSnapshotWire,
  unpackOddsmatcherRows,
} from '../shared/snapshotIpc';
import {
  buildAutoScrapeSettingsPatch,
  getEffectiveAutoRefreshSec,
  isAutoScrapeActive,
} from '../shared/autoScrape';
import {
  needsFutureDateScrape,
  resolveScrapeDateWindow,
  type DateRangeValue,
} from '../shared/dateRange';
import { appendIgnoredWatchEvent, evaluateRatingWatch } from '../shared/ratingWatch';
import {
  getEntryDate,
  mergeTrackedBets,
  normalizeTrackedBet,
  parseTrackerImportJson,
  sortTrackedBetsNewestFirst,
  todayIso,
} from '../shared/profitTracker';
import {
  DEFAULT_SETTINGS,
  SOURCE_CATALOG,
  type AppSettings,
  type BetMode,
  type OddsmatcherRow,
  type RatingWatch,
  type RatingWatchEngineStatus,
  type RatingWatchInput,
  type RatingWatchTriggerEvent,
  type SavedMultiplePlan,
  type SavedMultiplePlanInput,
  type ScrapeSnapshot,
  type SourceId,
  type TerminalWorkspace,
  type TrackedBet,
  type TrackedBetStatus,
  type TrackerImportResult,
  type ValueBetRecord,
  type ValueGuideProgressEntry,
  type ValueGuideProgressMap,
  type ValueTrackerImportResult,
  type WelcomeBonusProgressEntry,
  type WelcomeBonusProgressMap,
} from '../shared/types';
import { VALUE_BETTING_GUIDES } from '../shared/valueBettingGuides';
import { findValueBets } from '../shared/valueBettingMatcher';
import {
  computeValueBetRealizedProfit,
  createValueBetRecord,
  mergeValueBets,
  normalizeValueBetRecord,
  parseValueTrackerImportJson,
  sortValueBetsNewestFirst,
  type ValueBetInput,
} from '../shared/valueTracker';
import { WELCOME_BONUS_GUIDES } from '../shared/welcomeBonuses';
import { CalculatorDrawer } from './components/CalculatorDrawer';
import { CalculatorView } from './components/CalculatorView';
import { CommandPalette } from './components/CommandPalette';
import { ConnectionAlert } from './components/ConnectionAlert';
import { DutcherView } from './components/DutcherView';
import {
  createDefaultManualMultioddsState,
  type ManualMultioddsState,
} from './components/ManualMultioddsBuilder';
import { MultioddsView } from './components/MultioddsView';
import { OddsmatcherView } from './components/OddsmatcherView';
import { RatingAlertBanner } from './components/RatingAlertBanner';
import { RatingWatchView } from './components/RatingWatchView';
import { ScrapersView } from './components/ScrapersView';
import { SettingsView } from './components/SettingsView';
import {
  isSharedTab,
  isValueTab,
  Sidebar,
  type DutcherSubTab,
  type MultioddsSubTab,
  type NavTab,
} from './components/Sidebar';
import { TitleBar } from './components/TitleBar';
import { TrackerView } from './components/TrackerView';
import { ValueCalculatorView } from './components/value/ValueCalculatorView';
import { ValueGuidesView } from './components/value/ValueGuidesView';
import { ValueScannerView } from './components/value/ValueScannerView';
import { ValueSimulatorView } from './components/value/ValueSimulatorView';
import { ValueTrackerView } from './components/value/ValueTrackerView';
import { ViewErrorBoundary } from './components/ViewErrorBoundary';
import { WelcomeBonusesView } from './components/WelcomeBonusesView';
import {
  playSurebetChime,
  startPersistentRatingAlarm,
  stopPersistentRatingAlarm,
} from './utils/sound';

const INITIAL_WATCH_STATUS: RatingWatchEngineStatus = {
  activeCount: 0,
  totalCount: 0,
  expiredCount: 0,
  isPolling: false,
  intervalSec: null,
  backoffMultiplier: 1,
  effectiveBookmakerIds: [],
  effectiveExchangeIds: [],
  nextCheckAt: null,
  lastCheckAt: null,
  lastCycleDurationMs: 0,
  rateLimitReasons: [],
};

const INITIAL_SNAPSHOT: ScrapeSnapshot = {
  rows: [],
  dutcherRows: [],
  sources: SOURCE_CATALOG.map((c) => ({
    id: c.id,
    name: c.name,
    shortName: c.shortName,
    kind: c.kind,
    color: c.color,
    enabled: c.enabled,
    state: c.enabled ? 'idle' : 'disabled',
    latencyMs: 0,
    eventsCount: 0,
    marketsCount: 0,
    lastScrapedAt: null,
    lastError: null,
    successCount: 0,
    errorCount: 0,
  })),
  logs: [],
  connection: {
    health: 'idle',
    isSystemOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    failedSourcesCount: 0,
    activeSourcesCount: 0,
    enabledSourcesCount: SOURCE_CATALOG.filter((c) => c.enabled).length,
    exchangesOnlineCount: 0,
    bookmakersOnlineCount: 0,
    lastErrorSummary: null,
  },
  chromiumSession: {
    targetSourceId: null,
    targetSourceName: null,
    state: 'disabled',
    windowVisible: false,
    marketsCount: 0,
    eventsCount: 0,
    latencyMs: 0,
    lastScrapedAt: null,
    statusMessage: null,
    usingFallbackAggregator: false,
  },
  stats: {
    totalRawMarkets: 0,
    linkedEventsCount: 0,
    totalMatchesCount: 0,
    surebetsCount: 0,
    lastCycleDurationMs: 0,
    lastCompletedAt: null,
    isRunning: false,
    autoScrapeEnabled: true,
    nextAutoRefreshAt: null,
  },
};

interface ToastMsg {
  id: string;
  title: string;
  body: string;
  kind: 'info' | 'surebet';
}

const TAB_TITLES: Record<NavTab, string> = {
  oddsmatcher: 'Oddsmatcher Live',
  multiodds: 'Multiodds Pro',
  dutcher: 'Dutcher & Punta-Punta',
  calculator: 'Calcolatore Pro',
  bonuses: 'Bonus Benvenuto',
  watches: 'Radar Rating',
  tracker: 'Profit Tracker',
  vb_scanner: 'Scanner Value +EV',
  vb_calculator: 'Calcolatore +EV',
  vb_simulator: 'Simulatore Varianza',
  vb_tracker: 'Tracker Value',
  vb_guides: 'Guide Value Betting',
  scrapers: 'Motore Scraping',
  settings: 'Impostazioni',
};

const MULTIODDS_SUBTAB_TITLES: Record<MultioddsSubTab, string> = {
  manual: 'Costruttore Manuale — Multiodds Pro',
  saved: 'Multiple Salvate — Multiodds Pro',
  auto: 'Ottimizzatore Automatico — Multiodds Pro',
};

const DUTCHER_SUBTAB_TITLES: Record<DutcherSubTab, string> = {
  auto: 'Scanner Automatico — Dutcher',
  matcher: 'Oddsmatcher Punta-Punta — Dutcher',
};

const TOAST_DURATION_MS = 4500;

interface ToastCardProps {
  toast: ToastMsg;
  onDismiss: (id: string) => void;
}

const ToastCard: React.FC<ToastCardProps> = ({ toast, onDismiss }) => {
  const [paused, setPaused] = useState(false);
  const remainingRef = useRef<number>(TOAST_DURATION_MS);
  const startedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (paused) return;
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => {
      onDismiss(toast.id);
    }, Math.max(150, remainingRef.current));

    return () => {
      window.clearTimeout(timer);
      const elapsed = Date.now() - startedAtRef.current;
      remainingRef.current = Math.max(0, remainingRef.current - elapsed);
    };
  }, [paused, toast.id, onDismiss]);

  return (
    <motion.div
      initial={{ opacity: 0, x: 36, scale: 0.95 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 28, scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 360, damping: 28 }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
          setPaused(false);
        }
      }}
      className={`toast-card pointer-events-auto relative flex w-[340px] max-w-[calc(100vw-2rem)] items-start gap-2.5 overflow-hidden rounded-xl border p-3 shadow-2xl backdrop-blur-xl ${
        toast.kind === 'surebet'
          ? 'border-brand-400/60 bg-[var(--bg-modal-solid)] shadow-glow'
          : 'border-slate-700/80 bg-[var(--bg-modal-solid)]'
      }`}
    >
      <div
        aria-hidden="true"
        className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${
          toast.kind === 'surebet'
            ? 'bg-brand-400/20 text-brand-300'
            : 'bg-accent-500/20 text-accent-300'
        }`}
      >
        {toast.kind === 'surebet' ? (
          <Flame className="h-4 w-4" />
        ) : (
          <Sparkles className="h-4 w-4" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="text-xs font-bold leading-snug text-white">{toast.title}</div>
        <div className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-300">
          {toast.body}
        </div>
      </div>
      <button
        type="button"
        aria-label={`Chiudi notifica: ${toast.title}`}
        onClick={() => onDismiss(toast.id)}
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-slate-400 transition hover:bg-slate-800 hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
      <span
        aria-hidden="true"
        className={`toast-timer-bar pointer-events-none absolute inset-x-0 bottom-0 h-[2px] ${
          toast.kind === 'surebet'
            ? 'bg-gradient-to-r from-brand-300 to-emerald-400'
            : 'bg-gradient-to-r from-brand-400 to-accent-400'
        }`}
      />
    </motion.div>
  );
};

export const App: React.FC = () => {
  const [workspace, setWorkspace] = useState<TerminalWorkspace>('matched');
  const [activeTab, setActiveTab] = useState<NavTab>('oddsmatcher');
  const [multioddsSubTab, setMultioddsSubTab] = useState<MultioddsSubTab>('manual');
  const [dutcherSubTab, setDutcherSubTab] = useState<DutcherSubTab>('auto');
  const lastMatchedTabRef = useRef<NavTab>('oddsmatcher');
  const lastValueTabRef = useRef<NavTab>('vb_scanner');
  const [snapshot, setSnapshot] = useState<ScrapeSnapshot>(INITIAL_SNAPSHOT);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [trackedBets, setTrackedBets] = useState<TrackedBet[]>([]);
  const [valueBets, setValueBets] = useState<ValueBetRecord[]>(() => {
    try {
      const raw = localStorage.getItem('oddspulse_value_bets_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as ValueBetRecord[];
      }
    } catch {
      // Ignore storage fallback error
    }
    return [];
  });
  const [valueGuideProgress, setValueGuideProgress] = useState<ValueGuideProgressMap>(() => {
    try {
      const raw = localStorage.getItem('oddspulse_value_guides_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as ValueGuideProgressMap;
        }
      }
    } catch {
      // Ignore storage fallback error
    }
    return {};
  });
  const [savedMultiples, setSavedMultiples] = useState<SavedMultiplePlan[]>(() => {
    try {
      const raw = localStorage.getItem('oddspulse_saved_multiples_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed as SavedMultiplePlan[];
      }
    } catch {
      // Ignore storage fallback error
    }
    return [];
  });
  const [welcomeBonusProgress, setWelcomeBonusProgress] = useState<WelcomeBonusProgressMap>(() => {
    try {
      const raw = localStorage.getItem('oddspulse_welcome_bonuses_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          return parsed as WelcomeBonusProgressMap;
        }
      }
    } catch {
      // Ignore storage fallback error
    }
    return {};
  });

  const [mode, setMode] = useState<BetMode>('normal');
  const [stake, setStake] = useState<number>(50);
  const [selectedRow, setSelectedRow] = useState<OddsmatcherRow | null>(null);
  const [lockedRowIds, setLockedRowIds] = useState<string[]>([]);
  const [manualMultioddsState, setManualMultioddsState] = useState<ManualMultioddsState>(() =>
    createDefaultManualMultioddsState()
  );
  const [ratingWatches, setRatingWatches] = useState<RatingWatch[]>([]);
  const [watchStatus, setWatchStatus] = useState<RatingWatchEngineStatus>(INITIAL_WATCH_STATUS);
  const [activeWatchAlerts, setActiveWatchAlerts] = useState<RatingWatchTriggerEvent[]>([]);
  const [isAlarmRinging, setIsAlarmRinging] = useState<boolean>(false);
  const [pendingWatchDraft, setPendingWatchDraft] = useState<{
    key: number;
    row: OddsmatcherRow;
    mode?: BetMode;
  } | null>(null);
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [isBrowserOnline, setIsBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [dismissedBannerKey, setDismissedBannerKey] = useState<string | null>(null);
  const [showConnectionBanner, setShowConnectionBanner] = useState<boolean>(false);
  const [isTogglingAutoScrape, setIsTogglingAutoScrape] = useState<boolean>(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState<boolean>(false);

  const lastSurebetAlertRef = useRef<number>(0);
  const dateScrapeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastDateScrapeRef = useRef<{ key: string; at: number } | null>(null);
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  // Sync browser/window document title with active view & subsection for accessibility & OS switcher clarity
  useEffect(() => {
    const viewLabel =
      activeTab === 'multiodds'
        ? MULTIODDS_SUBTAB_TITLES[multioddsSubTab]
        : activeTab === 'dutcher'
        ? DUTCHER_SUBTAB_TITLES[dutcherSubTab]
        : TAB_TITLES[activeTab] ?? 'Terminale';
    document.title = `${viewLabel} — OddsPulse Pro`;
  }, [activeTab, multioddsSubTab, dutcherSubTab]);

  // Apply dominant color theme & animation preference immediately to <html>
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', settings.theme || 'gold');
    document.documentElement.setAttribute(
      'data-animations',
      settings.animationsEnabled ? 'on' : 'off'
    );
  }, [settings.theme, settings.animationsEnabled]);

  // Global keyboard shortcuts: Ctrl+K Command Palette & Alt+1..9 Section Jump (scoped to active workspace)
  useEffect(() => {
    const orderedTabs: NavTab[] =
      workspace === 'value'
        ? [
            'vb_scanner',
            'vb_calculator',
            'vb_simulator',
            'vb_tracker',
            'vb_guides',
            'scrapers',
            'settings',
          ]
        : [
            'oddsmatcher',
            'multiodds',
            'dutcher',
            'calculator',
            'bonuses',
            'watches',
            'tracker',
            'scrapers',
            'settings',
          ];
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        return;
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey && e.key >= '1' && e.key <= '9') {
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;
        e.preventDefault();
        const idx = parseInt(e.key, 10) - 1;
        const nextTab = orderedTabs[idx];
        if (nextTab) {
          setSelectedRow(null);
          if (isValueTab(nextTab)) lastValueTabRef.current = nextTab;
          else if (!isSharedTab(nextTab)) lastMatchedTabRef.current = nextTab;
          setActiveTab(nextTab);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [workspace]);

  const [toastAnnouncement, setToastAnnouncement] = useState<string>('');

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((title: string, body: string, kind: 'info' | 'surebet' = 'info') => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev.slice(-2), { id, title, body, kind }]);
    setToastAnnouncement(`${title}. ${body}`);
  }, []);

  // Monitor live OS/network online & offline events
  useEffect(() => {
    const handleOnline = () => {
      setIsBrowserOnline(true);
      setDismissedBannerKey(null);
      if (isAutoScrapeActive(settingsRef.current)) {
        pushToast('Connessione Ripristinata', 'Avvio aggiornamento automatico delle quote live...');
        void window.oddspulse?.runScrapeNow();
      } else {
        pushToast(
          'Connessione Ripristinata',
          'Rete nuovamente disponibile. Usa Aggiorna Quote o Riavvia per aggiornare.'
        );
      }
    };
    const handleOffline = () => {
      setIsBrowserOnline(false);
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [pushToast]);

  useEffect(() => {
    const api = window.oddspulse;
    if (!api) return;

    api.getSettings().then((s) => {
      setSettings(s);
      setStake(s.defaultStake);
      if (s.activeWorkspace === 'value') {
        setWorkspace('value');
        setActiveTab((prev) => (isValueTab(prev) || isSharedTab(prev) ? prev : 'vb_scanner'));
      }
    }).catch(() => {});

    api.listTrackedBets().then(setTrackedBets).catch(() => {});
    api.listValueBets?.().then(setValueBets).catch(() => {});
    api.getValueGuideProgress?.().then(setValueGuideProgress).catch(() => {});
    api.listSavedMultiples?.().then(setSavedMultiples).catch(() => {});
    api.getWelcomeBonusProgress?.().then(setWelcomeBonusProgress).catch(() => {});
    api.getSnapshot()
      .then((wire) => {
        const snap = wire && 'meta' in wire ? unpackFullSnapshotWire(wire) : wire;
        setSnapshot(snap);
      })
      .catch(() => {});
    api.listWatches?.().then(setRatingWatches).catch(() => {});
    api.getWatchStatus?.().then(setWatchStatus).catch(() => {});

    const notifySurebetIfNew = (
      stats: ScrapeSnapshot['stats'],
      rows: OddsmatcherRow[] | undefined
    ) => {
      if (
        !stats.isRunning &&
        stats.lastCompletedAt &&
        stats.lastCompletedAt !== lastSurebetAlertRef.current
      ) {
        lastSurebetAlertRef.current = stats.lastCompletedAt;
        const topSurebet = rows?.find((r) => r.isSurebet);
        if (topSurebet) {
          if (settingsRef.current.soundEnabled) playSurebetChime();
          pushToast(
            `Surebet ${topSurebet.ratingNormal.toFixed(2)}% rilevata!`,
            `${topSurebet.eventName} (${topSurebet.selectionLabel}) — ${topSurebet.bookmakerName} @${topSurebet.backOdds}`,
            'surebet'
          );
        }
      }
    };

    const unsubScrape = api.onScrapeUpdate((nextSnap) => {
      startTransition(() => {
        setSnapshot(nextSnap);
      });
      notifySurebetIfNew(nextSnap.stats, nextSnap.rows);
    });

    const unsubScrapeMeta = api.onScrapeMetaUpdate?.((meta) => {
      setSnapshot((prev) => applySnapshotMeta(prev, meta));
    });

    const unsubScrapeData = api.onScrapeDataUpdate?.((wire) => {
      const unpackedRows = wire.packedRows ? unpackOddsmatcherRows(wire.packedRows) : undefined;
      const update = {
        meta: wire.meta,
        rows: unpackedRows,
        dutcherRows: wire.dutcherRows,
        backMarketGroups: wire.backMarketGroups,
      };
      startTransition(() => {
        setSnapshot((prev) => applyDataUpdate(prev, update));
      });
      notifySurebetIfNew(update.meta.stats, update.rows);
    });

    const unsubRowPatch = api.onScrapeRowPatch?.((patch) => {
      setSnapshot((prev) => applyRowPatch(prev, patch));
    });

    const unsubGroupPatch = api.onScrapeGroupPatch?.((patch) => {
      setSnapshot((prev) => applyGroupPatch(prev, patch));
    });

    const unsubWatches = api.onWatchesUpdated?.((payload) => {
      setRatingWatches(payload.watches);
      setWatchStatus(payload.status);
    });

    const unsubTriggered = api.onWatchesTriggered?.((events) => {
      if (!Array.isArray(events) || events.length === 0) return;
      setActiveWatchAlerts((prev) => {
        const next = [...prev];
        for (const ev of events) {
          const idx = next.findIndex((x) => x.watchId === ev.watchId);
          if (idx >= 0) next[idx] = ev;
          else next.push(ev);
        }
        return next.slice(-6);
      });
      if (settingsRef.current.soundEnabled) {
        setIsAlarmRinging(true);
        startPersistentRatingAlarm(() => setIsAlarmRinging(false));
      }
    });

    return () => {
      unsubScrape();
      unsubScrapeMeta?.();
      unsubScrapeData?.();
      unsubRowPatch?.();
      unsubGroupPatch?.();
      unsubWatches?.();
      unsubTriggered?.();
      stopPersistentRatingAlarm();
    };
  }, [pushToast]);

  const handleRunScrape = useCallback(() => {
    void window.oddspulse?.runScrapeNow();
  }, []);

  const handleDateRangeFilterChange = useCallback(
    (range: DateRangeValue, opts?: { pendingEnd?: boolean; force?: boolean }) => {
      if (dateScrapeTimerRef.current) {
        clearTimeout(dateScrapeTimerRef.current);
        dateScrapeTimerRef.current = null;
      }

      if (!needsFutureDateScrape(range)) {
        lastDateScrapeRef.current = null;
        void window.oddspulse?.setActiveDateRange?.(null);
        return;
      }

      const dateWindow = resolveScrapeDateWindow(range);
      if (!dateWindow) return;

      const winKey = `${dateWindow.startDate}__${dateWindow.endDate}`;
      const triggerScrape = () => {
        const now = Date.now();
        if (
          !opts?.force &&
          lastDateScrapeRef.current &&
          lastDateScrapeRef.current.key === winKey &&
          now - lastDateScrapeRef.current.at < 8000
        ) {
          return;
        }
        lastDateScrapeRef.current = { key: winKey, at: now };
        void window.oddspulse?.scrapeDateRange?.(dateWindow);
      };

      if (opts?.pendingEnd) {
        dateScrapeTimerRef.current = setTimeout(() => {
          dateScrapeTimerRef.current = null;
          triggerScrape();
        }, 700);
      } else {
        triggerScrape();
      }
    },
    []
  );

  useEffect(() => {
    return () => {
      if (dateScrapeTimerRef.current) {
        clearTimeout(dateScrapeTimerRef.current);
        dateScrapeTimerRef.current = null;
      }
    };
  }, []);

  const handleStopAutoScrape = useCallback(async () => {
    setIsTogglingAutoScrape(true);
    try {
      if (window.oddspulse?.stopAutoScrape) {
        const res = await window.oddspulse.stopAutoScrape();
        setSettings(res.settings);
        setSnapshot((prev) => applySnapshotMeta(prev, res.meta));
      } else {
        setSettings((prev) => ({ ...prev, ...buildAutoScrapeSettingsPatch(prev, false) }));
        setSnapshot((prev) => ({
          ...prev,
          stats: {
            ...prev.stats,
            isRunning: false,
            autoScrapeEnabled: false,
            nextAutoRefreshAt: null,
          },
        }));
      }
      pushToast(
        'Auto-Scraping Fermato',
        'Aggiornamento automatico in pausa. Le quote correnti restano congelate.'
      );
    } finally {
      setIsTogglingAutoScrape(false);
    }
  }, [pushToast]);

  const handleStartAutoScrape = useCallback(async () => {
    setIsTogglingAutoScrape(true);
    try {
      const intervalSec = getEffectiveAutoRefreshSec(settingsRef.current);
      if (window.oddspulse?.startAutoScrape) {
        const res = await window.oddspulse.startAutoScrape();
        setSettings(res.settings);
        setSnapshot((prev) => applySnapshotMeta(prev, res.meta));
      } else {
        setSettings((prev) => ({ ...prev, ...buildAutoScrapeSettingsPatch(prev, true) }));
        setSnapshot((prev) => ({
          ...prev,
          stats: {
            ...prev.stats,
            autoScrapeEnabled: true,
            nextAutoRefreshAt: Date.now() + intervalSec * 1000,
          },
        }));
      }
      pushToast(
        'Auto-Scraping Riavviato',
        `Aggiornamento automatico attivo ogni ${intervalSec}s. Scansione avviata.`
      );
    } finally {
      setIsTogglingAutoScrape(false);
    }
  }, [pushToast]);

  const handleUpdateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({
      ...prev,
      ...patch,
      enabledSources: {
        ...prev.enabledSources,
        ...(patch.enabledSources ?? {}),
      },
    }));
    const updated = await window.oddspulse?.updateSettings(patch);
    if (updated) setSettings(updated);
  }, []);

  const handleSetChromiumBookmaker = useCallback(
    async (sourceId: SourceId | null) => {
      const targetName = sourceId
        ? SOURCE_CATALOG.find((c) => c.id === sourceId)?.name ?? sourceId
        : null;
      if (window.oddspulse?.setChromiumBookmaker) {
        const res = await window.oddspulse.setChromiumBookmaker(sourceId);
        setSettings(res.settings);
        setSnapshot((prev) => applySnapshotMeta(prev, res.meta));
      } else {
        setSettings((prev) => ({ ...prev, chromiumBookmakerId: sourceId }));
        setSnapshot((prev) => ({
          ...prev,
          chromiumSession: {
            ...(prev.chromiumSession ?? {
              windowVisible: false,
              marketsCount: 0,
              eventsCount: 0,
              latencyMs: 0,
              lastScrapedAt: null,
              usingFallbackAggregator: false,
            }),
            targetSourceId: sourceId,
            targetSourceName: targetName,
            state: sourceId ? 'warming' : 'disabled',
            statusMessage: sourceId
              ? `Inizializzazione sessione Chromium per ${targetName}...`
              : null,
          },
        }));
      }
      if (sourceId && targetName) {
        pushToast(
          `Sessione Chromium → ${targetName}`,
          'Finestra browser dedicata riassegnata dinamicamente. Avvia o attendi il ciclo per leggere le quote.'
        );
      } else {
        pushToast(
          'Sessione Chromium Disattivata',
          'Finestra browser chiusa e memoria liberata.'
        );
      }
    },
    [pushToast]
  );

  const handleSetChromiumWindowVisible = useCallback(async (visible: boolean) => {
    if (window.oddspulse?.setChromiumWindowVisible) {
      const meta = await window.oddspulse.setChromiumWindowVisible(visible);
      setSnapshot((prev) => applySnapshotMeta(prev, meta));
    }
  }, []);

  const handleReloadChromiumSession = useCallback(async () => {
    if (window.oddspulse?.reloadChromiumSession) {
      const meta = await window.oddspulse.reloadChromiumSession();
      setSnapshot((prev) => applySnapshotMeta(prev, meta));
    }
  }, []);

  // Optimistic zero-jank sidebar toggle: single React update + background persist (no mid-animation re-render)
  const handleToggleSidebarCompact = useCallback(() => {
    setSettings((prev) => {
      const next = !prev.sidebarCompact;
      void window.oddspulse?.updateSettings({ sidebarCompact: next });
      return { ...prev, sidebarCompact: next };
    });
  }, []);

  const handleToggleOddsmatcherKpis = useCallback(() => {
    setSettings((prev) => {
      const next = !(prev.showOddsmatcherKpis ?? true);
      void window.oddspulse?.updateSettings({ showOddsmatcherKpis: next });
      return { ...prev, showOddsmatcherKpis: next };
    });
  }, []);

  const handleSelectWorkspace = useCallback((ws: TerminalWorkspace) => {
    setSelectedRow(null);
    setWorkspace(ws);
    if (ws === 'value') {
      const target = lastValueTabRef.current || 'vb_scanner';
      setActiveTab(target);
    } else {
      const target = lastMatchedTabRef.current || 'oddsmatcher';
      setActiveTab(target);
    }
    setSettings((prev) => ({ ...prev, activeWorkspace: ws }));
    void window.oddspulse?.updateSettings({ activeWorkspace: ws });
  }, []);

  const handleSelectTab = useCallback((t: NavTab) => {
    setSelectedRow(null);
    if (isValueTab(t)) {
      lastValueTabRef.current = t;
      setWorkspace('value');
      setSettings((prev) => ({ ...prev, activeWorkspace: 'value' }));
      void window.oddspulse?.updateSettings({ activeWorkspace: 'value' });
    } else if (!isSharedTab(t)) {
      lastMatchedTabRef.current = t;
      setWorkspace('matched');
      setSettings((prev) => ({ ...prev, activeWorkspace: 'matched' }));
      void window.oddspulse?.updateSettings({ activeWorkspace: 'matched' });
    }
    setActiveTab(t);
  }, []);

  const handleSelectMultioddsSubTab = useCallback(
    (sub: MultioddsSubTab) => {
      setMultioddsSubTab(sub);
      if (activeTab !== 'multiodds') {
        handleSelectTab('multiodds');
      }
    },
    [activeTab, handleSelectTab]
  );

  const handleSelectDutcherSubTab = useCallback(
    (sub: DutcherSubTab) => {
      setDutcherSubTab(sub);
      if (activeTab !== 'dutcher') {
        handleSelectTab('dutcher');
      }
    },
    [activeTab, handleSelectTab]
  );

  const handleOpenScrapers = useCallback(() => {
    setActiveTab('scrapers');
  }, []);

  const handleToggleSound = useCallback(() => {
    setSettings((prev) => {
      const next = !prev.soundEnabled;
      if (!next) {
        stopPersistentRatingAlarm();
        setIsAlarmRinging(false);
      }
      void window.oddspulse?.updateSettings({ soundEnabled: next });
      return { ...prev, soundEnabled: next };
    });
  }, []);

  const handleSaveBet = useCallback(
    async (bet: Omit<TrackedBet, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => {
      const enriched: Omit<TrackedBet, 'id' | 'createdAt'> & { id?: string; createdAt?: number } = {
        ...bet,
        date: bet.date || todayIso(),
        entryKind: bet.entryKind ?? (bet.type === 'manual' ? 'manual' : 'bet'),
      };
      const updated = await window.oddspulse?.addTrackedBet(enriched);
      if (updated) {
        setTrackedBets(updated);
      } else {
        const now = enriched.createdAt ?? Date.now();
        const created: TrackedBet = {
          ...enriched,
          id: enriched.id ?? `local_${now}_${Math.random().toString(36).slice(2, 6)}`,
          createdAt: now,
          date: getEntryDate({ date: enriched.date, createdAt: now }),
        };
        setTrackedBets((prev) => [created, ...prev].sort(sortTrackedBetsNewestFirst));
      }
      if (enriched.entryKind !== 'manual') {
        pushToast(
          'Operazione Salvata',
          `${bet.eventName} aggiunta al Profit Tracker (${enriched.date}).`
        );
      }
    },
    [pushToast]
  );

  const handleUpdateBet = useCallback(async (id: string, patch: Partial<TrackedBet>) => {
    const updated = await window.oddspulse?.updateTrackedBet?.({ id, patch });
    if (updated) {
      setTrackedBets(updated);
    } else {
      setTrackedBets((prev) =>
        prev
          .map((b) => {
            if (b.id !== id) return b;
            const merged: TrackedBet = { ...b, ...patch, id: b.id, createdAt: b.createdAt };
            return normalizeTrackedBet(merged) ?? merged;
          })
          .sort(sortTrackedBetsNewestFirst)
      );
    }
  }, []);

  const handleUpdateBetStatus = useCallback(
    async (id: string, status: TrackedBetStatus, realizedProfit: number) => {
      const updated = await window.oddspulse?.updateTrackedBetStatus({
        id,
        status,
        realizedProfit,
      });
      if (updated) {
        setTrackedBets(updated);
      } else {
        setTrackedBets((prev) =>
          prev.map((b) => (b.id === id ? { ...b, status, realizedProfit } : b))
        );
      }
    },
    []
  );

  const handleDeleteBet = useCallback(async (id: string) => {
    const updated = await window.oddspulse?.deleteTrackedBet(id);
    if (updated) {
      setTrackedBets(updated);
    } else {
      setTrackedBets((prev) => prev.filter((b) => b.id !== id));
    }
  }, []);

  const handleRestoreBet = useCallback(async (entry: TrackedBet) => {
    const updated = await window.oddspulse?.restoreTrackedBet?.(entry);
    if (updated) {
      setTrackedBets(updated);
    } else {
      setTrackedBets((prev) =>
        prev.some((b) => b.id === entry.id)
          ? prev
          : [entry, ...prev].sort(sortTrackedBetsNewestFirst)
      );
    }
  }, []);

  const handleImportTrackerJson = useCallback(
    async (jsonText: string): Promise<TrackerImportResult> => {
      if (window.oddspulse?.importTrackedBetsJson) {
        const result = await window.oddspulse.importTrackedBetsJson(jsonText);
        setTrackedBets(result.bets);
        return result;
      }
      const { entries, invalid } = parseTrackerImportJson(jsonText);
      let summary: TrackerImportResult = { bets: [], added: 0, skipped: invalid };
      setTrackedBets((prev) => {
        const { merged, added, skipped } = mergeTrackedBets(prev, entries);
        summary = { bets: merged, added, skipped: skipped + invalid };
        return merged;
      });
      return summary;
    },
    []
  );

  const handleSaveMultiplePlan = useCallback(
    async (plan: SavedMultiplePlan | SavedMultiplePlanInput): Promise<SavedMultiplePlan | null> => {
      const isNew = !('id' in plan) || !plan.id;
      const updated = await window.oddspulse?.saveMultiplePlan?.(plan);
      if (updated) {
        setSavedMultiples(updated);
        if (isNew) {
          pushToast(
            'Piano Multipla Salvato',
            `${plan.name} aggiunto a Multiple Salvate (${plan.legs.length} eventi).`
          );
          return updated[0] ?? null;
        }
        const savedId = 'id' in plan ? plan.id : undefined;
        return updated.find((p) => p.id === savedId) ?? updated[0] ?? null;
      }

      // Browser/localStorage fallback when running without Electron IPC
      const now = Date.now();
      const isCompleted =
        plan.legs.some((l) => l.status === 'lost_bookie') ||
        (plan.legs.length > 0 && plan.legs.every((l) => l.status === 'won_bookie'));
      const status = isCompleted ? 'completed' : 'active';
      let resultPlan: SavedMultiplePlan | null = null;

      setSavedMultiples((prev) => {
        const existingId = 'id' in plan ? plan.id : undefined;
        let next: SavedMultiplePlan[];
        if (existingId && prev.some((p) => p.id === existingId)) {
          next = prev.map((p) => {
            if (p.id !== existingId) return p;
            resultPlan = { ...p, ...plan, id: existingId, createdAt: p.createdAt, updatedAt: now, status };
            return resultPlan;
          });
        } else {
          resultPlan = {
            ...plan,
            id: existingId || `multi_${now}_${Math.random().toString(36).slice(2, 6)}`,
            createdAt: now,
            updatedAt: now,
            status,
          };
          next = [resultPlan, ...prev];
        }
        try {
          localStorage.setItem('oddspulse_saved_multiples_v1', JSON.stringify(next));
        } catch {
          // Ignore storage error
        }
        return next;
      });

      if (isNew) {
        pushToast(
          'Piano Multipla Salvato',
          `${plan.name} aggiunto a Multiple Salvate (${plan.legs.length} eventi).`
        );
      }
      return resultPlan;
    },
    [pushToast]
  );

  const handleDeleteSavedMultiple = useCallback(
    async (id: string) => {
      const updated = await window.oddspulse?.deleteSavedMultiple?.(id);
      if (updated) {
        setSavedMultiples(updated);
      } else {
        setSavedMultiples((prev) => {
          const next = prev.filter((p) => p.id !== id);
          try {
            localStorage.setItem('oddspulse_saved_multiples_v1', JSON.stringify(next));
          } catch {
            // Ignore
          }
          return next;
        });
      }
      pushToast('Multipla Eliminata', 'Il piano salvato è stato rimosso.');
    },
    [pushToast]
  );

  const handleSaveWelcomeBonusProgress = useCallback(
    async (entry: WelcomeBonusProgressEntry) => {
      setWelcomeBonusProgress((prev) => {
        const next = { ...prev, [entry.guideId]: entry };
        try {
          localStorage.setItem('oddspulse_welcome_bonuses_v1', JSON.stringify(next));
        } catch {
          // Ignore storage fallback error
        }
        return next;
      });
      const updated = await window.oddspulse?.saveWelcomeBonusProgress?.(entry);
      if (updated) setWelcomeBonusProgress(updated);
    },
    []
  );

  // Value Betting Tracker & Guides handlers (strictly isolated from Matched Betting)
  const handleAddValueBet = useCallback(
    async (input: ValueBetInput) => {
      const updated = await window.oddspulse?.addValueBet?.(input);
      if (updated) {
        setValueBets(updated);
      } else {
        const created = createValueBetRecord(input);
        setValueBets((prev) => {
          const next = [created, ...prev.filter((b) => b.id !== created.id)].sort(
            sortValueBetsNewestFirst
          );
          try {
            localStorage.setItem('oddspulse_value_bets_v1', JSON.stringify(next));
          } catch {
            // Ignore
          }
          return next;
        });
      }
      pushToast(
        'Value Bet Registrata',
        `${input.eventName} (${input.bookmakerName} @${input.odds.toFixed(2)}) salvata nel Tracker Value.`
      );
    },
    [pushToast]
  );

  const handleUpdateValueBet = useCallback(
    async (id: string, patch: Partial<ValueBetRecord>) => {
      const updated = await window.oddspulse?.updateValueBet?.({ id, patch });
      if (updated) {
        setValueBets(updated);
      } else {
        setValueBets((prev) => {
          const next = prev
            .map((b) => {
              if (b.id !== id) return b;
              const merged: ValueBetRecord = { ...b, ...patch, id: b.id, createdAt: b.createdAt };
              if (patch.status !== undefined && patch.realizedProfit === undefined) {
                merged.realizedProfit = computeValueBetRealizedProfit(
                  merged.stake,
                  merged.odds,
                  merged.status
                );
              }
              return normalizeValueBetRecord(merged) ?? merged;
            })
            .sort(sortValueBetsNewestFirst);
          try {
            localStorage.setItem('oddspulse_value_bets_v1', JSON.stringify(next));
          } catch {
            // Ignore
          }
          return next;
        });
      }
    },
    []
  );

  const handleDeleteValueBet = useCallback(async (id: string) => {
    const updated = await window.oddspulse?.deleteValueBet?.(id);
    if (updated) {
      setValueBets(updated);
    } else {
      setValueBets((prev) => {
        const next = prev.filter((b) => b.id !== id);
        try {
          localStorage.setItem('oddspulse_value_bets_v1', JSON.stringify(next));
        } catch {
          // Ignore
        }
        return next;
      });
    }
  }, []);

  const handleRestoreValueBet = useCallback(async (bet: ValueBetRecord) => {
    const updated = await window.oddspulse?.restoreValueBet?.(bet);
    if (updated) {
      setValueBets(updated);
    } else {
      setValueBets((prev) => {
        if (prev.some((b) => b.id === bet.id)) return prev;
        const next = [bet, ...prev].sort(sortValueBetsNewestFirst);
        try {
          localStorage.setItem('oddspulse_value_bets_v1', JSON.stringify(next));
        } catch {
          // Ignore
        }
        return next;
      });
    }
  }, []);

  const handleImportValueBetsJson = useCallback(
    async (jsonText: string): Promise<ValueTrackerImportResult> => {
      if (window.oddspulse?.importValueBetsJson) {
        const result = await window.oddspulse.importValueBetsJson(jsonText);
        setValueBets(result.bets);
        return result;
      }
      const { entries, invalid } = parseValueTrackerImportJson(jsonText);
      let summary: ValueTrackerImportResult = { bets: [], added: 0, skipped: invalid };
      setValueBets((prev) => {
        const { merged, added, skipped } = mergeValueBets(prev, entries);
        summary = { bets: merged, added, skipped: skipped + invalid };
        try {
          localStorage.setItem('oddspulse_value_bets_v1', JSON.stringify(merged));
        } catch {
          // Ignore
        }
        return merged;
      });
      return summary;
    },
    []
  );

  const handleSaveValueGuideProgress = useCallback(
    async (entry: ValueGuideProgressEntry) => {
      setValueGuideProgress((prev) => {
        const next = { ...prev, [entry.guideId]: entry };
        try {
          localStorage.setItem('oddspulse_value_guides_v1', JSON.stringify(next));
        } catch {
          // Ignore
        }
        return next;
      });
      const updated = await window.oddspulse?.saveValueGuideProgress?.(entry);
      if (updated) setValueGuideProgress(updated);
    },
    []
  );

  const handleOpenToolFromBonus = useCallback(
    (target: 'oddsmatcher' | 'multiodds' | 'calculator', opts?: { mode?: BetMode }) => {
      if (opts?.mode) setMode(opts.mode);
      setSelectedRow(null);
      setActiveTab(target);
    },
    []
  );

  const handleToggleLockMulti = useCallback(
    (row: OddsmatcherRow) => {
      setLockedRowIds((prev) => {
        if (prev.includes(row.id)) {
          return prev.filter((id) => id !== row.id);
        }
        // Keep only locks from the same bookmaker (a multipla must be on one bookmaker)
        const existingRows = snapshot.rows.filter((r) => prev.includes(r.id));
        const sameBook = existingRows
          .filter((r) => r.bookmakerId === row.bookmakerId && r.eventKey !== row.eventKey)
          .map((r) => r.id);
        pushToast(
          'Bloccato in Multiodds',
          `${row.eventName} (${row.bookmakerName} @${row.backOdds.toFixed(2)})`
        );
        return [...sameBook, row.id].slice(-4);
      });
    },
    [snapshot.rows, pushToast]
  );

  const handleLockAndGoMultiodds = useCallback(
    (row: OddsmatcherRow) => {
      setLockedRowIds((prev) => {
        const existingRows = snapshot.rows.filter((r) => prev.includes(r.id));
        const sameBook = existingRows
          .filter((r) => r.bookmakerId === row.bookmakerId && r.eventKey !== row.eventKey)
          .map((r) => r.id);
        return [...sameBook, row.id].slice(-4);
      });
      setMultioddsSubTab((prev) => (prev === 'saved' ? 'manual' : prev));
      setActiveTab('multiodds');
      pushToast('Evento inviato a Multiodds', `${row.eventName} bloccato nel generatore multiple.`);
    },
    [snapshot.rows, pushToast]
  );

  const handleCreateWatch = useCallback(
    async (input: RatingWatchInput) => {
      const res = await window.oddspulse?.createWatch?.(input);
      if (res) {
        setRatingWatches(res.watches);
        setWatchStatus(res.status);
      } else {
        const now = Date.now();
        const created: RatingWatch = {
          ...input,
          id: `watch_${now}_${Math.random().toString(36).slice(2, 7)}`,
          createdAt: now,
          updatedAt: now,
          lastCheckedAt: null,
          lastBestMatch: null,
          lastTriggeredAt: null,
          triggerCount: 0,
        };
        setRatingWatches((prev) => [created, ...prev]);
      }
      const leaguesLabel =
        Array.isArray(input.leagues) && input.leagues.length > 0
          ? input.leagues.join(', ')
          : input.league?.trim();
      const label =
        input.eventName.trim() ||
        leaguesLabel ||
        (input.sport ? `Sport: ${input.sport}` : 'Tutti gli eventi');
      pushToast('Radar Rating Attivato', `${label} (${input.targetRating.toFixed(1)}%)`);
    },
    [pushToast]
  );

  const handleUpdateWatch = useCallback(
    async (id: string, patch: Partial<RatingWatch>) => {
      const res = await window.oddspulse?.updateWatch?.({ id, patch });
      if (res) {
        setRatingWatches(res.watches);
        setWatchStatus(res.status);
      } else {
        setRatingWatches((prev) =>
          prev.map((w) => {
            if (w.id !== id) return w;
            const nextWatch: RatingWatch = {
              ...w,
              ...patch,
              ...(patch.enabled === true && !w.enabled ? { lastTriggeredAt: null } : {}),
              updatedAt: Date.now(),
            };
            if (patch.ignoredEvents !== undefined || patch.excludeSurebets !== undefined) {
              nextWatch.lastTriggeredAt = null;
              nextWatch.lastBestMatch = evaluateRatingWatch(nextWatch, snapshot.rows, {
                includeLiveEvents: settings.includeLiveEvents,
              }).bestMatch;
            }
            return nextWatch;
          })
        );
      }
    },
    [settings.includeLiveEvents, snapshot.rows]
  );

  const handleDeleteWatch = useCallback(async (id: string) => {
    const res = await window.oddspulse?.deleteWatch?.(id);
    if (res) {
      setRatingWatches(res.watches);
      setWatchStatus(res.status);
    } else {
      setRatingWatches((prev) => prev.filter((w) => w.id !== id));
    }
  }, []);

  const handleRunWatchNow = useCallback(async () => {
    const res = await window.oddspulse?.runWatchCheckNow?.();
    if (res) {
      setRatingWatches(res.watches);
      setWatchStatus(res.status);
    }
  }, []);

  const handleStartWatchFromRow = useCallback(
    (row: OddsmatcherRow) => {
      setPendingWatchDraft({ key: Date.now(), row, mode });
      setActiveTab('watches');
    },
    [mode]
  );

  const handleSilenceAlarm = useCallback(() => {
    stopPersistentRatingAlarm();
    setIsAlarmRinging(false);
    void window.oddspulse?.ackWatchAlert?.();
  }, []);

  const handleDismissAlert = useCallback((alertId: string) => {
    setActiveWatchAlerts((prev) => {
      const next = prev.filter((a) => a.id !== alertId);
      if (next.length === 0) {
        stopPersistentRatingAlarm();
        setIsAlarmRinging(false);
        void window.oddspulse?.ackWatchAlert?.();
      }
      return next;
    });
  }, []);

  const handleDismissAllAlerts = useCallback(() => {
    setActiveWatchAlerts([]);
    stopPersistentRatingAlarm();
    setIsAlarmRinging(false);
    void window.oddspulse?.ackWatchAlert?.();
  }, []);

  const handleIgnoreAlertEvent = useCallback(
    async (ev: RatingWatchTriggerEvent) => {
      setActiveWatchAlerts((prev) => {
        const next = prev.filter((a) => a.id !== ev.id);
        if (next.length === 0) {
          stopPersistentRatingAlarm();
          setIsAlarmRinging(false);
          void window.oddspulse?.ackWatchAlert?.();
        }
        return next;
      });

      const targetWatch = ratingWatches.find((w) => w.id === ev.watchId);
      if (targetWatch) {
        const nextIgnored = appendIgnoredWatchEvent(targetWatch.ignoredEvents, ev.match);
        await handleUpdateWatch(targetWatch.id, {
          ignoredEvents: nextIgnored,
          enabled: true,
        });
      }

      pushToast(
        'Evento Ignorato — Ricerca Attiva',
        `${ev.match.eventName} escluso; continua il monitoraggio sugli altri eventi.`
      );
    },
    [handleUpdateWatch, pushToast, ratingWatches]
  );

  const handleOpenAlertInCalculator = useCallback(
    (ev: RatingWatchTriggerEvent) => {
      stopPersistentRatingAlarm();
      setIsAlarmRinging(false);
      void window.oddspulse?.ackWatchAlert?.();
      setActiveWatchAlerts((prev) => prev.filter((a) => a.id !== ev.id));

      const liveRow = snapshot.rows.find((r) => r.id === ev.match.rowId);
      const bkMeta = SOURCE_CATALOG.find((s) => s.id === ev.match.bookmakerId);
      const exMeta = SOURCE_CATALOG.find((s) => s.id === ev.match.exchangeId);
      const fallbackRow: OddsmatcherRow = {
        id: ev.match.rowId,
        eventKey: `${ev.match.eventName}_${ev.match.startTime}`,
        sport: 'football',
        league: ev.match.league,
        eventName: ev.match.eventName,
        homeTeam: ev.match.eventName.split(' - ')[0] ?? ev.match.eventName,
        awayTeam: ev.match.eventName.split(' - ')[1] ?? '',
        startTime: ev.match.startTime,
        marketType: ev.match.marketType,
        marketLabel: ev.match.marketLabel,
        selectionKey: ev.match.selectionKey,
        selectionLabel: ev.match.selectionLabel,
        bookmakerId: ev.match.bookmakerId,
        bookmakerName: ev.match.bookmakerName,
        bookmakerColor: bkMeta?.color ?? '#3b82f6',
        bookmakerUrl: bkMeta?.url,
        backOdds: ev.match.backOdds,
        backDelta: 'same',
        exchangeId: ev.match.exchangeId,
        exchangeName: ev.match.exchangeName,
        exchangeColor: exMeta?.color ?? '#ffb80c',
        exchangeUrl: exMeta?.url,
        layOdds: ev.match.layOdds,
        layDelta: 'same',
        liquidity: ev.match.liquidity,
        commission: ev.match.commission,
        ratingNormal: ev.match.rating,
        ratingSnr: ev.match.rating,
        rawRating: ev.match.rating,
        isSurebet: ev.match.rating >= 100,
        updatedAt: ev.match.matchedAt,
      };
      setMode(ev.mode);
      setSelectedRow(liveRow ?? fallbackRow);
    },
    [snapshot.rows]
  );

  const lockedRows = useMemo(() => {
    const set = new Set(lockedRowIds);
    return snapshot.rows.filter((r) => set.has(r.id));
  }, [snapshot.rows, lockedRowIds]);

  // Keep selectedRow synchronized with live odds ticks
  const liveSelectedRow = useMemo(() => {
    if (!selectedRow) return null;
    return snapshot.rows.find((r) => r.id === selectedRow.id) ?? selectedRow;
  }, [selectedRow, snapshot.rows]);

  // Delayed grace timer before surfacing ConnectionAlert banner so transient micro-drops or active scrapes never trigger false alarms
  const suppressedByViewEmptyState =
    (activeTab === 'oddsmatcher' ||
      activeTab === 'multiodds' ||
      activeTab === 'dutcher' ||
      activeTab === 'vb_scanner') &&
    snapshot.rows.length === 0 &&
    (snapshot.backMarketGroups?.length ?? 0) === 0 &&
    !snapshot.stats.isRunning &&
    (!isBrowserOnline || snapshot.connection.health === 'offline');

  const rawBannerKind: 'os_offline' | 'offline' | 'degraded' | null = !isBrowserOnline
    ? 'os_offline'
    : snapshot.stats.isRunning
    ? null
    : snapshot.connection.health === 'offline'
    ? 'offline'
    : snapshot.connection.health === 'degraded' && snapshot.connection.failedSourcesCount >= 2
    ? 'degraded'
    : null;

  const activeBannerKey = rawBannerKind
    ? `${rawBannerKind}:${snapshot.stats.lastCompletedAt ?? 'init'}`
    : null;

  useEffect(() => {
    if (!rawBannerKind || suppressedByViewEmptyState || activeBannerKey === dismissedBannerKey) {
      setShowConnectionBanner(false);
      return;
    }

    const graceMs =
      rawBannerKind === 'os_offline'
        ? 6000
        : rawBannerKind === 'offline'
        ? 10000
        : 15000;

    const timer = setTimeout(() => {
      setShowConnectionBanner(true);
    }, graceMs);

    return () => clearTimeout(timer);
  }, [rawBannerKind, suppressedByViewEmptyState, activeBannerKey, dismissedBannerKey]);

  const autoScrapeActive = isAutoScrapeActive(settings);
  const activeSavedMultiplesCount = useMemo(
    () => savedMultiples.filter((p) => p.status !== 'completed').length,
    [savedMultiples]
  );
  const welcomeBonusesCompleted = useMemo(
    () =>
      WELCOME_BONUS_GUIDES.filter((g) => welcomeBonusProgress[g.id]?.status === 'completed')
        .length,
    [welcomeBonusProgress]
  );
  const valueGuidesCompleted = useMemo(
    () => VALUE_BETTING_GUIDES.filter((g) => valueGuideProgress[g.id]?.completed).length,
    [valueGuideProgress]
  );
  const valueOpportunitiesCount = useMemo(() => {
    if (workspace !== 'value') return 0;
    if ((snapshot.backMarketGroups?.length ?? 0) === 0 && snapshot.rows.length === 0) return 0;
    return findValueBets(
      {
        backMarketGroups: snapshot.backMarketGroups,
        rows: snapshot.rows,
        dutcherRows: snapshot.dutcherRows,
      },
      {
        benchmarkMode: settings.valueDefaultBenchmark || 'sharp_blend',
        devigMethod: settings.valueDefaultDevig || 'shin',
        bankroll: settings.valueBankroll || 1000,
        kellyFraction: settings.valueKellyFraction || 0.25,
        maxStakePct: settings.valueMaxStakePct || 3,
        stealthRounding: settings.valueStealthRounding ?? 5,
        sport: 'ALL',
        market: 'ALL',
        softBookmakers: [],
        minOdds: 1.35,
        maxOdds: 4.5,
        minEvPct: settings.valueMinEvPct ?? 2,
        maxEvPct: settings.valueMaxEvPct ?? 18,
        minBookmakers: settings.valueMinBookmakers || 4,
        minExchangeLiquidity: 15,
        maxExchangeSpreadPct: 4.5,
        excludeSharpAsSoft: true,
        dateRange: { mode: 'all', startDate: null, endDate: null },
        search: '',
      }
    ).stats.totalOpportunities;
  }, [
    workspace,
    snapshot.backMarketGroups,
    snapshot.rows,
    snapshot.dutcherRows,
    settings.valueDefaultBenchmark,
    settings.valueDefaultDevig,
    settings.valueBankroll,
    settings.valueKellyFraction,
    settings.valueMaxStakePct,
    settings.valueStealthRounding,
    settings.valueMinEvPct,
    settings.valueMaxEvPct,
    settings.valueMinBookmakers,
  ]);

  return (
    <div className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-base)] text-slate-100">
      <a href="#main-content" className="visually-hidden skip-link">
        Salta al contenuto principale
      </a>
      {/* Ambient Background Layers (pure radial-gradient, zero GPU blur filter cost) */}
      <div className="bg-cyber-grid pointer-events-none fixed inset-0 z-0 opacity-90" />
      {settings.animationsEnabled && (
        <>
          <div className="ambient-orb-brand pointer-events-none fixed -left-40 -top-40 z-0 h-[640px] w-[640px] rounded-full" />
          <div className="ambient-orb-accent pointer-events-none fixed -bottom-44 -right-40 z-0 h-[680px] w-[680px] rounded-full" />
          <div className="ambient-orb-center pointer-events-none fixed left-1/2 top-1/4 z-0 h-[520px] w-[520px] -translate-x-1/2 rounded-full" />
        </>
      )}

      {/* Custom Frameless Titlebar */}
      <TitleBar
        workspace={workspace}
        valueOpportunitiesCount={valueOpportunitiesCount}
        snapshot={snapshot}
        theme={settings.theme}
        isBrowserOnline={isBrowserOnline}
        refreshIntervalSec={settings.refreshIntervalSec}
        autoScrapeActive={autoScrapeActive}
        isTogglingAutoScrape={isTogglingAutoScrape}
        soundEnabled={settings.soundEnabled}
        onToggleSound={handleToggleSound}
        onRunScrape={handleRunScrape}
        onStopAutoScrape={() => void handleStopAutoScrape()}
        onStartAutoScrape={() => void handleStartAutoScrape()}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
      />

      {/* Main Layout */}
      <div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
        <Sidebar
          workspace={workspace}
          activeTab={activeTab}
          multioddsSubTab={multioddsSubTab}
          dutcherSubTab={dutcherSubTab}
          compact={settings.sidebarCompact}
          onToggleCompact={handleToggleSidebarCompact}
          onSelectWorkspace={handleSelectWorkspace}
          onSelectTab={handleSelectTab}
          onSelectMultioddsSubTab={handleSelectMultioddsSubTab}
          onSelectDutcherSubTab={handleSelectDutcherSubTab}
          snapshot={snapshot}
          trackedBets={trackedBets}
          valueBets={valueBets}
          valueOpportunitiesCount={valueOpportunitiesCount}
          valueGuidesCompleted={valueGuidesCompleted}
          valueGuidesTotal={VALUE_BETTING_GUIDES.length}
          lockedMultiCount={lockedRows.length}
          savedMultiplesCount={savedMultiples.length}
          activeSavedMultiplesCount={activeSavedMultiplesCount}
          activeWatchesCount={watchStatus.activeCount}
          activeAlertsCount={activeWatchAlerts.length}
          welcomeBonusesCompleted={welcomeBonusesCompleted}
          welcomeBonusesTotal={WELCOME_BONUS_GUIDES.length}
        />

        <main
          id="main-content"
          tabIndex={-1}
          className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden p-4 focus:outline-none"
        >
          {/* Global Live Connection Alert Pop-up (closable with X, never shifts page layout) */}
          <AnimatePresence>
            {showConnectionBanner && (
              <ConnectionAlert
                snapshot={snapshot}
                isBrowserOnline={isBrowserOnline}
                variant="banner"
                onRetry={handleRunScrape}
                onOpenScrapers={() => {
                  setShowConnectionBanner(false);
                  setActiveTab('scrapers');
                }}
                onDismiss={() => {
                  setShowConnectionBanner(false);
                  if (activeBannerKey) setDismissedBannerKey(activeBannerKey);
                }}
              />
            )}
          </AnimatePresence>

          <div
            key={activeTab}
            className={`min-h-0 flex-1 w-full ${settings.animationsEnabled ? 'view-enter' : ''}`}
          >
            <ViewErrorBoundary
              resetKey={activeTab}
              onFallbackHome={() =>
                setActiveTab(workspace === 'value' ? 'vb_scanner' : 'oddsmatcher')
              }
            >
              {activeTab === 'oddsmatcher' && (
                <OddsmatcherView
                  snapshot={snapshot}
                  enabledSources={settings.enabledSources}
                  isBrowserOnline={isBrowserOnline}
                  autoScrapeActive={autoScrapeActive}
                  mode={mode}
                  stake={stake}
                  tableDensity={settings.tableDensity}
                  showKpis={settings.showOddsmatcherKpis ?? true}
                  lockedRowIds={lockedRowIds}
                  onChangeMode={setMode}
                  onChangeStake={setStake}
                  onSelectRow={setSelectedRow}
                  onToggleLockMulti={handleToggleLockMulti}
                  onCreateRatingWatch={handleStartWatchFromRow}
                  onToggleKpis={handleToggleOddsmatcherKpis}
                  onDateRangeFilterChange={handleDateRangeFilterChange}
                  onRetryScrape={handleRunScrape}
                  onRestartAutoScrape={() => void handleStartAutoScrape()}
                  onOpenScrapers={handleOpenScrapers}
                />
              )}

              {activeTab === 'multiodds' && (
                <MultioddsView
                  snapshot={snapshot}
                  activeSubTab={multioddsSubTab}
                  onChangeSubTab={setMultioddsSubTab}
                  enabledSources={settings.enabledSources}
                  isBrowserOnline={isBrowserOnline}
                  autoScrapeActive={autoScrapeActive}
                  lockedRows={lockedRows}
                  savedMultiples={savedMultiples}
                  soundEnabled={settings.soundEnabled}
                  manualState={manualMultioddsState}
                  onChangeManualState={setManualMultioddsState}
                  onUnlockRow={(id) => setLockedRowIds((prev) => prev.filter((x) => x !== id))}
                  onClearLocks={() => setLockedRowIds([])}
                  onSaveTrackedBet={(bet) => void handleSaveBet(bet)}
                  onSaveMultiplePlan={handleSaveMultiplePlan}
                  onDeleteSavedMultiple={(id) => void handleDeleteSavedMultiple(id)}
                  onDateRangeFilterChange={handleDateRangeFilterChange}
                  onRetryScrape={handleRunScrape}
                  onRestartAutoScrape={() => void handleStartAutoScrape()}
                  onOpenScrapers={() => setActiveTab('scrapers')}
                />
              )}

              {activeTab === 'dutcher' && (
                <DutcherView
                  snapshot={snapshot}
                  activeSubTab={dutcherSubTab}
                  onChangeSubTab={setDutcherSubTab}
                  enabledSources={settings.enabledSources}
                  isBrowserOnline={isBrowserOnline}
                  autoScrapeActive={autoScrapeActive}
                  soundEnabled={settings.soundEnabled}
                  defaultStake={settings.defaultStake}
                  tableDensity={settings.tableDensity}
                  defaultShowKpis={settings.showOddsmatcherKpis ?? true}
                  onSaveTrackedBet={(bet) => void handleSaveBet(bet)}
                  onDateRangeFilterChange={handleDateRangeFilterChange}
                  onRetryScrape={handleRunScrape}
                  onRestartAutoScrape={() => void handleStartAutoScrape()}
                  onOpenScrapers={() => setActiveTab('scrapers')}
                />
              )}

              {activeTab === 'calculator' && (
                <CalculatorView
                  defaultStake={settings.defaultStake}
                  defaultCommission={settings.betfairCommission}
                  soundEnabled={settings.soundEnabled}
                  snapshot={snapshot}
                  onSaveTrackedBet={(bet) => void handleSaveBet(bet)}
                />
              )}

              {activeTab === 'bonuses' && (
                <WelcomeBonusesView
                  progressMap={welcomeBonusProgress}
                  soundEnabled={settings.soundEnabled}
                  defaultExchangeCommission={settings.betfairCommission}
                  onSaveProgress={(entry) => void handleSaveWelcomeBonusProgress(entry)}
                  onOpenTool={handleOpenToolFromBonus}
                  onNotify={(title, body) => pushToast(title, body, 'info')}
                />
              )}

              {activeTab === 'watches' && (
                <RatingWatchView
                  snapshot={snapshot}
                  watches={ratingWatches}
                  status={watchStatus}
                  settings={settings}
                  soundEnabled={settings.soundEnabled}
                  draftSeed={pendingWatchDraft}
                  onCreateWatch={handleCreateWatch}
                  onUpdateWatch={handleUpdateWatch}
                  onDeleteWatch={handleDeleteWatch}
                  onRunNow={handleRunWatchNow}
                  onDateRangeFilterChange={handleDateRangeFilterChange}
                  onEnableSound={() => void handleUpdateSettings({ soundEnabled: true })}
                  onOpenCalculator={(row, watchMode) => {
                    if (watchMode) setMode(watchMode);
                    setSelectedRow(row);
                  }}
                  onConsumeDraftSeed={() => setPendingWatchDraft(null)}
                />
              )}

              {activeTab === 'scrapers' && (
                <ScrapersView
                  snapshot={snapshot}
                  settings={settings}
                  autoScrapeActive={autoScrapeActive}
                  isTogglingAutoScrape={isTogglingAutoScrape}
                  onUpdateSettings={(p) => void handleUpdateSettings(p)}
                  onRunScrape={handleRunScrape}
                  onStopAutoScrape={() => void handleStopAutoScrape()}
                  onStartAutoScrape={() => void handleStartAutoScrape()}
                  onSetChromiumBookmaker={(id) => void handleSetChromiumBookmaker(id)}
                  onSetChromiumWindowVisible={(v) => void handleSetChromiumWindowVisible(v)}
                  onReloadChromiumSession={() => void handleReloadChromiumSession()}
                />
              )}

              {activeTab === 'tracker' && (
                <TrackerView
                  bets={trackedBets}
                  theme={settings.theme}
                  onAddManual={handleSaveBet}
                  onUpdateEntry={handleUpdateBet}
                  onUpdateStatus={handleUpdateBetStatus}
                  onDelete={handleDeleteBet}
                  onRestore={handleRestoreBet}
                  onImportJson={handleImportTrackerJson}
                />
              )}

              {activeTab === 'vb_scanner' && (
                <ValueScannerView
                  snapshot={snapshot}
                  settings={settings}
                  isBrowserOnline={isBrowserOnline}
                  autoScrapeActive={autoScrapeActive}
                  tableDensity={settings.tableDensity}
                  onUpdateSettings={(p) => void handleUpdateSettings(p)}
                  onSaveValueBet={handleAddValueBet}
                  onDateRangeFilterChange={handleDateRangeFilterChange}
                  onRetryScrape={handleRunScrape}
                  onRestartAutoScrape={() => void handleStartAutoScrape()}
                  onOpenScrapers={handleOpenScrapers}
                  onOpenGuides={() => handleSelectTab('vb_guides')}
                />
              )}

              {activeTab === 'vb_calculator' && (
                <ValueCalculatorView
                  settings={settings}
                  valueBets={valueBets}
                  soundEnabled={settings.soundEnabled}
                />
              )}

              {activeTab === 'vb_simulator' && <ValueSimulatorView settings={settings} />}

              {activeTab === 'vb_tracker' && (
                <ValueTrackerView
                  bets={valueBets}
                  settings={settings}
                  onUpdateSettings={(p) => void handleUpdateSettings(p)}
                  onAddBet={handleAddValueBet}
                  onUpdateBet={handleUpdateValueBet}
                  onDeleteBet={handleDeleteValueBet}
                  onRestoreBet={handleRestoreValueBet}
                  onImportJson={handleImportValueBetsJson}
                  onNotify={(title, body) => pushToast(title, body, 'info')}
                />
              )}

              {activeTab === 'vb_guides' && (
                <ValueGuidesView
                  progressMap={valueGuideProgress}
                  onSaveProgress={(entry) => void handleSaveValueGuideProgress(entry)}
                  onOpenTool={(target) => handleSelectTab(target)}
                />
              )}

              {activeTab === 'settings' && (
                <SettingsView
                  settings={settings}
                  onUpdateSettings={(p) => void handleUpdateSettings(p)}
                  onNotify={(title, body) => pushToast(title, body, 'info')}
                />
              )}
            </ViewErrorBoundary>
          </div>
        </main>
      </div>

      {/* Interactive Punta-Banca Calculator Slide-Over */}
      <CalculatorDrawer
        row={liveSelectedRow}
        initialMode={mode}
        initialStake={stake}
        drawerWidth={settings.drawerWidth}
        soundEnabled={settings.soundEnabled}
        snapshotRows={snapshot.rows}
        chromiumSession={snapshot.chromiumSession}
        onActivateChromiumForBookmaker={(id) => void handleSetChromiumBookmaker(id)}
        onClose={() => setSelectedRow(null)}
        onSaveBet={(bet) => void handleSaveBet(bet)}
        onLockToMultiodds={handleLockAndGoMultiodds}
        onCreateRatingWatch={handleStartWatchFromRow}
      />

      {/* Persistent Bottom-Right Rating Watch Alert Stack */}
      <RatingAlertBanner
        alerts={activeWatchAlerts}
        isAlarmRinging={isAlarmRinging}
        onSilence={handleSilenceAlarm}
        onDismiss={handleDismissAlert}
        onDismissAll={handleDismissAllAlerts}
        onOpenCalculator={handleOpenAlertInCalculator}
        onIgnoreEvent={(ev) => void handleIgnoreAlertEvent(ev)}
      />

      {/* Global Command Palette (Ctrl+K) */}
      <CommandPalette
        open={commandPaletteOpen}
        workspace={workspace}
        snapshot={snapshot}
        activeTab={activeTab}
        multioddsSubTab={multioddsSubTab}
        dutcherSubTab={dutcherSubTab}
        theme={settings.theme}
        soundEnabled={settings.soundEnabled}
        sidebarCompact={settings.sidebarCompact}
        autoScrapeActive={autoScrapeActive}
        onClose={() => setCommandPaletteOpen(false)}
        onSelectWorkspace={handleSelectWorkspace}
        onSelectTab={handleSelectTab}
        onSelectMultioddsSubTab={handleSelectMultioddsSubTab}
        onSelectDutcherSubTab={handleSelectDutcherSubTab}
        onSelectRow={(row) => setSelectedRow(row)}
        onRunScrape={handleRunScrape}
        onToggleAutoScrape={() =>
          void (autoScrapeActive ? handleStopAutoScrape() : handleStartAutoScrape())
        }
        onToggleSound={handleToggleSound}
        onToggleSidebar={handleToggleSidebarCompact}
        onSelectTheme={(nextTheme) => {
          void handleUpdateSettings({ theme: nextTheme });
          pushToast('Tema Aggiornato', 'Nuova palette colori applicata istantaneamente.');
        }}
      />

      {/* Animated Toast Notifications (pauses auto-dismiss on hover or keyboard focus) */}
      <div
        role="region"
        aria-label="Notifiche"
        className="pointer-events-none fixed right-5 top-14 z-50 flex flex-col gap-2"
      >
        <div role="status" aria-live="polite" aria-atomic="true" className="visually-hidden">
          {toastAnnouncement}
        </div>
        <AnimatePresence>
          {toasts.map((t) => (
            <ToastCard key={t.id} toast={t} onDismiss={dismissToast} />
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
};

export default App;
