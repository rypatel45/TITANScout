import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, newRecord, setDeleted, type ScoutRecord, type Settings } from './db';
import { assigned } from './Form';
import Combo, { useRoster } from './Combo';
import pitFields from './config/pit.json';
import research from './config/research.json';

/** Autosaved form state, restored after a refresh. */
function useDraft<T>(key: string, initial: T, legacy?: string): [T | undefined, (v: T) => void] {
  const [state, setState] = useState<{ key: string; value: T }>();
  useEffect(() => {
    db.transaction('rw', db.drafts, async () => {
      let d = await db.drafts.get(key);
      const before = !d && legacy ? await db.drafts.get(legacy) : undefined;
      // Move a draft saved by the previous version, so it isn't lost.
      if (before) { d = { key, value: before.value }; await db.drafts.put(d); await db.drafts.delete(before.key); }
      return d;
    }).then(d => setState({ key, value: d ? JSON.parse(d.value) : initial }));
  }, [key]);
  return [state?.key === key ? state.value : undefined, (value: T) => {
    setState({ key, value });
    db.drafts.put({ key, value: JSON.stringify(value) }).catch(() => alert('Could not save. Keep this screen open.'));
  }];
}

/** One record per id: create it the first time, then raise its revision on each edit. */
export const upsert = (id: string, type: ScoutRecord['type'], s: Settings, team: number | null, match: number | null, change: (data: ScoutRecord['data']) => ScoutRecord['data']) =>
  db.transaction('rw', db.records, async () => {
    const old = await db.records.get(id);
    await db.records.put(old
      ? { ...old, data: change(old.data), deletedAt: null, updatedAt: Date.now(), revision: old.revision + 1 }
      : { ...newRecord(type, s, change({})), id, team, match });
  });

const failed = () => alert('Could not save. Keep this screen open and tell your lead.');
const num = (text: string) => (/^[1-9]\d*$/.test(text) ? Number(text) : 0);
const ANSWERS = [['yes', 'Yes'], ['no', 'No'], ['unseen', 'Did not see']] as const;

function Check({ s, records }: { s: Settings; records: ScoutRecord[] }) {
  const roster = useRoster(s.event);
  const [d, setD] = useDraft('check', { match: '', team: '' });
  if (!d) return null;
  const team = num(d.team), match = num(d.match);
  const pit = records.filter(r => r.type === 'pit' && !r.deletedAt && r.team === team).sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const claims = team ? pitFields.filter(f => f.type === 'toggle') : [];
  const checks = records.filter(r => r.type === 'check' && !r.deletedAt && r.team === team);
  const id = `check|${s.event}|${match}|${team}|${s.deviceId}|${s.scout}`;
  const mine = (records.find(r => r.id === id)?.data.answers ?? {}) as Record<string, string>;

  return <>
    <div className="card flex gap-3">
      <Combo label="Match" value={d.match} options={roster.matchOptions} onChange={v => setD({ match: v, team: assigned(s.scout, v, roster.schedule, roster.station) || d.team })} />
      <Combo label="Team" value={d.team} onChange={v => setD({ ...d, team: v })}
        options={roster.teamOptions.filter(o => { const m = roster.schedule.find(x => x.match === match); return !m || [...m.red, ...m.blue].includes(Number(o.value)); })} />
    </div>
    {!!team && !pit && <p className="card">No pit report for team {team} on this device. You can still answer below.</p>}
    {!!claims.length && <div className="card !p-3 space-y-2">
      <p className="text-sm text-muted">PIT = claimed in pit scouting. DNS = did not see.</p>
      {claims.map(f => {
        const all = checks.map(r => (r.data.answers as Record<string, string>)?.[f.id]);
        const yes = all.filter(a => a === 'yes').length, seen = yes + all.filter(a => a === 'no').length;
        return <div key={f.id} className="flex flex-wrap items-center gap-2 border border-line rounded p-2">
          <p className="flex-1 min-w-40 text-sm"><span className="text-xs uppercase text-muted mr-2">{f.section}</span><b>{f.label}</b>
            {pit?.data[f.id] === true && <span className="ml-2 px-1 rounded border border-pink text-pink text-xs">PIT</span>}
            <span className="block text-xs text-muted">{seen ? `${Math.round(100 * yes / seen)}% yes from ${seen}` : 'No observations'}</span></p>
          <div className="flex gap-1 ml-auto">{([['unseen', 'DNS'], ['yes', 'Yes'], ['no', 'No']] as const).map(([value, label]) =>
            <button key={value} aria-pressed={mine[f.id] === value} aria-label={value === 'unseen' ? 'Did not see' : label} disabled={!match}
              className={`w-14 rounded border text-sm disabled:opacity-40 ${mine[f.id] === value ? 'border-pink bg-pink/10 text-pink font-bold' : 'border-line'}`}
              onClick={() => upsert(id, 'check', s, team, match, data => ({ answers: { ...(data.answers as object), [f.id]: value } })).catch(failed)}>
              {mine[f.id] === value ? '✓ ' : ''}{label}
            </button>)}</div>
        </div>;
      })}
    </div>}
    {!!claims.length && <p className="text-muted">{match ? 'Each tap saves.' : 'Enter the match number to answer.'}</p>}
  </>;
}

function Research({ s, records }: { s: Settings; records: ScoutRecord[] }) {
  const { teamOptions } = useRoster(s.event);
  const mine: number[] = (research as Record<string, number[]>)[s.scout] ?? [];
  const [picked, setPicked] = useDraft('research-team', '');
  const team = num(picked ?? '');
  const id = `research|${s.event}|${team}|${s.deviceId}|${s.scout}`;
  const [text, setText] = useDraft<string | null>(id, null);
  const saved = String(records.find(r => r.id === id)?.data.notes ?? '');
  const value = text ?? saved;
  const [saving, setSaving] = useState(false);
  const save = () => {
    setSaving(true);
    upsert(id, 'research', s, team, null, () => ({ notes: value }))
      .then(() => setText(null), failed).finally(() => setSaving(false)); // null = no draft
  };
  const notes = records.filter(r => r.type === 'research' && !r.deletedAt);

  return <>
    <div className="card space-y-3">
      <p className="text-muted">Your teams: {mine.length ? '' : 'none assigned yet'}</p>
      <div className="flex flex-wrap gap-2">{mine.map(t =>
        <button key={t} className={`btn-quiet ${t === team ? 'border-pink text-pink' : ''}`} onClick={() => setPicked(String(t))}>{t}</button>)}</div>
      <Combo label="Team" value={picked ?? ''} options={teamOptions} onChange={setPicked} />
      <textarea className="field" rows={5} aria-label="Research notes" placeholder="Strengths, weaknesses, past matches" value={value} disabled={!team || saving || text === undefined} onChange={e => setText(e.target.value)} />
      <button className="btn w-full disabled:opacity-40" disabled={!team || saving || value === saved}
        onClick={save}>{team && value === saved && saved ? '✓ Saved' : 'Save note'}</button>
      {typeof text === 'string' && text !== saved && <button className="btn-quiet w-full" onClick={() => setText(null)}>Discard unsaved draft{saved ? ' and show saved note' : ''}</button>}
    </div>
    {notes.map(r => <div key={r.id} className="card"><b>Team {r.team}</b> <small className="text-muted">{r.scout}</small><p className="whitespace-pre-wrap">{String(r.data.notes)}</p></div>)}
  </>;
}

function Talk({ s, records }: { s: Settings; records: ScoutRecord[] }) {
  const { teamOptions } = useRoster(s.event);
  const empty = { team: '', reason: '' };
  const busy = useRef(false);
  const key = `talk|${s.event}|${s.scout}`;
  const [d, setD] = useDraft(key, empty, 'talk');
  if (!d) return null;
  const flags = records.filter(r => r.type === 'talk')
    .sort((a, b) => Number(!!a.data.done) - Number(!!b.data.done) || b.createdAt - a.createdAt);
  const add = () => !busy.current && (busy.current = true) && db.transaction('rw', db.records, db.drafts, async () => {
    await db.records.add({ ...newRecord('talk', s, { reason: d.reason.trim(), done: false }), team: num(d.team) });
    await db.drafts.delete(key);
  }).then(() => setD(empty), failed).finally(() => { busy.current = false; });

  return <>
    <div className="card space-y-3">
      <Combo label="Team" value={d.team} options={teamOptions} onChange={v => setD({ ...d, team: v })} />
      <textarea className="field" rows={3} aria-label="Reason" placeholder="Why should someone visit?" value={d.reason} onChange={e => setD({ ...d, reason: e.target.value })} />
      <button className="btn w-full disabled:opacity-40" disabled={!num(d.team) || !d.reason.trim()} onClick={add}>Flag team</button>
    </div>
    {flags.map(r => <div key={r.id} className={`card space-y-2 ${r.deletedAt ? 'opacity-60' : ''}`}>
      <p><b>Team {r.team}</b> <small className="text-muted">{r.scout}</small> · {r.deletedAt ? 'Deleted' : r.data.done ? '✓ Done' : '● Open'}</p>
      <p>{String(r.data.reason)}</p>
      <div className="flex gap-2">
        {!r.deletedAt && <button className="btn-quiet" onClick={() => upsert(r.id, 'talk', s, r.team!, null, data => ({ ...data, done: !data.done })).catch(failed)}>{r.data.done ? 'Reopen' : 'Mark done'}</button>}
        <button className="btn-quiet" onClick={() => setDeleted(r, !r.deletedAt).catch(failed)}>{r.deletedAt ? 'Restore' : 'Delete'}</button>
      </div>
    </div>)}
  </>;
}

export default function Strategy({ page, s }: { page: 'check' | 'research' | 'talk'; s: Settings }) {
  const records = useLiveQuery(() => db.records.toArray(), []);
  if (!s.scout || !s.event) return <p className="card">Add your name and event in <a className="underline" href="#/settings">Settings</a> first.</p>;
  if (!records) return <p>Loading…</p>;
  const View = { check: Check, research: Research, talk: Talk }[page];
  return <div className="max-w-2xl space-y-4"><View s={s} records={records.filter(r => r.event === s.event)} /></div>;
}
