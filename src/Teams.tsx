import { matchName } from './online';
import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type ScoutRecord, type Settings } from './db';
import matchFields from './config/match.json';
import pitFields from './config/pit.json';
import { TeamLogo } from './icons';
import { none, type External } from './online';
import teamList from './config/teams.json';

const capabilities = pitFields.filter(f => f.type === 'toggle');
const statFields = matchFields.filter(f => f.type !== 'text');
const avg = (list: number[]) => list.length ? list.reduce((a, b) => a + b, 0) / list.length : undefined;
export const show = (n?: number) => n === undefined ? '–' : String(Math.round(n * 10) / 10);

export function stats(team: number, records: ScoutRecord[], ext: External) {
  const mine = records.filter(r => r.team === team);
  const matches = mine.filter(r => r.type === 'match');
  const numbers = [...new Set(matches.map(r => r.match))];
  const values: Record<string, number | undefined> = { matches: numbers.length, epa: ext.epa[team], opr: ext.opr?.[team] };
  for (const f of statFields) {
    // Average scouts within a match first, so a double-scouted match counts once.
    const n = avg(numbers.map(m => avg(matches.filter(r => r.match === m).map(r => Number(r.data[f.id] ?? 0)))!));
    values[f.id] = n === undefined || f.type === 'counter' ? n : n * 100;
  }
  const pit = mine.filter(r => r.type === 'pit').sort((a, b) => b.updatedAt - a.updatedAt)[0];
  const answers = mine.filter(r => r.type === 'check').flatMap(r => Object.entries((r.data.answers ?? {}) as Record<string, string>))
    .flatMap(([claim, answer]) => pit?.data[claim] === true ? [answer] : []);
  const seen = answers.filter(a => a !== 'unseen');
  values.verified = seen.length ? 100 * seen.filter(a => a === 'yes').length / seen.length : undefined;
  const notes = [...matches, ...mine.filter(r => r.type === 'pit')].sort((a, b) => b.updatedAt - a.updatedAt).flatMap(r =>
    [...(r.type === 'match' ? matchFields : pitFields)].filter(f => f.type === 'text' && String(r.data[f.id] ?? '').trim())
      .map(f => `${r.match ? matchName(r.match) : `Pit, ${f.label}`} (${r.scout}): ${r.data[f.id]}`));
  return { team, notes, name: ext.names[team] ?? '', values, has: capabilities.filter(f => pit?.data[f.id] === true) };
}

const columns = [
  { id: 'epa', label: 'EPA' }, { id: 'opr', label: 'OPR' }, { id: 'matches', label: 'Matches' },
  ...statFields.map(f => ({ id: f.id, label: f.type === 'toggle' ? `${f.label} %` : f.label })),
  { id: 'verified', label: 'Claims verified % (yes of seen)' },
];

export const Notes = ({ notes }: { notes: string[] }) => notes.length ? <details className="mt-2 text-sm text-left">
  <summary>Notes ({notes.length})</summary>
  {notes.map((n, i) => <p key={i} className="whitespace-pre-wrap border-t border-line py-1">{n}</p>)}
</details> : null;

export default function Teams({ s }: { s: Settings }) {
  const data = useLiveQuery(async () => ({
    records: (await db.records.toArray()).filter(r => !r.deletedAt && r.event === s.event),
    drafts: Object.fromEntries((await db.drafts.bulkGet([`external:${s.event}`, `eventCode:${s.event}`, 'tbaKey'])).flatMap(d => d ? [[d.key, d.value]] : [])),
  }), [s.event]);
  const [sort, setSort] = useState('epa');
  const [need, setNeed] = useState<string[]>([]);
  const [minEpa, setMinEpa] = useState('');
  const [msg, setMsg] = useState('');
  if (!data) return <p>Loading…</p>;

  const ext: External = data.drafts[`external:${s.event}`] ? JSON.parse(data.drafts[`external:${s.event}`]) : none;
  const numbers = new Set<number>([...teamList, ...Object.keys(ext.names).map(Number), ...data.records.flatMap(r => r.team ? [r.team] : [])]);
  // With no EPA at all, the default sort falls back to OPR.
  const by = sort === 'epa' && !Object.keys(ext.epa).length ? 'opr' : sort;
  const rows = [...numbers].map(t => stats(t, data.records, ext))
    .filter(r => need.every(id => r.has.some(f => f.id === id)) && (!minEpa.trim() || !Number.isFinite(Number(minEpa)) || (r.values.epa ?? -Infinity) >= Number(minEpa)))
    .sort((a, b) => (b.values[by] ?? -1) - (a.values[by] ?? -1) || a.team - b.team);

  return <div className="space-y-4">
    <p className="text-sm text-muted">{ext.at ? `Online data updated ${new Date(ext.at).toLocaleString()}.` : 'No online data yet.'} <a className="underline" href="#/settings">Manage in Settings</a></p>

    <div className="flex flex-wrap gap-2">
      {capabilities.map(f => <button key={f.id} aria-pressed={need.includes(f.id)} className={`btn-quiet text-sm ${need.includes(f.id) ? 'border-pink text-pink' : ''}`}
        onClick={() => setNeed(need.includes(f.id) ? need.filter(x => x !== f.id) : [...need, f.id])}>{need.includes(f.id) ? '✓ ' : ''}{f.label}</button>)}
    </div>
    <div className="flex gap-2 max-w-xl">
      <input className="field" inputMode="numeric" placeholder="Min EPA" aria-label="Minimum EPA" value={minEpa} onChange={e => setMinEpa(e.target.value)} />
      <select className="field" aria-label="Sort by" value={by} onChange={e => setSort(e.target.value)}>
        {columns.map(c => <option key={c.id} value={c.id}>Sort: {c.label}</option>)}
      </select>
    </div>
    {!rows.length && <p className="text-muted">No teams match these filters.</p>}

    <div className="grid gap-3 md:grid-cols-2 lg:hidden">{rows.map(r => <div key={r.team} className="card">
      <p className="flex items-center gap-2"><TeamLogo src={ext.logos?.[r.team]} /><b className="text-3xl">{r.team}</b> <span className="text-muted">{r.name}</span></p>
      <dl className="mt-2 text-sm">{columns.map(c => <div key={c.id} className="flex justify-between gap-2"><dt className="text-muted">{c.label}</dt><dd>{show(r.values[c.id])}</dd></div>)}</dl>
      <p className="mt-2 text-sm">{r.has.map(f => f.label).join(' · ') || 'No pit claims'}</p>
      <Notes notes={r.notes} />
    </div>)}</div>

    <div className="hidden lg:block card !p-0 overflow-x-auto">
      <table className="w-full text-sm">
        <thead><tr className="border-b border-line">
          <th className="p-3 text-left">Team</th>
          {columns.map(c => <th key={c.id} aria-sort={by === c.id ? 'descending' : undefined} className="p-1 align-bottom">
            <button className={`text-xs ${by === c.id ? 'text-pink' : 'text-muted'}`} onClick={() => setSort(c.id)}>{c.label}{by === c.id ? ' ▼' : ''}</button></th>)}
        </tr></thead>
        <tbody>{rows.map(r => <tr key={r.team} className="border-b border-line">
          <td className="p-3" title={r.has.map(f => f.label).join(', ')}><span className="inline-flex items-center gap-2"><TeamLogo src={ext.logos?.[r.team]} /><b>{r.team}</b><span className="text-muted">{r.name}</span></span><Notes notes={r.notes} /></td>
          {columns.map(c => <td key={c.id} className="p-2 text-center">{show(r.values[c.id])}</td>)}
        </tr>)}</tbody>
      </table>
    </div>
  </div>;
}
