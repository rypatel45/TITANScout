import { clash, db, type Replaced, type ScoutRecord } from './db';

export const exportable = async () => (await db.records.toArray()).filter(r => r.type !== 'test');

/** Records that are new or edited since the scout last confirmed sending them. */
export async function unsent() {
  const sent = new Map((await db.sent.toArray()).map(x => [x.id, x.revision]));
  return (await exportable()).filter(r => sent.get(r.id) !== r.revision);
}

const text = (v: unknown) => typeof v === 'string' && v.trim() !== '';
const count = (v: unknown) => Number.isInteger(v) && (v as number) > 0;
const object = (v: unknown) => typeof v === 'object' && v !== null && !Array.isArray(v);

function isRecord(r: any): r is ScoutRecord {
  if (!object(r) || !['match', 'pit', 'check', 'research', 'talk', 'picks'].includes(r.type)) return false;
  if (![r.id, r.scout, r.deviceId, r.event].every(text) || !object(r.data)) return false;
  if (!count(r.revision) || r.schemaVersion !== 1 || !Number.isFinite(r.createdAt) || !Number.isFinite(r.updatedAt)) return false;
  if (r.deletedAt !== null && !Number.isFinite(r.deletedAt)) return false;
  if (r.type === 'picks') return object(r.data.tiers) && Array.isArray(r.data.order);
  const needsMatch = r.type === 'match' || r.type === 'check';
  return count(r.team) && (needsMatch ? count(r.match) : r.match === null);
}

export const copyOf = (record: ScoutRecord): Replaced => ({ key: `${record.id}|${record.revision}|${record.updatedAt}`, record });
const stamp = (r: ScoutRecord) => `${r.revision}|${r.updatedAt}`;
const content = (r: ScoutRecord) => JSON.stringify([r.team, r.match, r.data, !!r.deletedAt]);

/** Safe to repeat. The newest edit wins, and the version that loses is kept. */
export async function importRecords(input: unknown, copies: unknown = []) {
  if (!Array.isArray(input)) throw new Error('Not TITANScout data');
  const bad = input.findIndex(r => !isRecord(r));
  if (bad >= 0) throw new Error(`Record ${bad + 1} is damaged or incomplete`);
  let added = 0, updated = 0, same = 0;
  await db.transaction('rw', db.records, db.replaced, db.received, async () => {
    for (const r of input as ScoutRecord[]) {
      const old = await db.records.get(r.id);
      if (!old) { await db.records.add(r); await db.received.put({ id: r.id, stamp: stamp(r) }); added++; continue; }
      const newer = r.revision > old.revision || (r.revision === old.revision && r.updatedAt > old.updatedAt);
      const untouched = newer && (await db.received.get(r.id))?.stamp === stamp(old); // not edited here since import
      if (content(r) !== content(old) && !untouched) await db.replaced.put(copyOf(newer ? old : r));
      if (newer) { await db.records.put(r); await db.received.put({ id: r.id, stamp: stamp(r) }); updated++; } else same++;
    }
    if (Array.isArray(copies)) await db.replaced.bulkPut(copies.filter(c => isRecord(c?.record)).map(c => copyOf(c.record)));
  });
  return `${input.length} received: ${added} new, ${updated} updated, ${same} unchanged`;
}

/** Brings an older copy back as a new edit. The current version is kept as a copy. */
export const restore = (copy: ScoutRecord) => db.transaction('rw', db.records, db.replaced, async () => {
  if (!copy.deletedAt && await clash(copy)) return false;
  const now = await db.records.get(copy.id);
  if (now) await db.replaced.put(copyOf(now));
  await db.records.put({ ...copy, revision: (now?.revision ?? copy.revision) + 1, updatedAt: Date.now() });
  return true;
});

export function download(name: string, text: string, type: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

export function toCsv(records: ScoutRecord[]) {
  const live = records.filter(r => !r.deletedAt);
  const base = ['id', 'type', 'event', 'match', 'team', 'scout', 'updatedAt'] as const;
  const keys = [...new Set(live.flatMap(r => Object.keys(r.data)))];
  const cell = (v: unknown) => {
    let s = typeof v === 'object' && v !== null ? JSON.stringify(v) : String(v ?? '');
    if (typeof v === 'string' && /^[=+\-@]/.test(s)) s = "'" + s; // stop spreadsheets running it as a formula
    return `"${s.replace(/"/g, '""')}"`;
  };
  return [[...base, ...keys], ...live.map(r => [...base.map(k => r[k]), ...keys.map(k => r.data[k])])]
    .map(row => row.map(cell).join(',')).join('\r\n');
}

/** QR frames look like TS1|batch|part|total|text. Text is ASCII so it splits safely. */
export function toFrames(records: ScoutRecord[], size = 500) {
  const json = JSON.stringify(records).replace(/[\u007f-\uffff]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
  const batch = crypto.randomUUID().slice(0, 8);
  const total = Math.ceil(json.length / size);
  return Array.from({ length: total }, (_, i) => `TS1|${batch}|${i + 1}|${total}|${json.slice(i * size, (i + 1) * size)}`);
}
