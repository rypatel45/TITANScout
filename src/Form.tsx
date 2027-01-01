import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { clash, db, newRecord, setDeleted, type ScoutRecord, type Settings } from './db';
import matchFields from './config/match.json';
import pitFields from './config/pit.json';
import Combo, { useRoster } from './Combo';
import { matchName } from './online';
import fallback from './config/schedule.json';
import assignments from './config/assignments.json';

type Value = number | boolean | string;
type Values = Record<string, Value>;
interface Draft { match: string; team: string; values: Values; history: Values[]; editId?: string; }
const empty: Draft = { match: '', team: '', values: {}, history: [] };

/** Team from the schedule for this scout's station, e.g. "red1". */
export function assigned(scout: string, match: string, schedule = fallback, station = (assignments as Record<string, string>)[scout]) {
  const m = schedule.find(x => x.match === Number(match));
  if (!station || !m) return '';
  const side = station.startsWith('red') ? m.red : m.blue;
  return String(side[Number(station.slice(-1)) - 1] || '');
}

export default function Form({ type, s }: { type: 'match' | 'pit'; s: Settings }) {
  const fields = type === 'match' ? matchFields : pitFields;
  const [d, setD] = useState<Draft>();
  const [msg, setMsg] = useState('');
  const busy = useRef(false); // blocks a second tap before the screen redraws
  const [saving, setSaving] = useState(false);
  const [clearing, setClearing] = useState(false);
  const saved = useLiveQuery(() => db.records.where('type').equals(type).toArray(), [type]);
  const roster = useRoster(s.event);
  const [anyway, setAnyway] = useState('');
  const key = `${type}|${s.event}|${s.scout}`; // a half-filled form stays with its event and scout
  const fail = () => setMsg('⚠ Could not save. Keep this screen open and tell your lead.');

  useEffect(() => {
    db.transaction('rw', db.drafts, async () => {
      let x = await db.drafts.get(key);
      const before = !x && s.scout && s.event ? await db.drafts.get(type) : undefined;
      // Move a draft saved by the previous version, so it isn't lost.
      if (before) { x = { key, value: before.value }; await db.drafts.put(x); await db.drafts.delete(type); }
      return x;
    }).then(x => setD(x ? JSON.parse(x.value) : empty), fail);
  }, [key]);
  if (!d) return <p>{msg || 'Loading…'}</p>;
  if (!s.scout || !s.event)
    return <p className="card">Add your name and event in <a className="underline" href="#/settings">Settings</a> first.</p>;

  // Every change is written to the draft right away, so a refresh loses nothing.
  const update = (next: Draft) => {
    setD(next); setMsg(''); setClearing(false);
    db.drafts.put({ key, value: JSON.stringify(next) }).catch(fail);
  };
  const set = (id: string, v: Value, undoable = true) => update({ ...d, values: { ...d.values, [id]: v },
    history: undoable ? [...d.history, d.values] : d.history });

  const team = Number(d.team), match = type === 'match' ? Number(d.match) : null;
  const valid = Number.isInteger(team) && team > 0 && (match === null || (Number.isInteger(match) && match > 0));

  const { known } = roster;
  const unknown = valid && known.length > 0 && !known.includes(team);

  const playing = type === 'match' ? roster.schedule.find(m => m.match === match) : undefined;
  const robots = playing ? [...playing.red.map((t, i) => [t, `red${i + 1}`] as const), ...playing.blue.map((t, i) => [t, `blue${i + 1}`] as const)] : [];

  const save = async () => {
    if (busy.current) return;
    if (unknown && anyway !== d.team) return setAnyway(d.team);
    busy.current = true; setSaving(true);
    try {
      const problem = await db.transaction('rw', db.records, db.drafts, async () => {
        // Read inside the transaction, so it sees deletes and saves that only just finished.
        const current = d.editId ? await db.records.get(d.editId) : undefined;
        if (current?.deletedAt) return 'This entry was deleted. Restore it, then save.';
        const record: ScoutRecord = current
          ? { ...current, match, team, data: d.values, updatedAt: Date.now(), revision: current.revision + 1 }
          : { ...newRecord(type, s, d.values), match, team };
        if (await clash(record)) return 'You already saved this one. Use Edit below.';
        await db.records.put(record);
        await db.drafts.delete(key);
        return '';
      });
      if (problem) setMsg(`⚠ ${problem}`);
      else { setD(empty); setMsg(`✓ Saved team ${team}`); scrollTo(0, 0); }
    } catch { fail(); } finally { busy.current = false; setSaving(false); }
  };

  const count = (id: string) => Number(d.values[id] ?? 0);
  const field = (f: (typeof fields)[number]) =>
    f.type === 'counter' ? <div key={f.id} className="card">
      <p className="text-muted">{f.label}</p>
      <div className="flex items-center gap-3 mt-2">
        <button className="btn-quiet w-14 min-h-16 text-2xl" aria-label={`Minus ${f.label}`} onClick={() => set(f.id, Math.max(0, count(f.id) - 1))}>−</button>
        <output className="flex-1 text-center text-5xl font-bold">{count(f.id)}</output>
        <button className="btn w-24 min-h-16 text-3xl" aria-label={`Plus ${f.label}`} onClick={() => set(f.id, Math.min(('max' in f && f.max) || Infinity, count(f.id) + 1))}>+</button>
      </div>
      {'step' in f && f.step ? <button className="btn-quiet w-full mt-2" onClick={() => set(f.id, count(f.id) + Number(f.step))}>+{String(f.step)}</button> : null}
    </div> : f.type === 'toggle' ? <button key={f.id} aria-pressed={!!d.values[f.id]} onClick={() => set(f.id, !d.values[f.id])}
      className={`card w-full min-h-16 flex items-center justify-between gap-3 text-left ${d.values[f.id] ? 'border-pink bg-pink/10' : ''}`}>
      <span>{f.label}</span><b className={d.values[f.id] ? 'text-pink' : 'text-muted'}>{d.values[f.id] ? '✓ Yes' : 'No'}</b>
    </button> : <label key={f.id} className="card block text-muted">{f.label}
      <textarea className="field mt-2 text-ink" rows={3} value={String(d.values[f.id] ?? '')} onChange={e => set(f.id, e.target.value, false)} />
    </label>;

  return <>
    <div className="card grid grid-cols-2 gap-3 max-w-xl">
      {type === 'match' && <div className="col-span-2"><Combo label="Match" value={d.match} options={roster.matchOptions}
        onChange={v => update({ ...d, match: v, team: assigned(s.scout, v, roster.schedule, roster.station) || d.team })} /></div>}
        {robots.map(([t, station], i) => <button key={station} aria-pressed={team === t}
          style={{ gridColumn: i < 3 ? 1 : 2, gridRow: (i % 3) + 2 }}
          className={`min-h-16 rounded-lg border-2 p-2 ${station.startsWith('red') ? 'border-red-500' : 'border-blue-500'} ${team === t ? (station.startsWith('red') ? 'bg-red-500/30' : 'bg-blue-500/30') : ''}`}
          onClick={() => { update({ ...d, team: String(t) }); db.drafts.put({ key: 'station', value: station }); }}>
          <b className="block text-2xl">{team === t ? '✓ ' : ''}{t}</b>
          <span className="block text-xs text-muted">{station.replace(/(\d)/, ' $1')} {roster.names[t]}</span>
          {saved?.some(r => !r.deletedAt && r.event === s.event && r.scout === s.scout && r.match === match && r.team === t) && <span className="block text-xs">Saved</span>}
        </button>)}
      <div className="col-span-2"><Combo label="Team" value={d.team} options={roster.teamOptions} onChange={v => update({ ...d, team: v })} /></div>
      {unknown && <p role="alert" className="col-span-2 text-pink">⚠ Team {team} is not in this event’s team list. Check the number.</p>}
    </div>

    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3 items-start">
      {[...new Set(fields.map(f => f.section))].map(section => <section key={section} className="space-y-3">
        <h2 className="heading">{section}</h2>
        {fields.filter(f => f.section === section).map(field)}
      </section>)}
    </div>

    {/* Stays on screen, so Save and its messages are always visible. */}
    <div className="sticky z-10 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] md:bottom-4 card !p-3 shadow-2xl">
      <p role="status" className={msg ? 'mb-2 text-center' : 'sr-only'}>{msg}</p>
      <div className="flex gap-3">
        <button className="btn-quiet disabled:opacity-40" disabled={!d.history.length}
          onClick={() => update({ ...d, values: { ...d.history.at(-1), ...textOnly(d.values) }, history: d.history.slice(0, -1) })}>Undo</button>
        {!d.editId && !!(d.team || d.match || Object.keys(d.values).length) && <button className="btn-quiet" onClick={() => clearing ? update(empty) : setClearing(true)}>{clearing ? 'Tap to confirm' : 'Clear'}</button>}
        {d.editId && <button className="btn-quiet" onClick={() => update(empty)}>Cancel</button>}
        <button className="btn flex-1 disabled:opacity-40" disabled={!valid || saving} onClick={save}>{!valid ? (type === 'match' ? 'Enter match and team' : 'Enter team') : unknown && anyway === d.team ? 'Save anyway' : d.editId ? 'Save changes' : 'Save'}</button>
      </div>
    </div>

    <h2 className="heading pt-2">Saved</h2>
    {!saved?.some(r => r.event === s.event) && <p className="text-muted">Nothing saved yet.</p>}
    <div className="grid gap-3 lg:grid-cols-2">
      {(saved ?? []).filter(r => r.event === s.event).sort((a, b) => b.updatedAt - a.updatedAt).map(r => <div key={r.id} className="card !py-2 flex items-center gap-2">
        <span className={`flex-1 ${r.deletedAt ? 'line-through text-muted' : ''}`}>{r.match ? `${matchName(r.match)}, ` : ''}team {r.team} <small className="text-muted">{r.scout}</small></span>
        {!r.deletedAt && <button className="px-3 underline" onClick={() => {
          // Don't overwrite a half-filled form.
          if (d.team || d.match || Object.keys(d.values).length) return setMsg('⚠ Save or cancel the current form first.');
          update({ match: String(r.match ?? ''), team: String(r.team), values: r.data as Values, history: [], editId: r.id }); scrollTo(0, 0);
        }}>Edit</button>}
        <button className="px-3 underline" onClick={() => setDeleted(r, !r.deletedAt).then(ok => { if (!ok) setMsg('⚠ A newer entry exists for this team and match. Delete it first.'); }, fail)}>{r.deletedAt ? 'Restore' : 'Delete'}</button>
      </div>)}
    </div>
  </>;
}

/** Undo reverts taps only, never typed text. */
const textOnly = (v: Values) => Object.fromEntries(Object.entries(v).filter(([, x]) => typeof x === 'string'));
