import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ScoutRecord, type Settings } from './db';
import Board from './Board';
import { TeamLogo } from './icons';
import { upsert } from './Strategy';
import { stats, show, Notes } from './Teams';
import teamList from './config/teams.json';

const TIERS = ['Tier 1', 'Tier 2', 'Tier 3', 'Do Not Pick']; // stored as 1 to 4
/** `order` breaks ties inside a tier. */
interface List { tiers: Record<string, number>; order: number[]; }
const read = (data?: Record<string, unknown>): List => ({ tiers: {}, order: [], ...(data as Partial<List>) });
const ranked = (l: List) => l.order.filter(t => l.tiers[t]).sort((a, b) => l.tiers[a] - l.tiers[b]);

/** With 5+ votes drop the highest and lowest, otherwise take the median. Lower is better. */
function score(votes: number[]) {
  const v = [...votes].sort((a, b) => a - b);
  const kept = v.length >= 5 ? v.slice(1, -1) : v.slice(Math.floor((v.length - 1) / 2), Math.floor(v.length / 2) + 1);
  return kept.reduce((a, b) => a + b, 0) / kept.length;
}

function merge(records: ScoutRecord[]) {
  // Newest list per scout, so a scout who changed devices only votes once.
  const latest = new Map([...records].sort((a, b) => a.updatedAt - b.updatedAt).map(r => [r.scout, read(r.data)]));
  const lists = [...latest.values()];
  const teams = [...new Set(lists.flatMap(ranked))];
  return teams.map(team => {
    const votes = lists.flatMap(l => l.tiers[team] ? [l.tiers[team]] : []);
    // Average place in each list (0 = top, 1 = bottom), used only to break ties.
    const place = lists.flatMap(l => l.tiers[team] ? [ranked(l).indexOf(team) / ranked(l).length] : []);
    return { team, votes, score: score(votes), place: place.reduce((a, b) => a + b, 0) / place.length,
      split: Math.max(...votes) - Math.min(...votes) >= 2 };
  }).sort((a, b) => a.score - b.score || a.place - b.place);
}

export default function Picks({ s }: { s: Settings }) {
  const data = useLiveQuery(async () => ({
    records: (await db.records.toArray()).filter(r => !r.deletedAt && r.event === s.event),
    external: await db.drafts.get(`external:${s.event}`),
  }), [s.event]);
  const [view, setView] = useState<'mine' | 'compare' | 'master'>('mine');
  const [three, setThree] = useState<number[]>([]);
  if (!s.scout || !s.event) return <p className="card">Add your name and event in <a className="underline" href="#/settings">Settings</a> first.</p>;
  if (!data) return <p>Loading…</p>;

  const ext = data.external ? JSON.parse(data.external.value) : { names: {}, epa: {} };
  const id = `picks|${s.event}|${s.deviceId}|${s.scout}`;
  const mine = read(data.records.find(r => r.id === id)?.data);
  const all = [...new Set<number>([...teamList, ...Object.keys(ext.names).map(Number), ...data.records.flatMap(r => r.team ? [r.team] : [])])];
  const order = [...ranked(mine), ...all.filter(t => !mine.tiers[t]).sort((a, b) => a - b)];

  const save = (change: (l: List) => List) =>
    upsert(id, 'picks', s, null, null, old => ({ ...change(read(old)) })).catch(() => alert('Could not save. Keep this screen open.'));
  const move = (team: number, zone: number, before?: number) => save(l => {
    const order = l.order.filter(t => t !== team);
    const at = before ? order.indexOf(before) : -1;
    order.splice(at < 0 ? order.length : at, 0, team);
    const tiers = { ...l.tiers };
    if (zone) tiers[team] = zone; else delete tiers[team];
    return { tiers, order };
  });

  const chosen = three.filter(t => mine.tiers[t]); // drop teams unranked since they were tapped

  /** The three chosen teams swap into the places they already hold, in the tapped order. */
  const apply = () => save(l => {
    const list = ranked(l);
    if (chosen.length !== 3 || chosen.some(t => !l.tiers[t])) return l;
    const slots = chosen.map(t => list.indexOf(t)).sort((a, b) => a - b);
    const tierAt = slots.map(i => l.tiers[list[i]]);
    const tiers = { ...l.tiers };
    slots.forEach((slot, i) => { list[slot] = chosen[i]; tiers[chosen[i]] = tierAt[i]; });
    return { tiers, order: list };
  }).then(() => setThree([]));

  const tabs = [['mine', 'My list'], ['compare', 'Compare 3'], ...(s.role === 'lead' ? [['master', 'Master']] : [])] as const;

  return <div className={view === 'mine' ? 'space-y-4' : 'space-y-4 max-w-3xl'}>
    <div className="flex gap-2 max-w-md">{tabs.map(([v, label]) => <button key={v} aria-pressed={view === v} onClick={() => setView(v as typeof view)}
      className={`btn-quiet flex-1 ${view === v ? 'border-pink text-pink font-bold' : ''}`}>{label}</button>)}</div>

    {view === 'mine' && <Board mine={mine} all={all} logos={ext.logos ?? {}} names={ext.names} epa={ext.epa} onMove={move} />}

    {view === 'compare' && <>
      <p className="text-muted">{ranked(mine).length < 3 ? 'Give at least three teams a tier first.' : 'Tap three teams from best to worst.'}</p>
      <div className="flex flex-wrap gap-2">{ranked(mine).map(t => <button key={t} className={`btn-quiet ${chosen.includes(t) ? 'border-pink text-pink' : ''}`}
        onClick={() => setThree(chosen.includes(t) ? chosen.filter(x => x !== t) : chosen.length < 3 ? [...chosen, t] : chosen)}>
        {chosen.includes(t) ? `${chosen.indexOf(t) + 1}. ` : ''}{t}</button>)}</div>
      <div className="grid gap-2 sm:grid-cols-3">{chosen.map((t, i) => {
        const { values: v, notes } = stats(t, data.records, ext);
        return <div key={t} className="card"><b className="text-2xl">{i + 1}. {t}</b>
          <p className="text-sm text-muted">EPA {show(v.epa)}<br />Teleop fuel {show(v.teleFuel)}<br />Climb level {show(v.climbLevel)}<br />Claims verified {show(v.verified)}%</p><Notes notes={notes} /></div>;
      })}</div>
      <button className="btn w-full disabled:opacity-40" disabled={chosen.length !== 3} onClick={apply}>Apply this order to my list</button>
    </>}

    {view === 'master' && s.role === 'lead' && merge(data.records.filter(r => r.type === 'picks')).map((r, i) => <div key={r.team} className="card !p-3">
      <p><span className="inline-flex align-middle mr-2"><TeamLogo src={ext.logos?.[r.team]} /></span><b className="text-2xl">{i + 1}. {r.team}</b> <span className="text-muted">{ext.names[r.team]}</span></p>
      <p className="text-sm">{TIERS[Math.round(r.score) - 1]} · {TIERS.flatMap((label, n) => { const c = r.votes.filter(v => v === n + 1).length; return c ? [`${label}: ${c}`] : []; }).join(', ')}
        {r.split && <b className="text-pink"> · ⚠ Scouts disagree</b>}</p>
    </div>)}
  </div>;
}
