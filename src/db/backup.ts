import { readDiary, type Diary } from '@/logic/cycle';

import { SCHEMA_VERSION } from './migrations';
import type { Db } from './types';

/**
 * Everything that belongs to the person, parents before children. Left out on purpose:
 * `step_counter`, which only means something to the phone that wrote it, `reminder_plan`, and
 * `private_log`, which no other phone could open. The cycle diary goes in on its own, and only when asked.
 */
export const BACKUP_TABLES = [
  'profile',
  'settings',
  'weight_log',
  'daily_steps',
  'daily_goals',
  'water_log',
  'runs',
  'run_points',
  'my_foods',
  'favourite_foods',
  'food_log',
  'meal_notes',
  'reminders',
  'badges',
] as const;
type Table = (typeof BACKUP_TABLES)[number];

/** A run still being recorded isn't part of a copy. */
const FINISHED_ONLY: Partial<Record<Table, string>> = {
  runs: 'WHERE ended_at IS NOT NULL',
  run_points: 'WHERE run_id IN (SELECT id FROM runs WHERE ended_at IS NOT NULL)',
};
const PAGE = 2000;
/** Well inside what SQLite takes in one statement. */
const MOST_VALUES = 900;

type Value = string | number | null;
interface TableCopy {
  columns: string[];
  rows: Value[][];
}

export interface Backup {
  schema: number;
  savedOn: string;
  tables: Partial<Record<Table, TableCopy>>;
  /** The last number given out in tables that never use one twice. */
  sequences: Record<string, number>;
  /** The cycle diary, if it was put in. */
  diary: Diary | null;
}

/** other: not a Taal copy. newer: made by a later version of the app. broken: parts are missing. */
export type BackupProblem = 'other' | 'newer' | 'broken';
export class BackupError extends Error {
  constructor(readonly problem: BackupProblem) {
    super(`This copy can't be used: ${problem}`);
  }
}

interface Column {
  name: string;
  pk: number;
}
const columnsOf = (db: Db, table: Table) => db.getAllAsync<Column>(`PRAGMA table_info(${table})`);

/**
 * Hands over the whole copy as JSON, piece by piece, because a year of runs is too much to hold as
 * one list of objects.
 */
export async function writeBackup(
  db: Db,
  savedOn: string,
  write: (text: string) => Promise<void>,
  diary: Diary | null = null,
): Promise<void> {
  const numbers = await db.getAllAsync<{ name: string; seq: number }>('SELECT name, seq FROM sqlite_sequence');
  const sequences = Object.fromEntries(numbers.map(({ name, seq }) => [name, seq]));
  await write(`{"app":"taal","schema":${SCHEMA_VERSION},"savedOn":${JSON.stringify(savedOn)},"sequences":${JSON.stringify(sequences)},"tables":{`);
  for (const [index, table] of BACKUP_TABLES.entries()) {
    const columns = await columnsOf(db, table);
    const names = columns.map(({ name }) => name);
    const order = columns.filter(({ pk }) => pk > 0).sort((a, b) => a.pk - b.pk).map(({ name }) => name);
    await write(`${index === 0 ? '' : ','}\n"${table}":{"columns":${JSON.stringify(names)},"rows":[`);
    for (let page = 0; ; page++) {
      const rows = await db.getAllAsync<Record<string, Value>>(
        `SELECT ${names.join(', ')} FROM ${table} ${FINISHED_ONLY[table] ?? ''}
         ORDER BY ${order.join(', ')} LIMIT ? OFFSET ?`,
        [PAGE, page * PAGE],
      );
      if (rows.length > 0) {
        const text = rows.map((row) => JSON.stringify(names.map((name) => row[name]))).join(',\n');
        await write(`${page === 0 ? '\n' : ',\n'}${text}`);
      }
      if (rows.length < PAGE) break;
    }
    await write(']}');
  }
  await write(`\n}${diary ? `,\n"diary":${JSON.stringify(diary)}` : ''}}\n`);
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isValue = (value: unknown): value is Value =>
  value === null || typeof value === 'string' || typeof value === 'number';

function readTable(value: unknown): TableCopy {
  if (!isRecord(value) || !Array.isArray(value.columns) || !Array.isArray(value.rows)) throw new BackupError('broken');
  const { columns, rows } = value;
  const fits = (row: unknown) => Array.isArray(row) && row.length === columns.length && row.every(isValue);
  if (!columns.every((name) => typeof name === 'string') || !rows.every(fits)) throw new BackupError('broken');
  return { columns, rows };
}

/** Reads a copy and checks it is whole. Nothing on the phone changes. */
export function readBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new BackupError('other');
  }
  if (!isRecord(data) || data.app !== 'taal' || typeof data.schema !== 'number') throw new BackupError('other');
  if (data.schema > SCHEMA_VERSION) throw new BackupError('newer');
  if (!isRecord(data.tables) || typeof data.savedOn !== 'string') throw new BackupError('broken');

  const tables: Backup['tables'] = {};
  for (const table of BACKUP_TABLES) {
    if (data.tables[table] !== undefined) tables[table] = readTable(data.tables[table]);
  }
  const needed = [tables.profile, tables.settings, tables.weight_log];
  if (needed.some((table) => !table || table.rows.length === 0)) throw new BackupError('broken');
  const diary = data.diary === undefined ? null : readDiary(data.diary);
  if (data.diary !== undefined && !diary) throw new BackupError('broken');
  const sequences = Object.fromEntries(
    Object.entries(isRecord(data.sequences) ? data.sequences : {}).filter(
      (entry): entry is [string, number] => typeof entry[1] === 'number',
    ),
  );
  return { schema: data.schema, savedOn: data.savedOn, tables, sequences, diary };
}

export const countRows = (backup: Backup, table: Table) => backup.tables[table]?.rows.length ?? 0;

/**
 * Replaces everything with the copy, all or nothing. Column names come from the database itself, so
 * nothing in a file is ever run as SQL, and the tables' own rules refuse values that make no sense.
 */
export async function restoreBackup(db: Db, backup: Backup): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const table of [...BACKUP_TABLES].reverse()) await db.runAsync(`DELETE FROM ${table}`);
    for (const table of BACKUP_TABLES) {
      const copy = backup.tables[table];
      if (!copy || copy.rows.length === 0) continue;
      const known = (await columnsOf(db, table)).map(({ name }) => name).filter((name) => copy.columns.includes(name));
      const places = known.map((name) => copy.columns.indexOf(name));
      const atOnce = Math.max(1, Math.floor(MOST_VALUES / known.length));
      const slot = `(${known.map(() => '?').join(', ')})`;
      for (let from = 0; from < copy.rows.length; from += atOnce) {
        const rows = copy.rows.slice(from, from + atOnce);
        await db.runAsync(
          `INSERT INTO ${table} (${known.join(', ')}) VALUES ${rows.map(() => slot).join(', ')}`,
          rows.flatMap((row) => places.map((place) => row[place] ?? null)),
        );
      }
    }
    for (const table of BACKUP_TABLES) {
      const seq = backup.sequences[table];
      if (seq === undefined) continue;
      const { changes } = await db.runAsync('UPDATE sqlite_sequence SET seq = MAX(seq, ?) WHERE name = ?', [seq, table]);
      if (changes === 0) await db.runAsync('INSERT INTO sqlite_sequence (name, seq) VALUES (?, ?)', [table, seq]);
    }
  });
}
