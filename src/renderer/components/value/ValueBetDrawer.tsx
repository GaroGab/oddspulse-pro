import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  BookmarkPlus,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Layers,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Target,
  TrendingUp,
  X,
} from 'lucide-react';
import { todayIso } from '../../../shared/profitTracker';
import type {
  DevigMethod,
  StealthRoundingStep,
  VerifyPuntaPuntaLegRequest,
} from '../../../shared/types';
import {
  DEVIG_METHODS,
  calculateKelly,
  computeEvPctFromFairOdds,
} from '../../../shared/valueBettingMath';
import type { ValueBetCandidate } from '../../../shared/valueBettingMatcher';
import type { ValueBetInput } from '../../../shared/valueTracker';
import { useDialogFocus } from '../../utils/a11y';
import { formatEuro, formatEventTime, formatOdds, formatQuoteAge, sportLabel } from '../../utils/format';
import { playCopyTick } from '../../utils/sound';
import { BookmakerIcon } from '../BookmakerIcon';
import { NumericInput } from '../NumericInput';
import { SlidingPillTrack } from '../SlidingPillTrack';

interface ValueBetDrawerProps {
  candidate: ValueBetCandidate | null;
  bankroll: number;
  kellyFraction: number;
  maxStakePct: number;
  stealthRounding: StealthRoundingStep;
  drawerWidth: number;
  soundEnabled: boolean;
  onClose: () => void;
  onSaveValueBet: (bet: ValueBetInput) => Promise<void> | void;
}

const ROUNDING_OPTIONS: Array<{ val: StealthRoundingStep; label: string }> = [
  { val: 0, label: 'Esatto' },
  { val: 1, label: '€1' },
  { val: 5, label: '€5' },
  { val: 10, label: '€10' },
];

export const ValueBetDrawer: React.FC<ValueBetDrawerProps> = ({
  candidate,
  bankroll,
  kellyFraction,
  maxStakePct,
  stealthRounding,
  drawerWidth,
  soundEnabled,
  onClose,
  onSaveValueBet,
}) => {
  const drawerRef = useRef<HTMLDivElement>(null);
  useDialogFocus(Boolean(candidate), drawerRef);

  const [softOddsInput, setSoftOddsInput] = useState<number>(2);
  const [fairOddsInput, setFairOddsInput] = useState<number>(1.9);
  const [customStake, setCustomStake] = useState<number>(20);
  const [stakeTouched, setStakeTouched] = useState<boolean>(false);
  const [localRounding, setLocalRounding] = useState<StealthRoundingStep>(stealthRounding);
  const [localKellyFrac, setLocalKellyFrac] = useState<number>(kellyFraction);
  const [notes, setNotes] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [savedSuccess, setSavedSuccess] = useState<boolean>(false);
  const [verifying, setVerifying] = useState<boolean>(false);
  const [verifyMsg, setVerifyMsg] = useState<{
    tone: 'ok' | 'changed' | 'warn';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (!candidate) return;
    setSoftOddsInput(candidate.softOdds);
    setFairOddsInput(candidate.fairOdds);
    setLocalRounding(stealthRounding);
    setLocalKellyFrac(kellyFraction);
    setStakeTouched(false);
    setNotes('');
    setSavedSuccess(false);
    setVerifyMsg(null);
  }, [candidate?.id]);

  useEffect(() => {
    if (!candidate) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [candidate, onClose]);

  const liveKelly = useMemo(
    () =>
      calculateKelly({
        softOdds: softOddsInput,
        fairOdds: fairOddsInput,
        bankroll,
        kellyFraction: localKellyFrac,
        maxStakePct,
        stealthRounding: localRounding,
      }),
    [softOddsInput, fairOddsInput, bankroll, localKellyFrac, maxStakePct, localRounding]
  );

  useEffect(() => {
    if (!stakeTouched && candidate) {
      setCustomStake(liveKelly.recommendedStake);
    }
  }, [liveKelly.recommendedStake, stakeTouched, candidate]);

  const effectiveStake = stakeTouched ? customStake : liveKelly.recommendedStake;
  const effectiveEvPct = computeEvPctFromFairOdds(softOddsInput, fairOddsInput);
  const effectiveExpectedProfit = Math.round(((effectiveStake * effectiveEvPct) / 100) * 100) / 100;

  const modelConsensus = useMemo(() => {
    if (!candidate?.benchmark.devigComparison) return null;
    const rows = DEVIG_METHODS.map((m) => {
      const res = candidate.benchmark.devigComparison![m.id];
      const fOdds = res?.valid ? res.fairOdds[candidate.selectionIndex] ?? candidate.fairOdds : candidate.fairOdds;
      const ev = computeEvPctFromFairOdds(softOddsInput, fOdds);
      return {
        method: m.id as DevigMethod,
        label: m.shortLabel,
        fairOdds: fOdds,
        trueProbPct: res?.valid ? Math.round((res.fairProbs[candidate.selectionIndex] ?? 0) * 10000) / 100 : candidate.trueProbPct,
        evPct: ev,
        param: res?.modelParam,
        paramLabel: res?.modelParamLabel,
      };
    });
    const positiveCount = rows.filter((r) => r.evPct > 0).length;
    return { rows, positiveCount, total: rows.length };
  }, [candidate, softOddsInput]);

  const handleCopy = (key: string, value: string) => {
    navigator.clipboard?.writeText(value).catch(() => {});
    if (soundEnabled) playCopyTick();
    setCopiedKey(key);
    setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 1400);
  };

  const handleVerifyLive = async () => {
    if (!candidate || !window.oddspulse?.verifyPuntaPunta || verifying) return;
    setVerifying(true);
    setVerifyMsg(null);
    try {
      const legs: VerifyPuntaPuntaLegRequest[] = [
        {
          selectionKey: candidate.selectionKey,
          bookmakerId: candidate.bookmakerId,
          bookmakerName: candidate.bookmakerName,
          eventId: candidate.bookmakerEventId,
          marketId: candidate.bookmakerMarketId,
          sourceMetadata: candidate.bookmakerMetadata,
          swapped: candidate.bookmakerSwapped,
          previousOdds: softOddsInput,
        },
      ];
      // Also verify Pinnacle if present on the same selection
      const pinQuote = (candidate.marketQuotesBySelection[candidate.selectionKey] ?? []).find(
        (q) => q.bookmakerId === 'pinnacle'
      );
      if (pinQuote && candidate.bookmakerId !== 'pinnacle') {
        legs.push({
          selectionKey: candidate.selectionKey,
          bookmakerId: 'pinnacle',
          bookmakerName: 'Pinnacle',
          eventId: pinQuote.eventId,
          marketId: pinQuote.marketId,
          sourceMetadata: pinQuote.sourceMetadata,
          swapped: pinQuote.swapped,
          previousOdds: pinQuote.odds,
        });
      }

      const res = await window.oddspulse.verifyPuntaPunta({
        groupId: candidate.groupId,
        eventKey: candidate.eventKey,
        sport: candidate.sport,
        eventName: candidate.eventName,
        homeTeam: candidate.homeTeam,
        awayTeam: candidate.awayTeam,
        startTime: candidate.startTime,
        marketType: candidate.marketType,
        legs,
      });

      const softRes = res.legs.find((l) => l.bookmakerId === candidate.bookmakerId)?.result;
      if (!softRes || softRes.status === 'skipped') {
        setVerifyMsg({
          tone: 'warn',
          text: 'Verifica diretta non supportata per questo feed: controlla la quota sul sito del bookmaker.',
        });
      } else if (softRes.status === 'suspended') {
        setVerifyMsg({
          tone: 'warn',
          text: `Quota sospesa o non più disponibile su ${candidate.bookmakerName}.`,
        });
      } else if (softRes.status === 'error') {
        setVerifyMsg({
          tone: 'warn',
          text: `Errore verifica live: ${softRes.error ?? 'riprova tra qualche secondo'}`,
        });
      } else if (softRes.status === 'changed' && softRes.liveOdds) {
        setSoftOddsInput(softRes.liveOdds);
        setStakeTouched(false);
        setVerifyMsg({
          tone: 'changed',
          text: `Quota aggiornata live: ${formatOdds(softRes.previousOdds)} → ${formatOdds(softRes.liveOdds)} (${res.durationMs}ms)`,
        });
      } else {
        setVerifyMsg({
          tone: 'ok',
          text: `Quota ${candidate.bookmakerName} confermata @${formatOdds(softRes.liveOdds ?? softOddsInput)} in ${res.durationMs}ms`,
        });
      }
    } catch (err) {
      setVerifyMsg({
        tone: 'warn',
        text: err instanceof Error ? err.message : 'Verifica live non riuscita.',
      });
    } finally {
      setVerifying(false);
    }
  };

  const handleSave = async () => {
    if (!candidate) return;
    await onSaveValueBet({
      date: todayIso(),
      eventKey: candidate.eventKey,
      eventName: candidate.eventName,
      league: candidate.league,
      sport: candidate.sport,
      startTime: candidate.startTime,
      marketType: candidate.marketType,
      marketLabel: candidate.marketLabel,
      selectionKey: candidate.selectionKey,
      selectionLabel: candidate.selectionLabel,
      bookmakerId: candidate.bookmakerId,
      bookmakerName: candidate.bookmakerName,
      odds: softOddsInput,
      fairOdds: fairOddsInput,
      benchmarkSource: `${candidate.benchmark.label} (${candidate.devigMethod})`,
      devigMethod: candidate.devigMethod,
      evPct: effectiveEvPct,
      stake: Math.max(1, effectiveStake),
      kellyFractionUsed: localKellyFrac,
      status: 'pending',
      notes: notes.trim() || undefined,
    });
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 2400);
  };

  if (typeof document === 'undefined') return null;

  const evPositive = effectiveEvPct > 0;
  const dt = candidate ? formatEventTime(candidate.startTime) : null;
  const age = candidate ? formatQuoteAge(candidate.updatedAt) : null;
  const clampedWidth = Math.max(480, Math.min(760, drawerWidth || 640));

  return createPortal(
    <AnimatePresence>
      {candidate && (
        <div
          data-testid="value-bet-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Dettaglio Value Bet"
          className="fixed inset-0 z-[120] flex justify-end"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-sm"
          />

          <motion.div
            ref={drawerRef}
            tabIndex={-1}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            style={{ width: `min(96vw, ${clampedWidth}px)` }}
            className="relative z-10 flex h-full flex-col border-l border-emerald-400/35 bg-[var(--bg-modal-solid)] shadow-[-20px_0_60px_rgba(0,0,0,0.85)] focus:outline-none"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-slate-800/90 px-5 py-4">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                  <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                    VALUE BET +EV
                  </span>
                  <span>{sportLabel(candidate.sport)}</span>
                  <span>•</span>
                  <span className="truncate font-medium text-slate-300">{candidate.league}</span>
                  {dt && (
                    <>
                      <span>•</span>
                      <span className="font-mono text-slate-300">
                        {dt.date} {dt.time} ({dt.relative})
                      </span>
                    </>
                  )}
                </div>
                <h2 className="mt-1 truncate font-display text-lg font-bold text-white">
                  {candidate.eventName}
                </h2>
                <div className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                  <span className="rounded-md border border-slate-700/80 bg-slate-900/90 px-2 py-0.5 font-medium text-slate-200">
                    {candidate.marketLabel}: <strong className="text-emerald-300">{candidate.selectionLabel}</strong>
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${
                      candidate.confidenceTier === 'high'
                        ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                        : candidate.confidenceTier === 'medium'
                        ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                        : 'border-rose-400/45 bg-rose-500/15 text-rose-200'
                    }`}
                  >
                    <ShieldCheck className="h-3 w-3" />
                    Confidenza {candidate.confidenceScore}/100
                  </span>
                  {age && (
                    <span className="font-mono text-[10px] text-slate-400">
                      Agg. {age.label}
                    </span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Chiudi pannello Value Bet"
                className="rounded-lg border border-slate-800 bg-slate-900 p-1.5 text-slate-400 transition hover:border-slate-700 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="modal-scroll scroll-shadow-y min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
              {candidate.isPossiblePalpError && (
                <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/45 bg-rose-500/12 p-3 text-xs text-rose-100">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                  <div>
                    <div className="font-bold text-rose-200">Attenzione: possibile Palpable Error o quota stantia</div>
                    <div className="mt-0.5 text-[11px] text-rose-200/85">
                      Un EV superiore al +20% è raro su mercati liquidi. Verifica manualmente la quota sul bookmaker ADM e controlla che non sia un errore palese di inversione quote.
                    </div>
                  </div>
                </div>
              )}

              {/* Bookmaker Action Bar & Live Verify */}
              <div className="glass-card flex flex-wrap items-center justify-between gap-3 rounded-2xl p-3.5">
                <div className="flex min-w-0 items-center gap-3">
                  <BookmakerIcon sourceId={candidate.bookmakerId} size={34} className="shrink-0 rounded-lg" />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-white">{candidate.bookmakerName}</div>
                    <div className="text-[11px] text-slate-400">
                      Benchmark: <span className="text-sky-300">{candidate.benchmark.label}</span> (vig{' '}
                      {candidate.benchmark.overroundPct.toFixed(2)}%)
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleVerifyLive()}
                    disabled={verifying}
                    data-testid="vb-drawer-verify-btn"
                    className="flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition hover:bg-sky-500/25 disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${verifying ? 'animate-spin' : ''}`} />
                    {verifying ? 'Verifica...' : 'Verifica Live'}
                  </button>
                  {candidate.bookmakerUrl && (
                    <button
                      type="button"
                      onClick={() => void window.oddspulse?.openExternal(candidate.bookmakerUrl!)}
                      className="flex items-center gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-3 py-1.5 text-xs font-semibold text-emerald-200 transition hover:bg-emerald-500/25"
                    >
                      <span>Apri Sito</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {verifyMsg && (
                <div
                  className={`rounded-xl border px-3 py-2 text-xs font-medium ${
                    verifyMsg.tone === 'ok'
                      ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-200'
                      : verifyMsg.tone === 'changed'
                      ? 'border-amber-400/45 bg-amber-500/12 text-amber-100'
                      : 'border-rose-500/40 bg-rose-500/12 text-rose-200'
                  }`}
                >
                  {verifyMsg.text}
                </div>
              )}

              {/* Hero EV & Pricing Cards */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="glass-card rounded-xl p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Quota Soft
                  </div>
                  <div className="mt-1">
                    <NumericInput
                      value={softOddsInput}
                      min={1.02}
                      max={200}
                      onChange={(v) => {
                        setSoftOddsInput(v);
                        setStakeTouched(false);
                      }}
                      data-testid="vb-drawer-soft-odds"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-base font-extrabold text-white focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-slate-400">
                    Impl. {softOddsInput > 1 ? ((1 / softOddsInput) * 100).toFixed(1) : '0.0'}%
                  </div>
                </div>

                <div className="glass-card rounded-xl p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Fair Odds No-Vig
                  </div>
                  <div className="mt-1">
                    <NumericInput
                      value={fairOddsInput}
                      min={1.02}
                      max={200}
                      onChange={(v) => {
                        setFairOddsInput(v);
                        setStakeTouched(false);
                      }}
                      data-testid="vb-drawer-fair-odds"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 font-mono text-base font-extrabold text-sky-300 focus:border-sky-400 focus:outline-none"
                    />
                  </div>
                  <div className="mt-1 font-mono text-[10px] text-slate-400">
                    Reale {fairOddsInput > 1 ? ((1 / fairOddsInput) * 100).toFixed(1) : '0.0'}%
                  </div>
                </div>

                <div
                  className={`rounded-xl border p-3 ${
                    evPositive
                      ? 'border-emerald-400/45 bg-emerald-500/12'
                      : 'border-rose-500/40 bg-rose-500/12'
                  }`}
                >
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-300">
                    Valore Atteso (EV)
                  </div>
                  <div
                    className={`mt-1.5 font-mono text-xl font-black ${
                      evPositive ? 'text-emerald-300' : 'text-rose-300'
                    }`}
                  >
                    {effectiveEvPct >= 0 ? '+' : ''}
                    {effectiveEvPct.toFixed(2)}%
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-300">
                    Edge prob: {liveKelly.edgeProbabilityPct >= 0 ? '+' : ''}
                    {liveKelly.edgeProbabilityPct.toFixed(2)}pp
                  </div>
                </div>

                <div className="rounded-xl border border-brand-400/35 bg-brand-500/10 p-3">
                  <div className="text-[10px] font-semibold uppercase tracking-wider text-brand-200/80">
                    Profitto Atteso
                  </div>
                  <div
                    className={`mt-1.5 font-mono text-xl font-black ${
                      effectiveExpectedProfit >= 0 ? 'text-brand-200' : 'text-rose-300'
                    }`}
                  >
                    {formatEuro(effectiveExpectedProfit, true)}
                  </div>
                  <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                    Full Kelly {liveKelly.fullKellyPct.toFixed(2)}%
                  </div>
                </div>
              </div>

              {/* Kelly Stake Sizing & Stealth Rounding */}
              <div className="glass-panel rounded-2xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <Target className="h-4 w-4 text-emerald-300" />
                    Calcolo Puntata Kelly (Bankroll {formatEuro(bankroll)})
                  </div>
                  <SlidingPillTrack
                    activeKey={String(localRounding)}
                    className="inline-flex rounded-lg border border-slate-800 bg-slate-950 p-0.5"
                    pillClassName="rounded-md bg-emerald-500/25 border border-emerald-400/45"
                  >
                    {ROUNDING_OPTIONS.map((opt) => (
                      <button
                        key={opt.val}
                        type="button"
                        data-pill-key={String(opt.val)}
                        onClick={() => {
                          setLocalRounding(opt.val);
                          setStakeTouched(false);
                        }}
                        className={`relative z-10 rounded-md px-2 py-0.5 text-[10px] font-bold transition-colors ${
                          localRounding === opt.val ? 'text-emerald-200' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </SlidingPillTrack>
                </div>

                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Frazione Kelly
                    </label>
                    <div className="mt-1 flex gap-1">
                      {[0.15, 0.25, 0.33, 0.5].map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => {
                            setLocalKellyFrac(f);
                            setStakeTouched(false);
                          }}
                          className={`flex-1 rounded-lg border py-1.5 font-mono text-[11px] font-bold transition ${
                            Math.abs(localKellyFrac - f) < 0.01
                              ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                              : 'border-slate-800 bg-slate-950 text-slate-400 hover:text-white'
                          }`}
                        >
                          {f}x
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                      Puntata Operativa (€)
                    </label>
                    <div className="mt-1 flex items-center gap-1.5">
                      <NumericInput
                        value={effectiveStake}
                        min={1}
                        max={bankroll}
                        onChange={(v) => {
                          setCustomStake(v);
                          setStakeTouched(true);
                        }}
                        data-testid="vb-drawer-stake-input"
                        className="w-full rounded-lg border border-emerald-400/45 bg-slate-950 px-2.5 py-1.5 font-mono text-sm font-extrabold text-emerald-200 focus:border-emerald-300 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleCopy('stake', String(effectiveStake))}
                        title="Copia importo puntata"
                        className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-700 bg-slate-900 text-slate-300 transition hover:border-emerald-400/50 hover:text-emerald-200"
                      >
                        {copiedKey === 'stake' ? (
                          <Check className="h-3.5 w-3.5 text-emerald-300" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-col justify-center rounded-xl border border-slate-800 bg-slate-950/75 px-3 py-2 text-[11px]">
                    <div className="flex justify-between text-slate-400">
                      <span>Kelly esatto:</span>
                      <span className="font-mono text-slate-200">{formatEuro(liveKelly.exactStake)}</span>
                    </div>
                    <div className="mt-0.5 flex justify-between text-slate-400">
                      <span>% Bankroll:</span>
                      <span className="font-mono text-emerald-300">
                        {bankroll > 0 ? ((effectiveStake / bankroll) * 100).toFixed(2) : '0.00'}%
                        {liveKelly.wasCapped ? ' (CAP)' : ''}
                      </span>
                    </div>
                    <div className="mt-0.5 flex justify-between text-slate-400">
                      <span>Vincita netta:</span>
                      <span className="font-mono text-white">
                        {formatEuro(effectiveStake * Math.max(0, softOddsInput - 1), true)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* 5-Model Devig Consensus Table */}
              {modelConsensus && (
                <div className="glass-panel rounded-2xl p-4">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-white">
                      <Sparkles className="h-4 w-4 text-sky-300" />
                      Confronto 5 Modelli di Devigging
                    </div>
                    <span
                      className={`rounded-md border px-2 py-0.5 font-mono text-[10px] font-bold ${
                        modelConsensus.positiveCount === modelConsensus.total
                          ? 'border-emerald-400/45 bg-emerald-500/15 text-emerald-300'
                          : modelConsensus.positiveCount >= 3
                          ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                          : 'border-rose-400/40 bg-rose-500/15 text-rose-200'
                      }`}
                    >
                      {modelConsensus.positiveCount}/{modelConsensus.total} modelli +EV
                    </span>
                  </div>
                  <div className="grid grid-cols-5 gap-2">
                    {modelConsensus.rows.map((row) => (
                      <button
                        key={row.method}
                        type="button"
                        onClick={() => {
                          setFairOddsInput(row.fairOdds);
                          setStakeTouched(false);
                        }}
                        title="Clicca per applicare questa Fair Odds al calcolo"
                        className={`rounded-xl border p-2 text-left transition hover:border-sky-400/50 ${
                          Math.abs(fairOddsInput - row.fairOdds) < 0.005
                            ? 'border-sky-400/55 bg-sky-500/15'
                            : 'border-slate-800 bg-slate-950/75'
                        }`}
                      >
                        <div className="truncate text-[10px] font-bold text-slate-300">{row.label}</div>
                        <div className="mt-1 font-mono text-xs font-extrabold text-white">
                          @{row.fairOdds.toFixed(2)}
                        </div>
                        <div
                          className={`mt-0.5 font-mono text-[10px] font-bold ${
                            row.evPct > 0 ? 'text-emerald-300' : 'text-rose-300'
                          }`}
                        >
                          {row.evPct >= 0 ? '+' : ''}
                          {row.evPct.toFixed(2)}%
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Full Market Bookmaker Comparison */}
              <div className="glass-panel rounded-2xl p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <div className="flex items-center gap-2 text-xs font-bold text-white">
                    <Layers className="h-4 w-4 text-brand-300" />
                    Lavagna Mercato ({candidate.benchmark.bookmakersInMarket} bookmaker su {candidate.selectionLabel})
                  </div>
                  {candidate.benchmark.exchangeLayOdds && (
                    <span className="font-mono text-[10px] text-slate-400">
                      Exchange Lay @{candidate.benchmark.exchangeLayOdds.toFixed(2)} (Liq{' '}
                      {formatEuro(candidate.benchmark.exchangeLiquidity)})
                    </span>
                  )}
                </div>

                <div className="max-h-52 space-y-1 overflow-y-auto pr-1">
                  {(candidate.marketQuotesBySelection[candidate.selectionKey] ?? []).map((q) => {
                    const isTarget = q.bookmakerId === candidate.bookmakerId;
                    const isPin = q.bookmakerId === 'pinnacle';
                    const qEv = computeEvPctFromFairOdds(q.odds, fairOddsInput);
                    return (
                      <div
                        key={`${q.bookmakerId}_${q.odds}`}
                        className={`flex items-center justify-between rounded-lg border px-2.5 py-1.5 text-xs ${
                          isTarget
                            ? 'border-emerald-400/45 bg-emerald-500/12'
                            : isPin
                            ? 'border-sky-400/35 bg-sky-500/10'
                            : 'border-slate-800/80 bg-slate-950/60'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <BookmakerIcon sourceId={q.bookmakerId} size={18} className="shrink-0 rounded" />
                          <span className="truncate font-semibold text-slate-200">{q.bookmakerName}</span>
                          {isPin && (
                            <span className="rounded bg-sky-500/20 px-1 py-0.5 font-mono text-[9px] font-bold text-sky-300">
                              SHARP
                            </span>
                          )}
                          {isTarget && (
                            <span className="rounded bg-emerald-500/25 px-1 py-0.5 font-mono text-[9px] font-bold text-emerald-200">
                              SELEZIONATA
                            </span>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-3 font-mono">
                          <span className="font-bold text-white">@{formatOdds(q.odds)}</span>
                          <span
                            className={`w-16 text-right text-[11px] font-bold ${
                              qEv > 0 ? 'text-emerald-300' : 'text-slate-500'
                            }`}
                          >
                            {qEv >= 0 ? '+' : ''}
                            {qEv.toFixed(2)}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quick Note + Save to Value Tracker */}
              <div className="glass-panel rounded-2xl p-4">
                <label className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Note operative (opzionale)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Es. Quota verificata pre-match, stake arrotondato stealth..."
                  className="mt-1.5 w-full rounded-lg border border-slate-800 bg-slate-950 px-3 py-2 text-xs text-white placeholder-slate-500 focus:border-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Footer CTA */}
            <div className="flex items-center justify-between gap-3 border-t border-slate-800/90 bg-slate-950/90 px-5 py-3.5">
              <div className="text-xs text-slate-400">
                Registra nel <span className="font-semibold text-emerald-300">Tracker Value &amp; CLV</span> (isolato dal Matched Betting)
              </div>
              <button
                type="button"
                onClick={() => void handleSave()}
                data-testid="vb-drawer-save-btn"
                className={`flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold transition active:scale-95 ${
                  savedSuccess
                    ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100'
                    : 'border-emerald-400/55 bg-gradient-to-r from-emerald-500/25 to-teal-500/25 text-emerald-100 hover:from-emerald-500/35 hover:to-teal-500/35'
                }`}
              >
                {savedSuccess ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-300" />
                    Salvata nel Tracker Value!
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="h-4 w-4" />
                    Registra Value Bet ({formatEuro(effectiveStake)})
                  </>
                )}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
};
