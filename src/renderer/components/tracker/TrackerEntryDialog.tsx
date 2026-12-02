import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight, X } from 'lucide-react';
import {
  formatSignedEuro,
  getBookmakerSuggestions,
  getEntryDate,
  getEntryEffectiveAmount,
  isManualEntry,
  isValidIsoDate,
  resolveBookmakerSourceId,
  round2,
  type BetEditDraft,
  type ManualEntryDraft,
  type ProfitEntryType,
} from '../../../shared/profitTracker';
import { betModeLabelIt } from '../../../shared/ratingWatch';
import type { TrackedBet, TrackedBetStatus } from '../../../shared/types';
import { formatEuro, formatOdds } from '../../utils/format';
import { BookmakerIcon } from '../BookmakerIcon';
import { CustomSelect } from '../CustomSelect';
import { SlidingPillTrack } from '../SlidingPillTrack';
import { useDialogFocus } from '../../utils/a11y';

export interface EntryDialogSavedPayload {
  date: string;
  mode: 'created' | 'updated';
  keepOpen: boolean;
}

interface TrackerEntryDialogProps {
  open: boolean;
  defaultDate: string;
  editingEntry: TrackedBet | null;
  usedBookmakers: readonly string[];
  onCreateManual: (draft: ManualEntryDraft) => Promise<void>;
  onUpdateEntry: (entry: TrackedBet, draft: BetEditDraft) => Promise<void>;
  onSaved: (payload: EntryDialogSavedPayload) => void;
  onClose: () => void;
}

function parseAmountText(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.');
  if (!cleaned || cleaned === '.') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

export const TrackerEntryDialog: React.FC<TrackerEntryDialogProps> = ({
  open,
  defaultDate,
  editingEntry,
  usedBookmakers,
  onCreateManual,
  onUpdateEntry,
  onSaved,
  onClose,
}) => {
  const isEditing = editingEntry !== null;
  const isEditingBet = editingEntry !== null && !isManualEntry(editingEntry);

  const [type, setType] = useState<ProfitEntryType>('gain');
  const [amountText, setAmountText] = useState<string>('');
  const [formDate, setFormDate] = useState<string>(defaultDate);
  const [bookmaker, setBookmaker] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [eventName, setEventName] = useState<string>('');
  const [betStatus, setBetStatus] = useState<TrackedBetStatus>('settled');
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const amountInputRef = useRef<HTMLInputElement>(null);
  const dialogPanelRef = useRef<HTMLDivElement>(null);

  useDialogFocus(open, dialogPanelRef, amountInputRef);

  const bookmakerSuggestions = useMemo(
    () => getBookmakerSuggestions(usedBookmakers),
    [usedBookmakers]
  );

  // Sincronizza lo stato del form ogni volta che il modale si apre o cambia la voce in modifica
  useEffect(() => {
    if (!open) return;

    if (editingEntry) {
      const effective = getEntryEffectiveAmount(editingEntry);
      setType(effective < 0 ? 'loss' : 'gain');
      setAmountText(String(Math.abs(effective)).replace('.', ','));
      setFormDate(getEntryDate(editingEntry));
      setBookmaker(editingEntry.bookmakerName ?? '');
      setNote(editingEntry.notes ?? '');
      setEventName(editingEntry.eventName ?? '');
      setBetStatus(editingEntry.status);
    } else {
      setType('gain');
      setAmountText('');
      setFormDate(defaultDate);
      setBookmaker('');
      setNote('');
      setEventName('');
      setBetStatus('settled');
    }

    setSubmitted(false);
    setSaving(false);
    setSaveError(null);

    const timer = window.setTimeout(() => {
      amountInputRef.current?.focus();
    }, 35);
    return () => window.clearTimeout(timer);
  }, [open, editingEntry, defaultDate]);

  // Chiusura con Esc
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const parsedAmount = useMemo(() => parseAmountText(amountText), [amountText]);

  const amountError = useMemo(() => {
    if (parsedAmount === null) return 'Inserisci un importo.';
    if (isEditingBet) {
      if (parsedAmount < 0) return "L'importo non può essere negativo.";
    } else if (parsedAmount <= 0) {
      return "L'importo deve essere maggiore di zero.";
    }
    if (parsedAmount > 1_000_000) return 'Importo troppo grande (max €1.000.000).';
    return null;
  }, [parsedAmount, isEditingBet]);

  const dateError = useMemo(
    () => (isValidIsoDate(formDate) ? null : 'Inserisci una data valida.'),
    [formDate]
  );

  const isValid = !amountError && !dateError;

  const previewAmount = useMemo(() => {
    const abs = parsedAmount !== null && parsedAmount > 0 ? round2(parsedAmount) : 0;
    if (abs === 0) return 0;
    return type === 'loss' ? -abs : abs;
  }, [parsedAmount, type]);

  const matchedBookmakerId = useMemo(() => resolveBookmakerSourceId(bookmaker), [bookmaker]);

  const handleAmountChange = (raw: string) => {
    // Permette numeri, punto o virgola decimale (max 1 separatore)
    let clean = raw.replace(/[^0-9.,]/g, '');
    const sepMatch = clean.match(/[.,]/);
    if (sepMatch && sepMatch.index !== undefined) {
      const idx = sepMatch.index;
      clean = clean.slice(0, idx + 1) + clean.slice(idx + 1).replace(/[.,]/g, '');
    }
    setAmountText(clean);
  };

  const handleSubmit = async (keepOpen = false) => {
    setSubmitted(true);
    if (!isValid || saving || parsedAmount === null) return;

    setSaving(true);
    setSaveError(null);
    try {
      if (editingEntry) {
        await onUpdateEntry(editingEntry, {
          date: formDate,
          type,
          amount: round2(parsedAmount),
          status: isEditingBet ? betStatus : 'settled',
          eventName: isEditingBet ? eventName : editingEntry.eventName,
          bookmaker,
          note,
        });
        onSaved({ date: formDate, mode: 'updated', keepOpen: false });
      } else {
        await onCreateManual({
          date: formDate,
          type,
          amount: round2(parsedAmount),
          bookmaker,
          note,
        });
        onSaved({ date: formDate, mode: 'created', keepOpen });
        if (keepOpen) {
          // Pronto per l'inserimento successivo: tipo, data e bookmaker restano; importo e note si azzerano
          setAmountText('');
          setNote('');
          setSubmitted(false);
          window.setTimeout(() => amountInputRef.current?.focus(), 20);
        }
      }
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Salvataggio non riuscito.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16, ease: 'easeOut' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="tracker-entry-dialog-title"
          data-testid="tracker-entry-dialog"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-[2px]"
        >
          <motion.div
            ref={dialogPanelRef}
            tabIndex={-1}
            initial={{ opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.17, ease: 'easeOut' }}
            className="modal-scroll relative w-full max-w-[490px] overflow-hidden rounded-2xl border border-brand-400/35 bg-[var(--bg-modal-solid)] shadow-2xl focus:outline-none"
          >
            <div className="aurora-bar h-[2px] w-full" />

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSubmit(false);
              }}
              noValidate
            >
              {/* Header */}
              <header className="flex items-start justify-between gap-3 border-b border-slate-800/80 px-5 py-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-brand-300">
                    {isEditing
                      ? isEditingBet
                        ? 'Modifica Operazione'
                        : 'Modifica'
                      : 'Inserimento'}
                  </p>
                  <h2
                    id="tracker-entry-dialog-title"
                    className="mt-0.5 font-display text-base font-bold text-white"
                  >
                    {isEditing
                      ? isEditingBet
                        ? 'Modifica operazione registrata'
                        : 'Modifica movimento'
                      : 'Nuovo movimento'}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Chiudi senza salvare"
                  title="Chiudi (Esc)"
                  className="rounded-xl border border-slate-800 bg-slate-900/80 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </header>

              {/* Body */}
              <div className="space-y-3.5 px-5 py-4">
                {/* Riepilogo sintetico se si sta modificando un'operazione da Eventi/Calcolatore */}
                {isEditingBet && editingEntry && (
                  <div className="rounded-xl border border-slate-800/90 bg-slate-950/75 px-3 py-2 text-[11px] text-slate-300">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-white">{editingEntry.marketLabel}</span>
                      <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-bold uppercase text-brand-300">
                        {betModeLabelIt(editingEntry.mode)}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap gap-x-2.5 gap-y-0.5 font-mono text-[10px] text-slate-400">
                      {editingEntry.stake > 0 && <span>Stake {formatEuro(editingEntry.stake)}</span>}
                      {editingEntry.backOdds > 0 && (
                        <span>Punta @{formatOdds(editingEntry.backOdds)}</span>
                      )}
                      {editingEntry.layOdds > 0 && (
                        <span>Banca @{formatOdds(editingEntry.layOdds)}</span>
                      )}
                      <span>Atteso {formatSignedEuro(editingEntry.expectedProfit)}</span>
                    </div>
                  </div>
                )}

                {/* Segmented control Guadagno / Perdita */}
                <SlidingPillTrack
                  activeKey={type}
                  pillClassName={`rounded-xl border shadow-inner ${
                    type === 'gain'
                      ? 'border-emerald-400/45 bg-emerald-500/20'
                      : 'border-rose-400/45 bg-rose-500/20'
                  }`}
                  className="grid grid-cols-2 rounded-xl border border-slate-800 bg-slate-950/90 p-1"
                >
                  <button
                    type="button"
                    data-pill-key="gain"
                    onClick={() => setType('gain')}
                    className={`relative z-10 flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                      type === 'gain' ? 'text-emerald-300' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <ArrowUpRight className="h-4 w-4" />
                    Guadagno
                  </button>
                  <button
                    type="button"
                    data-pill-key="loss"
                    onClick={() => setType('loss')}
                    className={`relative z-10 flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                      type === 'loss' ? 'text-rose-300' : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    <ArrowDownRight className="h-4 w-4" />
                    Perdita
                  </button>
                </SlidingPillTrack>

                {/* Importo + Data */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-300">Importo (€)</span>
                    <input
                      ref={amountInputRef}
                      type="text"
                      inputMode="decimal"
                      name="amount"
                      placeholder="0,00"
                      autoComplete="off"
                      value={amountText}
                      onChange={(e) => handleAmountChange(e.target.value)}
                      data-testid="tracker-entry-amount"
                      aria-invalid={submitted && Boolean(amountError)}
                      className={`h-10 rounded-xl border bg-slate-950/90 px-3 font-mono text-base font-bold text-white placeholder-slate-600 focus:outline-none ${
                        submitted && amountError
                          ? 'border-rose-500 focus:border-rose-400'
                          : 'border-slate-800 focus:border-brand-400'
                      }`}
                    />
                    {submitted && amountError && (
                      <span role="alert" className="text-[11px] font-medium text-rose-400">
                        {amountError}
                      </span>
                    )}
                  </label>

                  <label className="flex flex-col gap-1">
                    <span className="text-[11px] font-semibold text-slate-300">Data</span>
                    <input
                      type="date"
                      name="date"
                      value={formDate}
                      onChange={(e) => setFormDate(e.target.value)}
                      data-testid="tracker-entry-date"
                      aria-invalid={submitted && Boolean(dateError)}
                      className={`h-10 rounded-xl border bg-slate-950/90 px-3 font-mono text-xs font-semibold text-white [color-scheme:dark] focus:outline-none ${
                        submitted && dateError
                          ? 'border-rose-500 focus:border-rose-400'
                          : 'border-slate-800 focus:border-brand-400'
                      }`}
                    />
                    {submitted && dateError && (
                      <span role="alert" className="text-[11px] font-medium text-rose-400">
                        {dateError}
                      </span>
                    )}
                  </label>
                </div>

                {/* Evento & Stato (solo quando si modifica un'operazione salvata da Eventi/Calcolatore) */}
                {isEditingBet && (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-slate-300">
                        Evento / Descrizione
                      </span>
                      <input
                        type="text"
                        maxLength={140}
                        value={eventName}
                        onChange={(e) => setEventName(e.target.value)}
                        className="h-9 rounded-xl border border-slate-800 bg-slate-950/90 px-3 text-xs text-white placeholder-slate-500 focus:border-brand-400 focus:outline-none"
                      />
                    </label>

                    <div className="flex flex-col gap-1">
                      <span className="text-[11px] font-semibold text-slate-300">Stato</span>
                      <CustomSelect<TrackedBetStatus>
                        size="md"
                        value={betStatus}
                        onChange={setBetStatus}
                        options={[
                          { value: 'pending', label: 'In Corso', dotColor: 'bg-amber-400' },
                          {
                            value: 'won_bookie',
                            label: 'Vinta Bookmaker',
                            dotColor: 'bg-emerald-400',
                          },
                          {
                            value: 'won_exchange',
                            label: 'Vinta Exchange',
                            dotColor: 'bg-sky-400',
                          },
                          { value: 'refunded', label: 'Rimborsata', dotColor: 'bg-violet-400' },
                        ]}
                      />
                    </div>
                  </div>
                )}

                {/* Bookmaker opzionale con suggerimenti */}
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-300">
                    Bookmaker <em className="font-normal text-slate-500">(opzionale)</em>
                  </span>
                  <div className="relative flex items-center">
                    {matchedBookmakerId && (
                      <span className="pointer-events-none absolute left-2.5 flex items-center">
                        <BookmakerIcon sourceId={matchedBookmakerId} size={16} />
                      </span>
                    )}
                    <input
                      type="text"
                      name="bookmaker"
                      list="tracker-bookmakers-list"
                      maxLength={60}
                      autoComplete="off"
                      placeholder="es. Snai, Sisal, Betfair, GoldBet"
                      value={bookmaker}
                      onChange={(e) => setBookmaker(e.target.value)}
                      data-testid="tracker-entry-bookmaker"
                      className={`h-9 w-full rounded-xl border border-slate-800 bg-slate-950/90 pr-3 text-xs text-white placeholder-slate-500 focus:border-brand-400 focus:outline-none ${
                        matchedBookmakerId ? 'pl-8' : 'pl-3'
                      }`}
                    />
                  </div>
                  <datalist id="tracker-bookmakers-list">
                    {bookmakerSuggestions.map((name) => (
                      <option key={name} value={name} />
                    ))}
                  </datalist>
                </label>

                {/* Note opzionali */}
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-300">
                    Note <em className="font-normal text-slate-500">(opzionale)</em>
                  </span>
                  <input
                    type="text"
                    name="note"
                    maxLength={isEditingBet ? 200 : 120}
                    autoComplete="off"
                    placeholder="es. Bonus Sport, Abbonamento, Rimborso Serie A"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    data-testid="tracker-entry-note"
                    className="h-9 rounded-xl border border-slate-800 bg-slate-950/90 px-3 text-xs text-white placeholder-slate-500 focus:border-brand-400 focus:outline-none"
                  />
                </label>

                {saveError && (
                  <p
                    role="alert"
                    className="rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 py-2 text-xs font-medium text-rose-200"
                  >
                    {saveError}
                  </p>
                )}
              </div>

              {/* Footer con anteprima importo e pulsanti */}
              <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800/80 bg-slate-950/70 px-5 py-3.5">
                <div className="flex flex-col">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Verrà registrato
                  </span>
                  <span
                    className={`font-mono text-base font-extrabold tabular-nums ${
                      previewAmount > 0
                        ? 'text-emerald-400'
                        : previewAmount < 0
                        ? 'text-rose-400'
                        : 'text-slate-500'
                    }`}
                  >
                    {formatSignedEuro(previewAmount)}
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  {!isEditing && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSubmit(true)}
                      title="Salva e resta qui per inserire un altro movimento"
                      data-testid="tracker-entry-save-continue"
                      className="rounded-xl border border-slate-700/80 bg-slate-900/90 px-3 py-2 text-xs font-semibold text-slate-200 transition hover:border-brand-400/45 hover:text-white disabled:opacity-50"
                    >
                      Salva e continua
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={saving}
                    data-testid="tracker-entry-submit"
                    className="rounded-xl bg-gradient-to-r from-brand-300 to-accent-400 px-4 py-2 text-xs font-extrabold text-slate-950 shadow-glow transition hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
                  >
                    {saving
                      ? 'Salvataggio…'
                      : isEditing
                      ? 'Salva modifiche'
                      : 'Aggiungi'}
                  </button>
                </div>
              </footer>
            </form>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
