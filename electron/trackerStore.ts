import * as fs from 'fs';
import * as path from 'path';
import {
  generateTrackerId,
  getEntryDate,
  mergeTrackedBets,
  normalizeTrackedBet,
  normalizeTrackedBetsList,
  parseTrackerImportJson,
  sortTrackedBetsNewestFirst,
  todayIso,
} from '../src/shared/profitTracker';
import type { TrackedBet, TrackerImportResult } from '../src/shared/types';

const KEEP_DAILY_BACKUPS = 30;
const DAILY_BACKUP_PATTERN = /^tracker-\d{4}-\d{2}-\d{2}\.json$/;

function atomicReplaceFile(tmpPath: string, targetPath: string): void {
  const maxAttempts = 4;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      fs.renameSync(tmpPath, targetPath);
      return;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      const retryable = code === 'EPERM' || code === 'EACCES' || code === 'EBUSY';
      if (!retryable || attempt === maxAttempts) {
        throw error;
      }
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 20 * attempt);
    }
  }
}

function pruneDailyBackups(backupDir: string): void {
  try {
    const names = fs
      .readdirSync(backupDir)
      .filter((name) => DAILY_BACKUP_PATTERN.test(name))
      .sort();
    const excess = names.length - KEEP_DAILY_BACKUPS;
    for (let i = 0; i < excess; i++) {
      fs.rmSync(path.join(backupDir, names[i]), { force: true });
    }
  } catch {
    // Non bloccare il salvataggio in caso di errore pulizia vecchi backup
  }
}

function backupPreviousVersion(filePath: string): void {
  try {
    const bakPath = `${filePath}.bak`;
    fs.copyFileSync(filePath, bakPath);

    const backupDir = path.join(path.dirname(filePath), 'tracker-backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const dailyPath = path.join(backupDir, `tracker-${todayIso()}.json`);
    if (!fs.existsSync(dailyPath)) {
      fs.copyFileSync(filePath, dailyPath);
      pruneDailyBackups(backupDir);
    }
  } catch (error) {
    console.warn('[TrackerStore] Backup preventivo non riuscito (il salvataggio prosegue):', error);
  }
}

function readAndNormalize(sourcePath: string): TrackedBet[] {
  const text = fs.readFileSync(sourcePath, 'utf-8');
  const parsed: unknown = JSON.parse(text);
  if (
    !Array.isArray(parsed) &&
    !(parsed && typeof parsed === 'object' && Array.isArray((parsed as { entries?: unknown }).entries))
  ) {
    throw new Error('Struttura JSON tracker non valida');
  }
  return normalizeTrackedBetsList(parsed);
}

/**
 * Carica l'archivio del Profit Tracker con recovery automatico da `.bak` se il file principale è illeggibile.
 */
export function loadTrackedBetsSafe(filePath: string): TrackedBet[] {
  const resolved = path.resolve(filePath);
  const bakPath = `${resolved}.bak`;

  if (!fs.existsSync(resolved)) {
    if (fs.existsSync(bakPath)) {
      try {
        return readAndNormalize(bakPath);
      } catch {
        return [];
      }
    }
    return [];
  }

  try {
    return readAndNormalize(resolved);
  } catch (error) {
    console.error(`[TrackerStore] File principale illeggibile (${resolved}):`, error);
    if (fs.existsSync(bakPath)) {
      try {
        const recovered = readAndNormalize(bakPath);
        console.warn(`[TrackerStore] Recuperati ${recovered.length} movimenti da ${bakPath}`);
        return recovered;
      } catch (bakError) {
        console.error(`[TrackerStore] Anche il backup .bak è illeggibile:`, bakError);
      }
    }
    return [];
  }
}

/**
 * Scrittura atomica su disco: `.tmp` + `fsync` + `.bak` + backup giornaliero (max 30 giorni) + rename atomico.
 */
export function saveTrackedBetsAtomic(filePath: string, bets: readonly TrackedBet[]): void {
  const resolved = path.resolve(filePath);
  const tmpPath = `${resolved}.tmp`;

  fs.mkdirSync(path.dirname(resolved), { recursive: true });
  const sorted = [...bets].sort(sortTrackedBetsNewestFirst);
  const json = JSON.stringify(sorted, null, 2);

  const fd = fs.openSync(tmpPath, 'w');
  try {
    const buffer = Buffer.from(json, 'utf-8');
    let offset = 0;
    while (offset < buffer.length) {
      offset += fs.writeSync(fd, buffer, offset, buffer.length - offset);
    }
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }

  if (fs.existsSync(resolved)) {
    backupPreviousVersion(resolved);
  }
  atomicReplaceFile(tmpPath, resolved);
}

export function createTrackedBetRecord(
  input: Omit<TrackedBet, 'id' | 'createdAt'> & { id?: string; createdAt?: number }
): TrackedBet {
  const now = input.createdAt && Number.isFinite(input.createdAt) ? input.createdAt : Date.now();
  const isManual = input.entryKind === 'manual' || input.type === 'manual';
  const candidate: TrackedBet = {
    ...input,
    id: input.id && input.id.trim() ? input.id.trim() : generateTrackerId(isManual ? 'manual' : 'bet'),
    createdAt: now,
    date: getEntryDate({ date: input.date, createdAt: now }),
    entryKind: isManual ? 'manual' : 'bet',
  };
  return normalizeTrackedBet(candidate) ?? candidate;
}

export function importTrackerJsonIntoList(
  existing: readonly TrackedBet[],
  jsonText: string
): TrackerImportResult {
  const { entries, invalid } = parseTrackerImportJson(jsonText);
  const { merged, added, skipped } = mergeTrackedBets(existing, entries);
  return {
    bets: merged,
    added,
    skipped: skipped + invalid,
  };
}
