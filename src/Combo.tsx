import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import teamList from './config/teams.json';
import { matchName, type External, type Match } from './online';

export interface Option { value: string; label: string; }

/** Teams and schedule saved on this phone for the event. */
export function useRoster(event: string) {
  const info = useLiveQuery(async () => {
    const [e, st] = await db.drafts.bulkGet([`external:${event}`, 'station']);
    return { ext: e ? JSON.parse(e.value) as External : undefined, station: st?.value || undefined };
  }, [event]);
  const known = Object.keys(info?.ext?.names ?? {}).map(Number);
  const schedule: Match[] = info?.ext?.schedule ?? [];
  return {
    known, schedule, station: info?.station, names: info?.ext?.names ?? {},
    teamOptions: (known.length ? known : teamList).slice().sort((a, b) => a - b)
      .map(t => ({ value: String(t), label: `${t} ${info?.ext?.names[t] ?? ''}` })),
    matchOptions: schedule.map(m => ({ value: String(m.match), label: `${matchName(m.match)}: ${[...m.red, ...m.blue].join(' ')}` })),
  };
}

/** Dropdown with search. A number that isn't listed can still be used. */
export default function Combo({ label, value, options, onChange }: { label: string; value: string; options: Option[]; onChange: (v: string) => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const found = options.filter(o => o.label.toLowerCase().includes(q));
  const choose = (v: string) => { onChange(v); dialog.current?.close(); };

  return <div className="flex-1">
    <p className="heading">{label}</p>
    <button type="button" className="field mt-2 w-full flex justify-between gap-2 text-left text-xl text-ink" aria-haspopup="dialog"
      onClick={() => { setSearch(''); dialog.current?.showModal(); }}>
      <span className="truncate">{options.find(o => o.value === value)?.label ?? (value || 'Choose…')}</span><span aria-hidden="true">▾</span>
    </button>
    <dialog ref={dialog} aria-label={label} className="card mx-auto mt-6 w-[min(28rem,92vw)] text-ink backdrop:bg-black/70">
      <div className="space-y-2">
        <input className="field w-full" autoFocus placeholder="Search…" aria-label={`Search ${label}`} value={search} onChange={e => setSearch(e.target.value)} />
        <div className="max-h-[45vh] overflow-y-auto">
          {!options.length && <p className="p-2 text-muted">{label === 'Match' ? 'No match schedule on this phone. Lead: Settings, Online data, Update. Scouts: then scan the event QR again. You can also type a match number above.' : 'No teams on this phone yet. Type a number above.'}</p>}
          {found.map(o => <button type="button" key={o.value} className={`block w-full min-h-12 border-b border-line px-2 text-left ${o.value === value ? 'text-pink font-bold' : ''}`} onClick={() => choose(o.value)}>{o.label}</button>)}
          {/^[1-9]\d*$/.test(q) && !options.some(o => o.value === q) && <button type="button" className="block w-full min-h-12 px-2 text-left underline" onClick={() => choose(q)}>Use {q} (not in list)</button>}
        </div>
        <button type="button" className="btn-quiet w-full" onClick={() => dialog.current?.close()}>Close</button>
      </div>
    </dialog>
  </div>;
}
