import React from 'react';
import { AlertTriangle, Layers, Radar } from 'lucide-react';
import type { SourceOption } from '../../shared/sourceOptions';
import { BookmakerIcon } from './BookmakerIcon';

interface DutcherInsufficientBookmakersNoticeProps {
  enabledBookmakers: SourceOption[];
  onOpenScrapers: () => void;
  /** Optional secondary action (e.g. in Punta-Punta Matcher to allow same-bookmaker comparison) */
  onAllowSameBookmaker?: () => void;
  'data-testid'?: string;
}

/**
 * Informative warning state shown in the Dutcher section when fewer than 2 bookmakers
 * are enabled in Motore Scraping, explaining why cross-bookmaker matching requires
 * at least 2 active bookmakers and providing a direct action to enable more sources.
 */
export const DutcherInsufficientBookmakersNotice: React.FC<
  DutcherInsufficientBookmakersNoticeProps
> = ({
  enabledBookmakers,
  onOpenScrapers,
  onAllowSameBookmaker,
  'data-testid': testId = 'dutcher-insufficient-bookmakers',
}) => {
  const count = enabledBookmakers.length;
  const onlyBookmaker = count === 1 ? enabledBookmakers[0] : null;

  const heading =
    count === 1
      ? 'Servono almeno 2 bookmaker attivi per il Dutcher'
      : 'Nessun bookmaker attivo per il Dutcher';

  return (
    <div
      role="status"
      data-testid={testId}
      className="flex h-full min-h-[340px] flex-col items-center justify-center p-6 sm:p-8 text-center"
    >
      <div className="w-full max-w-xl rounded-2xl border border-amber-400/35 bg-gradient-to-b from-amber-500/[0.10] via-slate-950/85 to-slate-950/95 p-6 shadow-[0_20px_55px_-18px_rgba(245,158,11,0.28)]">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-400/45 bg-amber-500/15 text-amber-300">
          <AlertTriangle aria-hidden="true" className="h-7 w-7" />
        </div>

        <div className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-0.5 text-[11px] font-bold text-amber-200">
          <span>
            {count === 1 ? '1 bookmaker attivo • Minimo richiesto: 2' : '0 bookmaker attivi • Minimo richiesto: 2'}
          </span>
        </div>

        <h2 className="font-display text-base font-bold text-white">{heading}</h2>

        <p className="mx-auto mt-2 max-w-lg text-xs leading-relaxed text-slate-300">
          Il <strong className="text-white">Dutcher (Punta-Punta)</strong> confronta le quote tra{' '}
          <strong className="text-amber-200">almeno 2 bookmaker diversi</strong> per coprire tutti
          gli esiti di un evento senza usare un Exchange (ad esempio puntando un esito su un sito e
          gli esiti opposti su un altro). Con{' '}
          {count === 1 ? 'un solo bookmaker selezionato' : 'nessun bookmaker selezionato'} non è
          possibile calcolare abbinamenti o surebet.
        </p>

        {onlyBookmaker && (
          <div className="mx-auto mt-4 inline-flex max-w-full items-center gap-2 rounded-xl border border-slate-800 bg-slate-900/90 px-3 py-2 text-xs text-slate-200">
            <span className="text-[11px] text-slate-400">Attualmente attivo:</span>
            <BookmakerIcon
              sourceId={onlyBookmaker.id}
              size={20}
              className="shrink-0"
            />
            <span className="truncate font-semibold text-white">{onlyBookmaker.name}</span>
          </div>
        )}

        <p className="mx-auto mt-3 max-w-lg text-[11px] leading-relaxed text-slate-400">
          Apri <strong className="text-slate-200">Motore Scraping</strong> e attiva{' '}
          {count === 1 ? 'almeno un altro bookmaker' : 'almeno 2 bookmaker'} per avviare il
          confronto automatico delle quote.
        </p>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
          <button
            type="button"
            data-testid="dutcher-open-scrapers-btn"
            onClick={onOpenScrapers}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-xl bg-gradient-to-r from-brand-300 to-accent-400 px-4 py-2 text-xs font-bold text-slate-950 shadow-glow transition hover:brightness-110 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300"
          >
            <Radar aria-hidden="true" className="h-4 w-4 shrink-0" />
            Apri Motore Scraping
          </button>

          {onlyBookmaker && onAllowSameBookmaker && (
            <button
              type="button"
              data-testid="dutcher-allow-same-bookie-btn"
              onClick={onAllowSameBookmaker}
              className="inline-flex min-h-[38px] items-center gap-2 rounded-xl border border-slate-700 bg-slate-900/90 px-4 py-2 text-xs font-semibold text-slate-200 transition hover:border-brand-400/50 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300"
            >
              <Layers aria-hidden="true" className="h-4 w-4 shrink-0 text-slate-400" />
              Consenti stesso Bookmaker
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
