import * as fs from 'fs';
import * as path from 'path';
import { todayIso } from '../src/shared/profitTracker';
import type { ValueBetRecord, ValueTrackerImportResult } from '../src/shared/types';
import {
  createValueBetRecord,
  mergeValueBets,
  normalizeValueBetsList,
  parseValueTrackerImportJson,
  type ValueBetInput,
} from '../src/shared/valueTracker';

const KEEP_DAILY_BACKUPS = 30;
const DAILY_BACKUP_PATTERN = /^value-tracker-\d{4}-\d{2}-\d{2}\.json$/;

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
    // Non bloccare il salvataggio
  }
}

function backupPreviousVersion(filePath: string): void {
  try {
    const bakPath = `${filePath}.bak`;
    fs.copyFileSync(filePath, bakPath);
    const backupDir = path.join(path.dirname(filePath), 'value-tracker-backups');
    fs.mkdirSync(backupDir, { recursive: true });
    const dailyPath = path.join(backupDir, `value-tracker-${todayIso()}.json`);
    if (!fs.existsSync(dailyPath)) {
      fs.copyFileSync(filePath, dailyPath);
      pruneDailyBackups(backupDir);
    }
  } catch {
    // Best-effort backup
  }
}

function readAndNormalize(sourcePath: string): ValueBetRecord[] {
  const text = fs.readFileSync(sourcePath, 'utf-8');
  const parsed: unknown = JSON.parse(text);
  return normalizeValueBetsList(parsed);
}

export function loadValueBetsSafe(filePath: string): ValueBetRecord[] {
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
  } catch {
    if (fs.existsSync(bakPath)) {
      try {
        return readAndNormalize(bakPath);
      } catch {
        return [];
      }
    }
    return [];
  }
}

export function saveValueBetsAtomic(filePath: string, bets: readonly ValueBetRecord[]): void {
  const resolved = path.resolve(filePath);
  const tmpPath = `${resolved}.tmp`;
  const dir = path.dirname(resolved);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  if (fs.existsSync(resolved)) {
    backupPreviousVersion(resolved);
  }
  const payload = JSON.stringify(bets, null, 2);
  const fd = fs.openSync(tmpPath, 'w');
  try {
    fs.writeFileSync(fd, payload, 'utf-8');
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  atomicReplaceFile(tmpPath, resolved);
}

export function createValueBetRecordSafe(input: ValueBetInput): ValueBetRecord {
  return createValueBetRecord(input);
}

export function importValueTrackerJsonIntoList(
  existing: readonly ValueBetRecord[],
  jsonText: string
): ValueTrackerImportResult {
  const { entries, invalid } = parseValueTrackerImportJson(jsonText);
  const { merged, added, skipped } = mergeValueBets(existing, entries);
  return {
    bets: merged,
    added,
    skipped: skipped + invalid,
  };
}
