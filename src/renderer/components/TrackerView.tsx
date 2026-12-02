import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  BarChart3,
  CalendarDays,
  Clock,
  Download,
  Plus,
  RotateCcw,
  TrendingUp,
  Upload,
  X,
} from 'lucide-react';
import {
  applyBetEdit,
  computeTrackerAggregates,
  createManualTrackedBet,
  daysInMonth,
  exportTrackerToJson,
  formatSignedEuro,
  getEntryDate,
  parseIsoDate,
  todayIso,
  toIsoDate,
  type BetEditDraft,
  type ManualEntryDraft,
  type MonthRef,
} from '../../shared/profitTracker';
import type {
  ThemeId,
  TrackedBet,
  TrackedBetStatus,
  TrackerImportResult,
} from '../../shared/types';
import { SlidingPillTrack } from './SlidingPillTrack';
import { TrackerCalendar } from './tracker/TrackerCalendar';
import { TrackerDayPanel } from './tracker/TrackerDayPanel';
import {
  TrackerEntryDialog,
  type EntryDialogSavedPayload,
} from './tracker/TrackerEntryDialog';
import { TrackerLedgerAnalytics } from './tracker/TrackerLedgerAnalytics';
import { TrackerRecentEntries } from './tracker/TrackerRecentEntries';
import { TrackerSummaryCards } from './tracker/TrackerSummaryCards';

type TrackerSubTab = 'calendar' | 'ledger';

interface LocalToast {
  id: number;
  message: string;
  tone: 'info' | 'error';
  actionLabel?: string;
  action?: () => void;
}

interface TrackerViewProps {
  bets: TrackedBet[];
  theme: ThemeId;
  onAddManual: (bet: Omit<TrackedBet, 'id' | 'createdAt'> & { id?: string; createdAt?: number }) => Promise<void>;
  onUpdateEntry: (id: string, patch: Partial<TrackedBet>) => Promise<void>;
  onUpdateStatus: (id: string, status: TrackedBetStatus, realizedProfit: number) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onRestore: (entry: TrackedBet) => Promise<void>;
  onImportJson: (jsonText: string) => Promise<TrackerImportResult>;
}

export const TrackerView: React.FC<TrackerViewProps> = ({
  bets,
  theme,
  onAddManual,
  onUpdateEntry,
  onUpdateStatus,
  onDelete,
  onRestore,
  onImportJson,
}) => {
  const today = useMemo(() => todayIso(), []);
  const nowDate = useMemo(() => parseIsoDate(today), [today]);

  const [subTab, setSubTab] = useState<TrackerSubTab>('calendar');
  const [viewYear, setViewYear] = useState<number>(() => nowDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(() => nowDate.getMonth());
  const [selectedDate, setSelectedDate] = useState<string>(today);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<TrackedBet | null>(null);
  const [toast, setToast] = useState<LocalToast | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const toastTimerRef = useRef<number | null>(null);

  const aggregates = useMemo(() => computeTrackerAggregates(bets), [bets]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback(
    (
      message: string,
      options: { tone?: 'info' | 'error'; actionLabel?: string; action?: () => void } = {}
    ) => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      const next: LocalToast = {
        id: Date.now(),
        message,
        tone: options.tone ?? 'info',
        actionLabel: options.actionLabel,
        action: options.action,
      };
      setToast(next);
      toastTimerRef.current = window.setTimeout(
        () => setToast(null),
        options.action ? 8000 : 4000
      );
    },
    []
  );

  const dismissToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToast(null);
  }, []);

  const showMonthOf = useCallback((iso: string) => {
    const dt = parseIsoDate(iso);
    setViewYear(dt.getFullYear());
    setViewMonth(dt.getMonth());
  }, []);

  /**
   * Se il giorno selezionato non appartiene al mese visualizzato, sposta la selezione
   * nello stesso giorno del nuovo mese (o su oggi, se è il mese corrente).
   */
  const handleChangeMonth = useCallback(
    ({ year, month }: MonthRef) => {
      setViewYear(year);
      setViewMonth(month);
      setSelectedDate((prevIso) => {
        const prev = parseIsoDate(prevIso);
        if (prev.getFullYear() === year && prev.getMonth() === month) return prevIso;
        const now = new Date();
        if (now.getFullYear() === year && now.getMonth() === month) {
          return todayIso(now);
        }
        const day = Math.min(prev.getDate(), daysInMonth(year, month));
        return toIsoDate(new Date(year, month, day));
      });
    },
    []
  );

  const handleSelectEntry = useCallback(
    (entry: TrackedBet) => {
      const iso = getEntryDate(entry);
      setSelectedDate(iso);
      showMonthOf(iso);
    },
    [showMonthOf]
  );

  const handleJumpToDateFromLedger = useCallback(
    (iso: string) => {
      setSelectedDate(iso);
      showMonthOf(iso);
      setSubTab('calendar');
    },
    [showMonthOf]
  );

  const handleOpenNew = useCallback(() => {
    setEditingEntry(null);
    setDialogOpen(true);
  }, []);

  const handleEditEntry = useCallback(
    (entry: TrackedBet) => {
      handleSelectEntry(entry);
      setEditingEntry(entry);
      setDialogOpen(true);
    },
    [handleSelectEntry]
  );

  const handleCloseDialog = useCallback(() => {
    setDialogOpen(false);
    setEditingEntry(null);
  }, []);

  const handleCreateManual = useCallback(
    async (draft: ManualEntryDraft) => {
      const record = createManualTrackedBet(draft);
      await onAddManual(record);
    },
    [onAddManual]
  );

  const handleApplyUpdate = useCallback(
    async (entry: TrackedBet, draft: BetEditDraft) => {
      const updated = applyBetEdit(entry, draft);
      await onUpdateEntry(entry.id, updated);
    },
    [onUpdateEntry]
  );

  const handleDialogSaved = useCallback(
    ({ date, mode, keepOpen }: EntryDialogSavedPayload) => {
      setEditingEntry(null);
      if (!keepOpen) {
        setDialogOpen(false);
      }
      setSelectedDate(date);
      showMonthOf(date);
      showToast(mode === 'created' ? 'Movimento aggiunto.' : 'Movimento aggiornato.');
    },
    [showMonthOf, showToast]
  );

  const handleDeleteEntry = useCallback(
    async (entry: TrackedBet) => {
      if (editingEntry?.id === entry.id) {
        handleCloseDialog();
      }
      await onDelete(entry.id);
      showToast('Movimento eliminato.', {
        actionLabel: 'Annulla',
        action: () => {
          void onRestore(entry)
            .then(() => showToast('Movimento ripristinato.'))
            .catch((err) =>
              showToast(err instanceof Error ? err.message : 'Ripristino non riuscito.', {
                tone: 'error',
              })
            );
        },
      });
    },
    [editingEntry?.id, handleCloseDialog, onDelete, onRestore, showToast]
  );

  const handleExport = useCallback(() => {
    const json = exportTrackerToJson(bets);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `matched-earnings-${todayIso()}.json`;
    link.click();
    URL.revokeObjectURL(url);
    showToast('Backup JSON esportato (compatibile Matched Earnings).');
  }, [bets, showToast]);

  const handleImportFile = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (!file) return;

      try {
        const text = await file.text();
        const result = await onImportJson(text);
        const skippedMsg =
          result.skipped > 0 ? `, ${result.skipped} ignorati (duplicati o non validi)` : '';
        showToast(`Importati ${result.added} movimenti${skippedMsg}.`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Importazione non riuscita.', {
          tone: 'error',
        });
      }
    },
    [onImportJson, showToast]
  );

  const handleJumpFirstPending = useCallback(() => {
    const first = aggregates.pendingBets[0];
    if (!first) return;
    handleSelectEntry(first);
    setSubTab('calendar');
  }, [aggregates.pendingBets, handleSelectEntry]);

  return (
    <div
      data-testid="profit-tracker-view"
      className="relative h-full min-h-0 space-y-3.5 overflow-y-auto [scrollbar-gutter:stable] pr-1 pb-4"
    >
      {/* Topbar Profit Tracker */}
      <header className="glass-panel flex flex-col gap-3 rounded-2xl px-4 py-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-300 to-accent-400 text-slate-950 shadow-glow">
            <TrendingUp className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-base font-extrabold tracking-tight text-white">
                Profit <span className="text-brand-300">Tracker</span>
              </h1>
              {aggregates.pendingCount > 0 && (
                <button
                  type="button"
                  onClick={handleJumpFirstPending}
                  title="Vai alla prima operazione in corso nel calendario"
                  className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-amber-400/40 bg-amber-500/15 px-2 py-0.5 font-mono text-[10px] font-bold text-amber-200 transition hover:bg-amber-500/25"
                >
                  <Clock className="h-3 w-3" />
                  {aggregates.pendingCount} in corso ({formatSignedEuro(aggregates.pendingExpectedTotal)})
                </button>
              )}
            </div>
            <p className="truncate text-[11px] text-slate-400">
              Registro calendarizzato dei guadagni e delle operazioni Matched Betting
            </p>
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {/* Switcher vista Calendario / Registro & Grafici */}
          <SlidingPillTrack
            activeKey={subTab}
            pillClassName="rounded-lg bg-slate-800 shadow-inner"
            className="flex shrink-0 items-center rounded-xl border border-slate-800 bg-slate-950/85 p-0.5"
          >
            <button
              type="button"
              data-pill-key="calendar"
              data-testid="tracker-tab-calendar"
              onClick={() => setSubTab('calendar')}
              className={`relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                subTab === 'calendar' ? 'text-brand-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5 shrink-0" />
              Calendario
            </button>
            <button
              type="button"
              data-pill-key="ledger"
              data-testid="tracker-tab-ledger"
              onClick={() => setSubTab('ledger')}
              className={`relative z-10 inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                subTab === 'ledger' ? 'text-brand-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5 shrink-0" />
              Registro &amp; Grafici
            </button>
          </SlidingPillTrack>

          <button
            type="button"
            onClick={handleExport}
            title="Scarica un backup JSON di tutti i movimenti"
            data-testid="tracker-export-btn"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-brand-400/45 hover:text-white"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Esporta</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            title="Importa movimenti da un backup JSON (Matched Earnings o OddsPulse, senza cancellare quelli esistenti)"
            data-testid="tracker-import-btn"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 text-xs font-semibold text-slate-300 transition hover:border-brand-400/45 hover:text-white"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Importa</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => void handleImportFile(e)}
          />

          <button
            type="button"
            onClick={handleOpenNew}
            title="Registra un guadagno o una perdita"
            data-testid="tracker-new-entry-btn"
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-brand-300 to-accent-400 px-3.5 py-2 text-xs font-extrabold text-slate-950 shadow-glow transition hover:brightness-110 active:scale-[0.98]"
          >
            <Plus className="h-4 w-4 stroke-[2.5]" />
            <span>Nuovo movimento</span>
          </button>
        </div>
      </header>

      {/* Riquadri riepilogo mensile, annuale (con 12 barre) e complessivo */}
      <TrackerSummaryCards
        aggregates={aggregates}
        year={viewYear}
        month={viewMonth}
        onSelectMonth={handleChangeMonth}
      />

      {/* Corpo principale: Calendario + Pannello Giorno & Cronologia oppure Registro & Grafici */}
      {subTab === 'calendar' ? (
        <div className="grid grid-cols-1 items-start gap-3.5 xl:grid-cols-[minmax(0,1.1fr)_minmax(340px,0.9fr)]">
          <TrackerCalendar
            aggregates={aggregates}
            year={viewYear}
            month={viewMonth}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            onChangeMonth={handleChangeMonth}
          />

          <aside
            aria-label="Dettaglio del giorno e cronologia"
            className="flex min-w-0 flex-col gap-3.5"
          >
            <TrackerDayPanel
              aggregates={aggregates}
              date={selectedDate}
              onAdd={handleOpenNew}
              onEdit={handleEditEntry}
              onUpdateStatus={(id, st, prof) => void onUpdateStatus(id, st, prof)}
              onDelete={handleDeleteEntry}
            />

            <TrackerRecentEntries
              aggregates={aggregates}
              selectedDate={selectedDate}
              onSelectEntry={handleSelectEntry}
            />
          </aside>
        </div>
      ) : (
        <TrackerLedgerAnalytics
          aggregates={aggregates}
          theme={theme}
          onJumpToDate={handleJumpToDateFromLedger}
          onEdit={handleEditEntry}
          onUpdateStatus={(id, st, prof) => void onUpdateStatus(id, st, prof)}
          onDelete={handleDeleteEntry}
        />
      )}

      {/* Modale Nuovo Movimento / Modifica */}
      <TrackerEntryDialog
        open={dialogOpen}
        defaultDate={selectedDate}
        editingEntry={editingEntry}
        usedBookmakers={aggregates.bookmakers}
        onCreateManual={handleCreateManual}
        onUpdateEntry={handleApplyUpdate}
        onSaved={handleDialogSaved}
        onClose={handleCloseDialog}
      />

      {/* Toast locale con azione Annulla (8s su eliminazione) */}
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 16, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
            role="status"
            aria-live="polite"
            data-testid="tracker-toast"
            className={`fixed bottom-5 left-1/2 z-50 flex -translate-x-1/2 items-center gap-3 rounded-2xl border px-4 py-2.5 text-xs font-medium shadow-2xl ${
              toast.tone === 'error'
                ? 'border-rose-500/55 bg-slate-950/95 text-rose-200'
                : 'border-brand-400/45 bg-[var(--bg-modal-solid)] text-slate-100'
            }`}
          >
            <span>{toast.message}</span>
            {toast.actionLabel && toast.action && (
              <button
                type="button"
                onClick={() => {
                  const fn = toast.action;
                  dismissToast();
                  fn?.();
                }}
                className="inline-flex items-center gap-1 rounded-lg bg-brand-400/20 px-2.5 py-1 text-xs font-bold text-brand-200 transition hover:bg-brand-400/30"
              >
                <RotateCcw className="h-3 w-3" />
                {toast.actionLabel}
              </button>
            )}
            <button
              type="button"
              onClick={dismissToast}
              aria-label="Chiudi notifica"
              className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-800 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
