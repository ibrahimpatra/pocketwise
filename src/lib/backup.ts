import { COLLECTIONS, DB, DEFAULT_SETTINGS, MISSING_CATEGORY_ID, Settings, emptyDB } from './types';
import { defaultCategories } from './defaults';

export function exportBackup(db: DB): string {
  return JSON.stringify({ app: 'pocketwise', version: 1, exportedAt: new Date().toISOString(), data: db }, null, 2);
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Parse and sanity-check a backup file. Drops records that point at missing accounts. */
export function parseBackup(text: string): { db: DB; warnings: string[] } | { error: string } {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { error: 'This file is not valid JSON.' };
  }
  if (!isObj(json) || json.app !== 'pocketwise' || !isObj(json.data)) {
    return { error: 'This is not a Pocketwise backup file.' };
  }
  const data = json.data;
  const db = emptyDB();
  const warnings: string[] = [];
  for (const col of COLLECTIONS) {
    const arr = data[col];
    if (arr === undefined) continue;
    if (!Array.isArray(arr)) return { error: `Backup is corrupt: "${col}" is not a list.` };
    const good = arr.filter((x) => isObj(x) && typeof x.id === 'string' && x.id.length > 0);
    if (good.length !== arr.length) warnings.push(`Skipped ${arr.length - good.length} invalid ${col}.`);
    (db as unknown as Record<string, unknown>)[col] = good;
  }
  const s = isObj(data.settings) ? (data.settings as Partial<Settings>) : {};
  db.settings = { ...DEFAULT_SETTINGS, ...s, onboarded: true };

  if (!db.categories.some((c) => c.id === MISSING_CATEGORY_ID)) {
    const have = new Set(db.categories.map((c) => c.id));
    db.categories.push(...defaultCategories().filter((c) => c.id === MISSING_CATEGORY_ID || (!have.has(c.id) && c.id === 'cat_others')));
  }
  const accIds = new Set(db.accounts.map((a) => a.id));
  const before = db.records.length;
  db.records = db.records.filter(
    (r) => accIds.has(r.accountId) && (r.type !== 'transfer' || (r.toAccountId && accIds.has(r.toAccountId))),
  );
  if (db.records.length !== before) warnings.push(`Skipped ${before - db.records.length} records that referenced missing accounts.`);
  return { db, warnings };
}
