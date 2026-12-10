import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BellPlus,
  BookmarkPlus,
  Calculator,
  Check,
  ChevronDown,
  Copy,
  ExternalLink,
  Globe,
  Layers,
  RefreshCw,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import { calculateSingleMatch, computeAutoRolloverRating } from '../../shared/math';
import {
  formatAggregatorSourceTooltip,
  isChromiumVerifiedBookmaker,
  reevaluateRowStalenessAfterVerify,
} from '../../shared/quoteReliability';
import { todayIso } from '../../shared/profitTracker';
import type {
  BetMode,
  ChromiumSessionStatus,
  OddsmatcherRow,
  RolloverWalletRule,
  SourceId,
  TrackedBet,
  VerifyRowQuotesResult,
} from '../../shared/types';
import {
  formatEuro,
  formatEventTime,
  formatOdds,
  formatPct,
  formatQuoteAge,
  ratingTone,
} from '../utils/format';
import { playCopyTick } from '../utils/sound';
import { getSliderProgressStyle } from '../utils/a11y';
import { AnimatedNumber } from './AnimatedNumber';
import { BookmakerIcon } from './BookmakerIcon';
import { PayoffEquilibriumBar } from './MotionPrimitives';
import { NumericInput } from './NumericInput';
import { RolloverParamsPanel } from './RolloverParamsPanel';
import { SlidingPillTrack } from './SlidingPillTrack';

interface CalculatorDrawerProps {
  row: OddsmatcherRow | null;
  initialMode: BetMode;
  initialStake: number;
  drawerWidth: number;
  soundEnabled: boolean;
  snapshotRows?: OddsmatcherRow[];
  chromiumSession?: ChromiumSessionStatus;
  onActivateChromiumForBookmaker?: (sourceId: SourceId) => void;
  onClose: () => void;
  onSaveBet: (bet: Omit<TrackedBet, 'id' | 'createdAt'>) => void;
  onLockToMultiodds: (row: OddsmatcherRow) => void;
  onCreateRatingWatch?: (row: OddsmatcherRow) => void;
}

const MODES: Array<{ id: BetMode; label: string; hint: string }> = [
  { id: 'normal', label: 'Normale', hint: 'Qualificante / Soldi Reali' },
  { id: 'snr', label: 'Freebet SNR', hint: 'Bonus Stake Not Returned' },
  { id: 'sr', label: 'Bonus SR', hint: 'Bonus Reale Stake Returned' },
  { id: 'rf', label: 'Rimborso RF', hint: 'Cashback se perdente' },
  { id: 'rollover', label: 'Rollover', hint: 'Sblocco bonus a rigioco' },
];

export const CalculatorDrawer: React.FC<CalculatorDrawerProps> = ({
  row,
  initialMode,
  initialStake,
  drawerWidth,
  soundEnabled,
  snapshotRows,
  chromiumSession,
  onActivateChromiumForBookmaker,
  onClose,
  onSaveBet,
  onLockToMultiodds,
  onCreateRatingWatch,
}) => {
  const [renderedRow, setRenderedRow] = useState<OddsmatcherRow | null>(row);
  const [openCycle, setOpenCycle] = useState(0);
  const [mode, setMode] = useState<BetMode>(initialMode);
  const [stake, setStake] = useState(initialStake);
  const [backOdds, setBackOdds] = useState(row?.backOdds ?? 2.0);
  const [layOdds, setLayOdds] = useState(row?.layOdds ?? 2.04);
  const [commissionPct, setCommissionPct] = useState((row?.commission ?? 0.045) * 100);
  const [refundAmount, setRefundAmount] = useState(initialStake);
  const [refundRetention, setRefundRetention] = useState(70);
  const [realBalance, setRealBalance] = useState(initialStake || 50);
  const [bonusBalance, setBonusBalance] = useState(initialStake || 50);
  const [rolloverRemaining, setRolloverRemaining] = useState((initialStake || 50) * 6);
  const [autoEstimatedRating, setAutoEstimatedRating] = useState(true);
  const [manualEstimatedRating, setManualEstimatedRating] = useState(96);
  const [rolloverWalletRule, setRolloverWalletRule] = useState<RolloverWalletRule>('mixed');
  const [balanceBias, setBalanceBias] = useState(0);
  const [showBalance, setShowBalance] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const [trackerDate, setTrackerDate] = useState<string>(() => todayIso());
  const [trackerStatus, setTrackerStatus] = useState<'pending' | 'settled'>('pending');
  const [liveLiquidity, setLiveLiquidity] = useState(row?.liquidity ?? 0);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<VerifyRowQuotesResult | null>(null);
  const [verifyError, setVerifyError] = useState<string | null>(null);

  const userEditedBackRef = useRef(false);
  const userEditedLayRef = useRef(false);
  const verifySeqRef = useRef(0);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const copyBtnRef = useRef<HTMLButtonElement>(null);
  const pressedOutsideRef = useRef(false);
  const rowRef = useRef(row);
  rowRef.current = row;

  const rowId = row?.id ?? null;

  // Keep last row rendered briefly while closing so top-layer CSS exit transition stays smooth
  useEffect(() => {
    if (row) {
      setRenderedRow(row);
      return;
    }
    const timer = window.setTimeout(() => {
      setRenderedRow(null);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [row]);

  // Synchronize native <dialog> modal top-layer state
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (row) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {
          // Ignore if already open in top layer
        }
        setOpenCycle((c) => c + 1);
        window.requestAnimationFrame(() => {
          copyBtnRef.current?.focus({ preventScroll: true });
        });
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [row]);

  // Fallback light-dismiss for runtimes without native <dialog closedby="any"> (e.g. Chromium < 134)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    const onPointerDown = (e: PointerEvent) => {
      pressedOutsideRef.current = dialog.open && isOutside(e);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutsideRef.current && dialog.open && isOutside(e)) {
        pressedOutsideRef.current = false;
        onClose();
        return;
      }
      pressedOutsideRef.current = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, [onClose]);

  const runLiveVerify = useCallback(async (targetRow: OddsmatcherRow, forceApply = false) => {
    const api = window.oddspulse?.verifyRowQuotes;
    if (!api) return;
    const seq = ++verifySeqRef.current;
    setVerifying(true);
    setVerifyError(null);
    try {
      const res = await api({
        rowId: targetRow.id,
        eventKey: targetRow.eventKey,
        sport: targetRow.sport,
        eventName: targetRow.eventName,
        homeTeam: targetRow.homeTeam,
        awayTeam: targetRow.awayTeam,
        startTime: targetRow.startTime,
        marketType: targetRow.marketType,
        selectionKey: targetRow.selectionKey,
        bookmakerId: targetRow.bookmakerId,
        bookmakerName: targetRow.bookmakerName,
        bookmakerEventId: targetRow.bookmakerEventId,
        bookmakerMarketId: targetRow.bookmakerMarketId,
        bookmakerMetadata: targetRow.bookmakerMetadata,
        bookmakerSwapped: targetRow.bookmakerSwapped,
        previousBackOdds: targetRow.backOdds,
        exchangeId: targetRow.exchangeId,
        exchangeName: targetRow.exchangeName,
        exchangeEventId: targetRow.exchangeEventId,
        exchangeMarketId: targetRow.exchangeMarketId,
        exchangeMetadata: targetRow.exchangeMetadata,
        exchangeSwapped: targetRow.exchangeSwapped,
        previousLayOdds: targetRow.layOdds,
        previousLiquidity: targetRow.liquidity,
      });
      if (verifySeqRef.current !== seq) return;
      setVerifyResult(res);
      if (res.bookmaker.liveOdds && (forceApply || !userEditedBackRef.current)) {
        setBackOdds(res.bookmaker.liveOdds);
        if (forceApply) userEditedBackRef.current = false;
      }
      if (res.exchange.liveOdds && (forceApply || !userEditedLayRef.current)) {
        setLayOdds(res.exchange.liveOdds);
        if (forceApply) userEditedLayRef.current = false;
      }
      if (res.exchange.liveLiquidity !== undefined) {
        setLiveLiquidity(res.exchange.liveLiquidity);
      }
    } catch (err) {
      if (verifySeqRef.current !== seq) return;
      setVerifyError(err instanceof Error ? err.message : 'Verifica live non riuscita');
    } finally {
      if (verifySeqRef.current === seq) {
        setVerifying(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!row) {
      verifySeqRef.current++;
      setVerifying(false);
      setVerifyResult(null);
      setVerifyError(null);
      return;
    }
    userEditedBackRef.current = false;
    userEditedLayRef.current = false;
    setMode(initialMode);
    setStake(initialStake);
    setBackOdds(row.backOdds);
    setLayOdds(row.layOdds);
    setLiveLiquidity(row.liquidity);
    setCommissionPct(Math.round(row.commission * 1000) / 10);
    setRefundAmount(initialStake);
    setBalanceBias(0);
    setShowBalance(false);
    setSaved(false);
    setTrackerDate(todayIso());
    setTrackerStatus('pending');
    setVerifyResult(null);
    setVerifyError(null);
    void runLiveVerify(row, false);
    // Reset only when opening a new row (or reopening after close), not on background scrape refreshes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rowId]);

  const isDrawerVisible = Boolean(row || renderedRow);

  const autoRatingInfo = useMemo(() => {
    if (!isDrawerVisible || mode !== 'rollover') {
      return { estimatedRating: 96, source: 'default' as const, sampleCount: 0 };
    }
    return computeAutoRolloverRating({
      rows: snapshotRows,
      currentBackOdds: backOdds,
      currentLayOdds: layOdds,
      currentCommission: commissionPct / 100,
    });
  }, [isDrawerVisible, mode, snapshotRows, backOdds, layOdds, commissionPct]);

  const effectiveEstimatedRating = autoEstimatedRating
    ? autoRatingInfo.estimatedRating
    : manualEstimatedRating;

  const calc = useMemo(
    () =>
      calculateSingleMatch({
        mode,
        stake,
        backOdds,
        layOdds,
        commission: commissionPct / 100,
        refundAmount,
        refundRetention,
        realBalance,
        bonusBalance,
        rolloverRemaining,
        estimatedRating: effectiveEstimatedRating,
        rolloverWalletRule,
        balanceBias,
      }),
    [
      mode,
      stake,
      backOdds,
      layOdds,
      commissionPct,
      refundAmount,
      refundRetention,
      realBalance,
      bonusBalance,
      rolloverRemaining,
      effectiveEstimatedRating,
      rolloverWalletRule,
      balanceBias,
    ]
  );

  const activeRow = row ?? renderedRow;

  const handleCopyLay = async () => {
    try {
      await navigator.clipboard.writeText(calc.layStake.toFixed(2));
      setCopied(true);
      if (soundEnabled) playCopyTick();
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  const handleSave = () => {
    if (!activeRow) return;
    onSaveBet({
      date: trackerDate || todayIso(),
      entryKind: 'bet',
      eventName: activeRow.eventName,
      league: activeRow.league,
      sport: activeRow.sport,
      marketLabel: activeRow.marketLabel,
      selectionLabel: activeRow.selectionLabel,
      type: 'single',
      mode,
      bookmakerName: activeRow.bookmakerName,
      exchangeName: activeRow.exchangeName,
      stake,
      backOdds,
      layOdds,
      layStake: calc.layStake,
      liability: calc.liability,
      commission: commissionPct / 100,
      expectedProfit: calc.expectedProfit,
      rating: calc.rating,
      status: trackerStatus,
      realizedProfit: calc.expectedProfit,
      ...(mode === 'rollover' && calc.rollover
        ? {
            notes: `Rollover €${calc.rollover.rolloverBefore}→€${calc.rollover.rolloverAfter} • Real €${calc.rollover.realBalance} + Bonus €${calc.rollover.bonusBalance} @ ${calc.rollover.estimatedRating}%`,
          }
        : {}),
    });
    setSaved(true);
    if (soundEnabled) playCopyTick();
  };

  const effectiveLiquidity = liveLiquidity > 0 ? liveLiquidity : activeRow?.liquidity ?? 0;
  const liqInsufficient = activeRow
    ? calc.layStake > effectiveLiquidity && effectiveLiquidity > 0
    : false;
  const maxBar = Math.max(
    1,
    Math.abs(calc.bookieWinProfit),
    Math.abs(calc.exchangeWinProfit)
  );

  const verifySuspended = Boolean(
    verifyResult &&
      (verifyResult.bookmaker.status === 'suspended' || verifyResult.exchange.status === 'suspended')
  );
  const verifyChanged = Boolean(
    verifyResult &&
      !verifySuspended &&
      (verifyResult.bookmaker.status === 'changed' || verifyResult.exchange.status === 'changed')
  );
  const verifyConfirmed = Boolean(
    verifyResult &&
      !verifySuspended &&
      !verifyChanged &&
      (verifyResult.bookmaker.status === 'confirmed' || verifyResult.exchange.status === 'confirmed')
  );
  const verifyHasPendingManualSync = Boolean(
    verifyResult &&
      ((verifyResult.bookmaker.liveOdds &&
        Math.abs(verifyResult.bookmaker.liveOdds - backOdds) >= 0.005) ||
        (verifyResult.exchange.liveOdds &&
          Math.abs(verifyResult.exchange.liveOdds - layOdds) >= 0.005))
  );
  const effectiveCacheAgeSec = Math.max(
    verifyResult?.bookmaker.cacheAgeSec ?? activeRow?.bookmakerCacheAgeSec ?? 0,
    verifyResult?.exchange.cacheAgeSec ?? activeRow?.exchangeCacheAgeSec ?? 0
  );
  const isBookmakerAggregator = Boolean(
    verifyResult?.bookmaker.isAggregator ?? activeRow?.bookmakerIsAggregator
  );
  const effectiveConsensusOdds =
    verifyResult?.updatedRow?.bookmakerConsensusOdds ?? activeRow?.bookmakerConsensusOdds;
  const effectiveSuspectStale = useMemo(() => {
    if (!activeRow || !isBookmakerAggregator) return false;
    const baseFlag = verifyResult?.updatedRow
      ? Boolean(verifyResult.updatedRow.bookmakerSuspectStale)
      : Boolean(activeRow.bookmakerSuspectStale);
    if (!userEditedBackRef.current && !userEditedLayRef.current) {
      return baseFlag;
    }
    if (!baseFlag && !effectiveConsensusOdds) return false;
    const rawRating = layOdds > 1 ? (backOdds / layOdds) * 100 : 0;
    const commDec = commissionPct / 100;
    const ratingNormal =
      layOdds > commDec ? ((backOdds * (1 - commDec)) / (layOdds - commDec)) * 100 : 0;
    return reevaluateRowStalenessAfterVerify({
      isAggregator: true,
      backOdds,
      layOdds,
      ratingNormal,
      rawRating,
      previousConsensusOdds: effectiveConsensusOdds,
      cacheAgeSec: effectiveCacheAgeSec,
    }).suspectStale;
  }, [
    activeRow,
    isBookmakerAggregator,
    verifyResult,
    effectiveConsensusOdds,
    backOdds,
    layOdds,
    commissionPct,
    effectiveCacheAgeSec,
  ]);
  const rowFreshness = activeRow ? formatQuoteAge(activeRow.updatedAt) : null;

  const safeWidth = Number.isFinite(drawerWidth) ? drawerWidth : 820;
  const modalMaxWidth = Math.round(Math.max(460, Math.min(920, safeWidth)) / 2) * 2;

  const verifyChangeDetails = verifyResult
    ? [
        verifyResult.bookmaker.status === 'changed' &&
        verifyResult.bookmaker.liveOdds &&
        Math.abs(verifyResult.bookmaker.liveOdds - verifyResult.bookmaker.previousOdds) >= 0.005
          ? `Punta ${formatOdds(verifyResult.bookmaker.previousOdds)}→${formatOdds(
              verifyResult.bookmaker.liveOdds
            )}`
          : null,
        verifyResult.exchange.status === 'changed' &&
        verifyResult.exchange.liveOdds &&
        Math.abs(verifyResult.exchange.liveOdds - verifyResult.exchange.previousOdds) >= 0.005
          ? `Banca ${formatOdds(verifyResult.exchange.previousOdds)}→${formatOdds(
              verifyResult.exchange.liveOdds
            )}`
          : verifyResult.exchange.status === 'changed' &&
            verifyResult.exchange.liveLiquidity !== undefined &&
            verifyResult.exchange.previousLiquidity !== undefined
          ? `Liq ${formatEuro(verifyResult.exchange.previousLiquidity)}→${formatEuro(
              verifyResult.exchange.liveLiquidity
            )}`
          : null,
      ]
        .filter(Boolean)
        .join(' · ')
    : '';

  const eventTime = activeRow ? formatEventTime(activeRow.startTime) : null;

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="calc-drawer-title"
      data-testid="calculator-modal"
      {...({ closedby: 'any' } as Record<string, string>)}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClose={() => {
        if (rowRef.current) onClose();
      }}
      style={{ '--calc-modal-max-w': `${modalMaxWidth}px` } as React.CSSProperties}
      className="calc-modal-dialog focus:outline-none"
    >
      {activeRow && (
        <div className="calc-modal-shell relative flex max-h-[calc(100dvh-3.5rem)] w-full flex-col overflow-hidden rounded-2xl border border-brand-400/35 bg-[var(--bg-modal-solid)] shadow-[0_24px_80px_rgba(0,0,0,0.88),0_0_40px_-14px_rgb(var(--brand-400)/0.3)]">
          {/* Luminous top hairline */}
          <div className="aurora-bar h-[2px] w-full shrink-0" />

          {/* Clean, Airy Header: Selection Title, Match Metadata & Close Button */}
          <header className="calc-section-pad shrink-0 border-b border-slate-800/80 py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-1 items-start gap-2.5">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-brand-400/30 bg-brand-400/15 text-brand-300">
                  <Calculator className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h1
                      id="calc-drawer-title"
                      className="truncate font-display text-base font-bold leading-tight text-white"
                    >
                      {activeRow.selectionLabel}
                    </h1>
                    <span className="rounded-md border border-slate-700/75 bg-slate-900/85 px-2 py-0.5 text-[11px] font-semibold text-brand-200">
                      {activeRow.marketLabel}
                    </span>
                    {calc.rating >= 100 && mode === 'normal' && (
                      <span className="surebet-badge rounded-full px-2 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                        SUREBET
                      </span>
                    )}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-300">
                    <span className="truncate font-medium text-slate-100">{activeRow.eventName}</span>
                    <span className="text-slate-600">•</span>
                    <span className="truncate text-slate-400">{activeRow.league}</span>
                    {eventTime && (
                      <>
                        <span className="text-slate-600">•</span>
                        <span className="whitespace-nowrap font-mono text-[11px] text-slate-400">
                          {eventTime.date} {eventTime.time}
                        </span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi calcolatore"
                data-testid="close-calculator"
                className="shrink-0 rounded-xl border border-transparent p-2 text-slate-400 transition hover:border-slate-700/80 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </header>

          {/* Body: Comfortable Two-Column Operational Deck */}
          <div className="calc-section-pad modal-scroll scroll-shadow-y flex-1 space-y-3.5 overflow-y-auto py-3.5">
            {/* Operational Context Bar inside modal: Bookmaker vs Exchange + Live Quote Verification */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-slate-800/85 bg-slate-900/60 px-3.5 py-2.5">
              <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
                {activeRow.bookmakerUrl ? (
                  <button
                    type="button"
                    onClick={() => void window.oddspulse?.openExternal(activeRow.bookmakerUrl!)}
                    title={`Apri ${activeRow.bookmakerName}`}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold text-white transition hover:brightness-125"
                    style={{
                      backgroundColor: `${activeRow.bookmakerColor}28`,
                      border: `1px solid ${activeRow.bookmakerColor}66`,
                    }}
                  >
                    <BookmakerIcon sourceId={activeRow.bookmakerId} size={18} className="shrink-0 rounded-[5px]" />
                    <span className="max-w-[140px] truncate">{activeRow.bookmakerName}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                  </button>
                ) : (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold text-white"
                    style={{
                      backgroundColor: `${activeRow.bookmakerColor}28`,
                      border: `1px solid ${activeRow.bookmakerColor}66`,
                    }}
                  >
                    <BookmakerIcon sourceId={activeRow.bookmakerId} size={18} className="shrink-0 rounded-[5px]" />
                    <span className="max-w-[140px] truncate">{activeRow.bookmakerName}</span>
                  </span>
                )}

                <span className="text-[11px] font-medium text-slate-500">vs</span>

                {activeRow.exchangeUrl ? (
                  <button
                    type="button"
                    onClick={() => void window.oddspulse?.openExternal(activeRow.exchangeUrl!)}
                    title={`Apri ${activeRow.exchangeName}`}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold text-white transition hover:brightness-125"
                    style={{
                      backgroundColor: `${activeRow.exchangeColor}26`,
                      border: `1px solid ${activeRow.exchangeColor}66`,
                    }}
                  >
                    <BookmakerIcon sourceId={activeRow.exchangeId} size={18} className="shrink-0 rounded-[5px]" />
                    <span className="max-w-[160px] truncate">{activeRow.exchangeName}</span>
                    <ExternalLink className="h-3 w-3 shrink-0 opacity-75" aria-hidden="true" />
                  </button>
                ) : (
                  <span
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 font-semibold text-white"
                    style={{
                      backgroundColor: `${activeRow.exchangeColor}26`,
                      border: `1px solid ${activeRow.exchangeColor}66`,
                    }}
                  >
                    <BookmakerIcon sourceId={activeRow.exchangeId} size={18} className="shrink-0 rounded-[5px]" />
                    <span className="max-w-[160px] truncate">{activeRow.exchangeName}</span>
                  </span>
                )}
              </div>

              {/* Live Quote Verification Pill */}
              <div
                data-testid="calc-live-verify-bar"
                data-tooltip-tone={
                  verifySuspended
                    ? 'danger'
                    : verifyChanged || (verifyConfirmed && isBookmakerAggregator)
                    ? 'warning'
                    : undefined
                }
                title={
                  verifySuspended
                    ? `Mercato sospeso o quota non disponibile (${verifyResult?.bookmaker.status === 'suspended' ? activeRow.bookmakerName : ''}${verifyResult?.bookmaker.status === 'suspended' && verifyResult?.exchange.status === 'suspended' ? ' e ' : ''}${verifyResult?.exchange.status === 'suspended' ? activeRow.exchangeName : ''})`
                    : verifyChanged && verifyChangeDetails
                    ? `Quote aggiornate live (${verifyResult?.durationMs ?? 0}ms): ${verifyChangeDetails}`
                    : verifyConfirmed && verifyResult && isBookmakerAggregator
                    ? effectiveSuspectStale
                      ? `Verifica parziale (quota sospetta) • Exchange confermato in tempo reale, ma ${activeRow.bookmakerName} usa un feed aggregatore ADM disallineato dalle fonti dirette. Verifica la quota sul sito prima di bancare.`
                      : `Verifica parziale (${verifyResult.durationMs}ms) • ${activeRow.exchangeName} confermato in tempo reale; ${activeRow.bookmakerName} è letto da feed aggregatore ADM (possibile scarto di alcuni minuti dal sito ufficiale)`
                    : verifyConfirmed && verifyResult
                    ? `Quote confermate live sui server diretti (${verifyResult.durationMs}ms)${effectiveCacheAgeSec >= 60 ? ` · Feed cache ~${Math.round(effectiveCacheAgeSec / 60)}m` : ''}`
                    : verifyError
                    ? `Verifica live non disponibile (${verifyError})`
                    : isBookmakerAggregator
                    ? formatAggregatorSourceTooltip(activeRow.bookmakerName)
                    : `Aggiornamento quota: ${rowFreshness?.label ?? '--'}`
                }
                className={`flex max-w-full items-center gap-2 rounded-lg border px-2.5 py-1 text-[11px] ${
                  verifySuspended
                    ? 'border-rose-500/45 bg-rose-500/15 text-rose-200'
                    : verifyChanged
                    ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
                    : verifyConfirmed && isBookmakerAggregator
                    ? effectiveSuspectStale
                      ? 'border-amber-400/55 bg-amber-500/15 text-amber-200'
                      : 'border-amber-400/35 bg-amber-500/10 text-amber-100'
                    : verifyConfirmed
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-200'
                    : 'border-slate-800/90 bg-slate-950/75 text-slate-300'
                }`}
              >
                {verifying ? (
                  <>
                    <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0 animate-spin text-brand-300" />
                    <span className="truncate font-semibold text-brand-200">Verifica live...</span>
                  </>
                ) : verifySuspended ? (
                  <>
                    <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                    <span className="truncate font-semibold">Mercato sospeso</span>
                  </>
                ) : verifyChanged && verifyResult ? (
                  <>
                    <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span className="truncate font-semibold">
                      {verifyChangeDetails || 'Quote aggiornate'}
                    </span>
                  </>
                ) : verifyConfirmed && verifyResult && isBookmakerAggregator ? (
                  <>
                    {effectiveSuspectStale ? (
                      <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    ) : (
                      <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-amber-300" />
                    )}
                    <span className="truncate font-semibold">
                      {effectiveSuspectStale ? 'Feed ADM · Sospetta' : 'Exch OK · Feed ADM'}
                    </span>
                  </>
                ) : verifyConfirmed && verifyResult ? (
                  <>
                    <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span className="truncate font-semibold">
                      Confermate{' '}
                      <span className="font-mono font-normal tabular-nums opacity-80">
                        {verifyResult.durationMs}ms
                      </span>
                    </span>
                    {effectiveCacheAgeSec >= 60 && (
                      <span className="shrink-0 rounded bg-amber-500/20 px-1 py-px font-mono text-[10px] text-amber-200">
                        ~{Math.round(effectiveCacheAgeSec / 60)}m
                      </span>
                    )}
                  </>
                ) : verifyError ? (
                  <>
                    <AlertTriangle aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                    <span className="truncate text-amber-200">Verifica N/D</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate text-slate-400">
                      {rowFreshness?.label ?? '--'}
                    </span>
                  </>
                )}

                {verifyHasPendingManualSync && verifyResult && (
                  <button
                    type="button"
                    data-testid="calc-apply-live-btn"
                    onClick={() => {
                      if (verifyResult.bookmaker.liveOdds) {
                        setBackOdds(verifyResult.bookmaker.liveOdds);
                        userEditedBackRef.current = false;
                      }
                      if (verifyResult.exchange.liveOdds) {
                        setLayOdds(verifyResult.exchange.liveOdds);
                        userEditedLayRef.current = false;
                      }
                    }}
                    className="shrink-0 rounded-md border border-amber-400/50 bg-amber-400/20 px-2 py-0.5 text-[10px] font-bold text-amber-100 transition hover:bg-amber-400/35"
                  >
                    Applica
                  </button>
                )}

                <button
                  type="button"
                  data-testid="calc-reverify-btn"
                  disabled={verifying}
                  onClick={() => {
                    const target = rowRef.current;
                    if (target) {
                      void runLiveVerify(
                        { ...target, backOdds, layOdds, liquidity: effectiveLiquidity },
                        true
                      );
                    }
                  }}
                  title="Ricontrolla subito le quote attuali su bookmaker ed exchange"
                  className="ml-0.5 inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-700/80 bg-slate-950/80 px-2 py-0.5 text-[10px] font-semibold text-slate-200 transition hover:border-brand-400/50 hover:text-brand-200 disabled:opacity-50"
                >
                  <RefreshCw aria-hidden="true" className={`h-3 w-3 ${verifying ? 'animate-spin' : ''}`} />
                  <span>Ricontrolla</span>
                </button>

                {isBookmakerAggregator &&
                  isChromiumVerifiedBookmaker(activeRow.bookmakerId) &&
                  onActivateChromiumForBookmaker &&
                  chromiumSession?.targetSourceId !== activeRow.bookmakerId && (
                    <button
                      type="button"
                      data-testid="calc-activate-chromium-btn"
                      onClick={() => onActivateChromiumForBookmaker(activeRow.bookmakerId)}
                      title={`Attiva la sessione browser Chromium diretta verificata per ${activeRow.bookmakerName} (quote JSON in tempo reale a ritardo zero)`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-md border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-200 transition hover:border-emerald-300/75 hover:bg-emerald-500/25 hover:text-white"
                    >
                      <Globe aria-hidden="true" className="h-3 w-3 shrink-0" />
                      <span>Chromium Diretta</span>
                    </button>
                  )}
              </div>
            </div>

            {effectiveSuspectStale && (
              <div
                role="status"
                data-testid="calc-suspect-stale-warning"
                className="flex items-start gap-2.5 rounded-xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-100"
              >
                <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                <div className="min-w-0 leading-relaxed">
                  <span className="font-bold text-amber-200">
                    Possibile quota non aggiornata sul feed aggregatore:
                  </span>{' '}
                  {effectiveConsensusOdds && effectiveConsensusOdds > 1.01 ? (
                    <>
                      le fonti dirette in tempo reale prezzano questo esito intorno a{' '}
                      <strong className="font-mono text-white">
                        @{formatOdds(effectiveConsensusOdds)}
                      </strong>{' '}
                      (contro{' '}
                      <strong className="font-mono text-amber-200">@{formatOdds(backOdds)}</strong>{' '}
                      riportato dal feed per {activeRow.bookmakerName}).
                    </>
                  ) : (
                    <>
                      la quota di {activeRow.bookmakerName} proviene da un feed comparatore esterno
                      e risulta nettamente fuori mercato rispetto all&apos;Exchange live.
                    </>
                  )}{' '}
                  Verifica sempre la quota reale su <strong>{activeRow.bookmakerName}</strong> prima
                  di piazzare la bancata.
                </div>
              </div>
            )}

            {/* Mode Selector */}
            <SlidingPillTrack
              activeKey={mode}
              measureDep={`${modalMaxWidth}-${activeRow.id}-${openCycle}`}
              pillClassName="rounded-lg bg-gradient-to-r from-brand-300 to-accent-400 shadow-glow"
              className="calc-mode-track rounded-xl border border-slate-800/80 bg-slate-950/80 p-1"
            >
              {MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-pill-key={m.id}
                  onClick={() => setMode(m.id)}
                  className={`relative z-10 rounded-lg px-2 py-1.5 text-center text-xs font-semibold transition ${
                    mode === m.id ? 'text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                  title={m.hint}
                >
                  {m.label}
                </button>
              ))}
            </SlidingPillTrack>

            {/* Two-Column Adaptive Main Grid */}
            <div className="calc-main-grid">
              {/* LEFT COLUMN: Inputs, Extra Mode Params & Secondary Balance Disclosure */}
              <div className="min-w-0 space-y-3">
                {/* 2x2 Inputs Grid */}
                <div className="calc-inputs-grid">
                  {/* Stake */}
                  <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3">
                    <div className="flex items-center justify-between gap-1">
                      <label
                        htmlFor="calc-stake-input"
                        className="shrink-0 text-[11px] font-semibold text-slate-300"
                      >
                        {mode === 'snr'
                          ? 'Freebet €'
                          : mode === 'rollover'
                          ? 'Roll. €'
                          : 'Puntata €'}
                      </label>
                      <div className="flex shrink-0 gap-0.5">
                        {[10, 25, 50, 100].map((amt) => (
                          <button
                            key={amt}
                            type="button"
                            onClick={() => {
                              setStake(amt);
                              if (mode === 'rf') setRefundAmount(amt);
                            }}
                            className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums transition ${
                              Math.abs(stake - amt) < 0.05
                                ? 'border border-brand-400/50 bg-brand-400/25 text-brand-100'
                                : 'bg-slate-950/80 text-slate-400 hover:text-white'
                            }`}
                          >
                            {amt}
                          </button>
                        ))}
                      </div>
                    </div>
                    <NumericInput
                      id="calc-stake-input"
                      data-testid="calc-stake-input"
                      min={0}
                      value={stake}
                      onChange={setStake}
                      placeholder="50"
                      className="mt-2 w-full rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-2 font-mono text-[15px] font-bold tabular-nums text-white focus:border-brand-400 focus:outline-none"
                    />
                  </div>

                  {/* Commission */}
                  <div className="rounded-xl border border-slate-800/90 bg-slate-900/70 p-3">
                    <div className="flex items-center justify-between gap-1">
                      <label
                        htmlFor="calc-comm-input"
                        className="shrink-0 text-[11px] font-semibold text-slate-300"
                      >
                        Comm. %
                      </label>
                      <div className="flex shrink-0 gap-0.5">
                        {[
                          { l: '4.5%', v: 4.5, t: 'Betfair IT (4.5%)' },
                          { l: '5%', v: 5, t: 'Betflag EX (5%)' },
                          { l: '2%', v: 2, t: 'Smarkets / Promo (2%)' },
                        ].map((p) => (
                          <button
                            key={p.l}
                            type="button"
                            title={p.t}
                            onClick={() => setCommissionPct(p.v)}
                            className={`whitespace-nowrap rounded px-1.5 py-0.5 font-mono text-[10px] font-bold tabular-nums transition ${
                              Math.abs(commissionPct - p.v) < 0.05
                                ? 'border border-amber-400/50 bg-amber-400/25 text-amber-100'
                                : 'bg-slate-950/80 text-slate-400 hover:text-white'
                            }`}
                          >
                            {p.l}
                          </button>
                        ))}
                      </div>
                    </div>
                    <NumericInput
                      id="calc-comm-input"
                      min={0}
                      max={20}
                      value={commissionPct}
                      onChange={setCommissionPct}
                      placeholder="4.5"
                      className="mt-2 w-full rounded-lg border border-slate-700/80 bg-slate-950/90 px-3 py-2 font-mono text-[15px] font-bold tabular-nums text-amber-300 focus:border-brand-400 focus:outline-none"
                    />
                  </div>

                  {/* Back Odds */}
                  <div className="rounded-xl border border-blue-500/25 bg-slate-900/70 p-3">
                    <div className="flex items-center justify-between gap-1">
                      <label
                        htmlFor="calc-back-odds-input"
                        className="truncate text-[11px] font-semibold text-blue-300"
                      >
                        Quota Punta
                      </label>
                      <span className="truncate text-[10px] font-medium text-slate-400">
                        {activeRow.bookmakerName}
                      </span>
                    </div>
                    <NumericInput
                      id="calc-back-odds-input"
                      min={1.01}
                      value={backOdds}
                      onChange={(v) => {
                        userEditedBackRef.current = true;
                        setBackOdds(v);
                      }}
                      placeholder="2.00"
                      className="mt-2 w-full rounded-lg border border-blue-500/40 bg-blue-950/40 px-3 py-2 font-mono text-[15px] font-bold tabular-nums text-blue-100 focus:border-blue-400 focus:outline-none"
                    />
                  </div>

                  {/* Lay Odds */}
                  <div className="rounded-xl border border-rose-500/25 bg-slate-900/70 p-3">
                    <div className="flex items-center justify-between gap-1">
                      <label
                        htmlFor="calc-lay-odds-input"
                        className="truncate text-[11px] font-semibold text-rose-300"
                      >
                        Quota Banca
                      </label>
                      <span
                        className={`shrink-0 font-mono text-[10px] font-semibold tabular-nums ${
                          liqInsufficient ? 'text-amber-300' : 'text-slate-400'
                        }`}
                      >
                        Liq {formatEuro(effectiveLiquidity)}
                      </span>
                    </div>
                    <NumericInput
                      id="calc-lay-odds-input"
                      min={1.01}
                      value={layOdds}
                      onChange={(v) => {
                        userEditedLayRef.current = true;
                        setLayOdds(v);
                      }}
                      placeholder="2.04"
                      className="mt-2 w-full rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 font-mono text-[15px] font-bold tabular-nums text-rose-100 focus:border-rose-400 focus:outline-none"
                    />
                  </div>
                </div>

                {/* RF Mode Extra Parameters */}
                <AnimatePresence initial={false}>
                  {mode === 'rf' && (
                    <motion.div
                      key="calc-drawer-rf"
                      data-testid="drawer-rf-panel"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="grid grid-cols-2 gap-2 rounded-xl border border-accent-500/35 bg-accent-600/15 p-2.5">
                        <div>
                          <label
                            htmlFor="calc-rf-amount-input"
                            className="text-[11px] font-semibold text-accent-200"
                          >
                            Bonus Rimborso (€)
                          </label>
                          <NumericInput
                            id="calc-rf-amount-input"
                            min={0}
                            value={refundAmount}
                            onChange={setRefundAmount}
                            placeholder="50"
                            className="mt-1 w-full rounded-lg border border-accent-500/40 bg-slate-950/90 px-2.5 py-1 font-mono text-sm font-bold tabular-nums text-white focus:border-accent-400 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="calc-rf-retention-input"
                            className="text-[11px] font-semibold text-accent-200"
                          >
                            Ritenzione Bonus (%)
                          </label>
                          <NumericInput
                            id="calc-rf-retention-input"
                            min={0}
                            max={100}
                            value={refundRetention}
                            onChange={setRefundRetention}
                            placeholder="70"
                            className="mt-1 w-full rounded-lg border border-accent-500/40 bg-slate-950/90 px-2.5 py-1 font-mono text-sm font-bold tabular-nums text-white focus:border-accent-400 focus:outline-none"
                          />
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Insufficient Liquidity Alert */}
                <AnimatePresence initial={false}>
                  {liqInsufficient && (
                    <motion.div
                      key="calc-drawer-liq-warn"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: 'auto' }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                      className="overflow-hidden"
                    >
                      <div className="flex items-center gap-2 rounded-xl border border-amber-500/45 bg-amber-500/15 px-3 py-2 text-[11px] leading-snug text-amber-200">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                        <span>
                          Liquidità immediata (
                          <strong className="font-mono tabular-nums">
                            {formatEuro(effectiveLiquidity)}
                          </strong>
                          ) inferiore alla bancata richiesta (
                          <strong className="font-mono tabular-nums">
                            {formatEuro(calc.layStake)}
                          </strong>
                          ).
                        </span>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Secondary Controls: Native <details> Underlay / Balanced / Overlay Disclosure */}
                <details
                  open={showBalance}
                  onToggle={(e) => setShowBalance(e.currentTarget.open)}
                  className="calc-disclosure rounded-xl border border-slate-800/90 bg-slate-900/65 transition hover:border-brand-400/35"
                >
                  <summary
                    data-testid="drawer-balance-toggle"
                    className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-left select-none"
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold text-slate-200">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-brand-300" aria-hidden="true" />
                      Bilanciamento
                    </span>
                    <span className="flex items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold tabular-nums ${
                          balanceBias === 0
                            ? 'border-slate-700/80 bg-slate-950/80 text-slate-300'
                            : 'border-brand-400/45 bg-brand-500/15 text-brand-200'
                        }`}
                      >
                        {balanceBias === 0
                          ? 'Bilanciato (0%)'
                          : balanceBias < 0
                          ? `Underlay ${Math.round(Math.abs(balanceBias) * 100)}%`
                          : `Overlay ${Math.round(balanceBias * 100)}%`}
                      </span>
                      <ChevronDown
                        className="calc-disclosure-chevron h-4 w-4 shrink-0 text-slate-400"
                        aria-hidden="true"
                      />
                    </span>
                  </summary>

                  <div
                    data-testid="drawer-balance-content"
                    className="border-t border-slate-800/80 px-3.5 pb-3.5 pt-3"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">
                        Sposta profitto Book / Exch
                      </span>
                      <div className="flex shrink-0 gap-1">
                        {[
                          { label: 'Underlay', val: -1 },
                          { label: 'Bilanciato', val: 0 },
                          { label: 'Overlay', val: 1 },
                        ].map((preset) => (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => setBalanceBias(preset.val)}
                            className={`rounded-md px-2 py-0.5 text-[10px] font-semibold transition ${
                              Math.abs(balanceBias - preset.val) < 0.05
                                ? 'border border-brand-400/45 bg-brand-400/25 text-brand-100'
                                : 'border border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                            }`}
                          >
                            {preset.label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="range"
                      aria-label="Bilanciamento Underlay o Overlay"
                      min={-1}
                      max={1}
                      step={0.05}
                      value={balanceBias}
                      style={getSliderProgressStyle(balanceBias, -1, 1)}
                      onChange={(e) => setBalanceBias(parseFloat(e.target.value))}
                      className="pulse-slider w-full"
                    />
                    <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                      <span>Più su Bookmaker</span>
                      <span>Equilibrato</span>
                      <span>Più su Exchange</span>
                    </div>
                    <PayoffEquilibriumBar
                      className="mt-2.5"
                      leftLabel="Bookmaker"
                      leftProfit={calc.bookieWinProfit}
                      rightLabel="Exchange"
                      rightProfit={calc.exchangeWinProfit}
                    />
                  </div>
                </details>
              </div>

              {/* RIGHT COLUMN: Hero Lay Stake, Key KPIs, 2-Step Guide & Final Payoff Simulation */}
              <div className="min-w-0 space-y-3">
                {/* HERO RESULT CARD */}
                <div className="relative overflow-hidden rounded-2xl border border-brand-400/40 bg-gradient-to-br from-brand-500/15 via-slate-900/95 to-accent-500/15 p-3.5 shadow-glow">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[10px] font-bold uppercase tracking-wider text-brand-300">
                        Da Bancare su {activeRow.exchangeName}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-baseline gap-2">
                        <AnimatedNumber
                          value={calc.layStake}
                          flashOnChange
                          formatter={(v) => formatEuro(v)}
                          className="calc-hero-amount font-mono font-extrabold tabular-nums text-white"
                        />
                        <span className="rounded-md border border-rose-400/30 bg-rose-500/15 px-2 py-0.5 font-mono text-xs font-bold tabular-nums text-rose-200">
                          @ {formatOdds(layOdds)}
                        </span>
                      </div>
                    </div>

                    <button
                      ref={copyBtnRef}
                      type="button"
                      autoFocus
                      onClick={handleCopyLay}
                      className={`flex shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold transition ${
                        copied
                          ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                          : 'border-brand-400/45 bg-brand-400/20 text-brand-100 hover:bg-brand-400/30'
                      }`}
                    >
                      {copied ? (
                        <Check className="h-3.5 w-3.5 animate-pop-check text-emerald-300" aria-hidden="true" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      )}
                      {copied ? 'Copiato!' : 'Copia'}
                    </button>
                  </div>

                  {/* 3 Core KPIs always visible at a glance */}
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    <div className="rounded-lg border border-slate-800/90 bg-slate-950/65 px-2.5 py-2">
                      <div className="whitespace-nowrap text-[10px] font-semibold text-slate-400">
                        Responsabilità
                      </div>
                      <AnimatedNumber
                        value={calc.liability}
                        formatter={(v) => formatEuro(v)}
                        className="mt-0.5 block font-mono text-sm font-bold tabular-nums text-rose-300"
                      />
                    </div>
                    <div className="rounded-lg border border-slate-800/90 bg-slate-950/65 px-2.5 py-2">
                      <div className="whitespace-nowrap text-[10px] font-semibold text-slate-400">
                        {mode === 'rollover'
                          ? bonusBalance > 0
                            ? 'Estrazione'
                            : 'Rating Roll.'
                          : 'Rating Netto'}
                      </div>
                      <AnimatedNumber
                        value={calc.rating}
                        formatter={(v) => formatPct(v)}
                        className={`mt-0.5 block font-mono text-sm font-bold tabular-nums ${ratingTone(
                          calc.rating,
                          mode
                        )}`}
                      />
                    </div>
                    <div className="rounded-lg border border-slate-800/90 bg-slate-950/65 px-2.5 py-2">
                      <div className="whitespace-nowrap text-[10px] font-semibold text-slate-400">
                        {mode === 'rollover' ? 'Singola' : 'Rating Lordo'}
                      </div>
                      <div className="mt-0.5 font-mono text-sm font-bold tabular-nums text-slate-200">
                        {formatPct(
                          mode === 'rollover'
                            ? calc.rollover?.matchRating ?? calc.rawRating
                            : calc.rawRating
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 2-Step Execution Strip */}
                  <div className="mt-2.5 space-y-1.5 rounded-xl border border-slate-800/85 bg-slate-950/70 px-3 py-2.5 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-blue-500/25 font-mono text-[10px] font-extrabold text-blue-200">
                        1
                      </span>
                      <span className="truncate text-slate-200">
                        Punta{' '}
                        <strong className="font-mono tabular-nums text-white">
                          {formatEuro(stake)}
                        </strong>{' '}
                        <span className="font-mono text-[11px] text-blue-200/90">
                          @{formatOdds(backOdds)}
                        </span>{' '}
                        su <span className="font-semibold text-blue-300">{activeRow.bookmakerName}</span>
                      </span>
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-rose-500/25 font-mono text-[10px] font-extrabold text-rose-200">
                        2
                      </span>
                      <span className="truncate text-slate-200">
                        Banca{' '}
                        <strong className="font-mono tabular-nums text-white">
                          {formatEuro(calc.layStake)}
                        </strong>{' '}
                        <span className="font-mono text-[11px] text-rose-200/90">
                          @{formatOdds(layOdds)}
                        </span>{' '}
                        su <span className="font-semibold text-rose-300">{activeRow.exchangeName}</span>
                      </span>
                    </div>
                  </div>
                </div>

                {/* Payoff Breakdown Visualization — Always visible beside inputs */}
                <div className="space-y-2.5 rounded-xl border border-slate-800/90 bg-slate-900/70 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-100">
                      Esito Finale
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md border border-slate-800 bg-slate-950/80 px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums text-slate-300">
                      <Sparkles className="h-3 w-3 text-brand-400" aria-hidden="true" />
                      Media:{' '}
                      <span
                        className={
                          calc.expectedProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                        }
                      >
                        {formatEuro(calc.expectedProfit, true)}
                      </span>
                    </span>
                  </div>

                  {/* Bookmaker wins */}
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-slate-300">
                        Se vince{' '}
                        <span className="font-semibold text-blue-300">{activeRow.bookmakerName}</span>
                      </span>
                      <AnimatedNumber
                        value={calc.bookieWinProfit}
                        formatter={(v) => formatEuro(v, true)}
                        className={`shrink-0 font-mono text-[13px] font-bold tabular-nums ${
                          calc.bookieWinProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      />
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950">
                      <motion.div
                        animate={{
                          width: `${Math.max(8, (Math.abs(calc.bookieWinProfit) / maxBar) * 100)}%`,
                        }}
                        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                        className={`h-full rounded-full ${
                          calc.bookieWinProfit >= -0.005
                            ? 'bg-gradient-to-r from-emerald-500 to-brand-400'
                            : 'bg-gradient-to-r from-rose-600 to-amber-500'
                        }`}
                      />
                    </div>
                  </div>

                  {/* Exchange wins */}
                  <div>
                    <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                      <span className="truncate text-slate-300">
                        Se vince{' '}
                        <span className="font-semibold text-amber-300">{activeRow.exchangeName}</span>
                      </span>
                      <AnimatedNumber
                        value={calc.exchangeWinProfit}
                        formatter={(v) => formatEuro(v, true)}
                        className={`shrink-0 font-mono text-[13px] font-bold tabular-nums ${
                          calc.exchangeWinProfit >= -0.005 ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      />
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-950">
                      <motion.div
                        animate={{
                          width: `${Math.max(8, (Math.abs(calc.exchangeWinProfit) / maxBar) * 100)}%`,
                        }}
                        transition={{ type: 'spring', stiffness: 260, damping: 28 }}
                        className={`h-full rounded-full ${
                          calc.exchangeWinProfit >= -0.005
                            ? 'bg-gradient-to-r from-emerald-500 to-brand-400'
                            : 'bg-gradient-to-r from-rose-600 to-amber-500'
                        }`}
                      />
                    </div>
                  </div>

                  {mode === 'rollover' && calc.rollover && (
                    <div className="grid grid-cols-2 gap-2 border-t border-slate-800/80 pt-2 text-[10px] text-slate-400">
                      <div className="flex justify-between gap-1">
                        <span>Roll. Book:</span>
                        <span className="font-mono font-semibold tabular-nums text-amber-300">
                          {calc.rollover.futureRolloverCostIfWin > 0.005
                            ? `-${formatEuro(calc.rollover.futureRolloverCostIfWin)}`
                            : '€0,00'}
                        </span>
                      </div>
                      <div className="flex justify-between gap-1">
                        <span>Roll. Exch:</span>
                        <span className="font-mono font-semibold tabular-nums text-emerald-300">
                          {calc.rollover.clearsRolloverOnLose
                            ? '€0,00 (Sblocco!)'
                            : `-${formatEuro(calc.rollover.futureRolloverCostIfLose)}`}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Full-Width Rollover Parameters Panel (only when Rollover mode is selected) */}
            <AnimatePresence initial={false}>
              {mode === 'rollover' && (
                <motion.div
                  key="calc-drawer-rollover"
                  data-testid="drawer-rollover-panel"
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
                  className="overflow-hidden"
                >
                  <RolloverParamsPanel
                    compact
                    stake={stake}
                    realBalance={realBalance}
                    bonusBalance={bonusBalance}
                    rolloverRemaining={rolloverRemaining}
                    estimatedRating={effectiveEstimatedRating}
                    autoEstimatedRating={autoEstimatedRating}
                    autoRatingInfo={autoRatingInfo}
                    walletRule={rolloverWalletRule}
                    rolloverDetails={calc.rollover}
                    onChangeStake={setStake}
                    onChangeRealBalance={setRealBalance}
                    onChangeBonusBalance={setBonusBalance}
                    onChangeRolloverRemaining={setRolloverRemaining}
                    onChangeEstimatedRating={setManualEstimatedRating}
                    onToggleAutoRating={setAutoEstimatedRating}
                    onChangeWalletRule={setRolloverWalletRule}
                    testIdPrefix="drawer-rollover"
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Balanced Footer: Inline Tracker Options + Primary Actions */}
          <footer className="calc-section-pad shrink-0 space-y-2.5 border-t border-slate-800/80 bg-slate-950/75 py-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Tracker
                </span>
                <input
                  type="date"
                  aria-label="Data registrazione nel Profit Tracker"
                  value={trackerDate}
                  onChange={(e) => {
                    setTrackerDate(e.target.value);
                    setSaved(false);
                  }}
                  className="rounded-lg border border-slate-800 bg-slate-900/90 px-2.5 py-1 font-mono text-[11px] tabular-nums text-slate-200 [color-scheme:dark] focus:border-brand-400 focus:outline-none"
                />
              </div>

              <div className="flex items-center gap-1 rounded-lg border border-slate-800/80 bg-slate-900/70 p-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setTrackerStatus('pending');
                    setSaved(false);
                  }}
                  className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition ${
                    trackerStatus === 'pending'
                      ? 'border border-amber-400/50 bg-amber-500/20 text-amber-200'
                      : 'border border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  In Corso
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTrackerStatus('settled');
                    setSaved(false);
                  }}
                  className={`rounded-md px-2.5 py-1 text-[10px] font-bold transition ${
                    trackerStatus === 'settled'
                      ? 'border border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                      : 'border border-transparent text-slate-400 hover:text-white'
                  }`}
                >
                  Già Conclusa
                </button>
              </div>
            </div>

            <div
              className={`calc-footer-actions ${
                onCreateRatingWatch ? '' : 'calc-footer-actions--two'
              }`}
            >
              <button
                type="button"
                onClick={handleSave}
                disabled={saved}
                className={`flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition ${
                  saved
                    ? 'border border-emerald-400/40 bg-emerald-500/20 text-emerald-300'
                    : 'bg-gradient-to-r from-brand-300 to-accent-400 text-slate-950 shadow-glow hover:brightness-110'
                }`}
              >
                {saved ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
                )}
                {saved ? 'Salvata!' : 'Salva nel Tracker'}
              </button>

              <button
                type="button"
                onClick={() => {
                  onLockToMultiodds(activeRow);
                  onClose();
                }}
                className="flex items-center justify-center gap-2 rounded-xl border border-accent-400/40 bg-accent-500/15 px-3.5 py-2.5 text-xs font-bold text-accent-200 transition hover:bg-accent-500/25"
              >
                <Layers className="h-4 w-4" aria-hidden="true" />
                Blocca in Multiodds
              </button>

              {onCreateRatingWatch && (
                <button
                  type="button"
                  data-testid="calc-watch-rating-btn"
                  onClick={() => {
                    onCreateRatingWatch(activeRow);
                    onClose();
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-brand-400/40 bg-brand-500/15 px-3.5 py-2.5 text-xs font-bold text-brand-200 transition hover:bg-brand-500/25"
                  title="Crea un alert automatico quando il rating raggiunge una soglia"
                >
                  <BellPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  Monitora Rating
                </button>
              )}
            </div>
          </footer>
        </div>
      )}
    </dialog>
  );
};
