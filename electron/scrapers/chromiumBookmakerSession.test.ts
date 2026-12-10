import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS, SOURCE_CATALOG, type AppSettings, type SourceId } from '../../src/shared/types';
import {
  ChromiumBookmakerSessionManager,
  detectChromiumBlockOrChallenge,
  parseEurobetMeetingPayload,
  parseGenericSogeiAdmJsonPayload,
  selectEurobetMeetings,
  type ChromiumWindowAdapter,
} from './chromiumBookmakerSession';
import { ScraperEngine } from './scraperEngine';
import { scrapeXSportBrand, verifyXSportEvent, XSPORT_BRANDS } from './xsportBookmaker';

describe('chromiumBookmakerSession — WAF detection, parsers & dynamic bookmaker switching', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('detects anti-bot / WAF blocks cleanly without attempting bypasses', () => {
    expect(
      detectChromiumBlockOrChallenge({
        docStatus: 403,
        loadError: null,
        title: 'Access Denied',
        bodySnippet: 'You do not have permission to access this server.',
        hasCaptchaFrame: false,
        capturedApiCount: 0,
      }).blocked
    ).toBe(true);

    expect(
      detectChromiumBlockOrChallenge({
        docStatus: 0,
        loadError: 'ERR_HTTP2_PROTOCOL_ERROR (-337)',
        title: '',
        bodySnippet: '',
        hasCaptchaFrame: false,
        capturedApiCount: 0,
      }).blocked
    ).toBe(true);

    expect(
      detectChromiumBlockOrChallenge({
        docStatus: 200,
        loadError: null,
        title: 'Scommesse Sportive',
        bodySnippet: 'Calcio Serie A',
        hasCaptchaFrame: true,
        capturedApiCount: 0,
      }).blocked
    ).toBe(true);

    expect(
      detectChromiumBlockOrChallenge({
        docStatus: 200,
        loadError: null,
        title: 'BetFlag Sport',
        bodySnippet: 'Sport Calcio',
        hasCaptchaFrame: false,
        capturedApiCount: 0,
        blockedApiCount: 3,
      }).blocked
    ).toBe(true);

    expect(
      detectChromiumBlockOrChallenge({
        docStatus: 200,
        loadError: null,
        title: 'bet365',
        bodySnippet: 'Siamo spiacenti, non ci sono scommesse al momento disponibili in questa categoria.',
        hasCaptchaFrame: false,
        capturedApiCount: 0,
      }).blocked
    ).toBe(true);

    expect(
      detectChromiumBlockOrChallenge({
        docStatus: 200,
        loadError: null,
        title: 'Scommesse Calcio Quote Serie A | Eurobet.it',
        bodySnippet: 'Calcio Tennis Basket Quote',
        hasCaptchaFrame: false,
        capturedApiCount: 4,
      }).blocked
    ).toBe(false);
  });

  it('parses Eurobet meeting schedule and extracts 1X2, O/U 2.5, BTTS and H2H with isAggregator=false', () => {
    const kickoffMs = Date.now() + 4 * 3600_000;
    const menuPayload = {
      result: {
        itemList: [
          {
            description: 'Italia',
            aliasUrl: 'it',
            itemList: [
              { description: 'Serie A', aliasUrl: 'it-serie-a', eventsNr: 10, eventsNrToday: 4 },
              { description: 'Vincente Serie A', aliasUrl: 'vincente-serie-a', eventsNr: 1 },
            ],
          },
        ],
      },
    };
    const meetings = selectEurobetMeetings(menuPayload, 'calcio', 10, false);
    expect(meetings).toEqual([{ meetingSlug: 'it-serie-a', league: 'Italia - Serie A' }]);

    const meetingPayload = {
      result: {
        dataGroupList: [
          {
            itemList: [
              {
                eventInfo: {
                  programCode: 36481,
                  eventCode: 105,
                  eventData: kickoffMs,
                  live: 0,
                  aliasUrl: 'inter-napoli-20261210',
                  teamHome: { description: 'Inter' },
                  teamAway: { description: 'Napoli' },
                  meetingDescription: 'Serie A',
                  countryDescription: 'Italia',
                },
                betGroupList: [
                  {
                    betDescription: '1X2',
                    oddGroupList: [
                      {
                        oddGroupDescription: '1X2',
                        oddList: [
                          { oddDescription: '1', oddValue: 195, betCode: 3, resultCode: 1, additionalInfo: [0] },
                          { oddDescription: 'X', oddValue: 340, betCode: 3, resultCode: 2, additionalInfo: [0] },
                          { oddDescription: '2', oddValue: 390, betCode: 3, resultCode: 3, additionalInfo: [0] },
                        ],
                      },
                    ],
                  },
                  {
                    betDescription: 'U/O',
                    oddGroupList: [
                      {
                        oddGroupDescription: '2.5',
                        additionalInfo: [250],
                        oddList: [
                          { oddDescription: 'Under', oddValue: 185, betCode: 7989, resultCode: 1, additionalInfo: [250] },
                          { oddDescription: 'Over', oddValue: 190, betCode: 7989, resultCode: 2, additionalInfo: [250] },
                        ],
                      },
                    ],
                  },
                  {
                    betDescription: 'GG/NG',
                    oddGroupList: [
                      {
                        oddGroupDescription: 'GG/NG',
                        oddList: [
                          { oddDescription: 'Goal', oddValue: 175, betCode: 18, resultCode: 1, additionalInfo: [0] },
                          { oddDescription: 'No Goal', oddValue: 198, betCode: 18, resultCode: 2, additionalInfo: [0] },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        ],
      },
    };

    const markets = parseEurobetMeetingPayload({
      payload: meetingPayload,
      sport: 'football',
      sportSlug: 'calcio',
      meetingSlug: 'it-serie-a',
      includeLive: false,
      nowMs: Date.now(),
      scrapedAt: Date.now(),
    });

    expect(markets).toHaveLength(3);
    expect(markets.every((m) => m.sourceId === 'eurobet_it' && m.isAggregator === false)).toBe(true);
    expect(markets.find((m) => m.marketType === '1X2')?.selections.find((s) => s.canonicalKey === 'HOME')?.backOdds).toBe(1.95);
    expect(markets.find((m) => m.marketType === 'OVER_UNDER_25')?.selections.find((s) => s.canonicalKey === 'OVER_25')?.backOdds).toBe(1.9);
    expect(markets.find((m) => m.marketType === 'BTTS')?.selections.find((s) => s.canonicalKey === 'BTTS_YES')?.backOdds).toBe(1.75);
  });

  it('parses passive SOGEI/Flutter avvenimentoFeList + infoAggiuntivaMap JSON payloads', () => {
    const kickoffIso = new Date(Date.now() + 3 * 3600_000).toISOString();
    const payload = {
      avvenimentoFeList: [
        {
          key: '36481-200',
          descrizione: 'Milan - Atalanta',
          data: kickoffIso,
          codiceDisciplina: 1,
          codicePalinsesto: 36481,
          codiceAvvenimento: 200,
          stato: 1,
        },
      ],
      infoAggiuntivaMap: {
        '36481-200-3-0': {
          codicePalinsesto: 36481,
          codiceAvvenimento: 200,
          codiceScommessa: 3,
          idInfoAggiuntiva: 0,
          esitoList: [
            { codiceEsito: 1, descrizione: '1', quota: 210, stato: 1 },
            { codiceEsito: 2, descrizione: 'X', quota: 335, stato: 1 },
            { codiceEsito: 3, descrizione: '2', quota: 345, stato: 1 },
          ],
        },
      },
    };

    const markets = parseGenericSogeiAdmJsonPayload({
      payload,
      sourceId: 'sisal_it',
      sourceName: 'Sisal Matchpoint',
      siteUrl: 'https://www.sisal.it/scommesse-matchpoint',
      includeLive: false,
      nowMs: Date.now(),
      scrapedAt: Date.now(),
    });

    expect(markets).toHaveLength(1);
    expect(markets[0].isAggregator).toBe(false);
    expect(markets[0].selections.find((s) => s.canonicalKey === 'HOME')?.backOdds).toBe(2.1);
  });

  it('switches the active Chromium bookmaker dynamically at runtime and destroys previous windows', async () => {
    const kickoffMs = Date.now() + 3 * 3600_000;
    const createdWindows: Array<{ partition: string; destroyed: boolean; visible: boolean }> = [];

    const manager = new ChromiumBookmakerSessionManager({
      createAdapter: (partition, initialVisible) => {
        const record = { partition, destroyed: false, visible: initialVisible };
        createdWindows.push(record);

        const isEurobet = partition.includes('eurobet_it');
        const adapter: ChromiumWindowAdapter = {
          async loadUrl() {
            if (isEurobet) {
              return { docStatus: 200, loadError: null, title: 'Scommesse | Eurobet.it' };
            }
            return { docStatus: 0, loadError: 'ERR_HTTP2_PROTOCOL_ERROR (-337)', title: '' };
          },
          async evalJson<T>(script: string): Promise<T> {
            if (script.includes('document.body')) {
              return { snippet: 'Calcio Serie A', hasCaptchaFrame: false } as unknown as T;
            }
            if (script.includes('/sport-list/')) {
              if (!script.includes('/sport-list/calcio')) {
                return { result: { itemList: [] } } as unknown as T;
              }
              return {
                result: {
                  itemList: [
                    {
                      description: 'Italia',
                      aliasUrl: 'it',
                      itemList: [{ description: 'Serie A', aliasUrl: 'it-serie-a', eventsNr: 5, eventsNrToday: 3 }],
                    },
                  ],
                },
              } as unknown as T;
            }
            if (script.includes('/services/meeting/')) {
              return [
                {
                  result: {
                    dataGroupList: [
                      {
                        itemList: [
                          {
                            eventInfo: {
                              programCode: 36000,
                              eventCode: 11,
                              eventData: kickoffMs,
                              live: 0,
                              aliasUrl: 'juventus-torino',
                              teamHome: { description: 'Juventus' },
                              teamAway: { description: 'Torino' },
                              meetingDescription: 'Serie A',
                              countryDescription: 'Italia',
                            },
                            betGroupList: [
                              {
                                oddGroupList: [
                                  {
                                    oddList: [
                                      { oddDescription: '1', oddValue: 168, betCode: 3, resultCode: 1, additionalInfo: [0] },
                                      { oddDescription: 'X', oddValue: 365, betCode: 3, resultCode: 2, additionalInfo: [0] },
                                      { oddDescription: '2', oddValue: 525, betCode: 3, resultCode: 3, additionalInfo: [0] },
                                    ],
                                  },
                                ],
                              },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                },
              ] as unknown as T;
            }
            if (script.includes('/services/event/')) {
              return {
                result: {
                  eventInfo: {
                    programCode: 36000,
                    eventCode: 11,
                    eventData: kickoffMs,
                    live: 0,
                    aliasUrl: 'juventus-torino',
                    teamHome: { description: 'Juventus' },
                    teamAway: { description: 'Torino' },
                  },
                  betGroupList: [
                    {
                      oddGroupList: [
                        {
                          oddList: [
                            { oddDescription: '1', oddValue: 172, betCode: 3, resultCode: 1, additionalInfo: [0] },
                            { oddDescription: 'X', oddValue: 365, betCode: 3, resultCode: 2, additionalInfo: [0] },
                            { oddDescription: '2', oddValue: 525, betCode: 3, resultCode: 3, additionalInfo: [0] },
                          ],
                        },
                      ],
                    },
                  ],
                },
              } as unknown as T;
            }
            return null as unknown as T;
          },
          getCapturedJsonUrls: () => [],
          clearCapturedJsonUrls: () => {},
          setVisible: (v) => {
            record.visible = v;
          },
          isVisible: () => record.visible,
          destroy: () => {
            record.destroyed = true;
          },
          isDestroyed: () => record.destroyed,
        };
        return adapter;
      },
    });

    expect(manager.getStatus().state).toBe('disabled');
    expect(createdWindows).toHaveLength(0);

    // 1. Activate Eurobet.it
    manager.setTargetBookmaker('eurobet_it', false);
    const euroRes = await manager.scrapeActiveBookmaker({ includeLive: false });
    expect(euroRes.usedFallback).toBe(false);
    expect(euroRes.markets).toHaveLength(1);
    expect(euroRes.markets[0].isAggregator).toBe(false);
    expect(manager.getStatus().state).toBe('ready');
    expect(createdWindows).toHaveLength(1);
    expect(createdWindows[0].destroyed).toBe(false);

    // Verify single-event live check inside Eurobet session
    const ver = await manager.verifyActiveBookmakerEvent({
      sourceId: 'eurobet_it',
      eventId: euroRes.markets[0].eventId,
      sport: 'football',
      marketType: '1X2',
      homeTeam: 'Juventus',
      awayTeam: 'Torino',
      startTime: new Date(kickoffMs).toISOString(),
      includeLive: false,
      metadata: euroRes.markets[0].sourceMetadata,
    });
    expect(ver?.market?.selections.find((s) => s.canonicalKey === 'HOME')?.backOdds).toBe(1.72);

    // Toggle window visibility
    manager.setWindowVisible(true);
    expect(manager.getStatus().windowVisible).toBe(true);

    // 2. Dynamically switch to SNAI.it -> destroys Eurobet window & reports WAF fallback cleanly
    manager.setTargetBookmaker('snai_it', false);
    expect(createdWindows[0].destroyed).toBe(true);
    const snaiRes = await manager.scrapeActiveBookmaker({ includeLive: false });
    expect(snaiRes.usedFallback).toBe(true);
    expect(manager.getStatus().state).toBe('blocked');
    expect(manager.getStatus().usingFallbackAggregator).toBe(true);
    expect(createdWindows).toHaveLength(2);
    expect(createdWindows[1].destroyed).toBe(false);

    // 3. Disable session -> destroys SNAI window immediately
    manager.setTargetBookmaker(null, false);
    expect(createdWindows[1].destroyed).toBe(true);
    expect(manager.getStatus().state).toBe('disabled');
  });

  it('guards against non-iterable ZoneAwarePromise payloads on Angular bookmakers (GoldBet) and coalesces concurrent warmups', async () => {
    let createdCount = 0;
    let destroyedCount = 0;

    const manager = new ChromiumBookmakerSessionManager({
      createAdapter: () => {
        createdCount += 1;
        let destroyed = false;
        return {
          async loadUrl() {
            await new Promise((r) => setTimeout(r, 40));
            return { docStatus: 200, loadError: null, title: 'GoldBet Sport' };
          },
          async evalJson<T>(script: string): Promise<T> {
            if (script.includes('document.body')) {
              return { snippet: 'Calcio Serie A', hasCaptchaFrame: false } as unknown as T;
            }
            // Simulate a non-iterable object (e.g. ZoneAwarePromise / unexpected SPA return)
            return { __zone_symbol__state: null } as unknown as T;
          },
          getCapturedJsonUrls: () => ['https://www.goldbet.it/api/scommesse/palinsesto'],
          clearCapturedJsonUrls: () => {},
          setVisible: () => {},
          isVisible: () => false,
          destroy: () => {
            destroyed = true;
            destroyedCount += 1;
          },
          isDestroyed: () => destroyed,
        };
      },
    });

    // Trigger autoWarm + immediate concurrent scrapeActiveBookmaker
    manager.setTargetBookmaker('goldbet_it', true);
    const res1 = await manager.scrapeActiveBookmaker({ includeLive: false });
    const res2 = await manager.scrapeActiveBookmaker({ includeLive: false });

    // Coalesced onto 1 window (no mid-load teardown) and zero "payloads is not iterable" crash
    expect(createdCount).toBe(1);
    expect(destroyedCount).toBe(0);
    expect(res1.usedFallback).toBe(true);
    expect(res2.usedFallback).toBe(true);
    expect(manager.getStatus().state).toBe('ready');
    expect(manager.getStatus().usingFallbackAggregator).toBe(true);
    expect(manager.getStatus().statusMessage ?? '').not.toContain('not iterable');

    manager.dispose();
  });

  it('scrapes newly migrated direct XSport ADM bookmakers (DomusBet lowercase lingua=it + idAggregata=2944, DAZN Bet getPalinsestoDelGiorno verify)', async () => {
    const future = new Date(Date.now() + 3 * 3600_000);
    const pad2 = (n: number) => String(n).padStart(2, '0');
    const romeTs = `${future.getFullYear()}${pad2(future.getMonth() + 1)}${pad2(future.getDate())} 20:45:00`;
    const seenUrls: string[] = [];

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      seenUrls.push(url);
      return new Response(
        JSON.stringify({
          dts: { it_10: 'Italia - Serie A' },
          avs: {
            '1': [
              {
                p: 36481,
                a: 77,
                it: 10,
                dsl: { it: 'Bologna - Fiorentina' },
                ts: romeTs,
                lv: false,
                scs: [
                  {
                    cs: 3,
                    eqs: [
                      { ce: 1, q: 215 },
                      { ce: 2, q: 325 },
                      { ce: 3, q: 350 },
                    ],
                  },
                ],
              },
            ],
          },
        }),
        { status: 200 }
      );
    });

    const domus = await scrapeXSportBrand(
      XSPORT_BRANDS.domusbet_it!,
      false,
      { sports: ['football'], eventHints: [{ eventName: 'Bologna - Fiorentina', sport: 'football' }] }
    );
    expect(
      seenUrls.some(
        (u) =>
          u.includes('systemCode=DOMUSBET') &&
          u.includes('lingua=it') &&
          u.includes('idAggregata=2944')
      )
    ).toBe(true);
    expect(domus.markets.length).toBeGreaterThanOrEqual(1);
    expect(domus.markets[0].isAggregator).toBeFalsy();
    expect(domus.markets[0].league).toBe('Italia - Serie A');
    expect(domus.markets[0].selections.find((s) => s.canonicalKey === 'HOME')?.backOdds).toBe(2.15);

    const daznVer = await verifyXSportEvent({
      spec: XSPORT_BRANDS.daznbet_it!,
      eventId: '36481-77',
      sport: 'football',
      marketType: '1X2',
      homeTeam: 'Bologna',
      awayTeam: 'Fiorentina',
      startTime: future.toISOString(),
      includeLive: false,
    });
    expect(
      seenUrls.some(
        (u) => u.includes('systemCode=DAZNBET') && u.includes('getPalinsestoDelGiorno')
      )
    ).toBe(true);
    expect(daznVer.market?.selections.find((s) => s.canonicalKey === 'HOME')?.backOdds).toBe(2.15);
  });

  it('integrates ChromiumBookmakerSessionManager with ScraperEngine and falls back automatically when WAF-blocked', async () => {
    const kickoffMs = Date.now() + 4 * 3600_000;
    const kickoffSec = Math.floor(kickoffMs / 1000);
    const kickoffIso = new Date(kickoffMs).toISOString();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = typeof input === 'string' ? input : input.toString();
      if (url.includes('scan-inbf.betfair.it')) {
        return new Response(
          JSON.stringify({
            results: [{ eventId: 555, marketId: '1.999999', competitionId: 10, eventTypeId: 1 }],
            attachments: {
              competitions: { '10': { competitionId: 10, name: 'Serie A' } },
              events: { '555': { name: 'Juventus - Torino', openDate: kickoffIso, competitionId: 10 } },
            },
          }),
          { status: 200 }
        );
      }
      if (url.includes('ero.betfair.it')) {
        return new Response(
          JSON.stringify({
            eventTypes: [
              {
                eventTypeId: 1,
                eventNodes: [
                  {
                    eventId: 555,
                    event: { eventName: 'Juventus - Torino', openDate: kickoffIso },
                    marketNodes: [
                      {
                        marketId: '1.999999',
                        state: { status: 'OPEN', inplay: false },
                        description: { marketType: 'MATCH_ODDS', marketTime: kickoffIso },
                        runners: [
                          { selectionId: 1, state: { sortPriority: 1, status: 'ACTIVE' }, description: { runnerName: 'Juventus' }, exchange: { availableToBack: [{ price: 1.7, size: 400 }], availableToLay: [{ price: 1.72, size: 520 }] } },
                          { selectionId: 2, state: { sortPriority: 2, status: 'ACTIVE' }, description: { runnerName: 'Torino' }, exchange: { availableToBack: [{ price: 5.1, size: 120 }], availableToLay: [{ price: 5.3, size: 150 }] } },
                          { selectionId: 3, state: { sortPriority: 3, status: 'ACTIVE' }, description: { runnerName: 'Pareggio' }, exchange: { availableToBack: [{ price: 3.6, size: 200 }], availableToLay: [{ price: 3.7, size: 250 }] } },
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (url.includes('400.flashscore.ninja')) {
        return new Response(
          `ZA÷ITALIA: Serie A~AA÷evJuvTor¬AB÷1¬AD÷${kickoffSec}¬AE÷Juventus¬AF÷Torino¬JA÷pJ¬JB÷pT~`,
          { status: 200 }
        );
      }
      if (url.includes('global.ds.lsapp.eu/odds/pq_graphql')) {
        return new Response(
          JSON.stringify({
            data: {
              findOddsByEventId: {
                odds: [
                  {
                    bookmakerId: 199, // SNAI
                    bettingType: 'HOME_DRAW_AWAY',
                    bettingScope: 'FULL_TIME',
                    odds: [
                      { eventParticipantId: 'pJ', value: '1.69', active: true, handicap: null, selection: null, bothTeamsToScore: null, result: 'NONE' },
                      { eventParticipantId: null, value: '3.60', active: true, handicap: null, selection: null, bothTeamsToScore: null, result: 'NONE' },
                      { eventParticipantId: 'pT', value: '5.20', active: true, handicap: null, selection: null, bothTeamsToScore: null, result: 'NONE' },
                    ],
                  },
                ],
              },
            },
          }),
          { status: 200 }
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const chrManager = new ChromiumBookmakerSessionManager({
      createAdapter: (partition) => ({
        async loadUrl() {
          if (partition.includes('eurobet_it')) {
            return { docStatus: 200, loadError: null, title: 'Eurobet' };
          }
          return { docStatus: 403, loadError: null, title: 'Access Denied' };
        },
        async evalJson<T>(script: string): Promise<T> {
          if (script.includes('document.body')) {
            return { snippet: 'Calcio', hasCaptchaFrame: false } as unknown as T;
          }
          if (script.includes('/sport-list/calcio')) {
            return {
              result: {
                itemList: [
                  {
                    description: 'Italia',
                    aliasUrl: 'it',
                    itemList: [{ description: 'Serie A', aliasUrl: 'it-serie-a', eventsNr: 3, eventsNrToday: 2 }],
                  },
                ],
              },
            } as unknown as T;
          }
          if (script.includes('/sport-list/')) {
            return { result: { itemList: [] } } as unknown as T;
          }
          return [
            {
              result: {
                dataGroupList: [
                  {
                    itemList: [
                      {
                        eventInfo: {
                          programCode: 36000,
                          eventCode: 11,
                          eventData: kickoffMs,
                          live: 0,
                          aliasUrl: 'juventus-torino',
                          teamHome: { description: 'Juventus' },
                          teamAway: { description: 'Torino' },
                          meetingDescription: 'Serie A',
                          countryDescription: 'Italia',
                        },
                        betGroupList: [
                          {
                            oddGroupList: [
                              {
                                oddList: [
                                  { oddDescription: '1', oddValue: 171, betCode: 3, resultCode: 1, additionalInfo: [0] },
                                  { oddDescription: 'X', oddValue: 365, betCode: 3, resultCode: 2, additionalInfo: [0] },
                                  { oddDescription: '2', oddValue: 525, betCode: 3, resultCode: 3, additionalInfo: [0] },
                                ],
                              },
                            ],
                          },
                        ],
                      },
                    ],
                  },
                ],
              },
            },
          ] as unknown as T;
        },
        getCapturedJsonUrls: () => [],
        clearCapturedJsonUrls: () => {},
        setVisible: () => {},
        isVisible: () => false,
        destroy: () => {},
        isDestroyed: () => false,
      }),
    });

    const enabledSources = Object.fromEntries(
      SOURCE_CATALOG.map((c) => [
        c.id,
        c.id === 'betfair_exchange' || c.id === 'eurobet_it' || c.id === 'snai_it',
      ])
    ) as Record<SourceId, boolean>;
    const settings: AppSettings = {
      ...DEFAULT_SETTINGS,
      includeLiveEvents: false,
      enabledSources,
    };

    const engine = new ScraperEngine(undefined, () => true, chrManager);
    engine.setChromiumBookmaker('eurobet_it', false);
    const snap1 = await engine.runCycle(settings);

    const euroRow = snap1.rows.find((r) => r.bookmakerId === 'eurobet_it' && r.selectionKey === 'HOME');
    expect(euroRow).toBeDefined();
    expect(euroRow?.bookmakerIsAggregator).toBe(false);
    expect(euroRow?.backOdds).toBe(1.71);

    // Switch dynamically to SNAI (403 WAF) -> engine falls back to Diretta ADM feed automatically
    engine.setChromiumBookmaker('snai_it', false);
    const snap2 = await engine.runCycle(settings);
    const snaiRow = snap2.rows.find((r) => r.bookmakerId === 'snai_it' && r.selectionKey === 'HOME');
    expect(snaiRow).toBeDefined();
    expect(snaiRow?.bookmakerIsAggregator).toBe(true);
    expect(snaiRow?.backOdds).toBe(1.69);
    expect(snap2.chromiumSession?.state).toBe('blocked');
    expect(snap2.chromiumSession?.usingFallbackAggregator).toBe(true);
  });
});
