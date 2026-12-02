import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calculator,
  CheckCircle2,
  Circle,
  Clock,
  Flag,
  Lightbulb,
  Search,
  Sigma,
  Sparkles,
  Target,
  X,
} from 'lucide-react';
import type {
  ValueGuideProgressEntry,
  ValueGuideProgressMap,
} from '../../../shared/types';
import {
  VALUE_BETTING_GUIDES,
  VALUE_GUIDE_CATEGORY_LABELS,
  type ValueBettingGuide,
  type ValueGuideCategory,
  type ValueGuideDifficulty,
  type ValueToolTarget,
} from '../../../shared/valueBettingGuides';
import { SpotlightCard } from '../MotionPrimitives';
import { SlidingPillTrack } from '../SlidingPillTrack';

interface ValueGuidesViewProps {
  progressMap: ValueGuideProgressMap;
  onSaveProgress: (entry: ValueGuideProgressEntry) => void;
  onOpenTool: (target: ValueToolTarget) => void;
}

const DIFFICULTY_META: Record<ValueGuideDifficulty, { label: string; cls: string }> = {
  principiante: {
    label: 'Principiante',
    cls: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-300',
  },
  intermedio: {
    label: 'Intermedio',
    cls: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  },
  avanzato: {
    label: 'Avanzato',
    cls: 'border-violet-400/45 bg-violet-500/15 text-violet-200',
  },
};

export const ValueGuidesView: React.FC<ValueGuidesViewProps> = ({
  progressMap,
  onSaveProgress,
  onOpenTool,
}) => {
  const [selectedGuideId, setSelectedGuideId] = useState<string | null>(null);
  const [categoryFilter, setCategoryFilter] = useState<ValueGuideCategory | 'ALL'>('ALL');
  const [search, setSearch] = useState<string>('');

  const completedCount = useMemo(
    () => VALUE_BETTING_GUIDES.filter((g) => progressMap[g.id]?.completed).length,
    [progressMap]
  );

  const filteredGuides = useMemo(() => {
    const q = search.trim().toLowerCase();
    return VALUE_BETTING_GUIDES.filter((g) => {
      if (categoryFilter !== 'ALL' && g.category !== categoryFilter) return false;
      if (!q) return true;
      const hay = `${g.title} ${g.subtitle} ${g.summary} ${g.keyTakeaways.join(' ')} ${g.sections
        .map((s) => `${s.title} ${s.paragraphs.join(' ')}`)
        .join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [categoryFilter, search]);

  const activeGuide: ValueBettingGuide | null = useMemo(
    () =>
      selectedGuideId
        ? VALUE_BETTING_GUIDES.find((g) => g.id === selectedGuideId) ?? null
        : null,
    [selectedGuideId]
  );

  const activeIdx = activeGuide
    ? VALUE_BETTING_GUIDES.findIndex((g) => g.id === activeGuide.id)
    : -1;

  const getProgress = (guideId: string): ValueGuideProgressEntry =>
    progressMap[guideId] ?? {
      guideId,
      completed: false,
      completedChecklistIds: [],
      updatedAt: 0,
    };

  const toggleChecklistItem = (guide: ValueBettingGuide, itemId: string) => {
    const cur = getProgress(guide.id);
    const exists = cur.completedChecklistIds.includes(itemId);
    const nextIds = exists
      ? cur.completedChecklistIds.filter((x) => x !== itemId)
      : [...cur.completedChecklistIds, itemId];
    const allChecked =
      guide.checklist.length > 0 && guide.checklist.every((c) => nextIds.includes(c.id));
    onSaveProgress({
      guideId: guide.id,
      completed: allChecked ? true : cur.completed,
      completedChecklistIds: nextIds,
      updatedAt: Date.now(),
    });
  };

  const toggleGuideCompleted = (guide: ValueBettingGuide) => {
    const cur = getProgress(guide.id);
    onSaveProgress({
      guideId: guide.id,
      completed: !cur.completed,
      completedChecklistIds: !cur.completed
        ? guide.checklist.map((c) => c.id)
        : cur.completedChecklistIds,
      updatedAt: Date.now(),
    });
  };

  /* =========================================================================
     READING VIEW (Selected Guide)
     ========================================================================= */
  if (activeGuide) {
    const prog = getProgress(activeGuide.id);
    const prevGuide = activeIdx > 0 ? VALUE_BETTING_GUIDES[activeIdx - 1] : null;
    const nextGuide =
      activeIdx >= 0 && activeIdx < VALUE_BETTING_GUIDES.length - 1
        ? VALUE_BETTING_GUIDES[activeIdx + 1]
        : null;

    return (
      <div
        data-testid="value-guide-detail"
        className="flex h-full min-h-0 flex-col gap-3.5 overflow-y-auto pr-1 pb-6"
      >
        {/* Sticky Top Bar */}
        <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedGuideId(null)}
              className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-200 transition hover:border-emerald-400/50 hover:text-emerald-200"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Tutte le Guide
            </button>
            <span className="font-mono text-xs text-slate-400">
              Guida {activeGuide.order} di {VALUE_BETTING_GUIDES.length}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => toggleGuideCompleted(activeGuide)}
              className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                prog.completed
                  ? 'border-emerald-400/55 bg-emerald-500/20 text-emerald-200'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-emerald-400/45 hover:text-emerald-200'
              }`}
            >
              {prog.completed ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <Circle className="h-3.5 w-3.5" />
              )}
              {prog.completed ? 'Completata' : 'Segna completata'}
            </button>
            <button
              type="button"
              onClick={() => onOpenTool(activeGuide.recommendedTool.target)}
              className="flex items-center gap-1.5 rounded-xl border border-sky-400/45 bg-sky-500/18 px-3 py-1.5 text-xs font-bold text-sky-200 transition hover:bg-sky-500/28"
            >
              <Target className="h-3.5 w-3.5" />
              {activeGuide.recommendedTool.label}
            </button>
          </div>
        </div>

        {/* Hero Title & Takeaways */}
        <article className="mx-auto w-full max-w-4xl space-y-4">
          <div className="glass-panel rounded-2xl p-6">
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <span className="rounded-md border border-sky-400/40 bg-sky-500/15 px-2 py-0.5 font-bold uppercase text-sky-300">
                {VALUE_GUIDE_CATEGORY_LABELS[activeGuide.category]}
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 font-bold ${
                  DIFFICULTY_META[activeGuide.difficulty].cls
                }`}
              >
                {DIFFICULTY_META[activeGuide.difficulty].label}
              </span>
              <span className="flex items-center gap-1 font-mono text-slate-400">
                <Clock className="h-3 w-3" /> {activeGuide.readMinutes} min di lettura
              </span>
            </div>

            <h1 className="mt-3 font-display text-2xl font-black text-white">
              {activeGuide.order}. {activeGuide.title}
            </h1>
            <p className="mt-1 text-sm text-slate-300">{activeGuide.subtitle}</p>
            <p className="mt-3 rounded-xl border border-slate-800 bg-slate-950/75 p-3.5 text-xs leading-relaxed text-slate-300">
              {activeGuide.summary}
            </p>

            {/* Key Takeaways */}
            <div className="mt-4 rounded-xl border border-emerald-400/30 bg-emerald-500/[0.08] p-4">
              <div className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                Concetti Chiave da Ricordare
              </div>
              <ul className="space-y-1.5 text-xs text-slate-200">
                {activeGuide.keyTakeaways.map((tk, idx) => (
                  <li key={idx} className="flex items-start gap-2">
                    <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                    <span>{tk}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Guide Sections */}
          {activeGuide.sections.map((sec) => (
            <section key={sec.id} className="glass-panel space-y-3 rounded-2xl p-6">
              <h2 className="font-display text-lg font-bold text-white">{sec.title}</h2>
              {sec.paragraphs.map((p, i) => (
                <p key={i} className="text-xs leading-relaxed text-slate-300">
                  {p}
                </p>
              ))}

              {sec.formula && (
                <div className="rounded-xl border border-sky-400/35 bg-slate-950/95 p-4">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-sky-300">
                    <Sigma className="h-3.5 w-3.5" />
                    {sec.formula.label}
                  </div>
                  <div className="mt-2 overflow-x-auto rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-2.5 font-mono text-xs font-bold text-emerald-200">
                    {sec.formula.expression}
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-slate-400">
                    {sec.formula.explanation}
                  </p>
                </div>
              )}

              {sec.bullets && (
                <ul className="space-y-1.5 rounded-xl border border-slate-800/80 bg-slate-950/60 p-3.5 text-xs text-slate-200">
                  {sec.bullets.map((b, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-400" />
                      <span className="leading-relaxed">{b}</span>
                    </li>
                  ))}
                </ul>
              )}

              {sec.table && (
                <div className="overflow-hidden rounded-xl border border-slate-800">
                  <div className="border-b border-slate-800 bg-slate-950/90 px-3.5 py-2 text-[11px] font-bold text-slate-300">
                    {sec.table.caption}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-left text-xs">
                      <thead className="bg-slate-900/80 text-[10px] font-bold uppercase text-slate-400">
                        <tr>
                          {sec.table.headers.map((h, i) => (
                            <th key={i} className="px-3 py-2">
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-800/70">
                        {sec.table.rows.map((row, rIdx) => (
                          <tr key={rIdx} className="hover:bg-slate-900/40">
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className={`px-3 py-2 ${
                                  cIdx === 0 ? 'font-bold text-white' : 'text-slate-300'
                                }`}
                              >
                                {cell}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {sec.callout && (
                <div
                  className={`flex items-start gap-3 rounded-xl border p-3.5 text-xs ${
                    sec.callout.tone === 'warning'
                      ? 'border-amber-400/45 bg-amber-500/12 text-amber-100'
                      : sec.callout.tone === 'italy'
                      ? 'border-emerald-400/45 bg-emerald-500/12 text-emerald-100'
                      : sec.callout.tone === 'math'
                      ? 'border-sky-400/45 bg-sky-500/12 text-sky-100'
                      : 'border-brand-400/40 bg-brand-500/10 text-brand-100'
                  }`}
                >
                  {sec.callout.tone === 'warning' ? (
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  ) : sec.callout.tone === 'italy' ? (
                    <Flag className="mt-0.5 h-4 w-4 shrink-0 text-emerald-300" />
                  ) : sec.callout.tone === 'math' ? (
                    <Calculator className="mt-0.5 h-4 w-4 shrink-0 text-sky-300" />
                  ) : (
                    <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-brand-300" />
                  )}
                  <div>
                    <div className="font-bold text-white">{sec.callout.title}</div>
                    <p className="mt-0.5 leading-relaxed opacity-90">{sec.callout.body}</p>
                  </div>
                </div>
              )}
            </section>
          ))}

          {/* Common Mistakes */}
          <section className="rounded-2xl border border-rose-500/35 bg-rose-500/[0.08] p-5">
            <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-rose-300">
              <AlertTriangle className="h-4 w-4" />
              Errori Comuni da Evitare
            </h2>
            <ul className="mt-2.5 space-y-1.5 text-xs text-rose-100/90">
              {activeGuide.commonMistakes.map((err, i) => (
                <li key={i} className="flex items-start gap-2">
                  <X className="mt-0.5 h-3.5 w-3.5 shrink-0 text-rose-400" />
                  <span>{err}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Interactive Operational Checklist */}
          <section className="glass-panel rounded-2xl p-5">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-xs font-bold uppercase tracking-wider text-emerald-300">
                Checklist Operativa ({prog.completedChecklistIds.length}/{activeGuide.checklist.length})
              </h2>
              <button
                type="button"
                onClick={() => onOpenTool(activeGuide.recommendedTool.target)}
                className="flex items-center gap-1.5 rounded-lg border border-emerald-400/45 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25"
              >
                {activeGuide.recommendedTool.label}
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="space-y-2">
              {activeGuide.checklist.map((item) => {
                const checked = prog.completedChecklistIds.includes(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => toggleChecklistItem(activeGuide, item.id)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                      checked
                        ? 'border-emerald-400/45 bg-emerald-500/12'
                        : 'border-slate-800 bg-slate-950/75 hover:border-slate-700'
                    }`}
                  >
                    {checked ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                    )}
                    <div>
                      <div
                        className={`text-xs font-bold ${
                          checked ? 'text-emerald-200 line-through opacity-85' : 'text-white'
                        }`}
                      >
                        {item.label}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">{item.detail}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Bottom Prev/Next Navigation */}
          <div className="flex items-center justify-between gap-3 pt-2">
            {prevGuide ? (
              <button
                type="button"
                onClick={() => setSelectedGuideId(prevGuide.id)}
                className="flex items-center gap-2 rounded-xl border border-slate-800 bg-slate-950 px-4 py-2.5 text-left text-xs transition hover:border-emerald-400/45"
              >
                <ArrowLeft className="h-4 w-4 text-slate-400" />
                <div>
                  <div className="text-[10px] text-slate-500">Precedente</div>
                  <div className="font-bold text-white">
                    {prevGuide.order}. {prevGuide.title}
                  </div>
                </div>
              </button>
            ) : (
              <div />
            )}

            {nextGuide && (
              <button
                type="button"
                onClick={() => setSelectedGuideId(nextGuide.id)}
                className="flex items-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/15 px-4 py-2.5 text-right text-xs transition hover:bg-emerald-500/25"
              >
                <div>
                  <div className="text-[10px] text-emerald-300">Prossima Guida</div>
                  <div className="font-bold text-white">
                    {nextGuide.order}. {nextGuide.title}
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-emerald-300" />
              </button>
            )}
          </div>
        </article>
      </div>
    );
  }

  /* =========================================================================
     INDEX VIEW (All 8 Guides)
     ========================================================================= */
  const pctDone = Math.round((completedCount / VALUE_BETTING_GUIDES.length) * 100);

  return (
    <div
      data-testid="value-guides-view"
      className="scroll-shadow-y h-full min-h-0 space-y-3.5 overflow-y-auto [scrollbar-gutter:stable] pr-1 pb-4"
    >
      {/* Header + Progress */}
      <header className="glass-panel flex flex-col gap-3 rounded-2xl px-4 py-3.5 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-sky-400/45 bg-gradient-to-br from-sky-500/25 to-emerald-500/20 text-sky-300">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <h1 className="font-display text-base font-bold text-white">
              Accademia &amp; Guide Value Betting (+EV)
            </h1>
            <p className="text-[11px] text-slate-400">
              Percorso completo dalla teoria del valore atteso al devigging Shin/Power, Kelly Frazionario, CLV, Varianza e Stealth ADM Italia
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <div className="w-44">
            <div className="flex justify-between font-mono text-[10px] text-slate-300">
              <span>Progresso studio</span>
              <span className="font-bold text-emerald-300">
                {completedCount}/{VALUE_BETTING_GUIDES.length} ({pctDone}%)
              </span>
            </div>
            <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-900">
              <div
                style={{ width: `${pctDone}%` }}
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-sky-400 transition-all duration-300"
              />
            </div>
          </div>
        </div>
      </header>

      {/* Filter & Search Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <SlidingPillTrack
          activeKey={categoryFilter}
          className="inline-flex shrink-0 items-stretch rounded-xl border border-slate-800 bg-slate-950/90 p-1"
          pillClassName="rounded-lg border border-sky-400/45 bg-sky-500/20"
        >
          {(
            [
              { k: 'ALL', l: 'Tutte (8)' },
              { k: 'fondamenti', l: 'Fondamenti' },
              { k: 'matematica', l: 'Matematica & Devig' },
              { k: 'bankroll', l: 'Bankroll & Kelly' },
              { k: 'statistica', l: 'CLV & Varianza' },
              { k: 'operativita', l: 'Stealth ADM' },
            ] as const
          ).map((c) => (
            <button
              key={c.k}
              type="button"
              data-pill-key={c.k}
              onClick={() => setCategoryFilter(c.k)}
              className={`relative z-10 whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-bold transition-colors ${
                categoryFilter === c.k ? 'text-sky-200' : 'text-slate-400 hover:text-white'
              }`}
            >
              {c.l}
            </button>
          ))}
        </SlidingPillTrack>

        <div className="relative w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cerca argomento (Shin, Kelly, CLV, ADM)..."
            className="w-full rounded-xl border border-slate-800 bg-slate-950 py-1.5 pl-8 pr-7 text-xs text-white placeholder-slate-500 focus:border-sky-400 focus:outline-none"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Guides Grid */}
      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
        {filteredGuides.map((guide) => {
          const prog = getProgress(guide.id);
          return (
            <SpotlightCard
              key={guide.id}
              className="glass-card flex cursor-pointer flex-col justify-between rounded-2xl p-4"
            >
              <div
                data-testid={`vb-guide-card-${guide.id}`}
                onClick={() => setSelectedGuideId(guide.id)}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="flex h-5 w-5 items-center justify-center rounded-md bg-emerald-500/20 font-mono font-black text-emerald-300">
                      {guide.order}
                    </span>
                    <span className="rounded bg-sky-500/15 px-1.5 py-0.5 font-bold uppercase text-sky-300">
                      {VALUE_GUIDE_CATEGORY_LABELS[guide.category]}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 font-bold ${
                        DIFFICULTY_META[guide.difficulty].cls
                      }`}
                    >
                      {DIFFICULTY_META[guide.difficulty].label}
                    </span>
                  </div>

                  <div className="flex items-center gap-2 text-[10px]">
                    <span className="flex items-center gap-1 font-mono text-slate-400">
                      <Clock className="h-3 w-3" /> {guide.readMinutes}m
                    </span>
                    {prog.completed && (
                      <span className="flex items-center gap-0.5 rounded-md bg-emerald-500/20 px-1.5 py-0.5 font-bold text-emerald-300">
                        <CheckCircle2 className="h-3 w-3" /> Letta
                      </span>
                    )}
                  </div>
                </div>

                <h2 className="mt-2.5 font-display text-base font-bold text-white">
                  {guide.title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">{guide.summary}</p>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-800/80 pt-3">
                <button
                  type="button"
                  onClick={() => onOpenTool(guide.recommendedTool.target)}
                  className="text-[11px] font-semibold text-sky-300 transition hover:text-sky-200"
                >
                  {guide.recommendedTool.label} →
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedGuideId(guide.id)}
                  className="flex items-center gap-1 rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/25"
                >
                  <span>Leggi Guida</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </SpotlightCard>
          );
        })}
      </div>
    </div>
  );
};
