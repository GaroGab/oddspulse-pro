import { app, BrowserWindow, ipcMain, net, Notification, screen, shell } from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import { buildAutoScrapeSettingsPatch, isAutoScrapeActive } from '../src/shared/autoScrape';
import {
  computeAdaptiveWatchPlan,
  evaluateRatingWatch,
  sanitizeIgnoredWatchEvents,
} from '../src/shared/ratingWatch';
import {
  extractSnapshotMeta,
  packFullSnapshotWire,
  packOddsmatcherRows,
  type PackedScrapeDataWire,
  type ScraperUpdateHint,
  type ScrapeSnapshotMeta,
} from '../src/shared/snapshotIpc';
import {
  DEFAULT_SETTINGS,
  THEME_CATALOG,
  type AppSettings,
  type DateRangeValue,
  type DisplayInfo,
  type OddsmatcherRow,
  type RatingWatch,
  type RatingWatchEngineStatus,
  type RatingWatchInput,
  type RatingWatchTriggerEvent,
  type SavedMultiplePlan,
  type SavedMultiplePlanInput,
  type ScrapeDateWindow,
  type ScrapeSnapshot,
  type SourceId,
  type TrackedBet,
  type ValueBetRecord,
  type ValueGuideProgressEntry,
  type ValueGuideProgressMap,
  type VerifyPuntaPuntaRequest,
  type VerifyRowQuotesRequest,
  type WelcomeBonusProgressEntry,
  type WelcomeBonusProgressMap,
} from '../src/shared/types';
import {
  normalizeTrackedBet,
  sortTrackedBetsNewestFirst,
} from '../src/shared/profitTracker';
import {
  computeValueBetRealizedProfit,
  normalizeValueBetRecord,
  sortValueBetsNewestFirst,
  type ValueBetInput,
} from '../src/shared/valueTracker';
import { ScraperEngine } from './scrapers/scraperEngine';
import {
  createTrackedBetRecord,
  importTrackerJsonIntoList,
  loadTrackedBetsSafe,
  saveTrackedBetsAtomic,
} from './trackerStore';
import {
  createValueBetRecordSafe,
  importValueTrackerJsonIntoList,
  loadValueBetsSafe,
  saveValueBetsAtomic,
} from './valueTrackerStore';

let mainWindow: BrowserWindow | null = null;
let scraperEngine: ScraperEngine;
let refreshTimer: NodeJS.Timeout | null = null;
let bootScrapeTimer: NodeJS.Timeout | null = null;
let watchTimer: NodeJS.Timeout | null = null;
let metaFlushTimer: NodeJS.Timeout | null = null;
let pendingMetaUpdate: ScrapeSnapshotMeta | null = null;
let lastSentMetaStateKey = '';
let watchesWriteQueue: Promise<void> = Promise.resolve();
let currentSettings: AppSettings = { ...DEFAULT_SETTINGS };
let trackedBets: TrackedBet[] = [];
let valueBets: ValueBetRecord[] = [];
let savedMultiples: SavedMultiplePlan[] = [];
let ratingWatches: RatingWatch[] = [];
let welcomeBonusProgress: WelcomeBonusProgressMap = {};
let valueGuideProgress: ValueGuideProgressMap = {};
let watchBackoffMultiplier = 1;
let lastEvaluatedFullCycleAt: number | null = null;
let watchStatus: RatingWatchEngineStatus = {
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

function getStorePath(filename: string): string {
  const dir = app.getPath('userData');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return path.join(dir, filename);
}

function loadSettings(): AppSettings {
  try {
    const filePath = getStorePath('oddspulse-settings.json');
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8')) as Partial<AppSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        enabledSources: {
          ...DEFAULT_SETTINGS.enabledSources,
          ...(parsed.enabledSources ?? {}),
        },
      };
    }
  } catch {
    // Fallback to defaults
  }
  return { ...DEFAULT_SETTINGS };
}

function saveSettings(settings: AppSettings): void {
  try {
    const filePath = getStorePath('oddspulse-settings.json');
    fs.writeFileSync(filePath, JSON.stringify(settings, null, 2), 'utf-8');
  } catch {
    // Ignore disk write error
  }
}

function loadTrackedBets(): TrackedBet[] {
  return loadTrackedBetsSafe(getStorePath('oddspulse-tracker.json'));
}

function saveTrackedBets(bets: TrackedBet[]): void {
  try {
    saveTrackedBetsAtomic(getStorePath('oddspulse-tracker.json'), bets);
  } catch (error) {
    console.error('[TrackerStore] Salvataggio fallito:', error);
  }
}

function loadSavedMultiples(): SavedMultiplePlan[] {
  try {
    const filePath = getStorePath('oddspulse-saved-multiples.json');
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (Array.isArray(parsed)) return parsed as SavedMultiplePlan[];
    }
  } catch {
    // Fallback to empty
  }
  return [];
}

function saveSavedMultiples(plans: SavedMultiplePlan[]): void {
  try {
    const filePath = getStorePath('oddspulse-saved-multiples.json');
    fs.writeFileSync(filePath, JSON.stringify(plans, null, 2), 'utf-8');
  } catch {
    // Ignore
  }
}

function loadRatingWatches(): RatingWatch[] {
  try {
    const filePath = getStorePath('oddspulse-watches.json');
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (Array.isArray(parsed)) return parsed as RatingWatch[];
    }
  } catch {
    // Fallback to empty
  }
  return [];
}

function saveRatingWatches(watches: RatingWatch[]): void {
  const filePath = getStorePath('oddspulse-watches.json');
  const payload = JSON.stringify(watches, null, 2);
  watchesWriteQueue = watchesWriteQueue
    .then(() => fs.promises.writeFile(filePath, payload, 'utf-8'))
    .catch(() => {
      // Ignore disk write error
    });
}

function loadWelcomeBonusProgress(): WelcomeBonusProgressMap {
  try {
    const filePath = getStorePath('oddspulse-welcome-bonuses.json');
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as WelcomeBonusProgressMap;
      }
    }
  } catch {
    // Fallback to empty map
  }
  return {};
}

function saveWelcomeBonusProgress(progress: WelcomeBonusProgressMap): void {
  try {
    const filePath = getStorePath('oddspulse-welcome-bonuses.json');
    fs.writeFileSync(filePath, JSON.stringify(progress, null, 2), 'utf-8');
  } catch {
    // Ignore
  }
}

function loadValueBets(): ValueBetRecord[] {
  return loadValueBetsSafe(getStorePath('oddspulse-value-bets.json'));
}

function saveValueBets(bets: ValueBetRecord[]): void {
  try {
    saveValueBetsAtomic(getStorePath('oddspulse-value-bets.json'), bets);
  } catch (error) {
    console.error('[ValueTrackerStore] Salvataggio fallito:', error);
  }
}

function loadValueGuideProgress(): ValueGuideProgressMap {
  try {
    const filePath = getStorePath('oddspulse-value-guides.json');
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as ValueGuideProgressMap;
      }
    }
  } catch {
    // Fallback to empty map
  }
  return {};
}

function saveValueGuideProgress(progress: ValueGuideProgressMap): void {
  try {
    const filePath = getStorePath('oddspulse-value-guides.json');
    fs.writeFileSync(filePath, JSON.stringify(progress, null, 2), 'utf-8');
  } catch {
    // Ignore
  }
}

function broadcastWatches() {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('watches:updated', {
      watches: ratingWatches,
      status: watchStatus,
    });
  }
}

function fireOsWatchNotifications(events: RatingWatchTriggerEvent[]) {
  try {
    if (!Notification.isSupported()) return;
    for (const ev of events.slice(0, 3)) {
      const notif = new Notification({
        title: `Radar Rating ${ev.match.rating.toFixed(2)}% (target ${ev.targetRating}%)`,
        body: `${ev.match.eventName} · ${ev.match.selectionLabel}\n${ev.match.bookmakerName} @${ev.match.backOdds.toFixed(2)} vs ${ev.match.exchangeName} @${ev.match.layOdds.toFixed(2)} (Liq €${ev.match.liquidity.toFixed(0)})`,
        silent: true, // Renderer handles persistent alarm sound cleanly
      });
      notif.on('click', () => {
        if (mainWindow && !mainWindow.isDestroyed()) {
          if (mainWindow.isMinimized()) mainWindow.restore();
          mainWindow.focus();
        }
      });
      notif.show();
    }
  } catch {
    // Ignore OS notification errors
  }
}

function evaluateWatchesAgainstRows(rows: OddsmatcherRow[], isFullCycle: boolean): void {
  if (ratingWatches.length === 0) {
    const plan = computeAdaptiveWatchPlan(ratingWatches, currentSettings);
    watchStatus = {
      ...watchStatus,
      activeCount: plan.activeWatches.length,
      totalCount: 0,
      expiredCount: plan.expiredWatchIds.length,
      intervalSec: null,
      effectiveBookmakerIds: [],
      effectiveExchangeIds: [],
      rateLimitReasons: [],
      nextCheckAt: null,
    };
    broadcastWatches();
    return;
  }

  const nowMs = Date.now();
  const triggered: RatingWatchTriggerEvent[] = [];
  let changed = false;
  let disabledByStateChange = false;

  ratingWatches = ratingWatches.map((w) => {
    if (!w.enabled && !isFullCycle) return w;

    const evalRes = evaluateRatingWatch(w, rows, {
      nowMs,
      includeLiveEvents: currentSettings.includeLiveEvents,
    });

    if (evalRes.isExpired && w.enabled) {
      changed = true;
      disabledByStateChange = true;
      return {
        ...w,
        enabled: false,
        updatedAt: nowMs,
        lastCheckedAt: nowMs,
        lastBestMatch: null,
      };
    }

    const nextWatch: RatingWatch = {
      ...w,
      lastCheckedAt: nowMs,
      lastBestMatch: evalRes.bestMatch,
    };
    changed = true;

    if (evalRes.shouldTrigger && evalRes.bestMatch) {
      nextWatch.lastTriggeredAt = nowMs;
      nextWatch.triggerCount = (w.triggerCount || 0) + 1;
      if (w.autoPauseOnTrigger) {
        nextWatch.enabled = false;
        nextWatch.updatedAt = nowMs;
        disabledByStateChange = true;
      }
      const watchLeaguesLabel =
        Array.isArray(w.leagues) && w.leagues.length > 0
          ? w.leagues.join(', ')
          : w.league;
      triggered.push({
        id: `trig_${nowMs}_${Math.random().toString(36).slice(2, 6)}`,
        watchId: w.id,
        watchEventName: w.eventName || watchLeaguesLabel || evalRes.bestMatch.eventName,
        targetRating: w.targetRating,
        mode: w.mode,
        match: evalRes.bestMatch,
        triggeredAt: nowMs,
      });
    }

    return nextWatch;
  });

  if (changed) {
    saveRatingWatches(ratingWatches);
  }

  if (triggered.length > 0) {
    fireOsWatchNotifications(triggered);
    if (mainWindow && !mainWindow.isDestroyed()) {
      try {
        mainWindow.flashFrame(true);
      } catch {
        // Ignore frame flash errors
      }
      mainWindow.webContents.send('watches:triggered', triggered);
    }
  }

  if (disabledByStateChange) {
    scheduleWatchPolling();
  } else {
    const plan = computeAdaptiveWatchPlan(ratingWatches, currentSettings, nowMs);
    watchStatus = {
      ...watchStatus,
      activeCount: plan.activeWatches.length,
      totalCount: ratingWatches.length,
      expiredCount: plan.expiredWatchIds.length,
      effectiveBookmakerIds: plan.bookmakerIds,
      effectiveExchangeIds: plan.exchangeIds,
      rateLimitReasons: plan.rateLimitReasons,
    };
    broadcastWatches();
  }
}

async function runTargetedWatchCycleAndEvaluate(): Promise<void> {
  if (!scraperEngine) return;
  const plan = computeAdaptiveWatchPlan(ratingWatches, currentSettings);
  if (plan.activeWatches.length === 0 || !plan.intervalSec) {
    watchStatus = {
      ...watchStatus,
      isPolling: false,
      activeCount: 0,
      totalCount: ratingWatches.length,
      expiredCount: plan.expiredWatchIds.length,
      intervalSec: null,
      nextCheckAt: null,
    };
    broadcastWatches();
    return;
  }

  watchStatus = { ...watchStatus, isPolling: true };
  broadcastWatches();

  try {
    const res = await scraperEngine.runTargetedWatchCycle(currentSettings, {
      bookmakerIds: plan.bookmakerIds,
      exchangeIds: plan.exchangeIds,
      sports: plan.sports,
      dateWindow: plan.dateWindow,
      eventHints: plan.eventHints,
    });

    if (!res.skipped) {
      watchBackoffMultiplier = res.hadRateLimit
        ? Math.min(3, Math.round(watchBackoffMultiplier * 1.5 * 10) / 10)
        : 1;
      watchStatus = {
        ...watchStatus,
        lastCheckAt: Date.now(),
        lastCycleDurationMs: res.durationMs,
        backoffMultiplier: watchBackoffMultiplier,
      };
      evaluateWatchesAgainstRows(res.allRows, false);
    }
  } finally {
    watchStatus = { ...watchStatus, isPolling: false };
    scheduleWatchPolling();
  }
}

function scheduleWatchPolling(): void {
  if (watchTimer) {
    clearTimeout(watchTimer);
    watchTimer = null;
  }

  const nowMs = Date.now();
  const plan = computeAdaptiveWatchPlan(ratingWatches, currentSettings, nowMs);

  // Auto-disable expired enabled watches cleanly if any are still marked enabled
  if (plan.expiredWatchIds.length > 0) {
    const expSet = new Set(plan.expiredWatchIds);
    let updatedExpired = false;
    ratingWatches = ratingWatches.map((w) => {
      if (w.enabled && expSet.has(w.id)) {
        updatedExpired = true;
        return { ...w, enabled: false, updatedAt: nowMs, lastBestMatch: null };
      }
      return w;
    });
    if (updatedExpired) saveRatingWatches(ratingWatches);
  }

  if (plan.activeWatches.length === 0 || !plan.intervalSec) {
    watchBackoffMultiplier = 1;
    watchStatus = {
      ...watchStatus,
      activeCount: 0,
      totalCount: ratingWatches.length,
      expiredCount: plan.expiredWatchIds.length,
      intervalSec: null,
      backoffMultiplier: 1,
      effectiveBookmakerIds: [],
      effectiveExchangeIds: [],
      nextCheckAt: null,
      rateLimitReasons: [],
    };
    broadcastWatches();
    return;
  }

  const delaySec = Math.min(90, Math.max(8, Math.round(plan.intervalSec * watchBackoffMultiplier)));
  watchStatus = {
    ...watchStatus,
    activeCount: plan.activeWatches.length,
    totalCount: ratingWatches.length,
    expiredCount: plan.expiredWatchIds.length,
    intervalSec: delaySec,
    backoffMultiplier: watchBackoffMultiplier,
    effectiveBookmakerIds: plan.bookmakerIds,
    effectiveExchangeIds: plan.exchangeIds,
    rateLimitReasons: plan.rateLimitReasons,
    nextCheckAt: nowMs + delaySec * 1000,
  };
  broadcastWatches();

  watchTimer = setTimeout(() => {
    void runTargetedWatchCycleAndEvaluate();
  }, delaySec * 1000);
}

function clearRefreshTimer(emitUpdate = false): void {
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
  if (bootScrapeTimer) {
    clearTimeout(bootScrapeTimer);
    bootScrapeTimer = null;
  }
  scraperEngine?.setAutoRefreshMeta(
    {
      autoScrapeEnabled: isAutoScrapeActive(currentSettings),
      nextAutoRefreshAt: null,
    },
    emitUpdate
  );
}

function setupRefreshTimer(emitUpdate = true): void {
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
  const active = isAutoScrapeActive(currentSettings);
  if (!active) {
    scraperEngine?.setAutoRefreshMeta(
      { autoScrapeEnabled: false, nextAutoRefreshAt: null },
      emitUpdate
    );
    return;
  }
  if (scraperEngine?.getIsRunning()) {
    scraperEngine.setAutoRefreshMeta(
      { autoScrapeEnabled: true, nextAutoRefreshAt: null },
      emitUpdate
    );
    return;
  }
  const delayMs = currentSettings.refreshIntervalSec * 1000;
  const nextAt = Date.now() + delayMs;
  scraperEngine?.setAutoRefreshMeta(
    { autoScrapeEnabled: true, nextAutoRefreshAt: nextAt },
    emitUpdate
  );
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    void runFullCycleAndReschedule();
  }, delayMs);
}

async function runFullCycleAndReschedule(): Promise<ScrapeSnapshot> {
  if (refreshTimer) {
    clearTimeout(refreshTimer);
    refreshTimer = null;
  }
  if (bootScrapeTimer) {
    clearTimeout(bootScrapeTimer);
    bootScrapeTimer = null;
  }
  scraperEngine.setAutoRefreshMeta(
    { autoScrapeEnabled: isAutoScrapeActive(currentSettings), nextAutoRefreshAt: null },
    false
  );
  try {
    return await scraperEngine.runCycle(currentSettings);
  } finally {
    setupRefreshTimer(true);
  }
}

function clearPendingMetaUpdate(): void {
  if (metaFlushTimer) {
    clearTimeout(metaFlushTimer);
    metaFlushTimer = null;
  }
  pendingMetaUpdate = null;
}

function flushMetaUpdate(): void {
  if (metaFlushTimer) {
    clearTimeout(metaFlushTimer);
    metaFlushTimer = null;
  }
  const meta = pendingMetaUpdate;
  pendingMetaUpdate = null;
  if (meta && mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('scraper:meta-update', meta);
  }
}

function buildMetaStateKey(meta: ScrapeSnapshotMeta): string {
  return `${meta.stats.isRunning}|${Boolean(meta.stats.isDateRangeScraping)}|${Boolean(
    meta.stats.autoScrapeEnabled
  )}|${meta.stats.nextAutoRefreshAt ?? ''}|${meta.chromiumSession?.targetSourceId ?? ''}|${
    meta.chromiumSession?.state ?? ''
  }|${Boolean(meta.chromiumSession?.windowVisible)}`;
}

function broadcastSnapshot(snapshot: ScrapeSnapshot, hint?: ScraperUpdateHint) {
  if (!mainWindow || mainWindow.isDestroyed()) return;

  if (hint?.kind === 'meta') {
    const meta = extractSnapshotMeta(snapshot);
    const stateKey = buildMetaStateKey(meta);
    pendingMetaUpdate = meta;
    // Flush immediately on lifecycle transitions (start/stop/timer) or idle;
    // coalesce rapid per-source progress bursts during active scraping (120ms).
    if (
      stateKey !== lastSentMetaStateKey ||
      (!meta.stats.isRunning && !meta.stats.isDateRangeScraping)
    ) {
      lastSentMetaStateKey = stateKey;
      flushMetaUpdate();
    } else if (!metaFlushTimer) {
      metaFlushTimer = setTimeout(flushMetaUpdate, 120);
    }
    return;
  }

  if (hint?.kind === 'row-patch' && hint.rowPatch) {
    mainWindow.webContents.send('scraper:row-patch', hint.rowPatch);
    return;
  }

  if (hint?.kind === 'group-patch' && hint.groupPatch) {
    mainWindow.webContents.send('scraper:group-patch', hint.groupPatch);
    return;
  }

  // Full or rows-only data update supersedes any queued meta update
  clearPendingMetaUpdate();
  const meta = extractSnapshotMeta(snapshot);
  lastSentMetaStateKey = buildMetaStateKey(meta);

  if (hint?.kind === 'rows') {
    const wire: PackedScrapeDataWire = {
      meta,
      packedRows: packOddsmatcherRows(snapshot.rows),
    };
    mainWindow.webContents.send('scraper:data-update', wire);
    return;
  }

  const wire = packFullSnapshotWire(snapshot);
  mainWindow.webContents.send('scraper:data-update', wire);
}

function getDisplayInfo(): DisplayInfo {
  const display = mainWindow
    ? screen.getDisplayMatching(mainWindow.getBounds())
    : screen.getPrimaryDisplay();
  const bounds = mainWindow?.getBounds() ?? {
    width: currentSettings.windowWidth,
    height: currentSettings.windowHeight,
  };
  return {
    currentWidth: bounds.width,
    currentHeight: bounds.height,
    workAreaWidth: display.workAreaSize.width,
    workAreaHeight: display.workAreaSize.height,
    scaleFactor: display.scaleFactor,
    isMaximized: mainWindow?.isMaximized() ?? false,
    alwaysOnTop: mainWindow?.isAlwaysOnTop() ?? currentSettings.alwaysOnTop,
    zoomFactor: mainWindow?.webContents.getZoomFactor() ?? currentSettings.uiScale,
  };
}

function createWindow() {
  const workArea = screen.getPrimaryDisplay().workAreaSize;
  const initWidth = Math.max(960, Math.min(currentSettings.windowWidth || 1500, workArea.width));
  const initHeight = Math.max(620, Math.min(currentSettings.windowHeight || 940, workArea.height));

  const themeBg =
    THEME_CATALOG.find((t) => t.id === currentSettings.theme)?.bgHex ?? '#070609';

  mainWindow = new BrowserWindow({
    width: initWidth,
    height: initHeight,
    minWidth: 960,
    minHeight: 620,
    frame: false,
    backgroundColor: themeBg,
    alwaysOnTop: Boolean(currentSettings.alwaysOnTop),
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    const zoom = Math.max(0.75, Math.min(1.35, currentSettings.uiScale || 1));
    mainWindow.webContents.setZoomFactor(zoom);
    if (currentSettings.startMaximized) {
      mainWindow.maximize();
    }
    mainWindow.show();
  });

  let resizeDebounce: NodeJS.Timeout | null = null;
  const emitBounds = () => {
    if (resizeDebounce) clearTimeout(resizeDebounce);
    resizeDebounce = setTimeout(() => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('window:bounds-change', getDisplayInfo());
      }
    }, 120);
  };

  mainWindow.on('resize', emitBounds);
  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send('window:maximized-change', true);
    emitBounds();
  });
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send('window:maximized-change', false);
    emitBounds();
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
    scraperEngine?.dispose();
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    void mainWindow.loadURL(devUrl);
  } else {
    // dist/index.html relative to dist-electron/electron/main.js -> ../../dist/index.html
    const indexPath = path.join(__dirname, '..', '..', 'dist', 'index.html');
    void mainWindow.loadFile(indexPath);
  }
}

app.whenReady().then(() => {
  currentSettings = loadSettings();
  trackedBets = loadTrackedBets();
  valueBets = loadValueBets();
  savedMultiples = loadSavedMultiples();
  ratingWatches = loadRatingWatches();
  welcomeBonusProgress = loadWelcomeBonusProgress();
  valueGuideProgress = loadValueGuideProgress();

  scraperEngine = new ScraperEngine(
    (snapshot, hint) => {
      broadcastSnapshot(snapshot, hint);
      if (
        !snapshot.stats.isRunning &&
        snapshot.stats.lastCompletedAt &&
        snapshot.stats.lastCompletedAt !== lastEvaluatedFullCycleAt
      ) {
        lastEvaluatedFullCycleAt = snapshot.stats.lastCompletedAt;
        evaluateWatchesAgainstRows(snapshot.rows, true);
      }
    },
    () => net.isOnline()
  );
  scraperEngine.syncEnabledSources(currentSettings.enabledSources, false);
  if (currentSettings.chromiumBookmakerId) {
    scraperEngine.setChromiumBookmaker(currentSettings.chromiumBookmakerId, true);
  }

  // Window IPC
  ipcMain.handle('window:minimize', () => {
    mainWindow?.minimize();
  });
  ipcMain.handle('window:maximize', () => {
    if (!mainWindow) return false;
    if (mainWindow.isMaximized()) {
      mainWindow.unmaximize();
      return false;
    } else {
      mainWindow.maximize();
      return true;
    }
  });
  ipcMain.handle('window:close', () => {
    mainWindow?.close();
  });
  ipcMain.handle('window:isMaximized', () => mainWindow?.isMaximized() ?? false);
  ipcMain.handle('window:getDisplayInfo', () => getDisplayInfo());
  ipcMain.handle(
    'window:applyLayout',
    (
      _ev,
      opts: {
        width?: number;
        height?: number;
        maximize?: boolean;
        alwaysOnTop?: boolean;
        uiScale?: number;
        center?: boolean;
      }
    ) => {
      if (!mainWindow) return getDisplayInfo();
      const display = screen.getDisplayMatching(mainWindow.getBounds());
      const wa = display.workAreaSize;

      if (typeof opts.alwaysOnTop === 'boolean') {
        mainWindow.setAlwaysOnTop(opts.alwaysOnTop);
        currentSettings.alwaysOnTop = opts.alwaysOnTop;
      }

      if (typeof opts.uiScale === 'number' && Number.isFinite(opts.uiScale)) {
        const clampedZoom = Math.max(0.75, Math.min(1.35, opts.uiScale));
        mainWindow.webContents.setZoomFactor(clampedZoom);
        currentSettings.uiScale = Math.round(clampedZoom * 100) / 100;
      }

      if (opts.maximize === true) {
        mainWindow.maximize();
      } else if (typeof opts.width === 'number' && typeof opts.height === 'number') {
        if (mainWindow.isMaximized()) mainWindow.unmaximize();
        const w = Math.max(960, Math.min(Math.round(opts.width), wa.width));
        const h = Math.max(620, Math.min(Math.round(opts.height), wa.height));
        mainWindow.setSize(w, h, true);
        if (opts.center !== false) mainWindow.center();
        currentSettings.windowWidth = w;
        currentSettings.windowHeight = h;
      } else if (opts.maximize === false && mainWindow.isMaximized()) {
        mainWindow.unmaximize();
      }

      saveSettings(currentSettings);
      const info = getDisplayInfo();
      mainWindow.webContents.send('window:bounds-change', info);
      return info;
    }
  );
  ipcMain.handle('window:snapHalfScreen', (_ev, side: 'left' | 'right') => {
    if (!mainWindow) return getDisplayInfo();
    if (mainWindow.isMaximized()) mainWindow.unmaximize();
    const display = screen.getDisplayMatching(mainWindow.getBounds());
    const wa = display.workArea;
    const halfW = Math.max(960, Math.floor(wa.width / 2));
    const x = side === 'left' ? wa.x : wa.x + wa.width - halfW;
    mainWindow.setBounds({ x, y: wa.y, width: halfW, height: wa.height }, true);
    currentSettings.windowWidth = halfW;
    currentSettings.windowHeight = wa.height;
    saveSettings(currentSettings);
    const info = getDisplayInfo();
    mainWindow.webContents.send('window:bounds-change', info);
    return info;
  });

  // Scraper IPC
  ipcMain.handle('scraper:getSnapshot', () => packFullSnapshotWire(scraperEngine.getSnapshot()));
  ipcMain.handle('scraper:runNow', async () => {
    const snap = await runFullCycleAndReschedule();
    return extractSnapshotMeta(snap);
  });
  ipcMain.handle('scraper:scrapeDateRange', async (_ev, dateWindow: ScrapeDateWindow) => {
    const snap = await scraperEngine.runDateRangeCycle(currentSettings, dateWindow);
    return extractSnapshotMeta(snap);
  });
  ipcMain.handle('scraper:setActiveDateRange', (_ev, dateWindow: ScrapeDateWindow | null) => {
    scraperEngine.setActiveDateWindow(dateWindow);
  });
  ipcMain.handle('scraper:verifyRow', async (_ev, req: VerifyRowQuotesRequest) => {
    return await scraperEngine.verifyRowQuotes(currentSettings, req);
  });
  ipcMain.handle('scraper:verifyPuntaPunta', async (_ev, req: VerifyPuntaPuntaRequest) => {
    return await scraperEngine.verifyPuntaPunta(currentSettings, req);
  });
  ipcMain.handle('scraper:stopAuto', async () => {
    const patch = buildAutoScrapeSettingsPatch(currentSettings, false);
    currentSettings = { ...currentSettings, ...patch };
    saveSettings(currentSettings);
    clearRefreshTimer(false);
    await scraperEngine.stopActiveCycle();
    const snapshot = scraperEngine.setAutoRefreshMeta(
      { autoScrapeEnabled: false, nextAutoRefreshAt: null },
      true
    );
    return { settings: currentSettings, meta: extractSnapshotMeta(snapshot) };
  });
  ipcMain.handle('scraper:startAuto', () => {
    const patch = buildAutoScrapeSettingsPatch(currentSettings, true);
    currentSettings = { ...currentSettings, ...patch };
    saveSettings(currentSettings);
    scraperEngine.setAutoRefreshMeta(
      { autoScrapeEnabled: true, nextAutoRefreshAt: null },
      false
    );
    void runFullCycleAndReschedule();
    return { settings: currentSettings, meta: extractSnapshotMeta(scraperEngine.getSnapshot()) };
  });
  ipcMain.handle(
    'scraper:setChromiumBookmaker',
    (_ev, rawSourceId: SourceId | null) => {
      const nextId = typeof rawSourceId === 'string' && rawSourceId.trim() ? rawSourceId : null;
      const nextEnabledSources =
        nextId && currentSettings.enabledSources[nextId] === false
          ? { ...currentSettings.enabledSources, [nextId]: true }
          : currentSettings.enabledSources;
      currentSettings = {
        ...currentSettings,
        chromiumBookmakerId: nextId,
        enabledSources: nextEnabledSources,
      };
      saveSettings(currentSettings);
      if (nextEnabledSources !== currentSettings.enabledSources) {
        scraperEngine.syncEnabledSources(currentSettings.enabledSources, false);
      } else if (nextId) {
        scraperEngine.syncEnabledSources(currentSettings.enabledSources, false);
      }
      scraperEngine.setChromiumBookmaker(nextId, Boolean(nextId));
      return { settings: currentSettings, meta: extractSnapshotMeta(scraperEngine.getSnapshot()) };
    }
  );
  ipcMain.handle('scraper:setChromiumWindowVisible', (_ev, visible: boolean) => {
    scraperEngine.setChromiumWindowVisible(Boolean(visible));
    return extractSnapshotMeta(scraperEngine.getSnapshot());
  });
  ipcMain.handle('scraper:reloadChromiumSession', async () => {
    await scraperEngine.reloadChromiumSession();
    return extractSnapshotMeta(scraperEngine.getSnapshot());
  });

  // Settings IPC
  ipcMain.handle('settings:get', () => currentSettings);
  ipcMain.handle('settings:update', async (_ev, patch: Partial<AppSettings>) => {
    const prevRefreshSec = currentSettings.refreshIntervalSec;
    const prevAutoActive = isAutoScrapeActive(currentSettings);
    currentSettings = {
      ...currentSettings,
      ...patch,
      enabledSources: {
        ...currentSettings.enabledSources,
        ...(patch.enabledSources ?? {}),
      },
    };
    if (patch.theme && mainWindow && !mainWindow.isDestroyed()) {
      const bg = THEME_CATALOG.find((t) => t.id === patch.theme)?.bgHex;
      if (bg) mainWindow.setBackgroundColor(bg);
    }
    saveSettings(currentSettings);
    if (patch.enabledSources) {
      scraperEngine.syncEnabledSources(currentSettings.enabledSources);
    }
    if (patch.chromiumBookmakerId !== undefined) {
      scraperEngine.setChromiumBookmaker(
        currentSettings.chromiumBookmakerId ?? null,
        Boolean(currentSettings.chromiumBookmakerId)
      );
    }
    const nextAutoActive = isAutoScrapeActive(currentSettings);
    if (patch.autoScrapeEnabled === false) {
      clearRefreshTimer(false);
      await scraperEngine.stopActiveCycle();
      scraperEngine.setAutoRefreshMeta(
        { autoScrapeEnabled: false, nextAutoRefreshAt: null },
        true
      );
    } else if (prevRefreshSec !== currentSettings.refreshIntervalSec || prevAutoActive !== nextAutoActive) {
      setupRefreshTimer(true);
    }
    scheduleWatchPolling();
    return currentSettings;
  });

  // Tracker IPC (con scrittura atomica + backup giornalieri)
  ipcMain.handle('tracker:list', () => trackedBets);
  ipcMain.handle(
    'tracker:add',
    (_ev, bet: Omit<TrackedBet, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => {
      const created = createTrackedBetRecord(bet);
      trackedBets = [created, ...trackedBets.filter((b) => b.id !== created.id)].sort(
        sortTrackedBetsNewestFirst
      );
      saveTrackedBets(trackedBets);
      return trackedBets;
    }
  );
  ipcMain.handle(
    'tracker:update',
    (_ev, payload: { id: string; patch: Partial<TrackedBet> }) => {
      trackedBets = trackedBets
        .map((b) => {
          if (b.id !== payload.id) return b;
          const merged: TrackedBet = {
            ...b,
            ...payload.patch,
            id: b.id,
            createdAt: b.createdAt,
          };
          return normalizeTrackedBet(merged) ?? merged;
        })
        .sort(sortTrackedBetsNewestFirst);
      saveTrackedBets(trackedBets);
      return trackedBets;
    }
  );
  ipcMain.handle(
    'tracker:updateStatus',
    (_ev, payload: { id: string; status: TrackedBet['status']; realizedProfit: number }) => {
      trackedBets = trackedBets.map((b) =>
        b.id === payload.id
          ? { ...b, status: payload.status, realizedProfit: payload.realizedProfit }
          : b
      );
      saveTrackedBets(trackedBets);
      return trackedBets;
    }
  );
  ipcMain.handle('tracker:delete', (_ev, id: string) => {
    trackedBets = trackedBets.filter((b) => b.id !== id);
    saveTrackedBets(trackedBets);
    return trackedBets;
  });
  ipcMain.handle('tracker:restore', (_ev, bet: TrackedBet) => {
    const normalized = normalizeTrackedBet(bet) ?? bet;
    if (!trackedBets.some((b) => b.id === normalized.id)) {
      trackedBets = [normalized, ...trackedBets].sort(sortTrackedBetsNewestFirst);
      saveTrackedBets(trackedBets);
    }
    return trackedBets;
  });
  ipcMain.handle('tracker:importJson', (_ev, jsonText: string) => {
    const result = importTrackerJsonIntoList(trackedBets, jsonText);
    if (result.added > 0) {
      trackedBets = result.bets;
      saveTrackedBets(trackedBets);
    }
    return {
      bets: trackedBets,
      added: result.added,
      skipped: result.skipped,
    };
  });

  // Saved Multiple Plans ("Multiple Salvate") IPC
  ipcMain.handle('multiples:list', () => savedMultiples);
  ipcMain.handle(
    'multiples:save',
    (_ev, payload: SavedMultiplePlan | SavedMultiplePlanInput) => {
      const now = Date.now();
      const legs = Array.isArray(payload.legs) ? payload.legs : [];
      const isCompleted =
        legs.some((l) => l.status === 'lost_bookie') ||
        (legs.length > 0 && legs.every((l) => l.status === 'won_bookie'));
      const derivedStatus = isCompleted ? 'completed' : 'active';

      const existingId = 'id' in payload ? payload.id : undefined;
      if (existingId && savedMultiples.some((p) => p.id === existingId)) {
        savedMultiples = savedMultiples.map((p) =>
          p.id === existingId
            ? {
                ...p,
                ...payload,
                id: existingId,
                createdAt: p.createdAt,
                updatedAt: now,
                status: derivedStatus,
              }
            : p
        );
      } else {
        const created: SavedMultiplePlan = {
          ...payload,
          id: existingId || `multi_${now}_${Math.random().toString(36).slice(2, 7)}`,
          createdAt: now,
          updatedAt: now,
          status: derivedStatus,
        };
        savedMultiples = [created, ...savedMultiples];
      }
      saveSavedMultiples(savedMultiples);
      return savedMultiples;
    }
  );
  ipcMain.handle('multiples:delete', (_ev, id: string) => {
    savedMultiples = savedMultiples.filter((p) => p.id !== id);
    saveSavedMultiples(savedMultiples);
    return savedMultiples;
  });

  // Welcome Bonuses Progress IPC
  ipcMain.handle('bonuses:getProgress', () => welcomeBonusProgress);
  ipcMain.handle('bonuses:saveProgress', (_ev, entry: WelcomeBonusProgressEntry) => {
    if (!entry || typeof entry.guideId !== 'string' || !entry.guideId.trim()) {
      return welcomeBonusProgress;
    }
    welcomeBonusProgress = {
      ...welcomeBonusProgress,
      [entry.guideId]: {
        guideId: entry.guideId,
        status: entry.status,
        completedStepIds: Array.isArray(entry.completedStepIds) ? entry.completedStepIds : [],
        actualProfit:
          typeof entry.actualProfit === 'number' && Number.isFinite(entry.actualProfit)
            ? entry.actualProfit
            : null,
        notes: typeof entry.notes === 'string' ? entry.notes : undefined,
        updatedAt: Date.now(),
      },
    };
    saveWelcomeBonusProgress(welcomeBonusProgress);
    return welcomeBonusProgress;
  });

  // Value Betting Tracker IPC (archivio completamente separato dal Profit Tracker MB)
  ipcMain.handle('valueTracker:list', () => valueBets);
  ipcMain.handle('valueTracker:add', (_ev, input: ValueBetInput) => {
    const created = createValueBetRecordSafe(input);
    valueBets = [created, ...valueBets.filter((b) => b.id !== created.id)].sort(
      sortValueBetsNewestFirst
    );
    saveValueBets(valueBets);
    return valueBets;
  });
  ipcMain.handle(
    'valueTracker:update',
    (_ev, payload: { id: string; patch: Partial<ValueBetRecord> }) => {
      valueBets = valueBets
        .map((b) => {
          if (b.id !== payload.id) return b;
          const merged: ValueBetRecord = {
            ...b,
            ...payload.patch,
            id: b.id,
            createdAt: b.createdAt,
          };
          if (
            payload.patch.status !== undefined &&
            payload.patch.realizedProfit === undefined
          ) {
            merged.realizedProfit = computeValueBetRealizedProfit(
              merged.stake,
              merged.odds,
              merged.status
            );
          }
          return normalizeValueBetRecord(merged) ?? merged;
        })
        .sort(sortValueBetsNewestFirst);
      saveValueBets(valueBets);
      return valueBets;
    }
  );
  ipcMain.handle('valueTracker:delete', (_ev, id: string) => {
    valueBets = valueBets.filter((b) => b.id !== id);
    saveValueBets(valueBets);
    return valueBets;
  });
  ipcMain.handle('valueTracker:restore', (_ev, bet: ValueBetRecord) => {
    const normalized = normalizeValueBetRecord(bet) ?? bet;
    if (!valueBets.some((b) => b.id === normalized.id)) {
      valueBets = [normalized, ...valueBets].sort(sortValueBetsNewestFirst);
      saveValueBets(valueBets);
    }
    return valueBets;
  });
  ipcMain.handle('valueTracker:importJson', (_ev, jsonText: string) => {
    const result = importValueTrackerJsonIntoList(valueBets, jsonText);
    if (result.added > 0) {
      valueBets = result.bets;
      saveValueBets(valueBets);
    }
    return {
      bets: valueBets,
      added: result.added,
      skipped: result.skipped,
    };
  });

  // Value Betting Guides Progress IPC
  ipcMain.handle('valueGuides:getProgress', () => valueGuideProgress);
  ipcMain.handle('valueGuides:saveProgress', (_ev, entry: ValueGuideProgressEntry) => {
    if (!entry || typeof entry.guideId !== 'string' || !entry.guideId.trim()) {
      return valueGuideProgress;
    }
    valueGuideProgress = {
      ...valueGuideProgress,
      [entry.guideId]: {
        guideId: entry.guideId,
        completed: Boolean(entry.completed),
        completedChecklistIds: Array.isArray(entry.completedChecklistIds)
          ? entry.completedChecklistIds
          : [],
        updatedAt: Date.now(),
      },
    };
    saveValueGuideProgress(valueGuideProgress);
    return valueGuideProgress;
  });

  function normalizeWatchDateRange(raw: DateRangeValue | undefined): DateRangeValue | undefined {
    if (!raw || raw.mode === 'all') return undefined;
    if (raw.mode === 'hours') {
      const hrs =
        typeof raw.hours === 'number' && Number.isFinite(raw.hours)
          ? Math.max(1, Math.min(168, Math.round(raw.hours)))
          : 24;
      return { mode: 'hours', hours: hrs, startDate: null, endDate: null };
    }
    if (raw.mode === 'range' && raw.startDate) {
      const s = String(raw.startDate).trim();
      const e = String(raw.endDate || raw.startDate).trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || !/^\d{4}-\d{2}-\d{2}$/.test(e)) return undefined;
      const [startDate, endDate] = s <= e ? [s, e] : [e, s];
      return { mode: 'range', startDate, endDate };
    }
    return undefined;
  }

  // Rating Watch ("Radar Rating") IPC
  ipcMain.handle('watches:list', () => ratingWatches);
  ipcMain.handle('watches:getStatus', () => watchStatus);
  ipcMain.handle('watches:create', (_ev, input: RatingWatchInput) => {
    const now = Date.now();
    const minBack = Number.isFinite(input.minBackOdds) ? Math.max(1.01, input.minBackOdds) : 1.01;
    const maxBack = Number.isFinite(input.maxBackOdds)
      ? Math.max(minBack, input.maxBackOdds)
      : 50;

    const normalizedLeagues = Array.isArray(input.leagues)
      ? Array.from(new Set(input.leagues.map((l) => String(l).trim()).filter(Boolean)))
      : input.league?.trim()
      ? [input.league.trim()]
      : [];

    const created: RatingWatch = {
      enabled: Boolean(input.enabled),
      eventKey: input.eventKey?.trim() || undefined,
      eventName: String(input.eventName || '').trim(),
      sport: input.sport,
      league: normalizedLeagues[0] || undefined,
      leagues: normalizedLeagues,
      startTime: input.startTime || undefined,
      dateRange: normalizeWatchDateRange(input.dateRange),
      ignoredEvents: sanitizeIgnoredWatchEvents(input.ignoredEvents),
      marketType: input.marketType || 'ALL',
      selectionKey: input.selectionKey || 'ALL',
      bookmakerIds: Array.isArray(input.bookmakerIds) ? input.bookmakerIds : [],
      exchangeIds: Array.isArray(input.exchangeIds) ? input.exchangeIds : [],
      mode: input.mode || 'normal',
      targetRating: Number.isFinite(input.targetRating) ? input.targetRating : 97,
      refundRetention: Number.isFinite(input.refundRetention)
        ? Math.max(0, Math.min(100, input.refundRetention))
        : 70,
      minLiquidity: Number.isFinite(input.minLiquidity) ? Math.max(0, input.minLiquidity) : 0,
      minBackOdds: minBack,
      maxBackOdds: maxBack,
      excludeSurebets: Boolean(input.excludeSurebets),
      autoPauseOnTrigger: input.autoPauseOnTrigger !== false,
      cooldownSec: Number.isFinite(input.cooldownSec)
        ? Math.max(10, Math.round(input.cooldownSec))
        : 60,
      id: `watch_${now}_${Math.random().toString(36).slice(2, 7)}`,
      createdAt: now,
      updatedAt: now,
      lastCheckedAt: null,
      lastBestMatch: null,
      lastTriggeredAt: null,
      triggerCount: 0,
    };

    ratingWatches = [created, ...ratingWatches];
    saveRatingWatches(ratingWatches);
    scheduleWatchPolling();
    // Evaluate immediately against already loaded snapshot rows so live telemetry & hits appear right away
    evaluateWatchesAgainstRows(scraperEngine.getSnapshot().rows, false);
    return { watches: ratingWatches, status: watchStatus };
  });

  ipcMain.handle(
    'watches:update',
    (_ev, payload: { id: string; patch: Partial<RatingWatch> }) => {
      const now = Date.now();
      ratingWatches = ratingWatches.map((w) => {
        if (w.id !== payload.id) return w;
        const patch = payload.patch ?? {};
        const reEnabled = patch.enabled === true && !w.enabled;
        const filtersEdited =
          patch.targetRating !== undefined ||
          patch.eventName !== undefined ||
          patch.sport !== undefined ||
          patch.league !== undefined ||
          patch.leagues !== undefined ||
          patch.dateRange !== undefined ||
          patch.ignoredEvents !== undefined ||
          patch.marketType !== undefined ||
          patch.selectionKey !== undefined ||
          patch.bookmakerIds !== undefined ||
          patch.exchangeIds !== undefined ||
          patch.mode !== undefined ||
          patch.minLiquidity !== undefined ||
          patch.minBackOdds !== undefined ||
          patch.maxBackOdds !== undefined ||
          patch.excludeSurebets !== undefined;
        return {
          ...w,
          ...patch,
          ...(patch.dateRange !== undefined
            ? { dateRange: normalizeWatchDateRange(patch.dateRange) }
            : {}),
          ...(patch.ignoredEvents !== undefined
            ? { ignoredEvents: sanitizeIgnoredWatchEvents(patch.ignoredEvents) }
            : {}),
          updatedAt: now,
          // Clear cooldown lock when re-arming or changing thresholds
          ...(reEnabled || filtersEdited ? { lastTriggeredAt: null } : {}),
        };
      });
      saveRatingWatches(ratingWatches);
      scheduleWatchPolling();
      evaluateWatchesAgainstRows(scraperEngine.getSnapshot().rows, false);
      return { watches: ratingWatches, status: watchStatus };
    }
  );

  ipcMain.handle('watches:delete', (_ev, id: string) => {
    ratingWatches = ratingWatches.filter((w) => w.id !== id);
    saveRatingWatches(ratingWatches);
    scheduleWatchPolling();
    return { watches: ratingWatches, status: watchStatus };
  });

  ipcMain.handle('watches:runNow', async () => {
    await runTargetedWatchCycleAndEvaluate();
    return { watches: ratingWatches, status: watchStatus };
  });

  ipcMain.handle('watches:ackAlert', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      try {
        mainWindow.flashFrame(false);
      } catch {
        // Ignore frame flash errors
      }
    }
  });

  // External links
  ipcMain.handle('shell:openExternal', (_ev, url: string) => {
    if (typeof url === 'string' && (url.startsWith('https://') || url.startsWith('http://'))) {
      void shell.openExternal(url);
    }
  });

  createWindow();
  scraperEngine.setAutoRefreshMeta(
    { autoScrapeEnabled: isAutoScrapeActive(currentSettings), nextAutoRefreshAt: null },
    false
  );
  setupRefreshTimer(false);
  scheduleWatchPolling();

  // Trigger initial live scrape shortly after window opens when auto-scrape is enabled
  if (isAutoScrapeActive(currentSettings)) {
    bootScrapeTimer = setTimeout(() => {
      bootScrapeTimer = null;
      void runFullCycleAndReschedule();
    }, 500);
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', () => {
  scraperEngine?.dispose();
});

app.on('window-all-closed', () => {
  if (refreshTimer) clearTimeout(refreshTimer);
  if (bootScrapeTimer) clearTimeout(bootScrapeTimer);
  if (watchTimer) clearTimeout(watchTimer);
  clearPendingMetaUpdate();
  scraperEngine?.dispose();
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
