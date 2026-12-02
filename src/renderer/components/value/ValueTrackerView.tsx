import React, { useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Award,
  BarChart3,
  CheckCircle2,
  Coins,
  Download,
  FileSpreadsheet,
  HeartPulse,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { todayIso } from '../../../shared/profitTracker';
import {
  SOURCE_CATALOG,
  type AppSettings,
  type BookmakerAccountStatus,
  type MarketType,
  type SourceId,
  type SportKey,
  type ValueBetRecord,
  type ValueBetStatus,
  type ValueTrackerImportResult,
} from '../../../shared/types';
import { computeEvPctFromFairOdds } from '../../../shared/valueBettingMath';
import {
  computeValueBetRealizedProfit,
  computeValueTrackerAnalytics,
  exportValueTrackerToCsv,
  exportValueTrackerToJson,
  type ValueBetInput,
} from '../../../shared/valueTracker';
import { useDialogFocus } from '../../utils/a11y';
import { formatEuro, formatOdds } from '../../utils/format';
import { AnimatedNumber } from '../AnimatedNumber';
import { BookmakerIcon } from '../BookmakerIcon';
import { CustomSelect } from '../CustomSelect';
import { SpotlightCard } from '../MotionPrimitives';
import { NumericInput } from '../NumericInput';
import { SlidingPillTrack } from '../SlidingPillTrack';

type TrackerSubTab = 'ledger' | 'analytics' | 'health';

interface ValueTrackerViewProps {
  bets: ValueBetRecord[];
  settings: AppSettings;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onAddBet: (bet: ValueBetInput) => Promise<void>;
  onUpdateBet: (id: string, patch: Partial<ValueBetRecord>) => Promise<void>;
  onDeleteBet: (id: string) => Promise<void>;
  onRestoreBet: (bet: ValueBetRecord) => Promise<void>;
  onImportJson: (jsonText: string) => Promise<ValueTrackerImportResult>;
  onNotify?: (title: string, body: string) => void;
}

const STATUS_META: Record<
  ValueBetStatus,
  { label: string; badgeClass: string }
> = {
  pending: {
    label: 'In attesa',
    badgeClass: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  },
  won: {
    label: 'Vinta',
    badgeClass: 'border-emerald-400/45 bg-emerald-500/18 text-emerald-300',
  },
  lost: {
    label: 'Persa',
    badgeClass: 'border-rose-400/45 bg-rose-500/15 text-rose-300',
  },
  void: {
    label: 'Void',
    badgeClass: 'border-slate-600/60 bg-slate-800/70 text-slate-300',
  },
  half_won: {
    label: 'Mezza Vinta',
    badgeClass: 'border-emerald-400/35 bg-emerald-500/10 text-emerald-200',
  },
  half_lost: {
    label: 'Mezza Persa',
    badgeClass: 'border-rose-400/35 bg-rose-500/10 text-rose-200',
  },
};

const HEALTH_META: Record<
  BookmakerAccountStatus,
  { label: string; pillClass: string; icon: React.ReactNode }
> = {
  healthy: {
    label: 'Sano',
    pillClass: 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300',
    icon: <ShieldCheck className="h-3.5 w-3.5" />,
  },
  warning: {
    label: 'Attenzione',
    pillClass: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
    icon: <AlertTriangle className="h-3.5 w-3.5" />,
  },
  limited: {
    label: 'Limitato (Gubbed)',
    pillClass: 'border-rose-400/50 bg-rose-500/18 text-rose-200',
    icon: <ShieldAlert className="h-3.5 w-3.5" />,
  },
};

const SOFT_BOOKMAKERS = SOURCE_CATALOG.filter(
  (s) => s.kind === 'bookmaker' && s.id !== 'pinnacle' && s.id !== 'the_odds_api'
);

export const ValueTrackerView: React.FC<ValueTrackerViewProps> = ({
  bets,
  settings,
  onUpdateSettings,
  onAddBet,
  onUpdateBet,
  onDeleteBet,
  onRestoreBet,
  onImportJson,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<TrackerSubTab>('ledger');
  const [statusFilter, setStatusFilter] = useState<ValueBetStatus | 'ALL'>('ALL');
  const [bookFilter, setBookFilter] = useState<string>('ALL');
  const [search, setSearch] = useState<string>('');
  const [closingDrafts, setClosingDrafts] = useState<Record<string, string>>({});
  const [dialogOpen, setDialogOpen] = useState<boolean>(false);
  const [deletedUndo, setDeletedUndo] = useState<ValueBetRecord | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const manualDialogRef = useRef<HTMLFormElement>(null);
  useDialogFocus(dialogOpen, manualDialogRef);

  // Manual Bet Dialog state
  const [draftDate, setDraftDate] = useState<string>(todayIso());
  const [draftEvent, setDraftEvent] = useState<string>('');
  const [draftLeague, setDraftLeague] = useState<string>('Serie A');
  const [draftSport, setDraftSport] = useState<SportKey>('football');
  const [draftMarket, setDraftMarket] = useState<MarketType>('1X2');
  const [draftSelection, setDraftSelection] = useState<string>('');
  const [draftBookId, setDraftBookId] = useState<SourceId>('sisal_it');
  const [draftOdds, setDraftOdds] = useState<number>(2.25);
  const [draftFairOdds, setDraftFairOdds] = useState<number>(2.12);
  const [draftStake, setDraftStake] = useState<number>(25);
  const [draftClosing, setDraftClosing] = useState<number>(0);
  const [draftStatus, setDraftStatus] = useState<ValueBetStatus>('pending');
  const [draftNotes, setDraftNotes] = useState<string>('');

  const initialBankroll = settings.valueBankroll || 1000;
  const analytics = useMemo(
    () => computeValueTrackerAnalytics(bets, initialBankroll),
    [bets, initialBankroll]
  );

  const usedBooks = useMemo(() => {
    const names = Array.from(new Set(bets.map((b) => b.bookmakerName).filter(Boolean))).sort();
    return names;
  }, [bets]);

  const filteredBets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bets.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (bookFilter !== 'ALL' && b.bookmakerName !== bookFilter) return false;
      if (!q) return true;
      return `${b.eventName} ${b.league} ${b.selectionLabel} ${b.bookmakerName} ${b.notes ?? ''}`
        .toLowerCase()
        .includes(q);
    });
  }, [bets, statusFilter, bookFilter, search]);

  const handleSaveClosingOdds = async (bet: ValueBetRecord) => {
    const raw = (closingDrafts[bet.id] ?? '').replace(',', '.').trim();
    if (!raw) return;
    const val = parseFloat(raw);
    if (!Number.isFinite(val) || val <= 1.005) return;
    const clvPct = Math.round((bet.odds / val - 1) * 10000) / 100;
    await onUpdateBet(bet.id, {
      closingOdds: val,
      closingFairOdds: val,
      clvPct,
    });
    setClosingDrafts((prev) => {
      const next = { ...prev };
      delete next[bet.id];
      return next;
    });
    onNotify?.('CLV Aggiornato', `${bet.eventName}: CLV ${clvPct >= 0 ? '+' : ''}${clvPct.toFixed(2)}%`);
  };

  const handleStatusChange = async (bet: ValueBetRecord, status: ValueBetStatus) => {
    const realizedProfit = computeValueBetRealizedProfit(bet.stake, bet.odds, status);
    await onUpdateBet(bet.id, { status, realizedProfit });
  };

  const handleDelete = async (bet: ValueBetRecord) => {
    await onDeleteBet(bet.id);
    setDeletedUndo(bet);
    setTimeout(() => {
      setDeletedUndo((prev) => (prev?.id === bet.id ? null : prev));
    }, 6500);
  };

  const handleSubmitManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftEvent.trim()) return;
    const bkMeta = SOURCE_CATALOG.find((s) => s.id === draftBookId);
    const evPct = computeEvPctFromFairOdds(draftOdds, draftFairOdds);
    const closingFair = draftClosing > 1.01 ? draftClosing : null;
    const clvPct = closingFair ? Math.round((draftOdds / closingFair - 1) * 10000) / 100 : null;
    await onAddBet({
      date: draftDate || todayIso(),
      eventName: draftEvent.trim(),
      league: draftLeague.trim() || 'Sport',
      sport: draftSport,
      marketType: draftMarket,
      marketLabel:
        draftMarket === '1X2'
          ? 'Esito Finale 1X2'
          : draftMarket === 'OVER_UNDER_25'
          ? 'Under/Over 2.5 Gol'
          : draftMarket === 'BTTS'
          ? 'Goal / NoGoal'
          : 'Testa a Testa',
      selectionLabel: draftSelection.trim() || 'Esito',
      bookmakerId: draftBookId,
      bookmakerName: bkMeta?.name ?? draftBookId,
      odds: draftOdds,
      fairOdds: draftFairOdds,
      benchmarkSource: 'Manuale / Sharp',
      devigMethod: settings.valueDefaultDevig || 'shin',
      evPct,
      stake: draftStake,
      closingOdds: closingFair,
      closingFairOdds: closingFair,
      clvPct,
      status: draftStatus,
      notes: draftNotes.trim() || undefined,
    });
    setDraftEvent('');
    setDraftSelection('');
    setDraftNotes('');
    setDraftClosing(0);
    setDialogOpen(false);
    onNotify?.('Value Bet Registrata', 'Giocata aggiunta al diario Value Betting.');
  };

  const handleExportJson = () => {
    const json = exportValueTrackerToJson(bets);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oddspulse-value-bets-${todayIso()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('Backup Esportato', 'Registro Value Bets salvato in formato JSON.');
  };

  const handleExportCsv = () => {
    const csv = exportValueTrackerToCsv(bets);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `oddspulse-value-bets-${todayIso()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify?.('CSV Esportato', 'Foglio Value Bets & CLV esportato in CSV.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const res = await onImportJson(text);
      onNotify?.(
        'Importazione Completata',
        `Importate ${res.added} Value Bets (${res.skipped} duplicate/ignorate).`
      );
    } catch (err) {
      onNotify?.(
        'Errore Importazione',
        err instanceof Error ? err.message : 'File JSON non valido.'
      );
    }
  };

  const handleUpdateBookHealth = (
    bookKey: string,
    status: BookmakerAccountStatus,
    notes?: string
  ) => {
    const prev = settings.valueBookmakerHealth ?? {};
    onUpdateSettings({
      valueBookmakerHealth: {
        ...prev,
        [bookKey]: {
          ...prev[bookKey],
          status,
          ...(notes !== undefined ? { notes } : {}),
          updatedAt: Date.now(),
        },
      },
    });
  };

  const bookmakerHealthRows = useMemo(() => {
    const breakdownMap = new Map(
      analytics.bookmakerBreakdown.map((b) => [b.bookmakerId ?? b.bookmakerName, b])
    );
    const byNameMap = new Map(
      analytics.bookmakerBreakdown.map((b) => [b.bookmakerName.toLowerCase(), b])
    );
    return SOFT_BOOKMAKERS.map((src) => {
      const stats = breakdownMap.get(src.id) ?? byNameMap.get(src.name.toLowerCase());
      const health = settings.valueBookmakerHealth?.[src.id] ?? {
        status: 'healthy' as BookmakerAccountStatus,
        notes: '',
        updatedAt: 0,
      };
      return { src, stats, health };
    }).sort((a, b) => (b.stats?.totalBets ?? 0) - (a.stats?.totalBets ?? 0));
  }, [analytics.bookmakerBreakdown, settings.valueBookmakerHealth]);

  return (
    <div
      data-testid="value-tracker-view"
      className="scroll-shadow-y h-full min-h-0 space-y-3.5 overflow-y-auto [scrollbar-gutter:stable] pr-1 pb-4"
    >
      {/* Header */}
      <header className="glass-panel flex flex-col gap-3 rounded-2xl px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-emerald-400/45 bg-gradient-to-br from-emerald-500/25 to-sky-500/20 text-emerald-300">
            <BarChart3 className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-base font-bold text-white">
                Tracker Value Bets &amp; CLV
              </h1>
              <span className="shrink-0 whitespace-nowrap rounded-md border border-emerald-400/35 bg-emerald-500/12 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-emerald-300">
                ISOLATO DAL MATCHED BETTING
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              Bankroll dedicato, confronto Profitto Reale vs EV Cumulativo, Closing Line Value e monitoraggio account ADM
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/90 px-2.5 py-1">
            <Coins className="h-3.5 w-3.5 text-emerald-300" />
            <span className="text-[10px] font-semibold uppercase text-slate-400">BR Iniziale</span>
            <NumericInput
              value={initialBankroll}
              min={50}
              max={1000000}
              allowDecimal={false}
              onChange={(v) => onUpdateSettings({ valueBankroll: Math.max(50, v) })}
              className="w-20 bg-transparent text-right font-mono text-xs font-bold text-emerald-200 focus:outline-none"
            />
            <span className="font-mono text-[10px] text-slate-500">€</span>
          </div>

          <button
            type="button"
            data-testid="vb-tracker-add-btn"
            onClick={() => setDialogOpen(true)}
            className="flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-3 py-1.5 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/30"
          >
            <Plus className="h-3.5 w-3.5" /> Nuova Bet
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            title="Esporta backup JSON"
            className="rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-400 hover:border-slate-700 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            title="Esporta foglio CSV"
            className="rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-400 hover:border-slate-700 hover:text-white"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Importa backup JSON"
            className="rounded-lg border border-slate-800 bg-slate-950 p-1.5 text-slate-400 hover:border-slate-700 hover:text-white"
          >
            <Upload className="h-3.5 w-3.5" />
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
        </div>
      </header>

      {/* Undo Delete Banner */}
      {deletedUndo && (
        <div className="flex items-center justify-between rounded-xl border border-amber-400/45 bg-amber-500/12 px-4 py-2 text-xs text-amber-100">
          <span>
            Giocata <strong>{deletedUndo.eventName}</strong> eliminata.
          </span>
          <button
            type="button"
            onClick={() => {
              void onRestoreBet(deletedUndo);
              setDeletedUndo(null);
            }}
            className="rounded-lg border border-amber-300/50 bg-amber-500/20 px-2.5 py-1 font-bold text-amber-100 hover:bg-amber-500/30"
          >
            Annulla eliminazione
          </button>
        </div>
      )}

      {/* 5 Core KPI Cards */}
      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-5">
        <SpotlightCard className="glass-card rounded-xl p-3">
          <div className="text-[10px] font-semibold uppercase text-slate-400">
            Bankroll Attuale VB
          </div>
          <div className="mt-1 font-mono text-xl font-black text-white">
            <AnimatedNumber
              value={analytics.currentBankroll}
              formatter={(v) => formatEuro(v)}
            />
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            {analytics.bankrollGrowthPct >= 0 ? '+' : ''}
            {analytics.bankrollGrowthPct.toFixed(1)}% · Esp. aperta {formatEuro(analytics.pendingExposure)}
          </div>
        </SpotlightCard>

        <SpotlightCard className="glass-card rounded-xl p-3">
          <div className="text-[10px] font-semibold uppercase text-slate-400">
            Profitto Reale vs EV
          </div>
          <div
            data-testid="vb-tracker-realized-profit"
            className={`mt-1 font-mono text-xl font-black ${
              analytics.realizedProfit >= 0 ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {formatEuro(analytics.realizedProfit, true)}
          </div>
          <div className="font-mono text-[10px] text-sky-300">
            EV Atteso: {formatEuro(analytics.expectedProfitSettled, true)} (Gap{' '}
            {formatEuro(analytics.varianceGap, true)})
          </div>
        </SpotlightCard>

        <SpotlightCard className="glass-card rounded-xl p-3">
          <div className="text-[10px] font-semibold uppercase text-slate-400">
            Yield Reale / Atteso
          </div>
          <div
            className={`mt-1 font-mono text-xl font-black ${
              analytics.realizedYieldPct >= 0 ? 'text-emerald-300' : 'text-rose-300'
            }`}
          >
            {analytics.realizedYieldPct >= 0 ? '+' : ''}
            {analytics.realizedYieldPct.toFixed(2)}%
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            EV +{analytics.expectedYieldPct.toFixed(2)}% · Vol. {formatEuro(analytics.settledTurnover)}
          </div>
        </SpotlightCard>

        <SpotlightCard className="glass-card rounded-xl p-3">
          <div className="text-[10px] font-semibold uppercase text-slate-400">
            CLV Medio (Closing)
          </div>
          <div
            className={`mt-1 font-mono text-xl font-black ${
              analytics.avgClvPct === null
                ? 'text-slate-400'
                : analytics.avgClvPct > 0
                ? 'text-emerald-300'
                : 'text-rose-300'
            }`}
          >
            {analytics.avgClvPct === null
              ? '—'
              : `${analytics.avgClvPct >= 0 ? '+' : ''}${analytics.avgClvPct.toFixed(2)}%`}
          </div>
          <div className="font-mono text-[10px] text-slate-400">
            {analytics.beatClosingLinePct !== null
              ? `Beat CL: ${analytics.beatClosingLinePct.toFixed(0)}% (${analytics.clvTrackedCount} bet)`
              : 'Inserisci Closing Odds'}
          </div>
        </SpotlightCard>

        <SpotlightCard className="glass-card rounded-xl p-3">
          <div className="text-[10px] font-semibold uppercase text-slate-400">
            Test Buchdahl (p-Val)
          </div>
          <div className="mt-1 font-mono text-xl font-black text-brand-200">
            {analytics.settledBetsCount < 2
              ? '—'
              : analytics.significance.pValueVsZero < 0.001
              ? '<0.001'
              : analytics.significance.pValueVsZero.toFixed(3)}
          </div>
          <div className="truncate font-mono text-[10px] text-slate-400">
            {analytics.settledBetsCount >= 2
              ? `Z ${analytics.significance.zScoreVsZero >= 0 ? '+' : ''}${analytics.significance.zScoreVsZero.toFixed(2)}σ · 1/${analytics.significance.oneInX}`
              : `${analytics.settledBetsCount} chiuse / ${analytics.pendingBetsCount} aperte`}
          </div>
        </SpotlightCard>
      </div>

      {/* Sub-tab Switcher */}
      <div className="flex min-h-[38px] flex-wrap items-center justify-between gap-2">
        <SlidingPillTrack
          activeKey={subTab}
          measureDep={bets.length}
          className="inline-flex shrink-0 items-stretch rounded-xl border border-slate-800 bg-slate-950/90 p-1"
          pillClassName="rounded-lg border border-emerald-400/45 bg-emerald-500/20"
        >
          {(
            [
              { id: 'ledger', label: `Diario Giocate (${bets.length})`, icon: <TrendingUp className="h-3.5 w-3.5 shrink-0" /> },
              { id: 'analytics', label: 'Grafici EV vs Reale & p-Value', icon: <Award className="h-3.5 w-3.5 shrink-0" /> },
              { id: 'health', label: 'Salute Bookmaker ADM', icon: <HeartPulse className="h-3.5 w-3.5 shrink-0" /> },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              data-pill-key={t.id}
              data-testid={`vb-tracker-tab-${t.id}`}
              onClick={() => setSubTab(t.id)}
              className={`relative z-10 flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                subTab === t.id ? 'text-emerald-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          ))}
        </SlidingPillTrack>

        {subTab === 'ledger' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-48">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cerca evento o book..."
                className="w-full rounded-lg border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-2 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <CustomSelect
              size="sm"
              className="w-36"
              value={statusFilter}
              options={[
                { value: 'ALL', label: 'Tutti gli stati' },
                { value: 'pending', label: 'In attesa' },
                { value: 'won', label: 'Vinte' },
                { value: 'lost', label: 'Perse' },
                { value: 'void', label: 'Void' },
              ]}
              onChange={(v) => setStatusFilter(v as ValueBetStatus | 'ALL')}
            />
            {usedBooks.length > 0 && (
              <CustomSelect
                size="sm"
                className="w-40"
                value={bookFilter}
                options={[
                  { value: 'ALL', label: 'Tutti i bookmaker' },
                  ...usedBooks.map((b) => ({ value: b, label: b })),
                ]}
                onChange={setBookFilter}
              />
            )}
          </div>
        )}
      </div>

      {/* ===================================================================
          SUBTAB 1: LEDGER
          =================================================================== */}
      {subTab === 'ledger' && (
        <div className="glass-panel overflow-hidden rounded-2xl">
          {filteredBets.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2.5 py-14 text-center">
              <BarChart3 className="h-9 w-9 text-slate-600" />
              <div className="text-sm font-bold text-white">
                {bets.length === 0
                  ? 'Nessuna Value Bet ancora registrata'
                  : 'Nessuna giocata corrisponde ai filtri attivi'}
              </div>
              <p className="max-w-md text-xs text-slate-400">
                Registra le tue giocate direttamente dal Drawer dello Scanner Value +EV oppure clicca &ldquo;Nuova Bet&rdquo; per inserire manualmente una giocata.
              </p>
              <button
                type="button"
                onClick={() => setDialogOpen(true)}
                className="mt-1 flex items-center gap-1.5 rounded-xl border border-emerald-400/45 bg-emerald-500/18 px-3.5 py-1.5 text-xs font-bold text-emerald-200 hover:bg-emerald-500/28"
              >
                <Plus className="h-3.5 w-3.5" /> Registra Prima Value Bet
              </button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[1000px] border-collapse text-left text-xs">
                <thead className="border-b border-slate-800 bg-[var(--bg-thead)] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  <tr>
                    <th className="px-3 py-2.5">Data / Evento</th>
                    <th className="px-3 py-2.5">Esito &amp; Bookmaker</th>
                    <th className="px-3 py-2.5 text-right">Quota / Fair</th>
                    <th className="px-3 py-2.5 text-right">EV%</th>
                    <th className="px-3 py-2.5 text-right">Stake / EV€</th>
                    <th className="px-3 py-2.5 text-right">Closing &amp; CLV%</th>
                    <th className="px-3 py-2.5 text-center">Stato</th>
                    <th className="px-3 py-2.5 text-right">P&amp;L</th>
                    <th className="px-2 py-2.5 text-right" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {filteredBets.map((bet) => {
                    const draftClosingVal = closingDrafts[bet.id];
                    return (
                      <tr key={bet.id} className="hover:bg-slate-900/50">
                        <td className="max-w-[220px] px-3 py-2.5">
                          <div className="font-mono text-[10px] text-slate-400">
                            {bet.date} · {bet.league}
                          </div>
                          <div className="truncate font-semibold text-white">{bet.eventName}</div>
                        </td>
                        <td className="max-w-[190px] px-3 py-2.5">
                          <div className="truncate font-semibold text-emerald-200">
                            {bet.selectionLabel}
                          </div>
                          <div className="mt-0.5 flex items-center gap-1.5 text-[10px] text-slate-400">
                            {bet.bookmakerId && (
                              <BookmakerIcon
                                sourceId={bet.bookmakerId}
                                size={14}
                                className="shrink-0 rounded-sm"
                              />
                            )}
                            <span className="truncate">{bet.bookmakerName}</span>
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          <div className="font-bold text-white">@{formatOdds(bet.odds)}</div>
                          <div className="text-[10px] text-sky-300">
                            Fair @{bet.fairOdds.toFixed(2)}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-300">
                          {bet.evPct >= 0 ? '+' : ''}
                          {bet.evPct.toFixed(2)}%
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          <div className="font-bold text-white">{formatEuro(bet.stake)}</div>
                          <div className="text-[10px] text-brand-300">
                            {formatEuro(bet.expectedProfit, true)}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 text-right font-mono">
                          <div className="flex items-center justify-end gap-1">
                            <input
                              type="text"
                              value={
                                draftClosingVal !== undefined
                                  ? draftClosingVal
                                  : bet.closingFairOdds
                                  ? bet.closingFairOdds.toFixed(2)
                                  : ''
                              }
                              onChange={(e) =>
                                setClosingDrafts((prev) => ({ ...prev, [bet.id]: e.target.value }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void handleSaveClosingOdds(bet);
                              }}
                              onBlur={() => void handleSaveClosingOdds(bet)}
                              placeholder="CL Fair"
                              title="Inserisci Fair Odds di chiusura (Invio per salvare)"
                              className="w-16 rounded border border-slate-700/80 bg-slate-950 px-1.5 py-0.5 text-right font-mono text-[11px] text-sky-200 placeholder-slate-600 focus:border-sky-400 focus:outline-none"
                            />
                          </div>
                          {bet.clvPct !== null && bet.clvPct !== undefined && (
                            <div
                              className={`mt-0.5 text-[10px] font-bold ${
                                bet.clvPct >= 0 ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              CLV {bet.clvPct >= 0 ? '+' : ''}
                              {bet.clvPct.toFixed(2)}%
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center justify-center gap-1">
                            {(['pending', 'won', 'lost', 'void'] as ValueBetStatus[]).map((st) => (
                              <button
                                key={st}
                                type="button"
                                onClick={() => void handleStatusChange(bet, st)}
                                title={STATUS_META[st].label}
                                className={`rounded-md border px-1.5 py-0.5 text-[10px] font-bold transition ${
                                  bet.status === st
                                    ? STATUS_META[st].badgeClass
                                    : 'border-slate-800 bg-slate-950/60 text-slate-500 hover:text-slate-200'
                                }`}
                              >
                                {st === 'pending'
                                  ? '⏳'
                                  : st === 'won'
                                  ? 'V'
                                  : st === 'lost'
                                  ? 'P'
                                  : '∅'}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td
                          className={`px-3 py-2.5 text-right font-mono font-bold ${
                            bet.status === 'pending'
                              ? 'text-slate-500'
                              : bet.realizedProfit > 0
                              ? 'text-emerald-300'
                              : bet.realizedProfit < 0
                              ? 'text-rose-300'
                              : 'text-slate-300'
                          }`}
                        >
                          {bet.status === 'pending' ? '—' : formatEuro(bet.realizedProfit, true)}
                        </td>
                        <td className="px-2 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => void handleDelete(bet)}
                            title="Elimina giocata"
                            className="rounded p-1 text-slate-500 hover:bg-rose-500/15 hover:text-rose-300"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* ===================================================================
          SUBTAB 2: CHARTS & BUCHDAHL ANALYTICS
          =================================================================== */}
      {subTab === 'analytics' && (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="glass-panel rounded-2xl p-4 lg:col-span-8">
            <h2 className="text-sm font-bold text-white">
              Profitto Reale vs Valore Atteso (+EV Cumulativo)
            </h2>
            <p className="mb-3 text-[11px] text-slate-400">
              Nel Value Betting la linea tratteggiata gialla (EV) rappresenta la tua traiettoria matematica di lungo periodo; la linea verde (Reale) oscilla intorno ad essa per effetto della varianza.
            </p>
            {analytics.equityCurve.length < 2 ? (
              <div className="flex h-60 items-center justify-center text-xs text-slate-500">
                Chiudi almeno 1 Value Bet (Vinta/Persa) per visualizzare la curva EV vs Reale.
              </div>
            ) : (
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart
                    data={analytics.equityCurve}
                    margin={{ top: 8, right: 16, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis
                      dataKey="index"
                      tick={{ fill: '#94a3b8', fontSize: 10 }}
                      tickFormatter={(v: number) => `#${v}`}
                    />
                    <YAxis
                      tick={{ fill: '#94a3b8', fontSize: 10 }}
                      tickFormatter={(v: number) => `€${Math.round(v)}`}
                    />
                    <Tooltip
                      contentStyle={{
                        background: '#0b1220',
                        border: '1px solid rgba(52,211,153,0.35)',
                        borderRadius: 12,
                        fontSize: 11,
                      }}
                      formatter={(val: number, name: string) => [
                        formatEuro(val, true),
                        name === 'realizedCum' ? 'Profitto Reale' : 'EV Atteso Cumulativo',
                      ]}
                    />
                    <Legend wrapperStyle={{ fontSize: 11 }} />
                    <ReferenceLine y={0} stroke="rgba(148,163,184,0.4)" strokeDasharray="3 3" />
                    <Line
                      type="monotone"
                      dataKey="expectedCum"
                      name="EV Atteso"
                      stroke="#fbbf24"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      dot={false}
                      isAnimationActive={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="realizedCum"
                      name="Profitto Reale"
                      stroke="#34d399"
                      strokeWidth={2.5}
                      dot={false}
                      isAnimationActive={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          <div className="glass-panel flex flex-col justify-between gap-3 rounded-2xl p-4 lg:col-span-4">
            <div>
              <h2 className="flex items-center gap-1.5 text-sm font-bold text-white">
                <Award className="h-4 w-4 text-brand-300" />
                Validazione Statistica Esatta
              </h2>
              <p className="mt-0.5 text-[11px] text-slate-400">
                Calcolata bet-by-bet sulle quote eterogenee del tuo diario (metodo Joseph Buchdahl).
              </p>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2">
                <span className="text-slate-400">Bet chiuse analizzate</span>
                <span className="font-mono font-bold text-white">{analytics.settledBetsCount}</span>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2">
                <span className="text-slate-400">Win Rate / Quota Media</span>
                <span className="font-mono font-bold text-white">
                  {analytics.winRatePct.toFixed(1)}% · @{analytics.avgOdds.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2">
                <span className="text-slate-400">Z-Score (Abilità vs Zero)</span>
                <span className="font-mono font-bold text-emerald-300">
                  {analytics.significance.zScoreVsZero >= 0 ? '+' : ''}
                  {analytics.significance.zScoreVsZero.toFixed(2)}σ
                </span>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2">
                <span className="text-slate-400">p-Value (Prob. Caso)</span>
                <span className="font-mono font-bold text-sky-300">
                  {analytics.settledBetsCount < 2
                    ? '—'
                    : `${(analytics.significance.pValueVsZero * 100).toFixed(2)}% (1 su ${analytics.significance.oneInX})`}
                </span>
              </div>
              <div className="flex justify-between rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2">
                <span className="text-slate-400">Scostamento da EV (Varianza)</span>
                <span className="font-mono font-bold text-brand-200">
                  {analytics.significance.zScoreVsEv >= 0 ? '+' : ''}
                  {analytics.significance.zScoreVsEv.toFixed(2)}σ
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-emerald-400/35 bg-emerald-500/10 p-3 text-xs text-emerald-100">
              <div className="font-bold text-emerald-200">
                {analytics.significance.verdictLabel}
              </div>
              {analytics.significance.betsNeededForP05 > 0 && (
                <div className="mt-1 text-[11px] text-slate-300">
                  Campione target per p &lt; 0.05:{' '}
                  <strong className="font-mono">
                    {analytics.significance.betsNeededForP05.toLocaleString('it-IT')} bet
                  </strong>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ===================================================================
          SUBTAB 3: ADM BOOKMAKER ACCOUNT HEALTH & STEALTH TRACKING
          =================================================================== */}
      {subTab === 'health' && (
        <div className="glass-panel overflow-hidden rounded-2xl">
          <div className="border-b border-slate-800/80 px-4 py-3">
            <h2 className="text-sm font-bold text-white">
              Salute Account Bookmaker ADM &amp; Rotazione Conti
            </h2>
            <p className="text-[11px] text-slate-400">
              Contrassegna come &ldquo;Limitato (Gubbed)&rdquo; i conti con massimali ridotti: lo Scanner Value +EV li escluderà automaticamente con un clic.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] border-collapse text-left text-xs">
              <thead className="border-b border-slate-800 bg-[var(--bg-thead)] text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <tr>
                  <th className="px-4 py-2.5">Bookmaker</th>
                  <th className="px-3 py-2.5 text-right">Bet</th>
                  <th className="px-3 py-2.5 text-right">Turnover</th>
                  <th className="px-3 py-2.5 text-right">Profitto</th>
                  <th className="px-3 py-2.5 text-right">Yield / EV</th>
                  <th className="px-3 py-2.5 text-right">CLV Medio</th>
                  <th className="px-3 py-2.5">Stato Account</th>
                  <th className="px-3 py-2.5">Note Stealth / Limiti</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/60">
                {bookmakerHealthRows.map(({ src, stats, health }) => (
                  <tr key={src.id} className="hover:bg-slate-900/45">
                    <td className="px-4 py-2.5">
                      <div className="flex items-center gap-2.5">
                        <BookmakerIcon sourceId={src.id} size={22} className="shrink-0 rounded-md" />
                        <div>
                          <div className="font-semibold text-white">{src.name}</div>
                          <div className="text-[10px] text-slate-500">{src.region}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                      {stats?.totalBets ?? 0}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-slate-300">
                      {formatEuro(stats?.totalStake ?? 0)}
                    </td>
                    <td
                      className={`px-3 py-2.5 text-right font-mono font-bold ${
                        (stats?.realizedProfit ?? 0) > 0
                          ? 'text-emerald-300'
                          : (stats?.realizedProfit ?? 0) < 0
                          ? 'text-rose-300'
                          : 'text-slate-500'
                      }`}
                    >
                      {stats ? formatEuro(stats.realizedProfit, true) : '—'}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {stats ? (
                        <>
                          <span className="text-white">
                            {stats.realizedYieldPct >= 0 ? '+' : ''}
                            {stats.realizedYieldPct.toFixed(1)}%
                          </span>
                          <span className="ml-1 text-[10px] text-sky-300">
                            (EV +{stats.avgEvPct.toFixed(1)}%)
                          </span>
                        </>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono">
                      {stats?.avgClvPct !== null && stats?.avgClvPct !== undefined ? (
                        <span
                          className={
                            stats.avgClvPct >= 0 ? 'text-emerald-300 font-bold' : 'text-rose-300'
                          }
                        >
                          {stats.avgClvPct >= 0 ? '+' : ''}
                          {stats.avgClvPct.toFixed(2)}%
                        </span>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex gap-1">
                        {(['healthy', 'warning', 'limited'] as BookmakerAccountStatus[]).map(
                          (st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() => handleUpdateBookHealth(src.id, st)}
                              className={`flex items-center gap-1 rounded-lg border px-2 py-1 text-[10px] font-bold transition ${
                                health.status === st
                                  ? HEALTH_META[st].pillClass
                                  : 'border-slate-800 bg-slate-950 text-slate-500 hover:text-slate-200'
                              }`}
                            >
                              {HEALTH_META[st].label.split(' ')[0]}
                            </button>
                          )
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <input
                        type="text"
                        value={health.notes ?? ''}
                        onChange={(e) =>
                          handleUpdateBookHealth(src.id, health.status, e.target.value)
                        }
                        placeholder="Es. max €50 su Serie A..."
                        className="w-full min-w-[160px] rounded-lg border border-slate-800 bg-slate-950 px-2 py-1 text-[11px] text-slate-200 placeholder-slate-600 focus:border-emerald-400 focus:outline-none"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Manual Value Bet Modal */}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {dialogOpen && (
              <div
                role="dialog"
                aria-modal="true"
                aria-label="Nuova Value Bet"
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.stopPropagation();
                    setDialogOpen(false);
                  }
                }}
                className="fixed inset-0 z-[130] flex items-center justify-center p-4"
              >
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  onClick={() => setDialogOpen(false)}
                  className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm"
                />
                <motion.form
                  ref={manualDialogRef}
                  tabIndex={-1}
                  initial={{ opacity: 0, scale: 0.96, y: 8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: 8 }}
                  transition={{ duration: 0.18 }}
                  onSubmit={(e) => void handleSubmitManual(e)}
                  className="modal-scroll relative z-10 max-h-[90vh] w-full max-w-lg space-y-3.5 overflow-y-auto rounded-2xl border border-emerald-400/40 bg-[var(--bg-modal-solid)] p-5 shadow-2xl focus:outline-none"
                >
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-white">
                      Registra Nuova Value Bet
                    </h2>
                    <button
                      type="button"
                      aria-label="Chiudi finestra"
                      onClick={() => setDialogOpen(false)}
                      className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="col-span-2">
                      <label className="text-[10px] font-semibold uppercase text-slate-400">
                        Evento *
                      </label>
                      <input
                        type="text"
                        required
                        value={draftEvent}
                        onChange={(e) => setDraftEvent(e.target.value)}
                        placeholder="Es. Inter - Napoli"
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-slate-400">
                        Esito *
                      </label>
                      <input
                        type="text"
                        required
                        value={draftSelection}
                        onChange={(e) => setDraftSelection(e.target.value)}
                        placeholder="Es. Inter (1) o Over 2.5"
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-white focus:border-emerald-400 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-slate-400">
                        Bookmaker Soft
                      </label>
                      <CustomSelect
                        size="sm"
                        className="mt-1"
                        value={draftBookId}
                        options={SOFT_BOOKMAKERS.map((b) => ({ value: b.id, label: b.name }))}
                        onChange={(v) => setDraftBookId(v as SourceId)}
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-slate-400">
                        Campionato
                      </label>
                      <input
                        type="text"
                        value={draftLeague}
                        onChange={(e) => setDraftLeague(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-slate-400">
                        Data
                      </label>
                      <input
                        type="date"
                        value={draftDate}
                        onChange={(e) => setDraftDate(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-slate-400">
                        Quota Piazzata
                      </label>
                      <NumericInput
                        value={draftOdds}
                        min={1.01}
                        max={200}
                        onChange={setDraftOdds}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono font-bold text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-slate-400">
                        Fair Odds No-Vig
                      </label>
                      <NumericInput
                        value={draftFairOdds}
                        min={1.01}
                        max={200}
                        onChange={setDraftFairOdds}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono font-bold text-sky-300"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-slate-400">
                        Stake (€)
                      </label>
                      <NumericInput
                        value={draftStake}
                        min={1}
                        max={100000}
                        onChange={setDraftStake}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono font-bold text-emerald-300"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-slate-400">
                        Closing Fair (opz.)
                      </label>
                      <NumericInput
                        value={draftClosing}
                        min={0}
                        max={200}
                        onChange={setDraftClosing}
                        className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 py-1.5 font-mono text-white"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-slate-400">
                        Sport / Mercato
                      </label>
                      <div className="mt-1 grid grid-cols-2 gap-1.5">
                        <CustomSelect
                          size="sm"
                          value={draftSport}
                          options={[
                            { value: 'football', label: 'Calcio' },
                            { value: 'tennis', label: 'Tennis' },
                            { value: 'basketball', label: 'Basket' },
                          ]}
                          onChange={(v) => setDraftSport(v as SportKey)}
                        />
                        <CustomSelect
                          size="sm"
                          value={draftMarket}
                          options={[
                            { value: '1X2', label: '1X2' },
                            { value: 'OVER_UNDER_25', label: 'U/O 2.5' },
                            { value: 'BTTS', label: 'GG/NG' },
                            { value: 'H2H', label: 'H2H' },
                          ]}
                          onChange={(v) => setDraftMarket(v as MarketType)}
                        />
                      </div>
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold uppercase text-slate-400">
                        Stato
                      </label>
                      <CustomSelect
                        size="sm"
                        className="mt-1"
                        value={draftStatus}
                        options={[
                          { value: 'pending', label: 'In attesa' },
                          { value: 'won', label: 'Vinta' },
                          { value: 'lost', label: 'Persa' },
                          { value: 'void', label: 'Void' },
                        ]}
                        onChange={(v) => setDraftStatus(v as ValueBetStatus)}
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between rounded-xl border border-slate-800 bg-slate-950/80 px-3 py-2 font-mono text-xs">
                    <span className="text-slate-400">EV calcolato:</span>
                    <span
                      className={`font-black ${
                        computeEvPctFromFairOdds(draftOdds, draftFairOdds) >= 0
                          ? 'text-emerald-300'
                          : 'text-rose-300'
                      }`}
                    >
                      {computeEvPctFromFairOdds(draftOdds, draftFairOdds) >= 0 ? '+' : ''}
                      {computeEvPctFromFairOdds(draftOdds, draftFairOdds).toFixed(2)}% (
                      {formatEuro(
                        (draftStake * computeEvPctFromFairOdds(draftOdds, draftFairOdds)) / 100,
                        true
                      )}
                      )
                    </span>
                  </div>

                  <div className="flex justify-end gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setDialogOpen(false)}
                      className="rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-300 hover:text-white"
                    >
                      Annulla
                    </button>
                    <button
                      type="submit"
                      className="flex items-center gap-1.5 rounded-xl border border-emerald-400/50 bg-emerald-500/20 px-4 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/30"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Salva Value Bet
                    </button>
                  </div>
                </motion.form>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </div>
  );
};
