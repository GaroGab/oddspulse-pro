import { contextBridge, ipcRenderer } from 'electron';
import type {
  PackedScrapeDataWire,
  ScrapeGroupPatch,
  ScrapeRowPatch,
  ScrapeSnapshotMeta,
} from '../src/shared/snapshotIpc';
import type {
  AppSettings,
  DisplayInfo,
  RatingWatch,
  RatingWatchEngineStatus,
  RatingWatchInput,
  RatingWatchTriggerEvent,
  SavedMultiplePlan,
  SavedMultiplePlanInput,
  ScrapeDateWindow,
  ScrapeSnapshot,
  SourceId,
  TrackedBet,
  TrackerImportResult,
  ValueBetRecord,
  ValueGuideProgressEntry,
  ValueGuideProgressMap,
  ValueTrackerImportResult,
  VerifyPuntaPuntaRequest,
  VerifyPuntaPuntaResult,
  VerifyRowQuotesRequest,
  VerifyRowQuotesResult,
  WelcomeBonusProgressEntry,
  WelcomeBonusProgressMap,
} from '../src/shared/types';
import type { ValueBetInput } from '../src/shared/valueTracker';

export interface OddsPulseAPI {
  minimize: () => Promise<void>;
  maximize: () => Promise<boolean>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (cb: (isMax: boolean) => void) => () => void;

  getDisplayInfo: () => Promise<DisplayInfo>;
  applyWindowLayout: (opts: {
    width?: number;
    height?: number;
    maximize?: boolean;
    alwaysOnTop?: boolean;
    uiScale?: number;
    center?: boolean;
  }) => Promise<DisplayInfo>;
  snapHalfScreen: (side: 'left' | 'right') => Promise<DisplayInfo>;
  onBoundsChange: (cb: (info: DisplayInfo) => void) => () => void;

  getSnapshot: () => Promise<PackedScrapeDataWire | ScrapeSnapshot>;
  runScrapeNow: () => Promise<ScrapeSnapshotMeta>;
  scrapeDateRange: (dateWindow: ScrapeDateWindow) => Promise<ScrapeSnapshotMeta>;
  setActiveDateRange: (dateWindow: ScrapeDateWindow | null) => Promise<void>;
  verifyRowQuotes: (req: VerifyRowQuotesRequest) => Promise<VerifyRowQuotesResult>;
  verifyPuntaPunta: (req: VerifyPuntaPuntaRequest) => Promise<VerifyPuntaPuntaResult>;
  stopAutoScrape: () => Promise<{ settings: AppSettings; meta: ScrapeSnapshotMeta }>;
  startAutoScrape: () => Promise<{ settings: AppSettings; meta: ScrapeSnapshotMeta }>;
  setChromiumBookmaker: (
    sourceId: SourceId | null
  ) => Promise<{ settings: AppSettings; meta: ScrapeSnapshotMeta }>;
  setChromiumWindowVisible: (visible: boolean) => Promise<ScrapeSnapshotMeta>;
  reloadChromiumSession: () => Promise<ScrapeSnapshotMeta>;
  onScrapeUpdate: (cb: (snapshot: ScrapeSnapshot) => void) => () => void;
  onScrapeMetaUpdate: (cb: (meta: ScrapeSnapshotMeta) => void) => () => void;
  onScrapeDataUpdate: (cb: (wire: PackedScrapeDataWire) => void) => () => void;
  onScrapeRowPatch: (cb: (patch: ScrapeRowPatch) => void) => () => void;
  onScrapeGroupPatch: (cb: (patch: ScrapeGroupPatch) => void) => () => void;

  getSettings: () => Promise<AppSettings>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;

  listTrackedBets: () => Promise<TrackedBet[]>;
  addTrackedBet: (
    bet: Omit<TrackedBet, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
  ) => Promise<TrackedBet[]>;
  updateTrackedBet: (payload: {
    id: string;
    patch: Partial<TrackedBet>;
  }) => Promise<TrackedBet[]>;
  updateTrackedBetStatus: (payload: {
    id: string;
    status: TrackedBet['status'];
    realizedProfit: number;
  }) => Promise<TrackedBet[]>;
  deleteTrackedBet: (id: string) => Promise<TrackedBet[]>;
  restoreTrackedBet: (bet: TrackedBet) => Promise<TrackedBet[]>;
  importTrackedBetsJson: (jsonText: string) => Promise<TrackerImportResult>;

  listSavedMultiples: () => Promise<SavedMultiplePlan[]>;
  saveMultiplePlan: (
    plan: SavedMultiplePlan | SavedMultiplePlanInput
  ) => Promise<SavedMultiplePlan[]>;
  deleteSavedMultiple: (id: string) => Promise<SavedMultiplePlan[]>;

  getWelcomeBonusProgress: () => Promise<WelcomeBonusProgressMap>;
  saveWelcomeBonusProgress: (entry: WelcomeBonusProgressEntry) => Promise<WelcomeBonusProgressMap>;

  listValueBets: () => Promise<ValueBetRecord[]>;
  addValueBet: (bet: ValueBetInput) => Promise<ValueBetRecord[]>;
  updateValueBet: (payload: {
    id: string;
    patch: Partial<ValueBetRecord>;
  }) => Promise<ValueBetRecord[]>;
  deleteValueBet: (id: string) => Promise<ValueBetRecord[]>;
  restoreValueBet: (bet: ValueBetRecord) => Promise<ValueBetRecord[]>;
  importValueBetsJson: (jsonText: string) => Promise<ValueTrackerImportResult>;

  getValueGuideProgress: () => Promise<ValueGuideProgressMap>;
  saveValueGuideProgress: (entry: ValueGuideProgressEntry) => Promise<ValueGuideProgressMap>;

  listWatches: () => Promise<RatingWatch[]>;
  getWatchStatus: () => Promise<RatingWatchEngineStatus>;
  createWatch: (
    input: RatingWatchInput
  ) => Promise<{ watches: RatingWatch[]; status: RatingWatchEngineStatus }>;
  updateWatch: (payload: {
    id: string;
    patch: Partial<RatingWatch>;
  }) => Promise<{ watches: RatingWatch[]; status: RatingWatchEngineStatus }>;
  deleteWatch: (
    id: string
  ) => Promise<{ watches: RatingWatch[]; status: RatingWatchEngineStatus }>;
  runWatchCheckNow: () => Promise<{ watches: RatingWatch[]; status: RatingWatchEngineStatus }>;
  ackWatchAlert: () => Promise<void>;
  onWatchesUpdated: (
    cb: (payload: { watches: RatingWatch[]; status: RatingWatchEngineStatus }) => void
  ) => () => void;
  onWatchesTriggered: (cb: (events: RatingWatchTriggerEvent[]) => void) => () => void;

  openExternal: (url: string) => Promise<void>;
}

const api: OddsPulseAPI = {
  minimize: () => ipcRenderer.invoke('window:minimize'),
  maximize: () => ipcRenderer.invoke('window:maximize'),
  close: () => ipcRenderer.invoke('window:close'),
  isMaximized: () => ipcRenderer.invoke('window:isMaximized'),
  onMaximizedChange: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, val: boolean) => cb(val);
    ipcRenderer.on('window:maximized-change', listener);
    return () => ipcRenderer.removeListener('window:maximized-change', listener);
  },

  getDisplayInfo: () => ipcRenderer.invoke('window:getDisplayInfo'),
  applyWindowLayout: (opts) => ipcRenderer.invoke('window:applyLayout', opts),
  snapHalfScreen: (side) => ipcRenderer.invoke('window:snapHalfScreen', side),
  onBoundsChange: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, info: DisplayInfo) => cb(info);
    ipcRenderer.on('window:bounds-change', listener);
    return () => ipcRenderer.removeListener('window:bounds-change', listener);
  },

  getSnapshot: () => ipcRenderer.invoke('scraper:getSnapshot'),
  runScrapeNow: () => ipcRenderer.invoke('scraper:runNow'),
  scrapeDateRange: (dateWindow) => ipcRenderer.invoke('scraper:scrapeDateRange', dateWindow),
  setActiveDateRange: (dateWindow) => ipcRenderer.invoke('scraper:setActiveDateRange', dateWindow),
  verifyRowQuotes: (req) => ipcRenderer.invoke('scraper:verifyRow', req),
  verifyPuntaPunta: (req) => ipcRenderer.invoke('scraper:verifyPuntaPunta', req),
  stopAutoScrape: () => ipcRenderer.invoke('scraper:stopAuto'),
  startAutoScrape: () => ipcRenderer.invoke('scraper:startAuto'),
  setChromiumBookmaker: (sourceId) =>
    ipcRenderer.invoke('scraper:setChromiumBookmaker', sourceId),
  setChromiumWindowVisible: (visible) =>
    ipcRenderer.invoke('scraper:setChromiumWindowVisible', visible),
  reloadChromiumSession: () => ipcRenderer.invoke('scraper:reloadChromiumSession'),
  onScrapeUpdate: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, snapshot: ScrapeSnapshot) => cb(snapshot);
    ipcRenderer.on('scraper:update', listener);
    return () => ipcRenderer.removeListener('scraper:update', listener);
  },
  onScrapeMetaUpdate: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, meta: ScrapeSnapshotMeta) => cb(meta);
    ipcRenderer.on('scraper:meta-update', listener);
    return () => ipcRenderer.removeListener('scraper:meta-update', listener);
  },
  onScrapeDataUpdate: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, wire: PackedScrapeDataWire) => cb(wire);
    ipcRenderer.on('scraper:data-update', listener);
    return () => ipcRenderer.removeListener('scraper:data-update', listener);
  },
  onScrapeRowPatch: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, patch: ScrapeRowPatch) => cb(patch);
    ipcRenderer.on('scraper:row-patch', listener);
    return () => ipcRenderer.removeListener('scraper:row-patch', listener);
  },
  onScrapeGroupPatch: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, patch: ScrapeGroupPatch) => cb(patch);
    ipcRenderer.on('scraper:group-patch', listener);
    return () => ipcRenderer.removeListener('scraper:group-patch', listener);
  },

  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch) => ipcRenderer.invoke('settings:update', patch),

  listTrackedBets: () => ipcRenderer.invoke('tracker:list'),
  addTrackedBet: (bet) => ipcRenderer.invoke('tracker:add', bet),
  updateTrackedBet: (payload) => ipcRenderer.invoke('tracker:update', payload),
  updateTrackedBetStatus: (payload) => ipcRenderer.invoke('tracker:updateStatus', payload),
  deleteTrackedBet: (id) => ipcRenderer.invoke('tracker:delete', id),
  restoreTrackedBet: (bet) => ipcRenderer.invoke('tracker:restore', bet),
  importTrackedBetsJson: (jsonText) => ipcRenderer.invoke('tracker:importJson', jsonText),

  listSavedMultiples: () => ipcRenderer.invoke('multiples:list'),
  saveMultiplePlan: (plan) => ipcRenderer.invoke('multiples:save', plan),
  deleteSavedMultiple: (id) => ipcRenderer.invoke('multiples:delete', id),

  getWelcomeBonusProgress: () => ipcRenderer.invoke('bonuses:getProgress'),
  saveWelcomeBonusProgress: (entry) => ipcRenderer.invoke('bonuses:saveProgress', entry),

  listValueBets: () => ipcRenderer.invoke('valueTracker:list'),
  addValueBet: (bet) => ipcRenderer.invoke('valueTracker:add', bet),
  updateValueBet: (payload) => ipcRenderer.invoke('valueTracker:update', payload),
  deleteValueBet: (id) => ipcRenderer.invoke('valueTracker:delete', id),
  restoreValueBet: (bet) => ipcRenderer.invoke('valueTracker:restore', bet),
  importValueBetsJson: (jsonText) => ipcRenderer.invoke('valueTracker:importJson', jsonText),

  getValueGuideProgress: () => ipcRenderer.invoke('valueGuides:getProgress'),
  saveValueGuideProgress: (entry) => ipcRenderer.invoke('valueGuides:saveProgress', entry),

  listWatches: () => ipcRenderer.invoke('watches:list'),
  getWatchStatus: () => ipcRenderer.invoke('watches:getStatus'),
  createWatch: (input) => ipcRenderer.invoke('watches:create', input),
  updateWatch: (payload) => ipcRenderer.invoke('watches:update', payload),
  deleteWatch: (id) => ipcRenderer.invoke('watches:delete', id),
  runWatchCheckNow: () => ipcRenderer.invoke('watches:runNow'),
  ackWatchAlert: () => ipcRenderer.invoke('watches:ackAlert'),
  onWatchesUpdated: (cb) => {
    const listener = (
      _ev: Electron.IpcRendererEvent,
      payload: { watches: RatingWatch[]; status: RatingWatchEngineStatus }
    ) => cb(payload);
    ipcRenderer.on('watches:updated', listener);
    return () => ipcRenderer.removeListener('watches:updated', listener);
  },
  onWatchesTriggered: (cb) => {
    const listener = (_ev: Electron.IpcRendererEvent, events: RatingWatchTriggerEvent[]) =>
      cb(events);
    ipcRenderer.on('watches:triggered', listener);
    return () => ipcRenderer.removeListener('watches:triggered', listener);
  },

  openExternal: (url) => ipcRenderer.invoke('shell:openExternal', url),
};

contextBridge.exposeInMainWorld('oddspulse', api);
