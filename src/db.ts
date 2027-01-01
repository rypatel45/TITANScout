import Dexie, { type Table } from 'dexie';

export const SCHEMA_VERSION = 1;

export interface ScoutRecord {
  id: string; type: 'test' | 'match' | 'pit' | 'check' | 'research' | 'talk' | 'picks';
  scout: string; deviceId: string; event: string;
  match: number | null; team: number | null;
  createdAt: number; updatedAt: number;
  deletedAt: number | null; // soft delete, so it can be restored
  revision: number;         // goes up on each edit; safer than phone clocks
  schemaVersion: number;
  data: Record<string, unknown>;
}
export interface Settings { id: 'me'; scout: string; event: string; deviceId: string; role: 'scout' | 'lead'; }

export interface Replaced { key: string; record: ScoutRecord; }

class DB extends Dexie {
  records!: Table<ScoutRecord, string>;
  drafts!: Table<{ key: string; value: string }, string>;
  settings!: Table<Settings, string>;
  sent!: Table<{ id: string; revision: number }, string>;
  replaced!: Table<Replaced, string>;
  received!: Table<{ id: string; stamp: string }, string>;
  constructor() {
    super('titanscout');
    // Never edit a released version. Add version(2) with an upgrade instead.
    this.version(1).stores({ records: 'id, type, updatedAt', drafts: 'key', settings: 'id' });
    this.version(2).stores({ sent: 'id' }); // what the scout confirmed as sent
    this.version(3).stores({ replaced: 'key' }); // versions that lost an import
    this.version(4).stores({ received: 'id' }); // the version last imported
  }
}
export const db = new DB();

export const loadSettings = () => db.transaction('rw', db.settings, async () => {
  let s = await db.settings.get('me');
  if (!s) {
    s = { id: 'me', scout: '', event: '', role: 'scout', deviceId: crypto.randomUUID() };
    await db.settings.add(s);
  }
  return s;
});

export function newRecord(type: ScoutRecord['type'], s: Settings, data: ScoutRecord['data']): ScoutRecord {
  const now = Date.now();
  return { id: crypto.randomUUID(), type, scout: s.scout, deviceId: s.deviceId, event: s.event,
    match: null, team: null, createdAt: now, updatedAt: now, deletedAt: null,
    revision: 1, schemaVersion: SCHEMA_VERSION, data };
}

/** A live match or pit entry that this one would duplicate. */
export const clash = (r: ScoutRecord) => db.records.where('type').equals(r.type)
  .filter(o => (r.type === 'match' || r.type === 'pit') && o.id !== r.id && !o.deletedAt &&
    o.team === r.team && o.match === r.match && o.event === r.event && o.scout === r.scout).first();

/** Returns false if restoring would create a duplicate. */
export const setDeleted = (r: ScoutRecord, deleted: boolean) => db.transaction('rw', db.records, async () => {
  if (!deleted && await clash(r)) return false;
  await db.records.update(r.id, { deletedAt: deleted ? Date.now() : null, updatedAt: Date.now(), revision: r.revision + 1 });
  return true;
});
